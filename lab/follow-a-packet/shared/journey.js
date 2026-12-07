// The journey: one HTTPS page load of https://kevthedev.site/, from Enter to first paint.
// Shared by all three MVP layouts. Addresses: the home LAN uses RFC 1918 space; the public addresses
// of the home router and the site use RFC 5737 documentation ranges (203.0.113.0/24, 198.51.100.0/24),
// the way real network docs do. Public infrastructure that is genuinely well known (1.1.1.1,
// a.root-servers.net) uses its real address.
import { arp, dnsQuery, dnsResponse, ethernet, ipv4, tcp, tlsAppData, tlsClientHello, h2Request, h2Response, udp } from './packets.js'

export const SITE = 'kevthedev.site'
export const ADDR = {
  laptop: { ip: '192.168.1.42', mac: 'a4:83:e7:2c:91:5e', name: 'MacBook' },
  router: { ip: '192.168.1.1', wan: '203.0.113.7', mac: 'c0:56:27:8a:10:01', wanMac: 'c0:56:27:8a:10:02', name: 'Home router' },
  isp: { ip: '203.0.113.1', mac: '00:1b:21:4e:77:a0', name: 'ISP gateway', asn: 'AS64500' },
  resolver: { ip: '1.1.1.1', name: 'Recursive resolver', asn: 'AS13335' },
  root: { ip: '198.41.0.4', name: 'a.root-servers.net' },
  tld: { ip: '192.0.2.53', name: '.site TLD server' },
  auth: { ip: '192.0.2.153', name: 'Authoritative NS' },
  edge: { ip: '198.51.100.24', name: 'CDN edge · Toronto', asn: 'AS13335' },
}
const L = ADDR.laptop, R = ADDR.router, S = ADDR.edge
const EPH_DNS = 53211, EPH_DNS_NAT = 40123, EPH_TCP = 51514, EPH_TCP_NAT = 61022
const ISN_C = 0x6e3a1f04, ISN_S = 0x9b20c7d1

// Nodes of the topology. `kind` drives the 3D model; `tier` is the rough left→right position in the path.
export const NODES = [
  { id: 'laptop', label: 'Your laptop', sub: `${L.ip}`, kind: 'laptop', tier: 0, city: 'Toronto, ON', geo: [43.65, -79.38] },
  { id: 'router', label: 'Home router', sub: `${R.ip} → ${R.wan}`, kind: 'router', tier: 1, city: 'Toronto, ON', geo: [43.66, -79.40] },
  { id: 'isp', label: 'ISP network', sub: `${ADDR.isp.asn} · BNG + core`, kind: 'isp', tier: 2, city: 'Toronto, ON', geo: [43.64, -79.39] },
  { id: 'ixp', label: 'Internet exchange', sub: 'TorIX · 151 Front St W', kind: 'ixp', tier: 3, city: 'Toronto, ON', geo: [43.645, -79.385] },
  { id: 'resolver', label: '1.1.1.1 resolver', sub: 'Anycast · nearest PoP', kind: 'resolver', tier: 4, city: 'Toronto PoP', geo: [43.65, -79.35] },
  { id: 'root', label: 'Root server', sub: 'a.root-servers.net', kind: 'dns', tier: 5, city: 'Anycast', geo: [38.9, -77.4] },
  { id: 'tld', label: '.site TLD', sub: 'Registry nameservers', kind: 'dns', tier: 5, city: 'Anycast', geo: [40.7, -74.0] },
  { id: 'auth', label: 'Authoritative NS', sub: 'kevthedev.site zone', kind: 'dns', tier: 5, city: 'Anycast', geo: [41.9, -87.6] },
  { id: 'edge', label: 'CDN edge server', sub: `${S.ip} · YYZ`, kind: 'server', tier: 6, city: 'Toronto, ON', geo: [43.7, -79.6] },
]
export const LINKS = [
  ['laptop', 'router', 'Wi-Fi 6 · 5 GHz'], ['router', 'isp', 'Fibre · GPON'], ['isp', 'ixp', '100G · BGP peering'],
  ['ixp', 'resolver', 'Peering LAN'], ['ixp', 'edge', 'Peering LAN'], ['resolver', 'root', 'Anycast'],
  ['resolver', 'tld', 'Anycast'], ['resolver', 'auth', 'Anycast'],
]

