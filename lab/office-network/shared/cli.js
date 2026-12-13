// A small, believable terminal. Run from a desk it speaks Windows (ipconfig, ping, tracert, nslookup);
// from the switch it speaks IOS-style (show vlan brief, interface Gi1/0/5, switchport access vlan 30);
// from the firewall a tidy appliance CLI (show dhcp, set dns upstream 1.1.1.1). Everything goes through
// the same engine actions the GUI uses, so the 3D views update as you type.
import { DEVICE, VLANS, SERVICES, INTERNET } from './scenario.js'
import { validIp, maskOf } from './net.js'
import { explainStep } from './explain.js'

const pad = (s, n) => String(s).padEnd(n)
const line = (text, t = 'out') => ({ t, text })

export class Shell {
  constructor(net, host = 'pc-1') {
    this.net = net
    this.host = host
    this.mode = 'exec' // switch: exec | config | if
    this.iface = null
    this.history = []
  }
  get kind() { return DEVICE[this.host].kind }
  prompt() {
    const d = DEVICE[this.host]
    if (d.kind === 'switch') return this.mode === 'if' ? `${d.host}(config-if)#` : this.mode === 'config' ? `${d.host}(config)#` : `${d.host}#`
    if (d.kind === 'firewall') return `admin@${d.host}>`
    if (d.kind === 'server' || d.kind === 'printer') return `admin@${d.host}:~$`
    if (d.kind === 'laptop') return `ruth@${d.host} ~ %`
    return `C:\\Users\\${(d.user ?? 'user').split(' ')[0].toLowerCase()}>`
  }
  hosts() { return Object.keys(this.net.s.hosts).concat(['sw', 'fw']) }
  use(host) { this.host = host; this.mode = 'exec'; this.iface = null }

  run(input) {
    const raw = input.trim()
    if (!raw) return []
    this.history.push(raw)
    const [cmd, ...args] = raw.split(/\s+/)
    const c = cmd.toLowerCase()
    if (c === 'clear' || c === 'cls') return [{ t: 'clear' }]
    if (c === 'connect' || c === 'ssh' || c === 'use') {
      const id = (args[0] ?? '').toLowerCase()
      const hit = Object.values(DEVICE).find((d) => d.id === id || d.host?.toLowerCase() === id)
      if (!hit || !(this.net.s.hosts[hit.id] || hit.id === 'sw' || hit.id === 'fw')) return [line(`No such device: ${args[0] ?? ''}. Try: ${this.hosts().join(', ')}`, 'err')]
      this.use(hit.id)
      return [line(`Connected to ${hit.name} (${hit.host}).`, 'dim')]
    }
    if (c === 'help' || c === '?') return this.help()
    if (this.kind === 'switch') return this.switchCmd(raw, c, args)
    if (this.kind === 'firewall') return this.fwCmd(raw, c, args)
    return this.hostCmd(c, args)
  }

  help() {
    const common = [line('connect <device>     jump to another device (e.g. connect sw, connect fw, connect pc-3)', 'dim'), line('clear                clear the screen', 'dim')]
    if (this.kind === 'switch') return [line('Switch commands', 'ok'), line('show vlan brief · show interfaces status · show running-config interface Gi1/0/<n>'), line('configure terminal → interface Gi1/0/<n> → switchport access vlan <id> | shutdown | no shutdown | switchport trunk allowed vlan <list> | end'), ...common]
    if (this.kind === 'firewall') return [line('Firewall commands', 'ok'), line('show interfaces · show dhcp · show dns · show rules · show nat'), line('set dns upstream <ip> · set dhcp <vlan> start|end <ip> · set dhcp <vlan> on|off · set rule <id> allow|deny · set nat on|off'), ...common]
    return [line('Commands', 'ok'), line('ipconfig                 your address, gateway and DNS'), line('ping <name|ip>           are you there?'), line('tracert <name|ip>        every hop on the way'), line('nslookup <name>          look a name up'), line('test <name|ip> <service> try a real service: web · files · print'), ...common]
  }

