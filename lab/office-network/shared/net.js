// The engine. A small but honest model of an office network: cables and switch ports, VLANs, DHCP leases,
// default gateways, a DNS forwarder, a stateful firewall with ordered rules, NAT and a WAN link.
// `trace()` walks one request the way the real thing would (link → address → name lookup → ARP → switch →
// route → policy → NAT → delivery → reply) and stops at the first thing that's broken, saying why.
// No DOM in here: the page and the node tests share it.
import { DEVICES, DEVICE, INTERNET, PUBLIC_DNS, VLANS, SERVICES, defaultPorts, defaultFirewall } from './scenario.js'

// ---------- IPv4 helpers ----------
export const ipToInt = (ip) => {
  const p = String(ip).trim().split('.')
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) return null
  return ((+p[0] << 24) >>> 0) + (+p[1] << 16) + (+p[2] << 8) + +p[3]
}
export const intToIp = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')
export const validIp = (ip) => ipToInt(ip) !== null
const maskInt = (prefix) => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0)
export const maskOf = (prefix) => intToIp(maskInt(prefix))
export const sameNet = (a, b, prefix) => {
  const x = ipToInt(a), y = ipToInt(b)
  if (x === null || y === null) return false
  const m = maskInt(prefix)
  return ((x & m) >>> 0) === ((y & m) >>> 0)
}
export const isPrivate = (ip) => {
  const n = ipToInt(ip)
  if (n === null) return false
  return sameNet(ip, '10.0.0.0', 8) || sameNet(ip, '172.16.0.0', 12) || sameNet(ip, '192.168.0.0', 16) || sameNet(ip, '169.254.0.0', 16)
}
const vlanOfIp = (ip) => Object.values(VLANS).find((v) => sameNet(ip, v.net, v.prefix))

// ---------- state ----------
export function initialState() {
  const hosts = {}
  for (const d of DEVICES) if (d.ip) hosts[d.id] = { up: true, ...structuredClone(d.ip) }
  const links = {}
  for (const d of DEVICES) if (d.link) links[d.id] = { ...structuredClone(d.link), up: true }
  return {
    hosts,
    links,
    ports: defaultPorts(),
    fw: defaultFirewall(),
    aps: Object.fromEntries(DEVICES.filter((d) => d.kind === 'ap').map((d) => [d.id, { up: true, ssids: structuredClone(d.ssids) }])),
    isp: { up: true },
    ontLink: true, // cable ONT ↔ firewall WAN
  }
}

const RTT = { lan: 0.4, gw: 0.6, wan: 6.8 }

export class Network {
  constructor() {
    this.listeners = new Set()
    this.log = []
    this.reset()
  }
  // ---------- observers ----------
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  emit(change) {
    this._leases = null
    if (change) this.log.push({ t: Date.now(), ...change })
    for (const fn of this.listeners) fn(change)
  }
  reset(setup) {
    this.s = initialState()
    this.log = []
    if (setup) setup(this.s)
    this.emit(null)
  }
  snapshot() { return structuredClone(this.s) }
  restore(s) { this.s = structuredClone(s); this.emit({ kind: 'restore', text: 'Restored a saved config' }) }

  // ---------- physical / layer 2 ----------
  portOf(id) { const l = this.s.links[id]; return l?.type === 'wired' ? l.port : null }
  whoIsOnPort(n) { return Object.entries(this.s.links).find(([, l]) => l.type === 'wired' && l.port === n && l.up)?.[0] ?? (n === 1 ? 'fw' : null) }
  freePorts() { return Object.values(this.s.ports).filter((p) => p.n !== 1 && !this.whoIsOnPort(p.n)).map((p) => p.n) }