// ---------- the packets themselves ----------
const dnsQ = dnsQuery({ name: SITE })
const P = {
  arp: () => ethernet({ src: L.mac, dst: 'ff:ff:ff:ff:ff:ff', type: 0x0806, payload: arp({ op: 1, sha: L.mac, spa: L.ip, tha: '00:00:00:00:00:00', tpa: R.ip }) }),
  dnsOut: () => ethernet({ src: L.mac, dst: R.mac, payload: ipv4({ src: L.ip, dst: ADDR.resolver.ip, proto: 17, ttl: 64, id: 0x5a1d, payload: udp({ sport: EPH_DNS, dport: 53, src: L.ip, dst: ADDR.resolver.ip, payload: dnsQ }) }) }),
  dnsNat: () => ethernet({ src: R.wanMac, dst: ADDR.isp.mac, payload: ipv4({ src: R.wan, dst: ADDR.resolver.ip, proto: 17, ttl: 63, id: 0x5a1d, payload: udp({ sport: EPH_DNS_NAT, dport: 53, src: R.wan, dst: ADDR.resolver.ip, payload: dnsQ }) }) }),
  dnsIter: () => ipv4({ src: ADDR.resolver.ip, dst: ADDR.auth.ip, proto: 17, ttl: 64, id: 0x1c44, payload: udp({ sport: 33907, dport: 53, src: ADDR.resolver.ip, dst: ADDR.auth.ip, payload: dnsQuery({ id: 0x91b2, name: SITE, rd: false }) }) }),
  dnsAns: () => ethernet({ src: R.mac, dst: L.mac, payload: ipv4({ src: ADDR.resolver.ip, dst: L.ip, proto: 17, ttl: 57, id: 0x0000, payload: udp({ sport: 53, dport: EPH_DNS, src: ADDR.resolver.ip, dst: L.ip, payload: dnsResponse({ name: SITE, addr: S.ip }) }) }) }),
  syn: () => ethernet({ src: L.mac, dst: R.mac, payload: ipv4({ src: L.ip, dst: S.ip, proto: 6, id: 0x7b02, payload: tcp({ sport: EPH_TCP, dport: 443, src: L.ip, dst: S.ip, seq: ISN_C, flags: ['SYN'], win: 65535, options: ['MSS', 'NOP', 'WS', 'NOP', 'NOP', 'TS', 'SACK_PERM'] }) }) }),
  hello: () => ethernet({ src: L.mac, dst: R.mac, payload: ipv4({ src: L.ip, dst: S.ip, proto: 6, id: 0x7b04, payload: tcp({ sport: EPH_TCP, dport: 443, src: L.ip, dst: S.ip, seq: ISN_C + 1, ack: ISN_S + 1, flags: ['PSH', 'ACK'], win: 2058, payload: tlsClientHello({ sni: SITE }) }) }) }),
  get: () => ethernet({ src: L.mac, dst: R.mac, payload: ipv4({ src: L.ip, dst: S.ip, proto: 6, id: 0x7b07, payload: tcp({ sport: EPH_TCP, dport: 443, src: L.ip, dst: S.ip, seq: ISN_C + 1 + 289, ack: ISN_S + 1 + 3021, flags: ['PSH', 'ACK'], win: 2048, payload: tlsAppData({ len: h2Request({ authority: SITE }).bytes.length, inner: 'HTTP/2 HEADERS frame' }) }) }) }),
  getPlain: () => h2Request({ authority: SITE }),
  resp: () => h2Response({}),
  respWire: () => ethernet({ src: R.mac, dst: L.mac, payload: ipv4({ src: S.ip, dst: L.ip, proto: 6, ttl: 58, id: 0x0000, payload: tcp({ sport: 443, dport: EPH_TCP, src: S.ip, dst: L.ip, seq: ISN_S + 1 + 3021 + 53, ack: ISN_C + 1 + 289 + 120, flags: ['ACK'], win: 501, payload: tlsAppData({ len: 1388, seed: 77, inner: 'HTTP/2 HEADERS + DATA (Brotli HTML)' }) }) }) }),
}