  // ---------- desks, laptops, servers ----------
  hostCmd(c, args) {
    const net = this.net, id = this.host, mac = this.kind === 'laptop'
    if (c === 'ipconfig' || c === 'ifconfig' || (c === 'ip' && args[0] === 'a')) {
      const k = net.config(id)
      const out = [line(mac ? 'en0: flags=8863<UP,BROADCAST,RUNNING>' : `Ethernet adapter ${DEVICE[id].link?.type === 'wifi' ? 'Wi-Fi' : 'Ethernet'}:`, 'ok')]
      if (k.source === 'none') return [...out, line('   Media State . . . . . . . . . . . : Media disconnected', 'err')]
      out.push(line(`   Physical Address. . . . . . . . . : ${DEVICE[id].mac.toUpperCase().replace(/:/g, '-')}`))
      out.push(line(`   DHCP Enabled. . . . . . . . . . . : ${net.s.hosts[id].mode === 'dhcp' ? 'Yes' : 'No'}`))
      out.push(line(`   IPv4 Address. . . . . . . . . . . : ${k.ip}${k.source === 'apipa' ? '(Preferred)  ← autoconfiguration' : ''}`, k.source === 'apipa' ? 'err' : 'out'))
      out.push(line(`   Subnet Mask . . . . . . . . . . . : ${maskOf(k.prefix)}`))
      out.push(line(`   Default Gateway . . . . . . . . . : ${k.gw ?? ''}`))
      out.push(line(`   DNS Servers . . . . . . . . . . . : ${k.dns ?? ''}`))
      if (k.source === 'dhcp') out.push(line(`   Lease . . . . . . . . . . . . . . : ${k.lease} from ${k.gw}`, 'dim'))
      if (k.source === 'apipa') out.push(line('   ! 169.254.x.x means DHCP got no answer.', 'warn'))
      return out
    }
    if (c === 'ping') {
      const t = args[0]
      if (!t) return [line('Usage: ping <name or ip>', 'err')]
      const r = net.trace(id, t, 'ping')
      const dnsFail = r.steps.find((s) => s.code.startsWith('dns-') && !s.ok)
      if (dnsFail) return [line(`Ping request could not find host ${t}. Please check the name and try again.`, 'err'), line(`  ↳ ${explainStep(dnsFail, 'standard').title}`, 'dim')]
      const ip = r.ip ?? t
      const out = [line(`Pinging ${t}${ip !== t ? ` [${ip}]` : ''} with 32 bytes of data:`)]
      if (r.ok) {
        for (let i = 0; i < 4; i++) out.push(line(`Reply from ${ip}: bytes=32 time${r.rtt < 1 ? '<1' : '=' + Math.round(r.rtt + (i % 2))}ms TTL=${r.dst && INTERNET.some((h) => h.id === r.dst) ? 57 : 64}`, 'ok'))
        out.push(line(`Ping statistics for ${ip}: Sent = 4, Received = 4, Lost = 0 (0% loss)`, 'dim'))
      } else {
        const f = r.fail
        const unreach = ['gw-none', 'gw-no-reply', 'arp-no-reply', 'gw-off-subnet', 'link-unplugged', 'dhcp-no-reply', 'dhcp-pool-full'].includes(f.code)
        for (let i = 0; i < 4; i++) out.push(line(unreach ? `Reply from ${net.config(id).ip ?? '0.0.0.0'}: Destination host unreachable.` : 'Request timed out.', 'err'))
        out.push(line(`Ping statistics for ${ip}: Sent = 4, Received = 0, Lost = 4 (100% loss)`, 'dim'))
        out.push(line(`  ↳ ${explainStep(f, 'standard').title}`, 'warn'))
      }
      return out
    }
    if (c === 'tracert' || c === 'traceroute') {
      const t = args[0]
      if (!t) return [line('Usage: tracert <name or ip>', 'err')]
      const r = net.trace(id, t, 'ping')
      const dnsFail = r.steps.find((s) => s.code.startsWith('dns-') && !s.ok)
      if (dnsFail) return [line(`Unable to resolve target system name ${t}.`, 'err'), line(`  ↳ ${explainStep(dnsFail, 'standard').title}`, 'warn')]
      const out = [line(`Tracing route to ${t}${r.ip && r.ip !== t ? ` [${r.ip}]` : ''} over a maximum of 30 hops:`)]
      let hop = 1
      const hopLine = (ms, who) => out.push(line(`  ${pad(hop++, 3)} ${pad(ms, 8)} ${who}`, 'ok'))
      for (const s of r.steps) {
        if (s.code === 'arp-gw' || (s.code === 'deliver' && s.at === 'fw')) hopLine('<1 ms', `${s.data.gw ?? s.data.ip}  fw-01.cedar.lan`)
        if (s.code === 'wan') hopLine('2 ms', '203.0.113.9  gw.lakeshore.example')
        if (s.code === 'internet') hopLine('6 ms', 'core1.tor.lakeshore.example')
        if (s.code === 'deliver' && s.at !== 'fw') hopLine(`${Math.max(1, Math.round(s.data.rtt))} ms`, `${s.data.ip}  ${DEVICE[s.data.dst]?.host ?? INTERNET.find((h) => h.id === s.data.dst)?.host ?? ''}`)
      }
      if (!r.ok) { out.push(line(`  ${pad(hop, 3)} *        *        *     Request timed out.`, 'err')); out.push(line(`  ↳ ${explainStep(r.fail, 'standard').title}`, 'warn')) }
      else out.push(line('Trace complete.', 'dim'))
      return out
    }
    if (c === 'nslookup' || c === 'dig') {
      const n = args[0]
      if (!n) return [line('Usage: nslookup <name>', 'err')]
      const k = net.config(id)
      const r = net.trace(id, n, 'ping')
      const dnsStep = r.steps.find((s) => s.code.startsWith('dns-'))
      const out = [line(`Server:  ${k.dns === '10.10.10.1' || k.dns?.endsWith('.1') ? 'fw-01.cedar.lan' : 'Unknown'}`), line(`Address:  ${k.dns ?? '(none)'}`), line('')]
      if (!dnsStep) return [line(validIp(n) ? `${n} is already an address.` : 'No DNS step ran.', 'dim')]
      if (dnsStep.ok) return [...out, line(dnsStep.code === 'dns-local' ? '' : 'Non-authoritative answer:', 'dim'), line(`Name:    ${n}`, 'ok'), line(`Address: ${dnsStep.data.ip}`, 'ok')]
      return [...out, ...(dnsStep.code === 'dns-nxdomain' ? [line(`*** ${k.dns} can't find ${n}: Non-existent domain`, 'err')] : [line('DNS request timed out.', 'err'), line('    timeout was 2 seconds.', 'err'), line(`*** Request to ${k.dns} timed-out`, 'err')]), line(`  ↳ ${explainStep(dnsStep, 'standard').title}`, 'warn')]
    }
    if (c === 'test' || c === 'tnc' || c === 'curl') {
      const t = args[0], svc = (args[1] ?? (c === 'curl' ? 'web' : 'web')).toLowerCase()
      if (!t || !SERVICES[svc]) return [line('Usage: test <name|ip> <web|files|print|ping>', 'err')]
      const r = net.trace(id, t, svc)
      const s = SERVICES[svc]
      return [line(`ComputerName     : ${t}`), line(`RemoteAddress    : ${r.ip ?? '—'}`), line(`RemotePort       : ${s.port ?? 'ICMP'}`), line(`TcpTestSucceeded : ${r.ok ? 'True' : 'False'}`, r.ok ? 'ok' : 'err'), ...(r.ok ? [] : [line(`  ↳ ${explainStep(r.fail, 'standard').title}`, 'warn')])]
    }
    return [line(`'${c}' is not recognized as a command. Type help.`, 'err')]
  }