  /** How a device joins the LAN: which VLAN it lands in and the chain of boxes to the switch. */
  attachment(id) {
    const link = this.s.links[id]
    if (!link) return { ok: false, code: 'no-link', chain: [id] }
    if (this.s.hosts[id] && !this.s.hosts[id].up) return { ok: false, code: 'host-off', chain: [id] }
    if (link.type === 'wired') {
      if (!link.up || !link.port) return { ok: false, code: 'unplugged', chain: [id] }
      const port = this.s.ports[link.port]
      if (!port.enabled) return { ok: false, code: 'port-disabled', port: port.n, chain: [id, 'sw'] }
      if (port.mode === 'trunk') return { ok: true, trunk: true, port: port.n, vlans: port.vlans, vlan: null, chain: [id, 'sw'] }
      return { ok: true, port: port.n, vlan: port.vlan, chain: [id, 'sw'] }
    }
    // Wi-Fi: client → AP (by SSID) → AP's uplink trunk → switch
    const ap = this.s.aps[link.ap]
    const apAtt = this.attachment(link.ap)
    if (!link.up) return { ok: false, code: 'wifi-off', chain: [id] }
    if (!ap?.up) return { ok: false, code: 'ap-down', ap: link.ap, chain: [id, link.ap] }
    const ss = ap.ssids.find((x) => x.ssid === link.ssid)
    if (!ss) return { ok: false, code: 'ssid-missing', ap: link.ap, ssid: link.ssid, chain: [id, link.ap] }
    if (!apAtt.ok) return { ok: false, code: 'ap-uplink', ap: link.ap, inner: apAtt.code, port: apAtt.port, chain: [id, link.ap] }
    if (!apAtt.trunk || !apAtt.vlans.includes(ss.vlan)) return { ok: false, code: 'vlan-not-trunked', ap: link.ap, vlan: ss.vlan, port: apAtt.port, chain: [id, link.ap, 'sw'] }
    return { ok: true, wifi: true, ap: link.ap, ssid: ss.ssid, port: apAtt.port, vlan: ss.vlan, chain: [id, link.ap, 'sw'] }
  }

  /** Can frames in this VLAN reach the firewall? (port 1 trunk up + carries the VLAN) */
  uplinkCarries(vlan) {
    const p = this.s.ports[1]
    return p.enabled && p.mode === 'trunk' && p.vlans.includes(vlan)
  }

  // ---------- addressing ----------
  /** Deterministic DHCP: clients ask in device order and take the next free address in their VLAN's pool. */
  leases() {
    if (this._leases) return this._leases
    const out = {}
    const used = {}
    const staticIps = new Set(Object.values(this.s.hosts).filter((h) => h.mode === 'static').map((h) => h.ip))
    for (const d of DEVICES) {
      const h = this.s.hosts[d.id]
      if (!h || h.mode !== 'dhcp') continue
      const att = this.attachment(d.id)
      if (!att.ok || att.vlan == null) { out[d.id] = { ok: false, code: att.code ?? 'no-link' }; continue }
      const vlan = att.vlan
      const scope = this.s.fw.dhcp[vlan]
      if (!this.uplinkCarries(vlan)) { out[d.id] = { ok: false, code: 'dhcp-no-reply', why: 'uplink', vlan }; continue }
      if (!scope?.on) { out[d.id] = { ok: false, code: 'dhcp-no-reply', why: 'off', vlan }; continue }
      const a = ipToInt(scope.start), b = ipToInt(scope.end)
      if (a === null || b === null || b < a || !sameNet(scope.start, VLANS[vlan].net, 24) || !sameNet(scope.end, VLANS[vlan].net, 24)) {
        out[d.id] = { ok: false, code: 'dhcp-no-reply', why: 'bad-scope', vlan }; continue
      }
      used[vlan] ??= 0
      let ip = null
      for (let n = a + used[vlan]; n <= b; n++) { used[vlan]++; if (!staticIps.has(intToIp(n))) { ip = intToIp(n); break } }
      if (!ip) { out[d.id] = { ok: false, code: 'dhcp-pool-full', vlan, size: b - a + 1 }; continue }
      out[d.id] = { ok: true, vlan, ip, prefix: VLANS[vlan].prefix, gw: VLANS[vlan].gw, dns: VLANS[vlan].gw, lease: scope.lease }
    }
    this._leases = out
    return out
  }

