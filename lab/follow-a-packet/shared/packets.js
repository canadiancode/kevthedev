// Byte-accurate packet builders for Follow a Packet.
// Every packet is real wire format: correct lengths, IPv4 header checksums and TCP/UDP checksums
// over the pseudo-header. Each builder returns { bytes: Uint8Array, fields: Field[] } where a Field
// is { layer, name, start, len, value, note? } so a UI can link a hex byte to the header field it belongs to.

// ---------- deterministic randomness (stable hex dumps between reloads) ----------
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const randBytes = (n, seed) => { const r = rng(seed); return Array.from({ length: n }, () => (r() * 256) | 0) }

// ---------- small byte writer that records fields ----------
class W {
  constructor(layer) { this.b = []; this.f = []; this.layer = layer }
  get pos() { return this.b.length }
  field(name, start, value, note) { this.f.push({ layer: this.layer, name, start, len: this.pos - start, value: String(value), note }) }
  u8(v, name, value = v, note) { const s = this.pos; this.b.push(v & 255); if (name) this.field(name, s, value, note); return this }
  u16(v, name, value = v, note) { const s = this.pos; this.b.push((v >> 8) & 255, v & 255); if (name) this.field(name, s, value, note); return this }
  u24(v, name, value = v, note) { const s = this.pos; this.b.push((v >> 16) & 255, (v >> 8) & 255, v & 255); if (name) this.field(name, s, value, note); return this }
  u32(v, name, value = v >>> 0, note) { const s = this.pos; this.b.push((v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255); if (name) this.field(name, s, value, note); return this }
  raw(arr, name, value, note) { const s = this.pos; for (const x of arr) this.b.push(x & 255); if (name) this.field(name, s, value ?? `${arr.length} bytes`, note); return this }
  ascii(str, name, value = str, note) { return this.raw([...str].map((c) => c.charCodeAt(0)), name, value, note) }
  set16(at, v) { this.b[at] = (v >> 8) & 255; this.b[at + 1] = v & 255 }
  set24(at, v) { this.b[at] = (v >> 16) & 255; this.b[at + 1] = (v >> 8) & 255; this.b[at + 2] = v & 255 }
}

// Concatenate an outer header with an inner payload; inner field offsets shift by the header length.
function wrap(header, inner) {
  const off = header.b.length
  return {
    bytes: Uint8Array.from([...header.b, ...inner.bytes]),
    fields: [...header.f, ...inner.fields.map((f) => ({ ...f, start: f.start + off }))],
  }
}
const leaf = (w) => ({ bytes: Uint8Array.from(w.b), fields: w.f })

// ---------- address helpers ----------
export const ip = (s) => s.split('.').map(Number)
export const mac = (s) => s.split(':').map((h) => parseInt(h, 16))
export const hex = (n, w = 2) => n.toString(16).padStart(w, '0')
const hex16 = (n) => '0x' + hex(n, 4)

function onesSum(bytes, sum = 0) {
  for (let i = 0; i < bytes.length; i += 2) sum += (bytes[i] << 8) + (bytes[i + 1] ?? 0)
  while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16)
  return sum
}
const checksum = (bytes, start = 0) => ~onesSum(bytes, start) & 0xffff

// ---------- Layer 7: DNS ----------
function dnsName(w, name, label) {
  const s = w.pos
  for (const part of name.split('.').filter(Boolean)) { w.u8(part.length); w.ascii(part) }
  w.u8(0)
  w.field(label, s, name + '.', 'Length-prefixed labels, terminated by a zero byte')
}

