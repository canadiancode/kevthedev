// Random tickets, for after the 26 written ones. A generator breaks one or two things at random, works out who that
// actually hurts by running everyone's real work through the network, and writes the ticket from the person who
// notices first. Goals are "everyone can work again", so you can't memorise the answer.
import { Network } from './net.js'
import { DEVICE } from './scenario.js'
import { CREW, PERSON } from '../people.js'

const L = (basic, standard, engineer) => ({ basic, standard, engineer: engineer ?? standard })
const H = (basic, standard, engineer, show) => ({ ...L(basic, standard, engineer), show })
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const first = (pid) => PERSON[pid].name.split(' ')[0]

// the wired desks, their owners and their own switch ports
const DESKS = [
  { dev: 'pc-1', pid: 'daniel', port: 7 },
  { dev: 'pc-2', pid: 'aisha', port: 8 },
  { dev: 'pc-3', pid: 'tom', port: 9 },
  { dev: 'pc-4', pid: 'lena', port: 10 },
  { dev: 'pc-reception', pid: 'maya', port: 6 },
]

// Each fault: `slot` stops two faults fighting over the same thing; `make` returns the concrete fault.
const FAULTS = [
  {
    slot: 'prn', learn: ['ip'], make: () => ({
      setup: (s) => { s.hosts.prn.up = false }, show: 'prn',
      changed: 'The printer’s screen went dark after the cleaners came through.',
      where: L('Look at the printer itself.', 'Check the printer’s power.', 'prn power state.'),
      answer: L('Click the printer and turn “Switched on” green.', 'Printer → Power on.', 'prn → power on.'),
      why: L('The printer was switched off.', 'The printer was powered off.', 'prn down.'),
    }),
  },
  {
    slot: 'nas', learn: ['ip'], make: () => ({
      setup: (s) => { s.hosts.nas.up = false }, show: 'nas',
      changed: 'There was a short power cut at lunch. The lights flickered.',
      where: L('The shared files live on the file server in the closet. Look at it.', 'Check the NAS in the rack.', 'nas state.'),
      answer: L('Click the file server and turn “Switched on” green.', 'NAS → Power on.', 'nas → power on.'),
      why: L('The file server hadn’t come back on after a power cut.', 'The NAS stayed down after a power blip.', 'nas down post power event.'),
    }),
  },
  {
    slot: 'desk', learn: ['ip', 'dhcp'], make: () => {
      const d = pick(DESKS)
      return {
        setup: (s) => { Object.assign(s.links[d.dev], { up: false, port: null }) }, show: d.dev, slotKey: d.dev,
        changed: pick(['The cleaner was vacuuming round my desk this morning.', 'I moved my monitor and something came loose, I think.', 'Someone tripped over a cable by my desk.']),
        where: L(`Click ${first(d.pid)}’s computer and look at “Cable”.`, `Check ${first(d.pid)}’s PC link.`, `${d.dev} link state.`),
        answer: L(`Plug ${first(d.pid)}’s computer back into socket ${d.port}.`, `Patch ${DEVICE[d.dev].name} into port ${d.port}.`, `${d.dev} → Gi1/0/${d.port}.`),
        why: L(`${first(d.pid)}’s cable had come out.`, `${DEVICE[d.dev].name} was unplugged.`, `${d.dev} no link.`),
      }
    },
  },
  {
    slot: 'desk', learn: ['vlan'], make: () => {
      const d = pick(DESKS)
      return {
        setup: (s) => { s.ports[d.port].enabled = false }, show: `sw:${d.port}`, slotKey: d.dev,
        changed: pick(['Someone was “tidying up the switch” yesterday.', 'The cable’s plugged in at both ends. I checked.']),
        where: L(`${first(d.pid)}’s cable is fine. Check socket ${d.port} on the switch.`, `Check switch port ${d.port}.`, `Gi1/0/${d.port} admin state.`),
        answer: L(`Switch → socket ${d.port} → turn “Socket switched on” green.`, `Enable port ${d.port}.`, `Gi1/0/${d.port} no shutdown.`),
        why: L(`${first(d.pid)}’s socket on the switch had been switched off.`, `Port ${d.port} was shut down.`, `Gi1/0/${d.port} admin down.`),
      }
    },
  },
  {
    slot: 'desk', learn: ['vlan', 'firewall'], make: () => {
      const d = pick(DESKS.filter((x) => x.dev !== 'pc-reception'))
      const to = pick([19, 20])
      return {
        setup: (s) => { Object.assign(s.links[d.dev], { up: true, port: to }) }, show: d.dev, slotKey: d.dev,
        changed: 'I unplugged everything to move my desk, then plugged back into the nearest socket.',
        where: L(`Websites work, the office files don’t. Which socket is ${first(d.pid)} in?`, `Check which port (and VLAN) ${first(d.pid)} landed on.`, `${d.dev} access VLAN.`),
        answer: L(`Unplug ${first(d.pid)}’s computer and plug it into socket ${d.port}.`, `Re-patch to port ${d.port} (Staff).`, `${d.dev} → Gi1/0/${d.port}.`),
        why: L(`${first(d.pid)} had plugged into a guest socket.`, `${DEVICE[d.dev].name} was on guest port ${to} (VLAN 20).`, `${d.dev} on VLAN 20 via Gi1/0/${to}.`),
      }
    },
  },
  {
    slot: 'desk', learn: ['ip', 'subnet', 'dhcp'], make: () => {
      const d = pick(DESKS)
      const ip = `10.10.${pick([20, 30])}.${50 + Math.floor(Math.random() * 40)}`
      return {
        setup: (s) => { Object.assign(s.hosts[d.dev], { mode: 'static', ip, prefix: 24, gw: ip.replace(/\.\d+$/, '.1'), dns: ip.replace(/\.\d+$/, '.1') }) }, show: d.dev, slotKey: d.dev,
        changed: pick(['A friend “sped up” my computer at the weekend.', 'An app asked me to change my network settings, so I did.']),
        where: L(`Click ${first(d.pid)}’s computer and compare its address with everyone else’s.`, `Check ${first(d.pid)}’s IP settings.`, `${d.dev} addressing.`),
        answer: L(`Set ${first(d.pid)}’s address settings back to “Automatic”.`, `Switch ${DEVICE[d.dev].name} back to DHCP.`, `${d.dev} → dhcp.`),
        why: L(`Someone typed in an address from a different network.`, `A static IP from the wrong subnet (${ip}).`, `Off-subnet static ${ip}.`),
      }
    },
  },
  {
    slot: 'desk', learn: ['gateway', 'subnet'], make: () => {
      const d = pick(DESKS)
      const gw = pick(['10.10.10.10', '10.10.10.11', '10.10.10.254'])
      return {
        setup: (s) => { Object.assign(s.hosts[d.dev], { mode: 'static', ip: `10.10.10.${60 + DESKS.indexOf(d)}`, prefix: 24, gw, dns: '10.10.10.1' }) }, show: d.dev, slotKey: d.dev,
        changed: 'IT set my computer up by hand when it was repaired.',
        where: L(`Click ${first(d.pid)}’s computer and look at its “Exit (gateway)”.`, `Check ${first(d.pid)}’s default gateway.`, `${d.dev} gateway.`),
        answer: L('Change the exit to 10.10.10.1 and Save (or press “Automatic”).', 'Gateway → 10.10.10.1 (or DHCP).', 'gw → 10.10.10.1.'),
        why: L(`The exit (gateway) was ${gw}, where nothing lives.`, `Wrong default gateway ${gw}.`, `gw ${gw} unreachable.`),
      }
    },
  },
  {
    slot: 'prn', learn: ['vlan', 'ip'], make: () => ({
      setup: (s) => { s.ports[5].vlan = pick([10, 20]) }, show: 'sw:5',
      changed: 'A contractor was re-labelling the switch yesterday.',
      where: L('The printer is on. Check its socket on the switch (socket 5).', 'Check port 5’s VLAN against the printer’s subnet.', 'Gi1/0/5 access VLAN.'),
      answer: L('Switch → socket 5 → press “Servers”.', 'Port 5 → VLAN 30.', 'Gi1/0/5 vlan 30.'),
      why: L('The printer’s socket was on the wrong network.', 'Port 5 was moved out of VLAN 30.', 'L2/L3 mismatch on Gi1/0/5.'),
    }),
  },
  {
    slot: 'prn', learn: ['ip', 'dns'], make: () => {
      const ip = `10.10.30.${pick([21, 22, 25, 120])}`
      return {
        setup: (s) => { s.hosts.prn.ip = ip }, show: 'prn',
        changed: 'The printer repair man was here this morning.',
        where: L('Everyone looks for the printer at 10.10.30.20. Check its address.', 'Compare the printer’s IP with its DNS record.', 'prn IP vs A record.'),
        answer: L('Set the printer’s address back to 10.10.30.20 and Save.', 'Printer IP → 10.10.30.20.', 'prn → 10.10.30.20.'),
        why: L(`The printer’s address had changed to ${ip}.`, `Printer IP ${ip} didn’t match DNS.`, `IP/DNS mismatch (${ip}).`),
      }
    },
  },
  {
    slot: 'nas', learn: ['gateway'], make: () => ({
      setup: (s) => { s.hosts.nas.gw = pick(['10.10.30.254', '10.10.30.2']) }, show: 'nas',
      changed: 'The file server had an update overnight.',
      where: L('Requests reach the file server, but answers don’t come back. Check its exit.', 'Check the NAS default gateway.', 'nas return path.'),
      answer: L('Set the file server’s exit (gateway) to 10.10.30.1.', 'NAS gateway → 10.10.30.1.', 'nas gw 10.10.30.1.'),
      why: L('The file server’s replies went to an exit that doesn’t exist.', 'Bad NAS gateway: replies black-holed.', 'Asymmetric path via bad next hop.'),
    }),
  },
  {
    slot: 'dns', learn: ['dns'], make: () => ({
      setup: (s) => { s.fw.dns.upstream = pick(['10.10.30.53', '1.1.1.2', '8.8.4.5']) }, show: 'fw',
      changed: 'IT “tidied up” some old settings last night.',
      where: L('Websites fail but office files work. Check the firewall’s phone book.', 'Check the firewall’s upstream DNS.', 'fw forwarder.'),
      answer: L('Firewall → “Asks the internet at” → 1.1.1.1 → Save.', 'Upstream DNS → 1.1.1.1.', 'forwarder 1.1.1.1.'),
      why: L('The firewall asked a phone book that doesn’t exist.', 'Upstream DNS pointed at a dead server.', 'Bad forwarder.'),
    }),
  },
  {
    slot: 'dns', learn: ['dns'], make: () => ({
      setup: (s) => { s.fw.dns.on = false }, show: 'fw',
      changed: 'Even the printer says “not found”. But my colleague can ping 1.1.1.1.',
      where: L('By number works, by name doesn’t. Check the firewall’s phone book.', 'Check the DNS service on the firewall.', 'fw dns listener.'),
      answer: L('Firewall → turn “Look up names for the office” green.', 'DNS service on.', 'dns on.'),
      why: L('The office phone book was switched off.', 'The DNS service was off.', 'DNS down.'),
    }),
  },
  {
    slot: 'wan', learn: ['nat'], make: () => ({
      setup: (s) => { s.fw.nat = false }, show: 'fw',
      changed: 'Someone was poking around in the firewall settings last night.',
      where: L('The internet box is fine but nothing gets out. Check the firewall’s internet settings.', 'Check NAT on the firewall.', 'fw SNAT.'),
      answer: L('Firewall → turn “Share one public address (NAT)” green.', 'NAT on.', 'nat on.'),
      why: L('The firewall stopped sharing the public address.', 'NAT was disabled.', 'No SNAT.'),
    }),
  },
  {
    slot: 'wan', learn: ['nat'], make: () => ({
      setup: (s) => { s.ontLink = false }, show: 'ont',
      changed: 'An engineer was in the server closet this morning.',
      where: L('Inside the office works, outside doesn’t. Check the internet box.', 'Check the ONT ↔ firewall link.', 'WAN PHY.'),
      answer: L('Internet box → turn “Cable to the firewall plugged in” green.', 'Reconnect the WAN cable.', 'WAN up.'),
      why: L('The cable between the firewall and the internet box was out.', 'WAN cable unplugged.', 'WAN PHY down.'),
    }),
  },
  {
    slot: 'dhcp10', learn: ['dhcp', 'apipa'], make: () => ({
      setup: (s) => { s.fw.dhcp[10].end = pick(['10.10.10.103', '10.10.10.104']) }, show: 'fw',
      changed: 'I was the last one in this morning.',
      where: L('Their address starts 169.254: nobody gave it one. Check the firewall’s address-giver.', 'Check the Staff DHCP pool size.', 'VLAN 10 scope utilisation.'),
      answer: L('Firewall → Staff network → “Last address” 10.10.10.199 → Save.', 'Staff pool end → 10.10.10.199.', 'scope end .199.'),
      why: L('The firewall ran out of addresses to hand out.', 'Staff DHCP pool exhausted.', 'Scope exhaustion.'),
    }),
  },
  {
    slot: 'guest', learn: ['dhcp', 'apipa'], make: () => ({
      setup: (s) => { s.fw.dhcp[20].on = false }, show: 'fw',
      changed: 'It joins the guest Wi-Fi, then says no internet.',
      where: L('The phone has a made-up address. Check the guest address-giver on the firewall.', 'Check the Guest DHCP scope.', 'VLAN 20 scope.'),
      answer: L('Firewall → Guest network’s address-giver → switch it on.', 'Enable the Guest scope.', 'scope 20 on.'),
      why: L('Nobody was handing out guest addresses.', 'Guest DHCP was off.', 'No DHCPOFFER on VLAN 20.'),
    }),
  },
  {
    slot: 'guest', learn: ['firewall'], make: () => ({
      setup: (s) => { s.fw.rules.find((r) => r.id === 'r3').action = 'deny' }, show: 'fw',
      changed: 'Someone tidied the firewall rules last week.',
      where: L('Guests get an address but the firewall turns them away. Find the Guest → Internet line.', 'Check rule r3.', 'r3.'),
      answer: L('Firewall → rule r3 → “LET IN”.', 'r3 → ALLOW.', 'r3 permit.'),
      why: L('The guests’ internet rule had been flipped to block.', 'r3 was set to deny.', 'Egress denied by r3.'),
    }),
  },
  {
    slot: 'policy', learn: ['firewall'], make: () => ({
      setup: (s) => { Object.assign(s.fw.rules.find((r) => r.id === 'r4'), { action: 'allow', note: pick(['TEMP · contractor access', 'TEMP · auditor (do not remove?)']) }) }, show: 'fw',
      changed: 'A visitor showed me our folders on their phone. On the GUEST Wi-Fi.',
      where: L('Guests can reach the files. Find the Guest → Servers line in the firewall.', 'Audit the Guest → Servers rule.', 'r4.'),
      answer: L('Firewall → rule r4 → “BLOCK”.', 'r4 → DENY.', 'r4 deny.'),
      why: L('A “temporary” rule let guests into the server network.', 'r4 had been changed to allow.', 'Stale permit on r4.'),
      security: true,
    }),
  },
  {
    slot: 'lobby', learn: ['trunk', 'vlan'], make: () => ({
      setup: (s) => { s.ports[3].vlans = [10] }, show: 'sw:3',
      changed: 'Staff Wi-Fi works in reception, guest Wi-Fi doesn’t.',
      where: L('The reception Wi-Fi point’s socket carries several networks. Is guest one of them?', 'Check the lobby AP trunk (port 3).', 'Gi1/0/3 allowed VLANs.'),
      answer: L('Switch → socket 3 → press “20 · Guest”.', 'Add VLAN 20 to port 3.', 'trunk allowed add 20.'),
      why: L('The guest network had been taken off the reception Wi-Fi’s cable.', 'VLAN 20 pruned from the AP trunk.', 'Trunk pruned.'),
    }),
  },
  {
    slot: 'lobby', learn: ['vlan'], make: () => ({
      setup: (s) => { s.aps['ap-lobby'].up = false }, show: 'ap-lobby',
      changed: 'The Wi-Fi in reception just vanished.',
      where: L('The Wi-Fi comes from the box on the reception ceiling. Check it.', 'Check the lobby AP.', 'ap-lobby.'),
      answer: L('Click “Wi-Fi point (reception)” and switch it on.', 'Lobby AP → Power on.', 'ap-lobby up.'),
      why: L('The reception Wi-Fi point was switched off.', 'Lobby AP was down.', 'No beacons.'),
    }),
  },
  {
    slot: 'ruth', learn: ['vlan', 'trunk'], make: () => ({
      setup: (s) => { s.aps['ap-office'].up = false }, show: 'ap-office',
      changed: 'The electrician was up a ladder in the office earlier.',
      where: L('Ruth’s laptop is fine but the office Wi-Fi is gone. Check the Wi-Fi point.', 'Check the office AP.', 'ap-office.'),
      answer: L('Click “Wi-Fi point (office)” and switch it on.', 'Office AP → Power on.', 'ap-office up.'),
      why: L('The office Wi-Fi point was switched off.', 'Office AP down.', 'No beacons.'),
    }),
  },
  {
    slot: 'ruth', learn: ['ip'], make: () => ({
      setup: (s) => { s.links['lap-partner'].up = false }, show: 'lap-partner',
      changed: 'I had flight mode on during the train.',
      where: L('Click Ruth’s laptop and look at its Wi-Fi.', 'Check the laptop’s radio.', 'radio state.'),
      answer: L('Turn “Wi-Fi switched on” green.', 'Enable Wi-Fi.', 'radio on.'),
      why: L('Her Wi-Fi was still off from flight mode.', 'Radio disabled.', 'No association.'),
    }),
  },
  {
    slot: 'ruth', learn: ['vlan', 'firewall'], make: () => ({
      setup: (s) => { s.links['lap-partner'].ssid = 'Cedar-Guest' }, show: 'lap-partner',
      changed: 'An update made me choose the Wi-Fi again. I picked the first one.',
      where: L('Internet yes, files no. Which Wi-Fi name is Ruth on?', 'Check the laptop’s SSID.', 'SSID → VLAN.'),
      answer: L('Ruth’s laptop → Wi-Fi name → “Cedar-Staff”.', 'SSID → Cedar-Staff.', 'Cedar-Staff.'),
      why: L('She was on the guest Wi-Fi.', 'Joined Cedar-Guest (VLAN 20).', 'Wrong SSID.'),
    }),
  },
]