  /** The address a device is actually using right now. */
  config(id) {
    const h = this.s.hosts[id]
    if (!h) return null
    const att = this.attachment(id)
    if (h.mode === 'static') return { source: 'static', ip: h.ip, prefix: h.prefix, gw: h.gw, dns: h.dns, vlan: att.vlan ?? null, att }
    const l = this.leases()[id]
    if (l?.ok) return { source: 'dhcp', ip: l.ip, prefix: l.prefix, gw: l.gw, dns: l.dns, vlan: l.vlan, lease: l.lease, att }
    if (!att.ok) return { source: 'none', ip: null, prefix: null, gw: null, dns: null, vlan: null, att, code: att.code }
    // DHCP asked and nobody answered: the OS self-assigns a link-local address
    const mac = DEVICE[id].mac.split(':')
    return { source: 'apipa', ip: `169.254.${parseInt(mac[4], 16)}.${parseInt(mac[5], 16) || 1}`, prefix: 16, gw: null, dns: null, vlan: att.vlan, att, code: l?.code, lease: l }
  }

  /** Find who answers ARP for this IP inside a VLAN (or the firewall's own interface). */
  ownerInVlan(ip, vlan) {
    if (VLANS[vlan]?.gw === ip && this.uplinkCarries(vlan)) return 'fw'
    for (const d of DEVICES) {
      const h = this.s.hosts[d.id]
      if (!h) continue
      const c = this.config(d.id)
      if (c?.ip === ip && c.vlan === vlan && c.att?.ok) return d.id
    }
    return null
  }
  /** Who on the whole LAN has this IP configured (regardless of whether they are reachable)? */
  configuredOwner(ip) {
    for (const d of DEVICES) { const c = this.s.hosts[d.id] && this.config(d.id); if (c?.ip === ip) return d.id }
    return null
  }

  // ---------- policy ----------
  zoneOf(ip) {
    if (!isPrivate(ip)) return 'internet'
    return vlanOfIp(ip)?.zone ?? null
  }
  policy(fromZone, toZone, service) {
    for (const r of this.s.fw.rules) {
      if ((r.from === 'any' || r.from === fromZone) && (r.to === 'any' || r.to === toZone) && (r.service === 'any' || r.service === service)) return r
    }
    return { id: 'implicit', action: 'deny', note: 'Nothing matched' }
  }
  wanUp() { return this.s.fw.wan.up && this.s.ontLink && this.s.isp.up }

  // ---------- name resolution ----------
  resolveName(name) {
    name = name.toLowerCase().replace(/\.$/, '')
    const rec = this.s.fw.dns.records[name]
    if (rec) return { ip: rec, where: 'local' }
    if (name.endsWith('.cedar.lan') || !name.includes('.')) return { ip: null, where: 'local', nx: true }
    const pub = PUBLIC_DNS[name]
    return { ip: pub ?? null, where: 'public', nx: !pub }
  }