export function dnsQuery({ id = 0x3c7a, name, type = 1, rd = true, edns = true, cookie = true }) {
  const w = new W('DNS')
  w.u16(id, 'Transaction ID', hex16(id), 'Random 16-bit ID; the reply must echo it. Part of the defence against cache poisoning, together with the random source port.')
  const flags = rd ? 0x0100 : 0x0000
  w.u16(flags, 'Flags', `${hex16(flags)} (standard query${rd ? ', RD=1' : ', RD=0'})`, rd ? 'QR=0 query, Opcode=0, RD=1 asks the resolver to recurse for us.' : 'RD=0: an iterative query, as resolvers send to authoritative servers.')
  w.u16(1, 'Questions', 1)
  w.u16(0, 'Answer RRs', 0)
  w.u16(0, 'Authority RRs', 0)
  w.u16(edns ? 1 : 0, 'Additional RRs', edns ? 1 : 0, edns ? 'One OPT pseudo-record (EDNS0).' : undefined)
  dnsName(w, name, 'QNAME')
  w.u16(type, 'QTYPE', type === 1 ? 'A (1)' : type === 28 ? 'AAAA (28)' : type === 65 ? 'HTTPS (65)' : type)
  w.u16(1, 'QCLASS', 'IN (1)')
  if (edns) {
    const s = w.pos
    w.u8(0)
    w.u16(41)
    w.u16(1232, null)
    w.u32(0)
    const opt = cookie ? [0x00, 0x0a, 0x00, 0x08, ...randBytes(8, id)] : []
    w.u16(opt.length)
    w.raw(opt)
    w.field('EDNS0 OPT', s, `UDP payload 1232${cookie ? ', COOKIE' : ''}`, '1232 bytes is the DNS Flag Day 2020 default: small enough to avoid IP fragmentation on almost any path.')
  }
  return leaf(w)
}

export function dnsResponse({ id = 0x3c7a, name, addr, ttl = 300, ra = true, aa = false }) {
  const w = new W('DNS')
  w.u16(id, 'Transaction ID', hex16(id), 'Matches the query: this is how the stub resolver pairs the reply.')
  const flags = 0x8000 | (aa ? 0x0400 : 0) | 0x0100 | (ra ? 0x0080 : 0)
  w.u16(flags, 'Flags', `${hex16(flags)} (response, ${aa ? 'AA, ' : ''}RD, ${ra ? 'RA, ' : ''}NOERROR)`, 'QR=1 response, RA=1 recursion available, RCODE=0 NOERROR.')
  w.u16(1, 'Questions', 1)
  w.u16(1, 'Answer RRs', 1)
  w.u16(0, 'Authority RRs', 0)
  w.u16(1, 'Additional RRs', 1)
  dnsName(w, name, 'QNAME')
  w.u16(1, 'QTYPE', 'A (1)')
  w.u16(1, 'QCLASS', 'IN (1)')
  w.u16(0xc00c, 'Answer NAME', '0xc00c (pointer → offset 12)', 'Name compression: the top two bits 11 mark a pointer back to the QNAME at byte 12 of the DNS message.')
  w.u16(1, 'Answer TYPE', 'A (1)')
  w.u16(1, 'Answer CLASS', 'IN (1)')
  w.u32(ttl, 'TTL', `${ttl} s`, 'How long every cache on the way may keep this answer.')
  w.u16(4, 'RDLENGTH', 4)
  w.raw(ip(addr), 'Address', addr)
  const s = w.pos
  w.u8(0); w.u16(41); w.u16(1232); w.u32(0); w.u16(0)
  w.field('EDNS0 OPT', s, 'UDP payload 1232')
  return leaf(w)
}