// What each piece of work is called in a goal.
const VERB = {
  ledgerly: L('open the accounting website', 'reach Ledgerly', 'https → app.ledgerly.example'),
  bank: L('open the bank website', 'reach the bank portal', 'https → business.northbank.example'),
  files: L('open the shared files', 'reach files.cedar.lan', 'smb → files.cedar.lan'),
  print: L('print', 'print', 'raw 9100 → printer'),
  news: L('get online', 'browse the web', 'guest https'),
}

/** Everyone's real work, plus the one thing that must NOT work (guests reaching the files). */
export function workChecks() {
  const out = []
  for (const p of CREW) {
    if (!p.device) continue
    for (const [target, svc, app] of p.tasks) out.push({ key: `${p.id}|${target}|${svc}`, pid: p.id, src: p.device, target, svc, app })
  }
  out.push({ key: 'guest-iso', pid: 'visitor', src: 'phone-guest', target: 'files.cedar.lan', svc: 'files', app: 'files', expectFail: true })
  return out
}
export const passes = (net, c) => { const ok = net.trace(c.src, c.target, c.svc).ok; return c.expectFail ? !ok : ok }

function failing(setup) {
  const net = new Network()
  net.reset(setup)
  return workChecks().filter((c) => !passes(net, c))
}

let serial = 0
/** A fresh random ticket. `n` is how many random tickets have been closed so far (for the ticket number). */
export function makeRandomTicket(n = 0) {
  for (let tries = 0; tries < 40; tries++) {
    const count = Math.random() < 0.35 ? 2 : 1
    const chosen = []
    const pool = [...FAULTS]
    while (chosen.length < count && pool.length) {
      const f = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
      if (chosen.some((c) => c.slot === f.slot)) continue
      chosen.push({ ...f.make(), slot: f.slot, learn: f.learn })
    }
    const setup = (s) => chosen.forEach((c) => c.setup(s))
    const broken = failing(setup)
    if (!broken.length) continue
    // every fault must hurt someone, or it is invisible and can't be found
    if (chosen.length > 1 && chosen.some((c) => !failing(c.setup).length)) continue
    // whoever the first fault hurts writes the ticket (a security leak is reported by the partner)
    const firstHurt = failing(chosen[0].setup)
    const staff = [...new Set(firstHurt.filter((c) => c.pid !== 'visitor' && !c.expectFail).map((c) => c.pid))]
    const leadPid = staff.length ? pick(staff) : firstHurt[0].pid
    const lead = chosen[0].security ? null : firstHurt.find((c) => c.pid === leadPid)
    const from = lead ? lead.pid : 'ruth'
    const fp = PERSON[from]
    // goals: the reporter's own work first, then up to two other people, then "everyone else"
    const ordered = [...broken.filter((c) => c.pid === from), ...broken.filter((c) => c.pid !== from)]
    const shownGoals = []
    const seen = new Set()
    for (const c of ordered) { if (shownGoals.length >= 3) break; if (c.expectFail || !seen.has(c.pid) || c.pid === from) { shownGoals.push(c); seen.add(c.pid) } }
    const goal = (c) => ({
      id: c.key,
      label: c.expectFail ? L('Guests can’t open the office files', 'Guest phone can’t reach files.cedar.lan', 'guest ↛ files:445') : L(`${first(c.pid)} can ${VERB[c.app].basic}`, `${first(c.pid)} can ${VERB[c.app].standard}`, `${PERSON[c.pid].device} ${VERB[c.app].engineer}`),
      check: (net) => passes(net, c),
      test: [c.src, c.target, c.svc],
      expectFail: c.expectFail,
    })
    const goals = shownGoals.map(goal)
    const rest = broken.filter((c) => !shownGoals.includes(c))
    if (rest.length) goals.push({ id: 'everyone', label: L(`Everyone else can work again (${rest.length} more)`, `${rest.length} more ${rest.length > 1 ? 'things work' : 'thing works'} again`, `${rest.length} further flow${rest.length > 1 ? 's' : ''} OK`), check: (net) => rest.every((c) => passes(net, c)) })
    const two = chosen.length > 1
    const hurtWords = lead ? (lead.expectFail ? '' : VERB[lead.app].basic) : ''
    const opener = chosen[0].security ? 'This is urgent. ' : ''
    const message = `${opener}${lead && !chosen[0].security ? `I can’t ${hurtWords}.` : ''} ${chosen[0].changed}${two ? ' And now other things seem off too.' : ''}`.trim()
    serial++
    return {
      id: 'random',
      serial,
      random: true,
      n: 26 + n,
      type: chosen[0].security ? 'Secure' : 'Fix',
      difficulty: two ? 'Hard' : 'Medium',
      minutes: two ? 6 : 3,
      learn: [...new Set(chosen.flatMap((c) => c.learn))].slice(0, 5),
      title: L(two ? 'Two things are wrong' : `${first(from)} needs help`, two ? 'Random ticket: two faults' : `Random ticket: ${first(from)} is stuck`, two ? 'random · 2 faults' : `random · ${fp.device ?? from}`),
      ticket: { from: fp.name, role: fp.role.split(' · ')[0], time: pick(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']) + ' ' + pick(['08:', '09:', '10:', '11:', '14:', '15:']) + pick(['05', '20', '35', '50']), priority: chosen[0].security ? 'Urgent' : two ? 'High' : pick(['Normal', 'High']) },
      message,
      brief: L(
        two ? 'Two separate things are broken. Ask people what’s wrong, test what they’re trying to do, and fix both. Don’t break anything else on the way.' : 'Something is broken. Ask people what’s wrong, test what they’re trying to do, and fix it without breaking anything else.',
        two ? 'Two independent faults. Scope it (who is affected?), trace, fix both. Collateral damage reopens the ticket.' : 'One fault, somewhere. Scope it (who is affected?), trace, fix. Don’t cause collateral damage.',
        two ? 'Two faults. Scope, isolate, remediate both; no regressions.' : 'Single fault. Scope, isolate, remediate; no regressions.',
      ),
      setup,
      focus: [...new Set(chosen.map((c) => c.show.split(':')[0]))],
      goals,
      witness: { [from]: chosen[0].changed, ...(two ? { [pick(['priya', 'jonah', 'grace'])]: chosen[1].changed } : {}) },
      hints: [
        H('Ask the person who wrote in what is wrong, and press “Try it” next to the first goal. Watch where the dot stops.', 'Talk to the reporter, then trace the first goal and find the failing step.', 'Scope, then trace goal 1.'),
        ...chosen.flatMap((c) => [H(c.where.basic, c.where.standard, c.where.engineer, c.show), H(c.answer.basic, c.answer.standard, c.answer.engineer, c.show)]),
      ],
      debrief: L(chosen.map((c) => c.why.basic).join(' '), chosen.map((c) => c.why.standard).join(' '), chosen.map((c) => c.why.engineer).join(' ')),
    }
  }
  return null
}