  // ---------- the trace ----------
  /**
   * Follow one request from a device to a target (an IP or a name) for a service.
   * Returns { ok, steps, target, ip, fail } where each step is { code, ok, at, hop:[from,to], data }.
   * The words for each step at each level come from explain.js, so the engine stays language-free.
   */
  trace(src, target, service = 'ping') {
    const steps = []
    const add = (code, ok, at, hop, data = {}) => { steps.push({ code, ok, at, hop, data }); return ok }
    const done = (ok, extra = {}) => ({ ok, steps, src, target, service, fail: ok ? null : steps[steps.length - 1], ...extra })
    const dev = DEVICE[src]
    const svc = SERVICES[service] ? service : 'ping'

    // 1 · physically connected?
    const att = this.attachment(src)
    if (!add(att.ok ? 'link-up' : `link-${att.code}`, att.ok, src, att.chain.length > 1 ? [att.chain[0], att.chain[1]] : null, { ...att, dev: src })) return done(false)

    // 2 · has an address?
    const cfg = this.config(src)
    if (cfg.source === 'dhcp') add('dhcp-ok', true, 'fw', [src, 'fw'], { ...cfg, chain: att.chain })
    else if (cfg.source === 'static') add('ip-static', true, src, null, { ...cfg })
    else if (cfg.source === 'apipa') { add(cfg.code === 'dhcp-pool-full' ? 'dhcp-pool-full' : 'dhcp-no-reply', false, src, [src, 'fw'], { ...cfg, lease: cfg.lease }); return done(false) }
    else { add('ip-none', false, src, null, cfg); return done(false) }

    if (cfg.source === 'static') {
      if (!validIp(cfg.ip)) { add('ip-invalid', false, src, null, { ...cfg }); return done(false) }
      const v = VLANS[cfg.vlan]
      if (v && !sameNet(cfg.ip, v.net, v.prefix)) { add('ip-wrong-subnet', false, src, null, { ...cfg, expect: v }); return done(false) }
    }

    // 3 · name → address
    let ip = target
    if (!validIp(target)) {
      const r = this.dnsLookup(src, cfg, target, steps)
      if (!r.ok) return done(false)
      ip = r.ip
    }

    // 4 · deliver
    const d = this.deliver(src, cfg, ip, svc, steps)
    return done(d.ok, { ip, dst: d.dst, rtt: d.rtt })
  }

  /** Name lookup as its own little journey to the DNS server and back. */
  dnsLookup(src, cfg, name, steps) {
    const add = (code, ok, at, hop, data = {}) => { steps.push({ code, ok, at, hop, data }); return ok }
    if (!cfg.dns) { add('dns-none', false, src, null, { name }); return { ok: false } }
    // reach the DNS server (UDP 53) using the same delivery rules, but quietly
    const quiet = []
    const reach = this.deliver(src, cfg, cfg.dns, 'dns', quiet)
    if (!reach.ok) {
      add('dns-unreachable', false, src, [src, reach.dst ?? 'fw'], { name, server: cfg.dns, inner: quiet[quiet.length - 1] })
      return { ok: false }
    }
    const isFw = reach.dst === 'fw'
    if (isFw) {
      if (!this.s.fw.dns.on) { add('dns-service-off', false, 'fw', [src, 'fw'], { name, server: cfg.dns }); return { ok: false } }
      const r = this.resolveName(name)
      if (r.where === 'local') {
        if (r.nx) { add('dns-nxdomain', false, 'fw', [src, 'fw'], { name, server: cfg.dns, where: 'local' }); return { ok: false } }
        add('dns-local', true, 'fw', [src, 'fw'], { name, ip: r.ip, server: cfg.dns })
        return { ok: true, ip: r.ip }
      }
      // forward upstream
      const up = this.s.fw.dns.upstream
      if (!this.wanUp()) { add('dns-upstream-down', false, 'fw', [src, 'fw'], { name, server: cfg.dns, upstream: up }); return { ok: false } }
      const upHost = INTERNET.find((h) => h.ip === up && h.services.includes('dns'))
      if (!upHost) { add('dns-upstream-bad', false, 'fw', ['fw', 'isp'], { name, server: cfg.dns, upstream: up }); return { ok: false } }
      if (r.nx) { add('dns-nxdomain', false, 'fw', ['fw', 'isp'], { name, server: cfg.dns, where: 'public', upstream: up }); return { ok: false } }
      add('dns-forward', true, 'fw', ['fw', 'isp'], { name, ip: r.ip, server: cfg.dns, upstream: up })
      return { ok: true, ip: r.ip }
    }
    // talking to a public resolver directly
    const pub = INTERNET.find((h) => h.ip === cfg.dns && h.services.includes('dns'))
    if (!pub) { add('dns-not-a-server', false, src, [src, reach.dst], { name, server: cfg.dns }); return { ok: false } }
    const r = this.resolveName(name)
    if (r.where === 'local' || r.nx) { add('dns-nxdomain', false, 'isp', [src, 'isp'], { name, server: cfg.dns, where: r.where, publicAsked: true }); return { ok: false } }
    add('dns-public', true, 'isp', [src, 'isp'], { name, ip: r.ip, server: cfg.dns })
    return { ok: true, ip: r.ip }
  }