// ---------- Layer 7: TLS 1.3 ClientHello ----------
export function tlsClientHello({ sni, seed = 7 }) {
  const w = new W('TLS')
  w.u8(0x16, 'Record type', 'Handshake (22)')
  w.u16(0x0301, 'Record version', '0x0301 (TLS 1.0)', 'Frozen at 1.0 for middlebox compatibility. The real version is negotiated in the supported_versions extension.')
  const recLen = w.pos; w.u16(0, 'Record length')
  const hsStart = w.pos
  w.u8(0x01, 'Handshake type', 'ClientHello (1)')
  const hsLen = w.pos; w.u24(0, 'Handshake length')
  w.u16(0x0303, 'Legacy version', '0x0303 (TLS 1.2)', 'Also frozen; TLS 1.3 lives in an extension.')
  w.raw(randBytes(32, seed), 'Random', '32 random bytes', 'Client nonce. Mixed into the key schedule so every session’s keys are unique.')
  w.u8(32, 'Session ID length', 32)
  w.raw(randBytes(32, seed + 1), 'Legacy session ID', '32 bytes', '“Middlebox compatibility mode”: a fake session ID makes the 1.3 handshake look like a 1.2 resumption.')
  const suites = [0x1301, 0x1302, 0x1303]
  w.u16(suites.length * 2, 'Cipher suites length', suites.length * 2)
  const cs = w.pos; for (const c of suites) w.u16(c)
  w.field('Cipher suites', cs, 'AES_128_GCM_SHA256, AES_256_GCM_SHA384, CHACHA20_POLY1305_SHA256', 'TLS 1.3 has only AEAD suites. Key exchange and signatures are negotiated separately.')
  w.u8(1, 'Compression methods length', 1); w.u8(0, 'Compression', 'null (0)', 'Compression was removed after the CRIME attack.')
  const extLen = w.pos; w.u16(0, 'Extensions length')
  const extStart = w.pos

  const ext = (type, name, value, note, body) => {
    const s = w.pos
    w.u16(type); const l = w.pos; w.u16(0)
    body(); w.set16(l, w.pos - l - 2)
    w.field(`ext: ${name}`, s, value, note)
  }
  ext(0x0000, 'server_name', sni, 'SNI tells a shared IP which site we want, so it can pick the right certificate. Sent in clear text unless ECH is used.', () => {
    w.u16(sni.length + 3); w.u8(0); w.u16(sni.length); w.ascii(sni)
  })
  ext(0x000a, 'supported_groups', 'X25519MLKEM768, x25519, secp256r1', 'X25519MLKEM768 is the hybrid post-quantum group now on by default in Chrome, Firefox and Safari.', () => {
    w.u16(6); w.u16(0x11ec); w.u16(0x001d); w.u16(0x0017)
  })
  ext(0x000d, 'signature_algorithms', 'ecdsa_secp256r1_sha256, rsa_pss_rsae_sha256, ed25519', 'Which signatures we can verify in the CertificateVerify message.', () => {
    w.u16(6); w.u16(0x0403); w.u16(0x0804); w.u16(0x0807)
  })
  ext(0x0010, 'ALPN', 'h2, http/1.1', 'Application-Layer Protocol Negotiation: picks HTTP/2 inside the TLS handshake, so no extra round trip.', () => {
    w.u16(12); w.u8(2); w.ascii('h2'); w.u8(8); w.ascii('http/1.1')
  })
  ext(0x002b, 'supported_versions', 'TLS 1.3, TLS 1.2', 'The real version negotiation.', () => { w.u8(4); w.u16(0x0304); w.u16(0x0303) })
  ext(0x002d, 'psk_key_exchange_modes', 'psk_dhe_ke', 'Allows resumption with a fresh (EC)DHE, so resumed sessions keep forward secrecy.', () => { w.u8(1); w.u8(1) })
  ext(0x0033, 'key_share', 'x25519 public key (32 bytes)', 'The client guesses the group and sends its public key now. That guess is what makes TLS 1.3 a 1-RTT handshake.', () => {
    w.u16(36); w.u16(0x001d); w.u16(32); w.raw(randBytes(32, seed + 2))
  })
  w.set16(extLen, w.pos - extStart)
  w.set24(hsLen, w.pos - hsLen - 3)
  w.set16(recLen, w.pos - hsStart)
  // refresh recorded length values
  for (const f of w.f) {
    if (f.name === 'Record length') f.value = String(w.pos - hsStart)
    if (f.name === 'Handshake length') f.value = String(w.pos - hsLen - 3)
    if (f.name === 'Extensions length') f.value = String(w.pos - extStart)
  }
  return leaf(w)
}

// TLS 1.3 application-data record as it appears on the wire (encrypted).
export function tlsAppData({ len, seed = 21, inner = 'HTTP/2 frames' }) {
  const w = new W('TLS')
  w.u8(0x17, 'Record type', 'Application Data (23)', 'Every encrypted 1.3 record claims to be application data. The real type is hidden inside the ciphertext.')
  w.u16(0x0303, 'Record version', '0x0303')
  w.u16(len + 17, 'Record length', len + 17, `${len} bytes of ${inner} + 1 inner content-type byte + 16-byte AEAD tag.`)
  w.raw(randBytes(len + 1, seed), 'Encrypted payload', `${len + 1} bytes (AES-128-GCM)`, `Ciphertext of the ${inner}. Without the session keys nobody on the path can read or change it.`)
  w.raw(randBytes(16, seed + 9), 'AEAD tag', '16 bytes', 'Authentication tag. Flip one bit anywhere and decryption fails.')
  return leaf(w)
}

