// What each machine on the map IS, independent of the step-by-step journey.
// Shown when someone clicks a machine (in Overview or anywhere else). Three depths, matching the
// detail levels: `basic` (everyday words), `standard` (what it does), `engineer` (specs, internals, a command).
// Facts line up with journey.js: RFC 1918 home LAN, RFC 5737 documentation addresses for public hosts.
import { ADDR, SITE } from './journey.js'

const L = ADDR.laptop, R = ADDR.router, E = ADDR.edge

export const MACHINES = {
  laptop: {
    role: 'Your device',
    basic: {
      what: 'This is the computer you are using. When you type a website name and press Enter, your laptop writes a request, wraps it in a few layers of labels, and sends it out over Wi-Fi. At the end, it opens the reply and draws the page on your screen.',
      analogy: 'You, writing a letter at your kitchen table and dropping it in the mailbox, then opening the reply when it comes back.',
      does: ['Works out what you typed', 'Writes the request and wraps it up', 'Sends it over Wi-Fi to your router', 'Opens the reply and shows you the page'],
      words: [['IP address', 'A number that identifies a device on a network, like a street address.'], ['Browser', 'The app you use to visit websites: Chrome, Safari, Firefox, Edge.']],
    },
    standard: {
      what: 'The client. Your browser and operating system start every step of the page load: they parse the URL, look up the site’s address, open a secure connection, send the HTTP request, and render what comes back.',
      does: ['Parses the URL and checks its caches first', 'Asks DNS for the site’s IP address', 'Opens a TCP connection and a TLS session to the server', 'Sends GET / and renders the HTML, CSS and images'],
      real: 'On a home network your laptop gets its private address (192.168.x.x) from the router over DHCP when it joins the Wi-Fi.',
    },
    engineer: {
      specs: [['LAN IP', `${L.ip}/24 (RFC 1918, DHCP lease)`], ['MAC', L.mac], ['Default gateway', R.ip], ['DNS', '1.1.1.1 (DHCP option 6)'], ['Link', 'Wi-Fi 6 (802.11ax), 5 GHz']],
      deep: [
        'Every outbound frame is addressed at L2 to the gateway’s MAC (learned via ARP) while the IP destination stays the far-end host.',
        'The kernel picks an ephemeral source port (macOS: 49152–65535) per socket; that 4-tuple is what the router’s NAT table keys on.',
        'Chrome runs the network stack in a separate Network Service process; DNS may go through its own async resolver rather than getaddrinfo().',
      ],
      cli: { cmd: 'ipconfig getifaddr en0 && route -n get default | grep gateway', out: `${L.ip}\n    gateway: ${R.ip}` },
    },
  },

  router: {
    role: 'Your home network’s doorway',
    basic: {
      what: 'The little box with blinking lights in your home. Every device in your house talks to it over Wi-Fi or a cable, and it is the only thing that talks to the outside internet. It swaps your device’s private home address for your home’s one public address on the way out, and swaps it back on the way in.',
      analogy: 'The front desk of an apartment building: residents hand mail to the desk, the desk sends it out under the building’s street address, and when replies come back it knows which apartment they belong to.',
      does: ['Runs your Wi-Fi', 'Gives each device a home address', 'Sends traffic out to your internet provider', 'Remembers who asked for what, so replies reach the right device'],
      words: [['Router', 'A device that passes traffic between networks, here between your home and the internet.'], ['Public address', 'The one address the rest of the internet sees for your whole home.']],
    },
    standard: {
      what: 'Your home gateway: a Wi-Fi access point, a switch, a DHCP server and a NAT router in one box. It sits between your private home network and your ISP.',
      does: ['Hands out private IP addresses with DHCP', 'Answers ARP so devices can find the way out', 'Rewrites source addresses and ports with NAT', 'Tracks every connection so replies go back to the right device'],
      real: 'Most homes have one public IPv4 address shared by every phone, laptop and TV inside. NAT is why that works.',
    },
    engineer: {
      specs: [['LAN', `${R.ip}/24 · MAC ${R.mac}`], ['WAN', `${R.wan} · MAC ${R.wanMac}`], ['Uplink', 'GPON ONT → ISP BNG'], ['NAT', 'NAPT (port-restricted), conntrack timeout UDP 30 s / TCP est. 5 d'], ['Services', 'DHCP, DNS forwarder, 802.11ax AP']],
      deep: [
        'Source NAT (NAPT) rewrites src IP and src port, then fixes the IPv4 header checksum and the TCP/UDP checksum (the pseudo-header includes the IP addresses).',
        'Each forwarded packet has its TTL decremented, so the router appears as hop 1 in a traceroute.',
        'Reply traffic matches the conntrack entry on the 5-tuple and is translated back; unsolicited inbound packets with no entry are dropped, which is why NAT acts like a basic firewall.',
      ],
      cli: { cmd: 'conntrack -L | head -3   # on a Linux-based router', out: `tcp 6 431999 ESTABLISHED src=${L.ip} dst=${E.ip} sport=51514 dport=443 src=${E.ip} dst=${R.wan} sport=443 dport=61022 [ASSURED]` },
    },
  },

  isp: {
    role: 'Your internet provider',
    basic: {
      what: 'The company you pay every month for internet. A cable or fibre line runs from your home to their building, and their network of routers carries your traffic across the city to where it meets the rest of the internet.',
      analogy: 'The local post office and its trucks. Your letter leaves your building and they drive it across town to the big sorting centre.',
      does: ['Connects your home to the internet', 'Gives your home its public address', 'Carries your traffic across their network', 'Hands it to other networks at exchanges'],
      words: [['ISP', 'Internet service provider: the company that sells you internet access.'], ['Fibre', 'A glass cable that carries data as pulses of light.']],
    },
    standard: {
      what: 'Your ISP’s access and core network. Your fibre line terminates on their gear, they authenticate your connection, assign your public IP, and route packets toward their peering points and transit providers.',
      does: ['Terminates your line and authenticates your subscription', 'Assigns your router’s public IP', 'Routes packets across a regional core', 'Exchanges traffic with other networks at IXPs or via transit'],
      real: 'Each ISP has an Autonomous System Number (ASN) and announces the address blocks it owns to the rest of the internet with BGP.',
    },
    engineer: {
      specs: [['ASN', `${ADDR.isp.asn} (documentation range)`], ['Gateway', `${ADDR.isp.ip} · MAC ${ADDR.isp.mac}`], ['Access', 'GPON OLT → BNG (PPPoE/IPoE, subscriber policy, CGNAT if v4 is scarce)'], ['Core', 'MPLS/SR core, 100G backbone'], ['Routing', 'iBGP internally, eBGP at IXPs and transit']],
      deep: [
        'The BNG is the subscriber edge: per-customer queues, policing to your plan speed, and often your first L3 hop after the home router.',
        'In the core, packets usually ride MPLS or Segment Routing labels; routers there don’t decrement TTL visibly if the ISP hides hops (the “* * *” you see in traceroute).',
        'Path choice to 1.1.1.1 and the CDN is BGP policy: local-pref favours settlement-free peering at the IXP over paid transit.',
      ],
      cli: { cmd: 'traceroute -n -q 1 1.1.1.1', out: ' 1  192.168.1.1  1.9 ms\n 2  203.0.113.1  3.4 ms\n 3  *\n 4  198.51.100.9  4.1 ms\n 5  1.1.1.1  4.3 ms' },
    },
  },

  ixp: {
    role: 'Where networks meet',
    basic: {
      what: 'A building full of networking equipment where hundreds of internet companies plug into each other so they can swap traffic directly. Your provider and the website’s provider both connect here, so your request can hop straight across instead of taking a long detour.',
      analogy: 'A big shared sorting centre where all the different courier companies meet and hand parcels to each other, instead of each one driving across the country.',
      does: ['Lets many networks connect in one place', 'Keeps local traffic local, so it is faster', 'Saves providers money', 'Makes the internet more reliable, with many paths to choose from'],
      words: [['Internet exchange (IXP)', 'A meeting point where networks connect to each other directly.'], ['Peering', 'Two networks agreeing to swap traffic with each other directly.']],
    },
    standard: {
      what: 'An Internet Exchange Point: a shared switching fabric in a data centre where ISPs, CDNs, cloud providers and content networks connect and exchange traffic directly (peering) rather than paying a transit provider to carry it.',
      does: ['Provides a shared Layer 2 fabric (a big Ethernet switch)', 'Networks set up BGP sessions across it, often via a route server', 'Traffic between members crosses in one hop', 'Cuts latency and transit costs'],
      real: 'Toronto’s TorIX runs out of 151 Front Street West, one of Canada’s biggest carrier hotels, and is among the largest exchanges in North America.',
    },
    engineer: {
      specs: [['Fabric', 'L2 peering LAN, member ports 10/100/400G'], ['Peering LAN', '198.51.100.0/24 (doc range)'], ['Route server', 'BIRD/OpenBGPD, multilateral peering, RPKI ROV + IRR filtering'], ['Location', 'TorIX · 151 Front St W, Toronto'], ['Hygiene', 'MAC ACLs, no BUM flooding, MANRS']],
      deep: [
        'The IXP itself doesn’t route: it’s a switch. Your ISP’s router sends the frame straight to the destination member’s MAC on the shared LAN, so the IXP shows up as an L3 hop only via members’ interface IPs.',
        'Members peer bilaterally or through route servers; the route server reflects routes without inserting its own ASN into the AS_PATH.',
        'Route servers drop RPKI-invalid prefixes and anything not in IRR, which limits hijacks and leaks reaching members.',
      ],
      cli: { cmd: 'whois -h whois.radb.net AS13335 | head -4', out: 'aut-num:  AS13335\nas-name:  CLOUDFLARENET\ndescr:    Cloudflare, Inc.\n...' },
    },
  },

  resolver: {
    role: 'Directory assistance',
    basic: {
      what: 'A service that turns website names into the number addresses computers actually use. Your laptop asks it “where is kevthedev.site?” If it doesn’t already know, it goes and finds out by asking a chain of directories, then tells your laptop and remembers the answer for next time.',
      analogy: 'Calling directory assistance: you give a name, they look it up for you and read back the phone number.',
      does: ['Takes your “what’s the address?” question', 'Asks the directories on your behalf', 'Gives you the answer', 'Remembers it for a while so the next lookup is instant'],
      words: [['DNS', 'The Domain Name System: the internet’s phone book, turning names into numbers.'], ['1.1.1.1', 'A free public lookup service run by Cloudflare. Google’s is 8.8.8.8.']],
    },
    standard: {
      what: 'A recursive DNS resolver. It accepts queries from clients, answers from cache when it can, and otherwise performs the full lookup by walking the DNS tree from the root down to the authoritative server for the name.',
      does: ['Answers from cache, honouring each record’s TTL', 'Queries root, then TLD, then authoritative servers', 'Validates DNSSEC signatures when present', 'Returns the final answer to your device'],
      real: '1.1.1.1 is anycast: the same address is announced from hundreds of cities, so your query reaches whichever site is closest.',
    },
    engineer: {
      specs: [['Address', '1.1.1.1 / 2606:4700:4700::1111 (anycast)'], ['ASN', ADDR.resolver.asn], ['Transports', 'UDP/TCP 53, DoT 853, DoH 443, DoQ'], ['Features', 'QNAME minimisation, DNSSEC validation, aggressive NSEC caching'], ['Site', 'Nearest PoP by BGP (Toronto here)']],
      deep: [
        'Anycast means BGP chooses the PoP: every site announces the same /24, and your ISP’s best path decides which one you reach.',
        'With QNAME minimisation (RFC 9156) the root is only asked about “site.”, not the full name, which leaks less.',
        'The NS and glue for the root and popular TLDs are almost always warm in cache, so a real cold lookup is usually just one or two upstream queries.',
      ],
      cli: { cmd: `dig @1.1.1.1 ${SITE} A +noall +answer +stats`, out: `${SITE}.  300  IN  A  ${E.ip}\n;; Query time: 15 msec\n;; SERVER: 1.1.1.1#53(1.1.1.1) (UDP)` },
    },
  },

  root: {
    role: 'The top of the directory',
    basic: {
      what: 'The very top of the internet’s naming system. It doesn’t know where kevthedev.site is, but it knows who is in charge of every ending, like .com, .ca or .site, and points the lookup service to them.',
      analogy: 'The main reception desk of a huge library: they can’t find your book, but they tell you which floor handles that subject.',
      does: ['Knows who runs each ending (.com, .site, .ca …)', 'Points lookups to the right next directory', 'Is copied in over a thousand places worldwide'],
      words: [['Domain ending (TLD)', 'The last part of a website name, like .com, .org or .site.']],
    },
    standard: {
      what: 'One of the 13 DNS root server identities (a through m). It serves the root zone, which lists the nameservers for every top-level domain. It answers with a referral, never the final address.',
      does: ['Serves the root zone (“.”)', 'Refers resolvers to the TLD’s nameservers', 'Includes glue addresses so the next step can start right away'],
      real: '13 names, but over 1,900 physical instances run by 12 organisations, all reached by anycast.',
    },
    engineer: {
      specs: [['Name', 'a.root-servers.net'], ['Address', `${ADDR.root.ip} / 2001:503:ba3e::2:30`], ['Operator', 'Verisign'], ['Zone', 'Root zone, signed (DNSSEC KSK-2017, KSK-2024 rollover)'], ['Delivery', 'Anycast, many instances']],
      deep: [
        'The response is a referral: empty ANSWER, NS records for site. in AUTHORITY, A/AAAA glue in ADDITIONAL, AA bit clear.',
        'The root zone is small (about 1,500 TLDs) and changes rarely; many resolvers run a local copy of it (RFC 8806) and skip this hop entirely.',
        'Delegation NS records come with long TTLs (172800 s), so this hop is cached for days.',
      ],
      cli: { cmd: 'dig @a.root-servers.net site NS +norecurse +noall +authority', out: 'site.  172800  IN  NS  a.nic.site.\nsite.  172800  IN  NS  b.nic.site.\n...' },
    },
  },

  tld: {
    role: 'The .site directory',
    basic: {
      what: 'The directory for every name ending in .site. It doesn’t store the website’s address either, but it knows which directory belongs to kevthedev.site and points the lookup service there.',
      analogy: 'The right floor of the library. The librarian there tells you exactly which shelf your book is on.',
      does: ['Keeps the list of every .site name', 'Knows who runs each one', 'Points the lookup to the website’s own directory'],
      words: [['Registry', 'The organisation that runs a domain ending and keeps its master list.']],
    },
    standard: {
      what: 'The top-level domain nameservers for .site, run by its registry. They hold the delegation (NS records) for every registered .site domain and answer with a referral to that domain’s authoritative servers.',
      does: ['Serves the site. zone', 'Refers resolvers to each domain’s nameservers', 'Reflects changes registrars push when you change your DNS host'],
      real: 'When you buy a domain and set its nameservers at your registrar, this is the server those settings end up on.',
    },
    engineer: {
      specs: [['Zone', 'site.'], ['Nameservers', 'a.nic.site … (anycast)'], ['Address shown', `${ADDR.tld.ip} (doc range)`], ['Provisioning', 'Registrar → registry over EPP'], ['Delegation TTL', '86400–172800 s']],
      deep: [
        'Like the root, the TLD returns a non-authoritative referral: NS for kevthedev.site. plus glue if the nameservers sit inside the zone.',
        'DS records for DNSSEC also live here, linking the parent’s trust to the child zone’s keys.',
        'Changing nameservers at the registrar updates this zone over EPP, but resolvers keep the old NS until the TTL expires, which is why DNS moves “take time”.',
      ],
      cli: { cmd: `dig @a.nic.site ${SITE} NS +norecurse +noall +authority`, out: `${SITE}.  86400  IN  NS  ns1.example-dns.net.\n${SITE}.  86400  IN  NS  ns2.example-dns.net.` },
    },
  },

  auth: {
    role: 'The website’s own directory',
    basic: {
      what: 'The directory that the website’s owner controls. It holds the official answer: “kevthedev.site lives at this number.” Whatever it says is the final word, and the lookup service brings that answer back to your laptop.',
      analogy: 'The shelf that actually holds your book. No more pointing elsewhere: here is the answer.',
      does: ['Holds the official records for the website', 'Gives the final answer to the lookup', 'Lets the owner change where the site lives'],
      words: [['DNS record', 'One line in the directory, like “kevthedev.site → 198.51.100.24”.']],
    },
    standard: {
      what: 'The authoritative nameservers for kevthedev.site. They hold the zone file (A, AAAA, CNAME, MX, TXT and HTTPS records) and give authoritative answers with the AA flag set.',
      does: ['Serves the kevthedev.site zone', 'Answers with the A record pointing at the CDN edge', 'Sets a TTL saying how long others may cache it'],
      real: 'This is what you edit in your DNS provider’s dashboard. Point the record elsewhere and, once the TTL runs out, the world follows.',
    },
    engineer: {
      specs: [['Zone', `${SITE}.`], ['NS', 'ns1/ns2.example-dns.net (anycast)'], ['Address shown', `${ADDR.auth.ip} (doc range)`], ['Answer', `A ${E.ip}, TTL 300`], ['Also', 'AAAA, HTTPS (type 65: alpn h2,h3)']],
      deep: [
        'The answer has the AA bit set and the record in the ANSWER section; the resolver caches it for the TTL (300 s here).',
        'CDNs often return different A records per resolver location (GeoDNS) or a single anycast address, as here.',
        'An HTTPS/SVCB record lets the browser learn h3 support and ECH keys before connecting.',
      ],
      cli: { cmd: `dig @ns1.example-dns.net ${SITE} A +norecurse +noall +answer +comments | grep -E "flags|IN"`, out: `;; flags: qr aa; QUERY: 1, ANSWER: 1\n${SITE}.  300  IN  A  ${E.ip}` },
    },
  },

  edge: {
    role: 'The website’s server',
    basic: {
      what: 'A computer in a data centre near you that keeps a copy of the website. When your request arrives, it checks who is asking, unlocks the request, finds the page and sends it back. Big sites keep copies like this in many cities so the trip is short.',
      analogy: 'A local branch of a shop that keeps the popular items in stock, so you don’t have to wait for a delivery from the main warehouse.',
      does: ['Proves it really is kevthedev.site', 'Unlocks your request', 'Finds the page, usually already saved', 'Sends it back, locked again'],
      words: [['Server', 'A computer whose job is to answer requests from other computers.'], ['CDN', 'A content delivery network: copies of a site kept in many cities.']],
    },
    standard: {
      what: 'A CDN edge server in Toronto. It terminates TCP and TLS close to you, answers from its cache when it can, and only goes back to the site’s origin when it must. To you it looks like the website itself.',
      does: ['Completes the TCP handshake and TLS 1.3 handshake', 'Presents the certificate for kevthedev.site', 'Serves the page from cache (or fetches from origin)', 'Compresses and sends the response over HTTP/2'],
      real: 'This is why a site hosted far away can still load in a few milliseconds: you’re talking to a copy just across town.',
    },
    engineer: {
      specs: [['Address', `${E.ip}:443 (anycast)`], ['ASN', E.asn], ['PoP', 'YYZ · Toronto'], ['Stack', 'TCP (BBR) · TLS 1.3 · HTTP/2 + HTTP/3'], ['Cache', 'cf-cache-status: HIT, age 412']],
      deep: [
        'Anycast puts the same IP in every PoP; BGP lands you on the nearest one, and an L4 load balancer spreads connections across machines.',
        'TLS terminates here with the certificate for kevthedev.site; key exchange uses X25519MLKEM768 (hybrid post-quantum) when the client offers it.',
        'Cache key is roughly scheme + host + path (+ Vary). On a miss the edge reuses a warm connection to the origin, so you never pay that handshake.',
      ],
      cli: { cmd: `curl -sI https://${SITE}/ | grep -iE "server|cf-cache-status|age"`, out: 'server: cloudflare\ncf-cache-status: HIT\nage: 412' },
    },
  },
}