  /** Get one packet from src to ip for a service, and the reply back. */
  deliver(src, cfg, ip, service, steps) {
    const add = (code, ok, at, hop, data = {}) => { steps.push({ code, ok, at, hop, data }); return ok }
    const att = cfg.att
    const vlan = cfg.vlan
    if (!validIp(ip)) { add('bad-target', false, src, null, { ip }); return { ok: false } }
    const local = sameNet(cfg.ip, ip, cfg.prefix)

    // same subnet → ARP for the host directly, switch delivers
    if (local) {
      const owner = this.ownerInVlan(ip, vlan)
      if (!owner) {
        const ghost = this.configuredOwner(ip)
        add('arp-no-reply', false, 'sw', [src, 'sw'], { ip, vlan, ghost, ghostCfg: ghost ? this.config(ghost) : null })
        return { ok: false }
      }
      if (owner === 'fw') return this.atFirewall(src, cfg, ip, service, steps, true)
      add('arp-ok', true, 'sw', [src, 'sw'], { ip, vlan, owner, mac: DEVICE[owner].mac })
      add('switch-local', true, 'sw', ['sw', owner], { vlan, owner, inPort: att.port, outPort: this.attachment(owner).port })
      return this.atHost(src, owner, ip, service, steps, RTT.lan)
    }

    // different subnet → needs a gateway
    if (!cfg.gw) { add('gw-none', false, src, null, { ip }); return { ok: false } }
    if (!sameNet(cfg.gw, cfg.ip, cfg.prefix)) { add('gw-off-subnet', false, src, null, { gw: cfg.gw, ip: cfg.ip, prefix: cfg.prefix }); return { ok: false } }
    const gwOwner = this.ownerInVlan(cfg.gw, vlan)
    if (gwOwner !== 'fw') {
      add('gw-no-reply', false, 'sw', [src, 'sw'], { gw: cfg.gw, vlan, owner: gwOwner, carried: this.uplinkCarries(vlan) })
      return { ok: false }
    }
    add('arp-gw', true, 'sw', [src, 'sw'], { gw: cfg.gw, vlan, mac: DEVICE.fw.mac })
    add('switch-up', true, 'sw', ['sw', 'fw'], { vlan, inPort: att.port, outPort: 1 })
    return this.atFirewall(src, cfg, ip, service, steps, false)
  }