// ---------- Layer 7: HTTP/2 HEADERS frame with real HPACK encoding ----------
function hpackLiteral(w, idx, value) {
  // Literal with incremental indexing, indexed name (6-bit prefix 01xxxxxx); value not Huffman-coded.
  w.u8(0x40 | idx)
  w.u8(value.length)
  w.ascii(value)
}
export function h2Request({ authority, path = '/', ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }) {
  const w = new W('HTTP/2')
  const lenAt = w.pos; w.u24(0, 'Frame length')
  w.u8(0x01, 'Frame type', 'HEADERS (1)')
  w.u8(0x05, 'Flags', '0x05 (END_STREAM | END_HEADERS)', 'A GET has no body, so the stream is half-closed as soon as headers are sent.')
  w.u32(1, 'Stream ID', 1, 'Client-initiated streams are odd. Stream 1 is the first request on this connection.')
  const p = w.pos
  let s = w.pos; w.u8(0x82); w.field(':method', s, 'GET', 'Indexed field 2 in the HPACK static table: one byte for the whole header.')
  s = w.pos; w.u8(0x87); w.field(':scheme', s, 'https', 'Static table index 7.')
  s = w.pos; if (path === '/') w.u8(0x84); else hpackLiteral(w, 4, path); w.field(':path', s, path, path === '/' ? 'Static table index 4.' : undefined)
  s = w.pos; hpackLiteral(w, 1, authority); w.field(':authority', s, authority, 'Literal with incremental indexing: added to the dynamic table so the next request sends it in one byte.')
  s = w.pos; hpackLiteral(w, 58, ua); w.field('user-agent', s, ua)
  s = w.pos; hpackLiteral(w, 19, 'text/html'); w.field('accept', s, 'text/html')
  s = w.pos; hpackLiteral(w, 16, 'gzip, deflate, br, zstd'); w.field('accept-encoding', s, 'gzip, deflate, br, zstd')
  w.set24(lenAt, w.pos - p)
  w.f[0].value = String(w.pos - p)
  return leaf(w)
}

export function h2Response({ bytes = 18342 }) {
  const w = new W('HTTP/2')
  const lenAt = w.pos; w.u24(0, 'Frame length')
  w.u8(0x01, 'Frame type', 'HEADERS (1)')
  w.u8(0x04, 'Flags', '0x04 (END_HEADERS)', 'Not END_STREAM: DATA frames with the body follow.')
  w.u32(1, 'Stream ID', 1, 'Same stream as the request.')
  const p = w.pos
  let s = w.pos; w.u8(0x88); w.field(':status', s, '200', 'Static table index 8 is “:status 200”: the most common response line costs one byte.')
  s = w.pos; hpackLiteral(w, 31, 'text/html; charset=utf-8'); w.field('content-type', s, 'text/html; charset=utf-8')
  s = w.pos; hpackLiteral(w, 26, 'br'); w.field('content-encoding', s, 'br', 'Brotli. Typically 15–25% smaller than gzip on HTML.')
  s = w.pos; hpackLiteral(w, 24, 'public, max-age=0, must-revalidate'); w.field('cache-control', s, 'public, max-age=0, must-revalidate')
  s = w.pos; hpackLiteral(w, 0x36, 'cloudflare'); w.field('server', s, 'cloudflare')
  w.set24(lenAt, w.pos - p)
  w.f[0].value = String(w.pos - p)
  return { ...leaf(w), bodyBytes: bytes }
}

// ---------- Layer 4 ----------
export function udp({ sport, dport, src, dst, payload }) {
  const w = new W('UDP')
  w.u16(sport, 'Source port', sport, sport > 49151 ? 'Ephemeral port picked at random by the OS (IANA range 49152–65535).' : undefined)
  w.u16(dport, 'Destination port', dport === 53 ? '53 (domain)' : dport)
  const len = 8 + payload.bytes.length
  w.u16(len, 'Length', len)
  w.u16(0, 'Checksum')
  const pseudo = [...ip(src), ...ip(dst), 0, 17, len >> 8, len & 255]
  const c = checksum([...pseudo, ...w.b, ...payload.bytes]) || 0xffff
  w.set16(6, c); w.f[3].value = hex16(c) + ' ✓'
  w.f[3].note = 'Covers a pseudo-header (src IP, dst IP, protocol, length) plus header and payload.'
  return wrap(w, payload)
}