  // ---------- switch (IOS-flavoured) ----------
  switchCmd(raw, c, args) {
    const net = this.net, P = net.s.ports, low = raw.toLowerCase()
    if (/^(show|sh) vlan( brief)?$/.test(low)) {
      const out = [line('VLAN Name        Status    Ports', 'ok'), line('---- ----------- --------- -------------------------------', 'dim')]
      for (const v of Object.values(VLANS)) {
        const ports = Object.values(P).filter((p) => p.mode === 'access' && p.vlan === v.id).map((p) => `Gi1/0/${p.n}`)
        out.push(line(`${pad(v.id, 4)} ${pad(v.name.toUpperCase(), 11)} active    ${ports.slice(0, 6).join(', ')}${ports.length > 6 ? ',' : ''}`))
        for (let i = 6; i < ports.length; i += 6) out.push(line(`${pad('', 27)}${ports.slice(i, i + 6).join(', ')}`))
      }
      return out
    }
    if (/^(show|sh) (interfaces? status|int status)$/.test(low)) {
      const out = [line('Port      Name                  Status       Vlan    Speed', 'ok')]
      for (const p of Object.values(P)) {
        const who = net.whoIsOnPort(p.n)
        const st = !p.enabled ? 'disabled' : who ? 'connected' : 'notconnect'
        out.push(line(`${pad(`Gi1/0/${p.n}`, 9)} ${pad(p.desc.slice(0, 21), 21)} ${pad(st, 12)} ${pad(p.mode === 'trunk' ? 'trunk' : p.vlan, 7)} ${who ? 'a-1000' : 'auto'}`, st === 'disabled' ? 'err' : st === 'connected' ? 'out' : 'dim'))
      }
      return out
    }
    let m = low.match(/^(show|sh) run(ning-config)? int(erface)? gi1\/0\/(\d+)$/)
    if (m) {
      const p = P[+m[4]]
      if (!p) return [line('% Invalid interface', 'err')]
      return [line(`interface GigabitEthernet1/0/${p.n}`, 'ok'), line(` description ${p.desc}`), ...(p.mode === 'trunk' ? [line(' switchport mode trunk'), line(` switchport trunk allowed vlan ${p.vlans.join(',')}`)] : [line(' switchport mode access'), line(` switchport access vlan ${p.vlan}`)]), ...(p.enabled ? [] : [line(' shutdown')]), line('!')]
    }
    if (/^(conf|configure)( t| terminal)?$/.test(low)) { this.mode = 'config'; return [line('Enter configuration commands, one per line.  End with CNTL/Z.', 'dim')] }
    if (low === 'end' || low === 'exit') { if (this.mode === 'if' && low === 'exit') { this.mode = 'config'; this.iface = null } else { this.mode = 'exec'; this.iface = null } return [] }
    m = low.match(/^int(erface)? (gi|gigabitethernet)1\/0\/(\d+)$/)
    if (m && this.mode !== 'exec') {
      if (!P[+m[3]]) return [line('% Invalid interface', 'err')]
      this.mode = 'if'; this.iface = +m[3]; return []
    }
    if (this.mode === 'if') {
      const n = this.iface
      if (low === 'shutdown' || low === 'shut') { net.setPort(n, { enabled: false }); return [line(`%LINK-5-CHANGED: Interface GigabitEthernet1/0/${n}, changed state to administratively down`, 'warn')] }
      if (low === 'no shutdown' || low === 'no shut') { net.setPort(n, { enabled: true }); return [line(`%LINK-3-UPDOWN: Interface GigabitEthernet1/0/${n}, changed state to up`, 'ok')] }
      m = low.match(/^switchport access vlan (\d+)$/)
      if (m) { if (!VLANS[+m[1]]) return [line(`% VLAN ${m[1]} does not exist`, 'err')]; net.setPort(n, { vlan: +m[1], mode: 'access' }); return [] }
      m = low.match(/^switchport trunk allowed vlan (add )?([\d,]+)$/)
      if (m) { const list = m[2].split(',').map(Number).filter((v) => VLANS[v]); const cur = P[n].vlans ?? []; net.setPort(n, { mode: 'trunk', vlans: m[1] ? [...new Set([...cur, ...list])].sort() : list }); return [] }
      m = low.match(/^description (.+)$/)
      if (m) { P[n].desc = raw.slice(12); net.emit({ kind: 'port', port: n, text: `Port ${n} description` }); return [] }
    }
    if (this.mode === 'exec' && /^(switchport|shutdown|no shutdown|interface)/.test(low)) return [line('% Invalid input. Enter “configure terminal” first.', 'err')]
    return [line(`% Invalid input detected at '^' marker.`, 'err')]
  }