  atFirewall(src, cfg, ip, service, steps, direct) {
    const add = (code, ok, at, hop, data = {}) => { steps.push({ code, ok, at, hop, data }); return ok }
    const fromZone = VLANS[cfg.vlan]?.zone ?? 'staff'
    // the firewall itself (DNS forwarder, gateway ping)
    const fwIps = Object.values(VLANS).map((v) => v.gw)
    if (fwIps.includes(ip)) {
      if (service === 'dns') return { ok: true, dst: 'fw', rtt: RTT.gw }
      add('deliver', true, 'fw', direct ? [src, 'fw'] : null, { dst: 'fw', ip, service, rtt: RTT.gw })
      return { ok: true, dst: 'fw', rtt: RTT.gw }
    }
    const toZone = this.zoneOf(ip)
    if (!toZone) { add('route-none', false, 'fw', null, { ip }); return { ok: false } }
    add('route', true, 'fw', null, { ip, fromZone, toZone, out: toZone === 'internet' ? 'WAN' : `VLAN ${vlanOfIp(ip).id}` })
    const rule = this.policy(fromZone, toZone, service)
    if (rule.action !== 'allow') { add('fw-deny', false, 'fw', null, { rule, fromZone, toZone, service, ip }); return { ok: false } }
    add('fw-allow', true, 'fw', null, { rule, fromZone, toZone, service })

    if (toZone === 'internet') {
      if (!this.s.fw.nat) { add('nat-off', false, 'fw', ['fw', 'ont'], { ip, src: cfg.ip }); return { ok: false } }
      add('nat', true, 'fw', null, { inside: cfg.ip, outside: this.s.fw.wan.ip, ip })
      if (!this.s.fw.wan.up || !this.s.ontLink) { add('wan-down', false, 'fw', ['fw', 'ont'], { why: !this.s.ontLink ? 'cable' : 'iface' }); return { ok: false } }
      if (!this.s.isp.up) { add('isp-down', false, 'ont', ['ont', 'isp'], {}); return { ok: false } }
      add('wan', true, 'ont', ['fw', 'ont'], { wan: this.s.fw.wan.ip })
      add('internet', true, 'isp', ['ont', 'isp'], { ip })
      const host = INTERNET.find((h) => h.ip === ip)
      if (!host) { add('host-timeout', false, 'isp', null, { ip }); return { ok: false } }
      if (service !== 'ping' && !host.services.includes(service)) { add('port-closed', false, 'isp', null, { host: host.id, ip, service }); return { ok: false } }
      add('deliver', true, 'isp', null, { dst: host.id, internet: true, ip, service, rtt: RTT.wan })
      return { ok: true, dst: host.id, rtt: RTT.wan }
    }

    // inside: out of the VLAN interface, back down the trunk, ARP for the host
    const dv = vlanOfIp(ip)
    if (!this.uplinkCarries(dv.id)) { add('trunk-missing', false, 'sw', ['fw', 'sw'], { vlan: dv.id }); return { ok: false } }
    const owner = this.ownerInVlan(ip, dv.id)
    if (!owner) {
      const ghost = this.configuredOwner(ip)
      add('arp-no-reply', false, 'sw', ['fw', 'sw'], { ip, vlan: dv.id, ghost, ghostCfg: ghost ? this.config(ghost) : null, routed: true })
      return { ok: false }
    }
    add('switch-down', true, 'sw', ['fw', 'sw'], { vlan: dv.id, owner, outPort: this.attachment(owner).port })
    add('switch-local', true, 'sw', ['sw', owner], { vlan: dv.id, owner, outPort: this.attachment(owner).port, routed: true })
    // the reply needs the destination's own gateway to be right
    const oc = this.config(owner)
    if (oc.gw !== dv.gw) { add('reply-lost', false, owner, null, { owner, gw: oc.gw, expect: dv.gw }); return { ok: false } }
    return this.atHost(src, owner, ip, service, steps, RTT.lan + RTT.gw)
  }

  atHost(src, owner, ip, service, steps, rtt) {
    const add = (code, ok, at, hop, data = {}) => { steps.push({ code, ok, at, hop, data }); return ok }
    const offers = DEVICE[owner].services ?? []
    if (service === 'dns') {
      add('dns-not-a-server', false, owner, null, { server: ip, owner })
      return { ok: false, dst: owner }
    }
    if (service !== 'ping' && !offers.includes(service)) { add('port-closed', false, owner, null, { host: owner, ip, service }); return { ok: false, dst: owner } }
    add('deliver', true, owner, null, { dst: owner, ip, service, rtt })
    return { ok: true, dst: owner, rtt }
  }

  // ---------- health, for colouring the 3D views ----------
  /** 'ok' | 'warn' | 'down' per device, plus a short reason code. */
  health() {
    const out = {}
    for (const d of DEVICES) {
      if (d.kind === 'cloud') { out[d.id] = this.s.isp.up ? { state: 'ok' } : { state: 'down', code: 'isp-down' }; continue }
      if (d.kind === 'modem') { out[d.id] = !this.s.ontLink ? { state: 'down', code: 'wan-down' } : this.s.isp.up ? { state: 'ok' } : { state: 'warn', code: 'isp-down' }; continue }
      if (d.kind === 'firewall') { out[d.id] = this.wanUp() ? { state: 'ok' } : { state: 'warn', code: 'wan-down' }; continue }
      if (d.kind === 'switch') { out[d.id] = this.s.ports[1].enabled ? { state: 'ok' } : { state: 'down', code: 'port-disabled' }; continue }
      if (d.kind === 'ap') { const a = this.attachment(d.id); out[d.id] = !this.s.aps[d.id].up ? { state: 'down', code: 'ap-down' } : a.ok ? { state: 'ok' } : { state: 'down', code: a.code }; continue }
      const c = this.config(d.id)
      if (!c.att.ok) { out[d.id] = { state: 'down', code: c.att.code }; continue }
      if (c.source === 'apipa') { out[d.id] = { state: 'down', code: c.code ?? 'dhcp-no-reply' }; continue }
      const t = this.trace(d.id, VLANS[c.vlan]?.gw ?? c.gw ?? '0.0.0.0', 'ping')
      out[d.id] = t.ok ? { state: 'ok' } : { state: 'warn', code: t.fail?.code }
    }
    return out
  }