const TCPF = { FIN: 1, SYN: 2, RST: 4, PSH: 8, ACK: 16 }
export function tcp({ sport, dport, src, dst, seq, ack = 0, flags, win = 65535, options = [], payload = { bytes: new Uint8Array(), fields: [] } }) {
  const w = new W('TCP')
  w.u16(sport, 'Source port', sport)
  w.u16(dport, 'Destination port', dport === 443 ? '443 (https)' : dport)
  w.u32(seq, 'Sequence number', seq >>> 0, flags.includes('SYN') && !flags.includes('ACK') ? 'Initial sequence number (ISN): random, so an off-path attacker can’t guess it.' : undefined)
  w.u32(ack, 'Acknowledgment number', ack >>> 0, flags.includes('ACK') ? 'The next byte we expect from the other side.' : 'Zero: nothing to acknowledge yet.')
  let optBytes = []
  const optFields = []
  for (const o of options) {
    const s = optBytes.length
    if (o === 'MSS') optBytes.push(2, 4, 0x05, 0xb4)
    if (o === 'NOP') optBytes.push(1)
    if (o === 'WS') optBytes.push(3, 3, 6)
    if (o === 'SACK_PERM') optBytes.push(4, 2)
    if (o === 'TS') optBytes.push(8, 10, ...randBytes(4, seq), 0, 0, 0, 0)
    const names = { MSS: ['MSS', '1460', '1500-byte Ethernet MTU − 20 IP − 20 TCP.'], NOP: ['NOP', 'padding', 'Aligns the next option to 4 bytes.'], WS: ['Window scale', '6 (×64)', 'Lets the receive window grow past 64 KB, up to 4 MB here.'], SACK_PERM: ['SACK permitted', 'yes', 'Selective ACK: lost segments can be resent alone.'], TS: ['Timestamps', 'TSval/TSecr', 'For RTT measurement and protection against wrapped sequence numbers (PAWS).'] }[o]
    optFields.push({ s, len: optBytes.length - s, n: names })
  }
  while (optBytes.length % 4) optBytes.push(0)
  const hlen = 20 + optBytes.length
  const flagBits = flags.reduce((a, f) => a | TCPF[f], 0)
  w.u16(((hlen / 4) << 12) | flagBits, 'Offset + flags', `${hlen} B header · ${flags.join(', ')}`, `Data offset ${hlen / 4} words. Flags: ${flags.join(' + ')}.`)
  w.u16(win, 'Window', win, 'Receive window (scaled by the factor agreed in the SYN).')
  w.u16(0, 'Checksum')
  w.u16(0, 'Urgent pointer', 0)
  const os = w.pos
  w.raw(optBytes)
  for (const o of optFields) w.f.push({ layer: 'TCP', name: `opt: ${o.n[0]}`, start: os + o.s, len: o.len, value: o.n[1], note: o.n[2] })
  const total = hlen + payload.bytes.length
  const pseudo = [...ip(src), ...ip(dst), 0, 6, total >> 8, total & 255]
  const c = checksum([...pseudo, ...w.b, ...payload.bytes])
  w.set16(16, c)
  const cf = w.f.find((f) => f.name === 'Checksum'); cf.value = hex16(c) + ' ✓'; cf.note = 'One’s-complement sum over pseudo-header + segment. NICs usually compute it in hardware (checksum offload).'
  return wrap(w, payload)
}