  // ---------- firewall ----------
  fwCmd(raw, c, args) {
    const net = this.net, F = net.s.fw, low = raw.toLowerCase()
    if (low === 'show interfaces' || low === 'show int') {
      return [line('Interface      Address            Status', 'ok'), line(`wan0           ${pad(`${F.wan.ip}/${F.wan.prefix}`, 18)} ${net.wanUp() ? 'up' : 'DOWN'}`, net.wanUp() ? 'out' : 'err'),
        ...Object.values(VLANS).map((v) => line(`lan0.${pad(v.id, 9)} ${pad(`${v.gw}/${v.prefix}`, 18)} ${net.uplinkCarries(v.id) ? 'up' : 'no carrier'}   ${v.name}`))]
    }
    if (low === 'show dhcp') {
      const leases = net.leases()
      const out = [line('Scope   Range                          State   Used', 'ok')]
      for (const [v, sc] of Object.entries(F.dhcp)) {
        const used = Object.values(leases).filter((l) => l.ok && l.vlan === +v).length
        const full = Object.values(leases).some((l) => l.code === 'dhcp-pool-full' && l.vlan === +v)
        out.push(line(`${pad(v, 7)} ${pad(`${sc.start} – ${sc.end}`, 30)} ${pad(sc.on ? 'on' : 'off', 7)} ${used}${full ? '  POOL EXHAUSTED' : ''}`, full ? 'err' : sc.on ? 'out' : 'dim'))
      }
      return out
    }
    if (low === 'show dns') return [line(`Forwarder: ${F.dns.on ? 'enabled' : 'disabled'}`, F.dns.on ? 'ok' : 'err'), line(`Upstream:  ${F.dns.upstream}`), line('Local records (cedar.lan):', 'dim'), ...Object.entries(F.dns.records).map(([n, ip]) => line(`  ${pad(n, 22)} A  ${ip}`))]
    if (low === 'show rules' || low === 'show policy') return [line('ID   From      To        Service  Action  Note', 'ok'), ...F.rules.map((r) => line(`${pad(r.id, 4)} ${pad(r.from, 9)} ${pad(r.to, 9)} ${pad(r.service, 8)} ${pad(r.action.toUpperCase(), 7)} ${r.note}`, r.action === 'allow' ? 'out' : 'dim'))]
    if (low === 'show nat') return [line(`Source NAT: ${F.nat ? 'enabled' : 'DISABLED'}  (LAN → ${F.wan.ip})`, F.nat ? 'ok' : 'err')]
    let m = low.match(/^set dns upstream (\S+)$/)
    if (m) { if (!validIp(m[1])) return [line('Invalid address', 'err')]; net.setDns({ upstream: m[1] }); return [line(`Upstream DNS set to ${m[1]}`, 'ok')] }
    m = low.match(/^set dhcp (\d+) (start|end) (\S+)$/)
    if (m) { if (!F.dhcp[m[1]]) return [line('No such scope', 'err')]; if (!validIp(m[3])) return [line('Invalid address', 'err')]; net.setDhcp(+m[1], { [m[2]]: m[3] }); return [line(`Scope ${m[1]} ${m[2]} → ${m[3]}`, 'ok')] }
    m = low.match(/^set dhcp (\d+) (on|off)$/)
    if (m) { net.setDhcp(+m[1], { on: m[2] === 'on' }); return [line(`Scope ${m[1]} ${m[2]}`, 'ok')] }
    m = low.match(/^set rule (r\d+) (allow|deny)$/)
    if (m) { if (!F.rules.find((r) => r.id === m[1])) return [line('No such rule', 'err')]; net.setRule(m[1], { action: m[2] }); return [line(`Rule ${m[1]} → ${m[2].toUpperCase()}`, 'ok')] }
    m = low.match(/^set nat (on|off)$/)
    if (m) { net.setFw({ nat: m[1] === 'on' }); return [line(`NAT ${m[1]}`, 'ok')] }
    return [line(`Unknown command. Type help.`, 'err')]
  }
}