  /** Every cable / radio link with its state and the VLANs riding it. For drawing. */
  wires() {
    const out = []
    const P = this.s.ports
    out.push({ id: 'isp-ont', a: 'isp', b: 'ont', kind: 'fibre', up: this.s.isp.up, vlans: [] })
    out.push({ id: 'ont-fw', a: 'ont', b: 'fw', kind: 'copper', up: this.s.ontLink && this.s.fw.wan.up, vlans: [] })
    out.push({ id: 'fw-sw', a: 'fw', b: 'sw', kind: 'trunk', port: 1, up: P[1].enabled, vlans: P[1].mode === 'trunk' ? P[1].vlans : [P[1].vlan] })
    for (const [id, l] of Object.entries(this.s.links)) {
      if (l.type === 'wired') {
        if (!l.up || !l.port) { out.push({ id: `${id}-sw`, a: id, b: 'sw', kind: 'copper', up: false, unplugged: true, vlans: [] }); continue }
        const p = P[l.port]
        out.push({ id: `${id}-sw`, a: id, b: 'sw', kind: p.mode === 'trunk' ? 'trunk' : 'copper', port: l.port, up: p.enabled && (this.s.hosts[id]?.up ?? true), vlans: p.mode === 'trunk' ? p.vlans : [p.vlan] })
      } else {
        const att = this.attachment(id)
        out.push({ id: `${id}-${l.ap}`, a: id, b: l.ap, kind: 'wifi', ssid: l.ssid, up: l.up && this.s.aps[l.ap]?.up, vlans: att.vlan ? [att.vlan] : [] })
      }
    }
    return out
  }

  /** Node-by-node route along the cables between two boxes (for animating a hop). */
  pathBetween(a, b) {
    if (a === b) return [a]
    const adj = {}
    for (const w of this.wires()) {
      if (w.unplugged) continue
      ;(adj[w.a] ??= []).push(w.b)
      ;(adj[w.b] ??= []).push(w.a)
    }
    const prev = { [a]: null }, q = [a]
    while (q.length) {
      const n = q.shift()
      if (n === b) break
      for (const m of adj[n] ?? []) if (!(m in prev)) { prev[m] = n; q.push(m) }
    }
    if (!(b in prev)) return [a, b]
    const out = []
    for (let n = b; n != null; n = prev[n]) out.unshift(n)
    return out
  }
  /** The whole journey of a trace as one list of nodes (consecutive duplicates removed). */
  journey(trace) {
    const out = []
    for (const s of trace.steps) {
      if (!s.hop) continue
      const seg = this.pathBetween(s.hop[0], s.hop[1])
      for (const n of seg) if (out[out.length - 1] !== n) out.push(n)
    }
    return out
  }