// ---------- Layer 3 ----------
export function ipv4({ src, dst, proto, ttl = 64, id = 0x5a1d, payload, dscp = 0 }) {
  const w = new W('IPv4')
  w.u8(0x45, 'Version + IHL', '4, 20 bytes')
  w.u8(dscp << 2, 'DSCP / ECN', dscp ? `DSCP ${dscp}` : '0 (best effort)')
  const total = 20 + payload.bytes.length
  w.u16(total, 'Total length', total)
  w.u16(id, 'Identification', hex16(id))
  w.u16(0x4000, 'Flags + fragment', 'DF (Don’t Fragment)', 'DF=1: routers must drop rather than fragment, and send ICMP “frag needed”. That is how Path MTU Discovery works.')
  w.u8(ttl, 'TTL', ttl, 'Every router subtracts 1. At 0 the packet is dropped and an ICMP Time Exceeded goes back. traceroute is built on this.')
  w.u8(proto, 'Protocol', proto === 17 ? 'UDP (17)' : proto === 6 ? 'TCP (6)' : proto)
  w.u16(0, 'Header checksum')
  w.raw(ip(src), 'Source address', src)
  w.raw(ip(dst), 'Destination address', dst)
  const c = checksum(w.b)
  w.set16(10, c)
  const cf = w.f.find((f) => f.name === 'Header checksum'); cf.value = hex16(c) + ' ✓'; cf.note = 'Covers the IP header only. Recomputed by every router because the TTL changes at every hop.'
  return wrap(w, payload)
}

// ---------- Layer 2 ----------
export function ethernet({ src, dst, type = 0x0800, payload }) {
  const w = new W('Ethernet')
  w.raw(mac(dst), 'Destination MAC', dst + (dst === 'ff:ff:ff:ff:ff:ff' ? ' (broadcast)' : ''), 'The NEXT HOP’s hardware address, not the final server’s. MACs change at every router; IPs don’t.')
  w.raw(mac(src), 'Source MAC', src)
  w.u16(type, 'EtherType', type === 0x0800 ? '0x0800 (IPv4)' : type === 0x0806 ? '0x0806 (ARP)' : hex16(type))
  return wrap(w, payload)
}

export function arp({ op, sha, spa, tha, tpa }) {
  const w = new W('ARP')
  w.u16(1, 'Hardware type', 'Ethernet (1)')
  w.u16(0x0800, 'Protocol type', 'IPv4 (0x0800)')
  w.u8(6, 'HW size', 6); w.u8(4, 'Proto size', 4)
  w.u16(op, 'Opcode', op === 1 ? 'request (1)' : 'reply (2)')
  w.raw(mac(sha), 'Sender MAC', sha)
  w.raw(ip(spa), 'Sender IP', spa)
  w.raw(mac(tha), 'Target MAC', tha, op === 1 ? 'Unknown: that is the question.' : undefined)
  w.raw(ip(tpa), 'Target IP', tpa)
  return leaf(w)
}

// ---------- presentation helpers ----------
export const LAYER_ORDER = ['Ethernet', 'ARP', 'IPv4', 'UDP', 'TCP', 'TLS', 'DNS', 'HTTP/2']
export const OSI = { Ethernet: 2, ARP: 2, IPv4: 3, UDP: 4, TCP: 4, TLS: 6, DNS: 7, 'HTTP/2': 7 }

/** Group fields by layer, in wire order: [{ layer, start, len, fields }] */
export function layers(pkt) {
  const out = []
  for (const f of pkt.fields) {
    let g = out.find((x) => x.layer === f.layer)
    if (!g) { g = { layer: f.layer, start: f.start, end: f.start, fields: [] }; out.push(g) }
    g.fields.push(f)
    g.start = Math.min(g.start, f.start)
    g.end = Math.max(g.end, f.start + f.len)
  }
  return out.map((g) => ({ ...g, len: g.end - g.start }))
}

/** Field at a byte offset (innermost wins). */
export function fieldAt(pkt, i) {
  let best = null
  for (const f of pkt.fields) if (i >= f.start && i < f.start + f.len && (!best || f.len <= best.len)) best = f
  return best
}

/** Hex rows: [{ offset: '0000', bytes: [{ i, h, c }] }] */
export function hexRows(pkt, width = 16) {
  const rows = []
  for (let o = 0; o < pkt.bytes.length; o += width) {
    const bytes = []
    for (let i = o; i < Math.min(o + width, pkt.bytes.length); i++) {
      const b = pkt.bytes[i]
      bytes.push({ i, h: hex(b), c: b >= 32 && b < 127 ? String.fromCharCode(b) : '·' })
    }
    rows.push({ offset: hex(o, 4), bytes })
  }
  return rows
}