// ---------- steps ----------
// t / dur are milliseconds from the moment you press Enter (a realistic cold load on home fibre in Toronto).
// `path` is the node route the packet travels during this step. `focus` is the node the camera visits.
export const STEPS = [
  {
    id: 'enter', chapter: 'Browser', layer: 'L7', title: 'You press Enter', focus: 'laptop', path: ['laptop'], t: 0, dur: 1,
    simple: 'Before anything touches the network, the browser works out what you typed: a website address, not a search. It checks whether it already has the page saved, and whether this site must always use a secure connection.',
    deep: [
      'Omnibox heuristics classify the input as a URL; it is parsed per the WHATWG URL Standard into scheme https, host kevthedev.site, path /.',
      'The HSTS preload list and dynamic HSTS store are checked. Any http:// URL for an HSTS host is upgraded internally (a 307 that never hits the network).',
      'The HTTP cache and any registered Service Worker get first shot. A Service Worker can answer without a single packet leaving the machine.',
      'Speculative work starts early: Chrome may already have pre-resolved DNS or pre-connected while you were typing.',
    ],
    cli: { cmd: 'chrome://net-internals/#hsts  →  Query HSTS/PKP domain', out: 'Not found (kevthedev.site is not preloaded; .dev and .app TLDs are)' },
  },
  {
    id: 'stub', chapter: 'DNS', layer: 'L7', title: 'Ask the OS for an address', focus: 'laptop', path: ['laptop'], t: 1, dur: 1,
    simple: 'Computers find each other by number (an IP address), not by name. The browser asks your computer: “Do you already know the number for kevthedev.site?” It does not, so it has to ask the internet.',
    deep: [
      'The browser’s own host cache misses first. Chrome then uses its built-in async resolver or calls getaddrinfo(); on macOS that goes to mDNSResponder.',
      'Lookup order is defined by the OS: /etc/hosts, then the system cache, then the configured resolvers (here 1.1.1.1, set via DHCP option 6 or by hand).',
      'Modern browsers ask for A, AAAA and HTTPS (type 65) records in parallel. The HTTPS record can advertise h3/ECH before any connection exists. We follow just the A query.',
    ],
    cli: { cmd: 'dscacheutil -q host -a name kevthedev.site', out: '(no output: cache miss)' },
  },
  {
    id: 'arp', chapter: 'Local network', layer: 'L2', title: 'ARP: who is the router?', focus: 'laptop', path: ['laptop', 'router'], t: 2, dur: 2,
    packet: P.arp, highlight: ['Destination MAC', 'Target IP', 'Target MAC'],
    simple: 'To send anything off your Wi-Fi network, your laptop needs the router’s hardware address (a MAC address). It shouts to every device in the house: “Whoever is 192.168.1.1, tell me your MAC.” The router answers.',
    deep: [
      '1.1.1.1 is not on 192.168.1.0/24, so the routing table picks the default gateway, 192.168.1.1. The frame goes to the gateway’s MAC, not to 1.1.1.1.',
      'ARP request to ff:ff:ff:ff:ff:ff; unicast reply. The result lives in the ARP cache for about 20 minutes on macOS, so usually this step is skipped.',
      'On Wi-Fi the OS hands the driver an Ethernet II frame; the radio sends it as an 802.11 data frame with an LLC/SNAP header and 3 MAC addresses (BSSID, src, dst). Captures on the host show Ethernet.',
      'Frame is 42 bytes; the NIC pads it to the 60-byte Ethernet minimum (64 with FCS).',
    ],
    cli: { cmd: 'arp -n 192.168.1.1', out: '? (192.168.1.1) at c0:56:27:8a:10:1 on en0 ifscope [ethernet]' },
  },
  {
    id: 'dns-out', chapter: 'DNS', layer: 'L7', title: 'DNS query leaves the laptop', focus: 'router', path: ['laptop', 'router'], t: 4, dur: 2,
    packet: P.dnsOut, highlight: ['Destination MAC', 'Destination address', 'Source port', 'QNAME'],
    simple: 'Your laptop writes a tiny question: “What is the IP address of kevthedev.site?” It is wrapped in envelopes, one per layer, and sent over Wi-Fi to your router. Look at the two addresses: the outer envelope is addressed to the router, the inner one to 1.1.1.1.',
    deep: [
      'Encapsulation: DNS message → UDP datagram → IPv4 packet → Ethernet frame. 97 bytes on the wire for a 55-byte DNS message (32 bytes of question + an 11-byte EDNS0 OPT record carrying a 12-byte cookie).',
      'Destination MAC = router, destination IP = 1.1.1.1. Layer 2 addresses are hop-by-hop; layer 3 addresses are end-to-end.',
      'A random source port plus a random 16-bit transaction ID gives ~32 bits of entropy against off-path spoofing (the Kaminsky attack, 2008). The EDNS COOKIE option adds more.',
      'DF is set and the payload limit is 1232 bytes, so the reply should never need IP fragmentation.',
      'Plain DNS on UDP/53 is visible to everyone on the path. DoH (443) or DoT (853) would wrap this exact message in TLS.',
    ],
    cli: { cmd: 'sudo tcpdump -i en0 -nn -X udp port 53', out: `IP ${L.ip}.${EPH_DNS} > 1.1.1.1.53: 15482+ [1au] A? kevthedev.site. (55)` },
  },
  {
    id: 'nat', chapter: 'Local network', layer: 'L3', title: 'Router rewrites the envelope (NAT)', focus: 'router', path: ['router', 'isp'], t: 6, dur: 1,
    packet: P.dnsNat, highlight: ['Source address', 'Source port', 'TTL', 'Header checksum', 'Source MAC', 'Destination MAC'], diffFrom: 'dns-out',
    simple: 'Your home has one public IP address shared by every device. The router swaps your laptop’s private address for the house’s public one, notes the swap in a table so it can route the answer back, and passes the packet to your internet provider.',
    deep: [
      'NAPT (NAT44 with port translation): 192.168.1.42:53211 → 203.0.113.7:40123. A conntrack entry records the 5-tuple; UDP entries typically time out after 30–180 s.',
      'TTL 64 → 63. Because the header changed, the IPv4 header checksum is recomputed (incrementally, RFC 1624). The UDP checksum also changes since the pseudo-header includes the IPs.',
      'New Ethernet header: source is the router’s WAN MAC, destination is the ISP gateway. The frame is rebuilt at every hop.',
      'Many ISPs add CGNAT (100.64.0.0/10) so this “public” address can itself be shared, which makes two layers of NAT.',
    ],
    cli: { cmd: 'conntrack -L -p udp --dport 53   # on a Linux router', out: `udp 17 29 src=${L.ip} dst=1.1.1.1 sport=${EPH_DNS} dport=53 src=1.1.1.1 dst=${R.wan} sport=53 dport=${EPH_DNS_NAT}` },
  },
  {
    id: 'isp', chapter: 'Internet', layer: 'L3', title: 'Across the ISP to 1.1.1.1', focus: 'ixp', path: ['isp', 'ixp', 'resolver'], t: 7, dur: 3,
    simple: 'Inside your provider’s network, routers read only the destination address and forward the packet toward it, hop by hop. The address 1.1.1.1 exists in hundreds of cities at once, and the network delivers you to the closest copy, here in Toronto.',
    deep: [
      'Each router does a longest-prefix match on 1.1.1.1 in its FIB (hardware TCAM on the line card), decrements TTL, and forwards. Lookup takes nanoseconds.',
      'The ISP learned 1.1.1.0/24 over BGP, with AS path 13335, via a peering session at the Toronto Internet Exchange (TorIX). BGP picks the shortest AS path and local preference, not the lowest latency.',
      'Anycast: the same /24 is announced from 300+ cities. BGP naturally lands you on a nearby instance, so one IP gives you a ~3 ms answer.',
      'Inside the ISP core, packets often ride MPLS label-switched paths, and the IP header isn’t even read until the egress router.',
    ],
    hops: [
      { n: 1, host: '192.168.1.1', ms: 1.9, note: 'Home router' },
      { n: 2, host: '203.0.113.1', ms: 3.4, note: 'ISP BNG (subscriber gateway)' },
      { n: 3, host: 'core1.yyz.isp.example', ms: 3.8, note: 'ISP core, MPLS' },
      { n: 4, host: '198.51.100.9', ms: 4.1, note: 'Peering at TorIX' },
      { n: 5, host: 'one.one.one.one (1.1.1.1)', ms: 4.3, note: 'Anycast resolver, YYZ' },
    ],
    cli: { cmd: 'traceroute -n 1.1.1.1', out: ' 1  192.168.1.1  1.912 ms\n 2  203.0.113.1  3.402 ms\n 3  * * *\n 4  198.51.100.9  4.077 ms\n 5  1.1.1.1  4.311 ms' },
  },
  {
    id: 'recurse', chapter: 'DNS', layer: 'L7', title: 'The resolver walks the DNS tree', focus: 'resolver', path: ['resolver', 'root', 'resolver', 'tld', 'resolver', 'auth', 'resolver'], t: 10, dur: 9,
    packet: P.dnsIter, highlight: ['Flags', 'QNAME', 'Destination address'],
    simple: 'The resolver doesn’t know the answer either, so it asks around, top-down. The root servers say “ask the .site servers”. The .site servers say “ask kevthedev.site’s own nameserver”. That nameserver finally gives the answer.',
    deep: [
      'Iterative resolution: root → TLD → authoritative, each returning a referral (NS records in the authority section, glue in additional) until one answers with AA=1.',
      'In practice root and .site referrals are almost always cached (NS TTLs are 1–2 days), so a cold lookup usually costs only the final authoritative query.',
      'Queries to authoritative servers are RD=0. QNAME minimisation (RFC 9156) means the root is only asked about “site.”, not the full name.',
      'DNSSEC: if the zone is signed, the resolver validates the RRSIG chain from the root trust anchor (KSK-2017, key tag 20326) and sets the AD bit.',
      'Shown here: the resolver’s query to the authoritative nameserver for kevthedev.site.',
    ],
    cli: { cmd: 'dig +trace +nodnssec kevthedev.site A', out: '.            518400 IN NS a.root-servers.net.\nsite.        172800 IN NS a.nic.site.\nkevthedev.site. 86400 IN NS ns1.example-dns.net.\nkevthedev.site. 300 IN A 198.51.100.24' },
  },
  {
    id: 'dns-ans', chapter: 'DNS', layer: 'L7', title: 'The answer comes home', focus: 'laptop', path: ['resolver', 'ixp', 'isp', 'router', 'laptop'], t: 19, dur: 4,
    packet: P.dnsAns, highlight: ['Address', 'TTL', 'Answer NAME', 'Destination address'],
    simple: 'The answer, 198.51.100.24, travels back. Your router looks up its NAT table, sees the reply belongs to your laptop, swaps the address back, and delivers it. Now the browser knows where the website lives.',
    deep: [
      'The router matches the reply to the conntrack entry (dst 203.0.113.7:40123) and reverses the translation to 192.168.1.42:53211.',
      'The stub checks the transaction ID, source IP/port and question section match before accepting the answer.',
      'Answer name uses compression pointer 0xc00c. TTL 300 means caches may keep it 5 minutes; the OS and browser cache it too.',
      'Total DNS time ≈ 19 ms (cold). With a warm resolver cache it would be ~4 ms, one round trip.',
    ],
    cli: { cmd: 'dig kevthedev.site A @1.1.1.1 +noall +answer +stats', out: 'kevthedev.site.  300  IN  A  198.51.100.24\n;; Query time: 15 msec\n;; SERVER: 1.1.1.1#53(1.1.1.1) (UDP)' },
  },
  {
    id: 'syn', chapter: 'Connection', layer: 'L4', title: 'TCP handshake: SYN, SYN-ACK, ACK', focus: 'edge', path: ['laptop', 'router', 'isp', 'ixp', 'edge', 'ixp', 'isp', 'router', 'laptop'], t: 23, dur: 9,
    packet: P.syn, highlight: ['Offset + flags', 'Sequence number', 'opt: MSS', 'opt: Window scale'],
    simple: 'Before sending the request, your laptop and the server agree to talk, like a phone call: “Hello?” “Hello, I hear you.” “Great, I hear you too.” This three-message exchange sets up a reliable connection that resends anything lost.',
    deep: [
      'SYN carries a random ISN plus options that can only be negotiated now: MSS 1460, window scale ×64, SACK-permitted, timestamps.',
      'SYN-ACK acknowledges ISN+1 and sends the server’s own ISN. Under attack, servers use SYN cookies to encode state in the ISN instead of allocating memory.',
      'Our ACK completes it. One full RTT (~9 ms) before any data can flow, which is why TCP Fast Open and QUIC (0/1-RTT) exist.',
      'The kernel picked ephemeral port 51514. The 4-tuple (192.168.1.42:51514 ↔ 198.51.100.24:443) identifies this connection everywhere, including the NAT table.',
      'Initial congestion window: 10 segments (RFC 6928), so the server can send ~14.6 KB before waiting for an ACK.',
    ],
    exchange: [
      { dir: '→', label: 'SYN', detail: `seq=${ISN_C >>> 0} win=65535 mss=1460 ws=6 sackOK TS` },
      { dir: '←', label: 'SYN, ACK', detail: `seq=${ISN_S >>> 0} ack=${(ISN_C + 1) >>> 0} mss=1460 ws=13` },
      { dir: '→', label: 'ACK', detail: `seq=${(ISN_C + 1) >>> 0} ack=${(ISN_S + 1) >>> 0}` },
    ],
    cli: { cmd: 'sudo tcpdump -i en0 -nn "tcp[tcpflags] & tcp-syn != 0"', out: `IP ${L.ip}.${EPH_TCP} > ${S.ip}.443: Flags [S], seq 1849302788, win 65535, options [mss 1460,nop,wscale 6,nop,nop,TS val 3011 ecr 0,sackOK], length 0\nIP ${S.ip}.443 > ${L.ip}.${EPH_TCP}: Flags [S.], seq 2602616785, ack 1849302789, win 65535, options [mss 1460,sackOK,TS val 9921 ecr 3011,nop,wscale 13], length 0` },
  },
  {
    id: 'tls', chapter: 'Security', layer: 'L6', title: 'TLS 1.3: agreeing on secret keys', focus: 'edge', path: ['laptop', 'router', 'isp', 'ixp', 'edge'], t: 32, dur: 5,
    packet: P.hello, highlight: ['ext: server_name', 'ext: key_share', 'ext: ALPN', 'ext: supported_versions'],
    simple: 'Now the two sides set up encryption, so nobody in between can read or change what you send. Your laptop says hello, lists the locks it supports, and sends half of a secret. The server will send the other half.',
    deep: [
      'ClientHello in one TCP segment: SNI, ALPN [h2, http/1.1], supported_versions [1.3, 1.2], key_share with an x25519 public key.',
      'Because the client guesses the key-exchange group up front, the server can derive keys immediately: 1-RTT handshake (TLS 1.2 needed 2).',
      'SNI is cleartext: anyone on the path can see which site you are visiting. Encrypted Client Hello (ECH) fixes that using a key from the DNS HTTPS record.',
      'The legacy fields (record version 0x0301, legacy_version 0x0303, fake session ID) exist only so old middleboxes don’t drop 1.3 traffic.',
    ],
    cli: { cmd: 'openssl s_client -connect kevthedev.site:443 -servername kevthedev.site -alpn h2 -tls1_3', out: 'CONNECTED(00000003)\n---\nNew, TLSv1.3, Cipher is TLS_AES_128_GCM_SHA256\nServer public key is 256 bit\nALPN protocol: h2\nVerify return code: 0 (ok)' },
  },
  {
    id: 'cert', chapter: 'Security', layer: 'L6', title: 'The server proves who it is', focus: 'laptop', path: ['edge', 'ixp', 'isp', 'router', 'laptop'], t: 37, dur: 5,
    simple: 'The server replies with its half of the secret and an ID card: a certificate signed by an authority your computer already trusts. Your browser checks the signature, the name and the expiry date. If anything is off, you get a warning page.',
    deep: [
      'ServerHello (cleartext) carries the server’s x25519 share. Both sides now run HKDF to derive handshake traffic keys, and everything after this is encrypted.',
      'EncryptedExtensions (ALPN = h2) → Certificate (leaf + intermediate) → CertificateVerify (signature over the transcript hash) → Finished (HMAC).',
      'Chain validation: leaf SAN must cover kevthedev.site; each signature verifies up to a root in the OS/browser trust store; validity dates; revocation via CRLite/OCSP stapling.',
      'Certificate Transparency: the cert must carry SCTs proving it was logged publicly, or Chrome and Safari reject it.',
      'Client sends its Finished. Application data can flow now: 1 RTT after the TCP handshake.',
    ],
    exchange: [
      { dir: '←', label: 'ServerHello', detail: 'x25519 key_share · TLS_AES_128_GCM_SHA256' },
      { dir: '←', label: '{EncryptedExtensions}', detail: 'ALPN: h2' },
      { dir: '←', label: '{Certificate}', detail: 'CN=kevthedev.site · ECDSA P-256 · issuer: intermediate CA' },
      { dir: '←', label: '{CertificateVerify}', detail: 'ecdsa_secp256r1_sha256 over transcript' },
      { dir: '←', label: '{Finished}', detail: 'HMAC of handshake transcript' },
      { dir: '→', label: '{Finished}', detail: 'Client confirms. Keys switch to application traffic secrets.' },
    ],
    cli: { cmd: 'openssl s_client -connect kevthedev.site:443 -showcerts </dev/null | openssl x509 -noout -subject -issuer -dates', out: 'subject=CN=kevthedev.site\nissuer=C=US, O=Example CA, CN=Example ECC Intermediate\nnotBefore=Nov  2 08:14:51 2026 GMT\nnotAfter=Jan 31 09:14:42 2027 GMT' },
  },
  {
    id: 'get', chapter: 'HTTP', layer: 'L7', title: 'GET / over HTTP/2', focus: 'edge', path: ['laptop', 'router', 'isp', 'ixp', 'edge'], t: 42, dur: 5,
    packet: P.get, inner: P.getPlain, highlight: ['Record type', 'Encrypted payload', 'AEAD tag'],
    simple: 'Finally, the actual request: “Please send me the homepage.” On the wire it is scrambled. Switch to “decrypted” to see what only your browser and the server can read: a compact HTTP/2 message where common headers shrink to a single byte.',
    deep: [
      'Wire view: a TLS 1.3 record of type application_data. Only the 5-byte record header is cleartext.',
      'Decrypted: an HTTP/2 HEADERS frame on stream 1 with END_STREAM | END_HEADERS. Before it the client sent the 24-byte connection preface and a SETTINGS frame.',
      'HPACK: :method GET, :scheme https and :path / are static-table indices (0x82 0x87 0x84). :authority is a literal added to the dynamic table, so the next request costs 1 byte.',
      'Real browsers Huffman-code the literals too (another ~30% saving); left uncompressed here so you can read the bytes.',
    ],
    cli: { cmd: 'curl -sv --http2 https://kevthedev.site/ -o /dev/null 2>&1 | grep "^[<>]"', out: '> GET / HTTP/2\n> Host: kevthedev.site\n> User-Agent: curl/8.11.0\n> Accept: */*' },
  },
  {
    id: 'edge', chapter: 'Server', layer: 'L7', title: 'Inside the edge server', focus: 'edge', path: ['edge'], t: 47, dur: 4,
    simple: 'The server room in Toronto receives your request. A load balancer hands it to one of thousands of machines. That machine finds a fresh copy of the page in its cache, so it doesn’t have to fetch it from anywhere else.',
    deep: [
      'Packet path in the DC: edge router → ECMP across L4 load balancers (consistent hashing on the 5-tuple keeps the flow on one server) → NIC → kernel (or XDP/eBPF fast path).',
      'TLS terminates at the edge proxy. The request is matched to the zone by Host/SNI, then WAF and rate-limit rules run.',
      'Cache key ≈ scheme + host + path (+ Vary). A static Pages site is a cache HIT here; a MISS would fetch from origin storage over a pre-warmed connection.',
      'Server think time ≈ 1–3 ms. Compared with the speed of light in fibre (~200 km/ms), server work is rarely the bottleneck for static pages.',
    ],
    cli: { cmd: 'curl -sI https://kevthedev.site/ | grep -iE "cf-cache-status|server|age"', out: 'server: cloudflare\ncf-cache-status: HIT\nage: 412' },
  },
  {
    id: 'response', chapter: 'HTTP', layer: 'L7', title: '200 OK: the page comes back', focus: 'router', path: ['edge', 'ixp', 'isp', 'router'], t: 51, dur: 4,
    packet: P.respWire, inner: P.resp, highlight: ['Record length', 'Encrypted payload', 'TTL'],
    simple: 'The server sends the page back, compressed and encrypted, split into many small packets. TCP numbers every byte so your laptop can put them back in order and ask again for anything that went missing.',
    deep: [
      'Response HEADERS: :status 200 is a single byte (static index 8). content-encoding: br. The ~18 KB of HTML compresses to ~5 KB.',
      'Segments carry ≤1448 bytes of payload (1460 MSS − 12 bytes of TCP timestamps). The first flight is limited by initcwnd = 10 segments.',
      'TTL arrives at 58 here. Starting from 64, that is 6 router hops back.',
      'TLS records are sized to fit one segment early on (dynamic record sizing), so the browser can decrypt the first bytes without waiting for a 16 KB record.',
    ],
    cli: { cmd: 'curl -s -o /dev/null -w "%{http_code} %{size_download}B %{http_version}\\n" --compressed https://kevthedev.site/', out: '200 18342B 2' },
  },
  {
    id: 'unnat', chapter: 'Local network', layer: 'L3', title: 'Router hands it back to you', focus: 'laptop', path: ['router', 'laptop'], t: 55, dur: 2,
    simple: 'Your router recognises the reply from its NAT table, puts your laptop’s private address back on it, and sends it over Wi-Fi. Your laptop’s network card hands it to the operating system, which hands it to the browser.',
    deep: [
      'Reverse NAPT: dst 203.0.113.7:61022 → 192.168.1.42:51514. TCP conntrack entries live much longer (often 5 days for ESTABLISHED).',
      'On the laptop: NIC DMA into a ring buffer → interrupt (coalesced) → kernel TCP reassembly → socket buffer → the browser’s network process reads it.',
      'Our ACKs flow back every ~2 segments (delayed ACK), and each ACK grows the server’s congestion window during slow start.',
    ],
    cli: { cmd: 'netstat -an -p tcp | grep 198.51.100.24', out: `tcp4  0  0  ${L.ip}.${EPH_TCP}  ${S.ip}.443  ESTABLISHED` },
  },
  {
    id: 'render', chapter: 'Browser', layer: 'L7', title: 'First paint', focus: 'laptop', path: ['laptop'], t: 57, dur: 41,
    simple: 'The browser decompresses the page, reads the HTML, spots the images, styles and scripts it needs, and requests them over the same connection. About a tenth of a second after you pressed Enter, the page appears.',
    deep: [
      'Brotli decode → HTML tokenizer → DOM. The preload scanner finds CSS/JS/fonts ahead of the parser and requests them on new streams of the same h2 connection.',
      'Render-blocking CSS gates first paint: CSSOM + DOM → style → layout → paint → composite on the GPU.',
      'Rough budget: DNS 19 ms · TCP 9 ms · TLS 10 ms · request/TTFB 9 ms · download 6 ms · render ~40 ms. Network ≈ 57 ms, of which 37 ms is pure round trips.',
      'Next time: DNS cached, TLS session resumption, and possibly HTTP/3 over QUIC (advertised via Alt-Svc / HTTPS RR) to merge transport and crypto handshakes into one.',
    ],
    cli: { cmd: 'curl -s -o /dev/null -w "dns %{time_namelookup}\\ntcp %{time_connect}\\ntls %{time_appconnect}\\nttfb %{time_starttransfer}\\ntotal %{time_total}\\n" https://kevthedev.site/', out: 'dns 0.019\ntcp 0.028\ntls 0.038\nttfb 0.047\ntotal 0.055' },
  },
]

export const CHAPTERS = [...new Set(STEPS.map((s) => s.chapter))]
export const TOTAL_MS = 98
export const node = (id) => NODES.find((n) => n.id === id)

// Build lazily so a page only pays for the packets it shows.
const cache = new Map()
export function packetFor(step, view = 'wire') {
  const fn = view === 'inner' ? step.inner : step.packet
  if (!fn) return null
  const k = step.id + view
  if (!cache.has(k)) cache.set(k, fn())
  return cache.get(k)
}