  // ---------- actions (every UI changes the network only through these) ----------
  plug(id, port) {
    const l = this.s.links[id]
    if (!l || l.type !== 'wired') return false
    const who = this.whoIsOnPort(port)
    if (who && who !== id) return false
    Object.assign(l, { port, up: true })
    this.emit({ kind: 'plug', id, port, text: `Plugged ${DEVICE[id].name} into switch port ${port}` })
    return true
  }
  unplug(id) {
    const l = this.s.links[id]
    if (!l || l.type !== 'wired') return false
    const was = l.port
    Object.assign(l, { up: false, port: null })
    this.emit({ kind: 'unplug', id, port: was, text: `Unplugged ${DEVICE[id].name} from port ${was}` })
    return true
  }
  setPort(n, patch) {
    const p = this.s.ports[n]
    Object.assign(p, patch)
    const bits = []
    if ('vlan' in patch) bits.push(`VLAN ${patch.vlan}`)
    if ('enabled' in patch) bits.push(patch.enabled ? 'enabled' : 'shut down')
    if ('vlans' in patch) bits.push(`trunk ${patch.vlans.join(',')}`)
    this.emit({ kind: 'port', port: n, text: `Switch port ${n}: ${bits.join(', ')}` })
  }
  setHost(id, patch) {
    Object.assign(this.s.hosts[id], patch)
    const bits = Object.entries(patch).map(([k, v]) => `${k} ${v}`)
    this.emit({ kind: 'host', id, text: `${DEVICE[id].name}: ${bits.join(', ')}` })
  }
  setWifi(id, patch) {
    Object.assign(this.s.links[id], patch)
    this.emit({ kind: 'wifi', id, text: `${DEVICE[id].name}: ${patch.ssid ? `joined ${patch.ssid}` : patch.up === false ? 'Wi-Fi off' : 'Wi-Fi on'}` })
  }
  setAp(id, patch) {
    Object.assign(this.s.aps[id], patch)
    this.emit({ kind: 'ap', id, text: `${DEVICE[id].name}: ${patch.up === false ? 'powered off' : 'updated'}` })
  }
  setDhcp(vlan, patch) {
    Object.assign(this.s.fw.dhcp[vlan], patch)
    this.emit({ kind: 'dhcp', vlan, text: `DHCP for VLAN ${vlan}: ${Object.entries(patch).map(([k, v]) => `${k} ${v}`).join(', ')}` })
  }
  setDns(patch) {
    Object.assign(this.s.fw.dns, patch)
    this.emit({ kind: 'dns', text: `DNS: ${Object.entries(patch).map(([k, v]) => `${k} ${typeof v === 'object' ? '…' : v}`).join(', ')}` })
  }
  setRecord(name, ip) {
    if (ip) this.s.fw.dns.records[name] = ip
    else delete this.s.fw.dns.records[name]
    this.emit({ kind: 'dns', text: ip ? `DNS record ${name} → ${ip}` : `Removed DNS record ${name}` })
  }
  setRule(id, patch) {
    const r = this.s.fw.rules.find((x) => x.id === id)
    Object.assign(r, patch)
    this.emit({ kind: 'rule', id, text: `Firewall rule ${id} (${r.from} → ${r.to}): ${r.action}` })
  }
  moveRule(id, dir) {
    const R = this.s.fw.rules, i = R.findIndex((x) => x.id === id), j = i + dir
    if (j < 0 || j >= R.length) return
    ;[R[i], R[j]] = [R[j], R[i]]
    this.emit({ kind: 'rule', id, text: `Firewall rule ${id} moved ${dir < 0 ? 'up' : 'down'}` })
  }
  setFw(patch) {
    if ('nat' in patch) this.s.fw.nat = patch.nat
    if ('wanUp' in patch) this.s.fw.wan.up = patch.wanUp
    this.emit({ kind: 'fw', text: `Firewall: ${Object.entries(patch).map(([k, v]) => `${k} ${v}`).join(', ')}` })
  }
  setOntLink(up) { this.s.ontLink = up; this.emit({ kind: 'wan', text: up ? 'WAN cable reconnected' : 'WAN cable unplugged' }) }
  setIsp(up) { this.s.isp.up = up; this.emit({ kind: 'isp', text: up ? 'ISP service restored' : 'ISP outage' }) }
  power(id, up) {
    if (this.s.hosts[id]) this.s.hosts[id].up = up
    else if (this.s.aps[id]) this.s.aps[id].up = up
    this.emit({ kind: 'power', id, text: `${DEVICE[id].name} ${up ? 'powered on' : 'powered off'}` })
  }
}
