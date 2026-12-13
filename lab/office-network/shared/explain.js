// Words. Every trace step, device and idea at three depths, the same way Follow a Packet does it:
//   basic    · everyday words and one analogy, no jargon left unexplained
//   standard · the real terms an IT tech uses, explained once
//   engineer · interface names, ports, RFCs, what you'd type on the box
// The engine (net.js) never writes prose; it hands this file codes and data.
import { DEVICE, INTERNET, VLANS, SERVICES, ZONES } from './scenario.js'
import { maskOf } from './net.js'

export const LEVELS = [
  { id: 'basic', name: 'Basic', sub: 'new to this', hint: 'Everyday words and analogies' },
  { id: 'standard', name: 'Standard', sub: 'some tech', hint: 'The real terms, explained' },
  { id: 'engineer', name: 'Engineer', sub: 'show me config', hint: 'Interfaces, ports and CLI' },
]

const nameOf = (id, level) => {
  const d = DEVICE[id] ?? INTERNET.find((h) => h.id === id)
  if (!d) return id
  return level === 'basic' ? d.plain : level === 'engineer' ? d.host : d.name
}
const vName = (v, level) => (!VLANS[v] ? `VLAN ${v}` : level === 'basic' ? `the ${VLANS[v].plain.toLowerCase()}` : level === 'engineer' ? `VLAN ${v} (${VLANS[v].name.toUpperCase()})` : `VLAN ${v} · ${VLANS[v].name}`)
const zName = (z) => ZONES[z]?.name ?? z
const svcName = (s, level) => (level === 'basic' ? SERVICES[s]?.plain : level === 'engineer' ? `${SERVICES[s]?.proto}${SERVICES[s]?.port ? '/' + SERVICES[s].port : ''}` : SERVICES[s]?.name) ?? s
const gi = (n) => `Gi1/0/${n}`

/** Three-level text for one trace step. Returns { layer, title, text, fix? } for the chosen level. */
export function explainStep(step, level = 'standard') {
  const L = level
  const d = step.data ?? {}
  const n = (id) => nameOf(id, L)
  const pick = (o) => (typeof o === 'string' ? o : o[L] ?? o.standard)
  const T = STEP_TEXT[step.code]
  if (!T) return { layer: '', title: step.code, text: '' }
  const r = T(d, { n, L, pick })
  return { layer: r.layer, title: pick(r.title), text: pick(r.text), fix: r.fix ? pick(r.fix) : null, ok: step.ok }
}

const STEP_TEXT = {
  // ---------- physical ----------
  'link-up': (d, { n, L }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'Connected', standard: d.wifi ? 'Joined the Wi-Fi' : 'Cable link is up', engineer: d.wifi ? `Associated to ${d.ssid}` : `${gi(d.port)} up/up` },
    text: d.wifi
      ? { basic: `${n(d.dev)} is on the ${d.ssid} Wi-Fi through ${n(d.ap)}.`, standard: `Associated to SSID ${d.ssid} on ${n(d.ap)}. That SSID is tagged into ${vName(d.vlan, L)}, so the AP drops its traffic into that VLAN on the switch.`, engineer: `802.11ax association, WPA3. SSID ${d.ssid} → 802.1Q tag ${d.vlan}; AP uplink ${gi(d.port)} trunk.` }
      : { basic: `${n(d.dev)} is plugged in. Its cable runs to the network switch in the server closet.`, standard: `Ethernet link up on switch port ${d.port}. The port is an access port in ${vName(d.vlan, L)}, so everything this device sends lands in that VLAN.`, engineer: `${gi(d.port)} 1000BASE-T full duplex, switchport mode access, access vlan ${d.vlan}. MAC learned on ${gi(d.port)}.` },
  }),
  'link-unplugged': (d, { n }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'Not plugged in', standard: 'No cable link', engineer: 'Link down · no carrier' },
    text: { basic: `${n(d.dev)} isn’t connected to anything. Without a cable it can’t talk to a single other device.`, standard: `The network cable isn’t connected to a switch port, so there’s no link light and nothing can be sent.`, engineer: `NIC reports media disconnected. No carrier, no frames.` },
    fix: { basic: 'Plug its cable into a free port on the switch.', standard: 'Patch it into a free access port in the right VLAN.', engineer: 'Patch into a free access port; verify VLAN on the switchport.' },
  }),
  'link-port-disabled': (d, { n }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'The socket is switched off', standard: `Switch port ${d.port} is shut down`, engineer: `${gi(d.port)} administratively down` },
    text: { basic: `The cable is plugged in, but the socket it goes into on the switch has been turned off, so nothing gets through.`, standard: `The device is plugged into port ${d.port}, but that port is disabled on the switch. No link light.`, engineer: `${gi(d.port)} is in shutdown. Interface status: disabled.` },
    fix: { basic: `Turn port ${d.port} back on, or use a different socket.`, standard: `Enable port ${d.port} on the switch.`, engineer: `interface ${gi(d.port)} → no shutdown` },
  }),
  'link-host-off': (d, { n }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'It’s switched off', standard: 'Device powered off', engineer: 'Host down' },
    text: { basic: `${n(d.dev)} is turned off.`, standard: `${n(d.dev)} is powered off, so it can’t send or answer anything.`, engineer: `${n(d.dev)} not powered. No link.` },
    fix: { basic: 'Turn it on.', standard: 'Power it on.', engineer: 'Power on.' },
  }),
  'link-no-link': (d, { n }) => ({ layer: 'L1 · Physical', title: 'No connection', text: `${n(d.dev)} has no network connection at all.` }),
  'link-wifi-off': (d, { n }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'Wi-Fi is off', standard: 'Wi-Fi disabled', engineer: 'WLAN adapter off' },
    text: { basic: `${n(d.dev)} has its Wi-Fi turned off.`, standard: `The Wi-Fi adapter on ${n(d.dev)} is off.`, engineer: `Radio disabled on client.` },
    fix: { basic: 'Turn Wi-Fi on.', standard: 'Enable Wi-Fi.', engineer: 'Enable the WLAN adapter.' },
  }),
  'link-ap-down': (d, { n }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'The Wi-Fi point is off', standard: `${n(d.ap)} is down`, engineer: `${n(d.ap)} offline` },
    text: { basic: `The little box on the ceiling that makes the Wi-Fi is switched off, so there’s no Wi-Fi to join.`, standard: `The access point isn’t broadcasting, so clients can’t associate.`, engineer: `AP offline; no beacons on any SSID.` },
    fix: { basic: 'Turn the Wi-Fi point back on.', standard: 'Power the access point back on.', engineer: 'Restore power / PoE to the AP.' },
  }),
  'link-ssid-missing': (d) => ({ layer: 'L1 · Physical', title: 'That Wi-Fi name isn’t there', text: `No access point is broadcasting “${d.ssid}”.` }),
  'link-ap-uplink': (d, { n }) => ({
    layer: 'L1 · Physical',
    title: { basic: 'The Wi-Fi point lost its cable', standard: `${n(d.ap)} has no uplink`, engineer: `AP uplink down (${d.inner})` },
    text: { basic: `The phone is on the Wi-Fi, but the Wi-Fi point itself isn’t connected to the rest of the network.`, standard: `Clients can associate, but the AP’s own cable to the switch is down, so their traffic goes nowhere.`, engineer: `AP uplink on ${d.port ? gi(d.port) : 'switch'} is ${d.inner}. Wireless traffic can’t be bridged to the wired LAN.` },
    fix: { basic: 'Reconnect the Wi-Fi point’s cable.', standard: 'Restore the AP’s uplink port.', engineer: 'Restore the AP uplink.' },
  }),
  'link-vlan-not-trunked': (d, { L }) => ({
    layer: 'L2 · Data link',
    title: { basic: 'That Wi-Fi isn’t allowed down the cable', standard: `VLAN ${d.vlan} isn’t on the AP’s trunk`, engineer: `VLAN ${d.vlan} pruned from ${gi(d.port)}` },
    text: { basic: `The Wi-Fi point carries several networks down one cable, each with a label. The switch socket was told not to accept this one’s label, so it’s thrown away.`, standard: `The AP tags this SSID’s traffic with VLAN ${d.vlan}, but switch port ${d.port} isn’t allowing that VLAN on its trunk, so the frames are dropped.`, engineer: `802.1Q tag ${d.vlan} not in allowed list on trunk ${gi(d.port)}; frames discarded at ingress.` },
    fix: { basic: `Allow ${vName(d.vlan, L)} on the Wi-Fi point’s socket.`, standard: `Add VLAN ${d.vlan} to port ${d.port}’s allowed list.`, engineer: `switchport trunk allowed vlan add ${d.vlan}` },
  }),

  // ---------- addressing ----------
  'dhcp-ok': (d, { L }) => ({
    layer: 'L3 · DHCP',
    title: { basic: 'Got an address', standard: `DHCP lease ${d.ip}`, engineer: `DORA → ${d.ip}/${d.prefix}` },
    text: { basic: `When it connected, it asked the network “can I have an address?” and the firewall handed it one: ${d.ip}. That address tells everyone else where to send replies.`, standard: `It broadcast a DHCP request and the firewall answered from ${vName(d.vlan, L)}’s pool: IP ${d.ip}, subnet mask ${maskOf(d.prefix)}, gateway ${d.gw}, DNS ${d.dns}.`, engineer: `DISCOVER/OFFER/REQUEST/ACK via fw-01 on VLAN ${d.vlan}. yiaddr ${d.ip}/${d.prefix}, opt 3 router ${d.gw}, opt 6 DNS ${d.dns}, lease ${d.lease}.` },
  }),
  'ip-static': (d) => ({
    layer: 'L3 · Addressing',
    title: { basic: 'Has a fixed address', standard: `Static IP ${d.ip}`, engineer: `Static ${d.ip}/${d.prefix}` },
    text: { basic: `Someone typed this device’s address in by hand (${d.ip}), so it never has to ask for one. That’s normal for printers and servers that everyone needs to find.`, standard: `Configured by hand: IP ${d.ip}, mask ${maskOf(d.prefix)}, gateway ${d.gw}, DNS ${d.dns}. Servers and printers usually get static addresses so they never move.`, engineer: `Static: ${d.ip}/${d.prefix} gw ${d.gw} dns ${d.dns}.` },
  }),
  'dhcp-no-reply': (d, { L }) => ({
    layer: 'L3 · DHCP',
    title: { basic: 'Nobody handed out an address', standard: 'No DHCP reply → 169.254 address', engineer: 'DHCP timeout → APIPA' },
    text: {
      basic: `It asked “can I have an address?” and nobody answered, so it made one up (${d.ip}). Made-up addresses only work for talking to the device next to you, not the internet.`,
      standard: `It sent DHCP requests and got no answer${d.lease?.why === 'off' ? ` because the DHCP server for ${vName(d.vlan, L)} is turned off` : d.lease?.why === 'uplink' ? ` because ${vName(d.vlan, L)} can’t reach the firewall` : d.lease?.why === 'bad-scope' ? ' because the DHCP pool is set up wrong' : ''}. Windows and macOS then self-assign a 169.254.x.x “link-local” address, which can’t reach a gateway.`,
      engineer: `No OFFER received${d.lease?.why === 'off' ? ` (scope VLAN ${d.vlan} disabled on fw-01)` : d.lease?.why === 'uplink' ? ` (VLAN ${d.vlan} not carried on ${gi(1)})` : d.lease?.why === 'bad-scope' ? ' (invalid scope range)' : ''}. RFC 3927 APIPA ${d.ip}/16, no default route.`,
    },
    fix: { basic: 'Get the address-giver working again.', standard: 'Check the DHCP server for this VLAN is on and reachable.', engineer: 'Verify scope state and that the VLAN reaches the DHCP server (or a relay).' },
  }),
  'dhcp-pool-full': (d, { L }) => ({
    layer: 'L3 · DHCP',
    title: { basic: 'Ran out of addresses', standard: 'DHCP pool exhausted', engineer: `Scope VLAN ${d.lease?.vlan} exhausted` },
    text: {
      basic: `The firewall only had ${d.lease?.size} addresses to give out on ${vName(d.lease?.vlan, L)}, and they’re all taken. Like a car park with every space full: this one has nowhere to go, so it made up its own address (${d.ip}).`,
      standard: `The DHCP pool for ${vName(d.lease?.vlan, L)} only has ${d.lease?.size} addresses and every one is leased. The device fell back to a 169.254 address and can’t get off its own wire.`,
      engineer: `Scope ${d.lease?.vlan}: ${d.lease?.size}/${d.lease?.size} leased, no free bindings; DISCOVER ignored. Client fell back to APIPA ${d.ip}.`,
    },
    fix: { basic: 'Give the firewall more addresses to hand out.', standard: 'Widen the DHCP pool range.', engineer: 'Extend the scope end address (or shorten lease time).' },
  }),
  'ip-none': () => ({ layer: 'L3 · Addressing', title: 'No address', text: 'It has no IP address at all.' }),
  'ip-invalid': (d) => ({
    layer: 'L3 · Addressing',
    title: { basic: 'The address is a typo', standard: 'Invalid IP address', engineer: 'Malformed address' },
    text: { basic: `The address typed in (“${d.ip}”) isn’t a real address.`, standard: `“${d.ip}” isn’t a valid IPv4 address (four numbers from 0–255).`, engineer: `“${d.ip}” fails dotted-quad parse.` },
    fix: 'Correct the IP address.',
  }),
  'ip-wrong-subnet': (d, { L }) => ({
    layer: 'L3 · Addressing',
    title: { basic: 'Its address doesn’t match its network', standard: 'Static IP in the wrong subnet', engineer: `${d.ip} ∉ ${d.expect?.net}/${d.expect?.prefix}` },
    text: { basic: `It has the address ${d.ip}, but it’s plugged into ${vName(d.vlan, L)}, where addresses start ${d.expect?.gw.split('.').slice(0, 3).join('.')}. Like a house with a street number from a different street: post can’t find it.`, standard: `Its static IP ${d.ip} belongs to a different subnet than the VLAN it’s connected to (${vName(d.vlan, L)} uses ${d.expect?.net}/${d.expect?.prefix}). Its gateway isn’t on its wire.`, engineer: `Host on VLAN ${d.vlan} (${d.expect?.net}/${d.expect?.prefix}) configured ${d.ip}/${d.prefix}. Off-net; gateway ARP will never resolve.` },
    fix: { basic: 'Move it to the right socket, or give it a matching address.', standard: 'Either put the port back in the right VLAN or re-address the device.', engineer: 'Fix switchport VLAN or re-IP the host.' },
  }),

  // ---------- names ----------
  'dns-none': (d) => ({ layer: 'L7 · DNS', title: { basic: 'No phone book to ask', standard: 'No DNS server set', engineer: 'No resolver configured' }, text: { basic: `It needs to look up “${d.name}”, but it doesn’t know who to ask.`, standard: `No DNS server is configured, so names like ${d.name} can’t be turned into IP addresses.`, engineer: `resolv: no nameservers. NXDOMAIN-equivalent for ${d.name}.` }, fix: 'Set a DNS server.' }),
  'dns-unreachable': (d) => ({
    layer: 'L7 · DNS',
    title: { basic: 'Can’t reach the phone book', standard: `DNS server ${d.server} unreachable`, engineer: `udp/53 → ${d.server} timed out` },
    text: { basic: `Before it can find “${d.name}”, it has to ask the address book at ${d.server}, and it can’t get through to it.`, standard: `It tried to ask ${d.server} for ${d.name}, but couldn’t reach that server. The real problem is the same as reaching anything else; see why below.`, engineer: `Query for ${d.name} A to ${d.server}:53 never answered (${d.inner?.code}).` },
    fix: 'Fix the path to the DNS server first.',
  }),
  'dns-service-off': (d) => ({ layer: 'L7 · DNS', title: { basic: 'The phone book is closed', standard: 'DNS service off on the firewall', engineer: 'dnsmasq/forwarder disabled' }, text: { basic: `The firewall normally looks names up for everyone, but that job has been switched off.`, standard: `Clients use the firewall (${d.server}) for DNS, and its DNS forwarder is disabled.`, engineer: `fw-01 not listening on udp/53.` }, fix: 'Turn DNS back on on the firewall.' }),
  'dns-nxdomain': (d) => ({
    layer: 'L7 · DNS',
    title: { basic: 'That name doesn’t exist', standard: 'Name not found (NXDOMAIN)', engineer: `NXDOMAIN ${d.name}` },
    text: d.publicAsked
      ? { basic: `It asked the public internet’s phone book about “${d.name}”. Office names like that only live in the office’s own phone book on the firewall.`, standard: `This device uses a public DNS server, which knows nothing about internal names like ${d.name}. Internal names only exist on the office DNS (the firewall).`, engineer: `Public resolver ${d.server} has no view of zone cedar.lan → NXDOMAIN. Split-horizon names need the internal resolver.` }
      : { basic: `Nobody has a listing for “${d.name}”. Check the spelling.`, standard: `The DNS server answered, but there’s no record for ${d.name}.`, engineer: `RCODE 3 for ${d.name} A.` },
    fix: d.publicAsked ? { basic: 'Point it at the office’s phone book (the firewall).', standard: 'Set its DNS server to the firewall.', engineer: 'Set DNS to the VLAN gateway / internal resolver.' } : { basic: 'Check the name, or add it to the phone book.', standard: 'Check spelling, or add a DNS record.', engineer: 'Add an A record.' },
  }),
  'dns-local': (d) => ({
    layer: 'L7 · DNS',
    title: { basic: 'Looked up the name', standard: `${d.name} → ${d.ip}`, engineer: `A ${d.name} → ${d.ip} (local)` },
    text: { basic: `It asked the firewall “where is ${d.name}?” The firewall keeps a little office phone book and answered straight away: ${d.ip}.`, standard: `DNS query to the firewall (${d.server}). ${d.name} is an internal name, so the firewall answered from its own records: ${d.ip}.`, engineer: `udp/53 → ${d.server}. Authoritative local record cedar.lan: ${d.name} A ${d.ip}, TTL 3600.` },
  }),
  'dns-upstream-down': (d) => ({ layer: 'L7 · DNS', title: { basic: 'The phone book can’t call out', standard: 'Firewall can’t reach upstream DNS', engineer: `Forwarder ${d.upstream} unreachable (WAN down)` }, text: { basic: `The firewall doesn’t know “${d.name}” itself, so it needs to ask the internet, but the internet connection is down.`, standard: `${d.name} isn’t internal, so the firewall must forward the query to ${d.upstream}, and the WAN is down.`, engineer: `Forward to ${d.upstream}:53 impossible; WAN link down.` }, fix: 'Get the internet connection back up.' }),
  'dns-upstream-bad': (d) => ({
    layer: 'L7 · DNS',
    title: { basic: 'The firewall asks the wrong place', standard: `Upstream DNS ${d.upstream} doesn’t answer`, engineer: `Forwarder ${d.upstream}: SERVFAIL/timeout` },
    text: { basic: `The firewall doesn’t know “${d.name}” itself, so it passes the question to the internet’s phone book. It’s set to ask ${d.upstream}, and nobody there answers. Local names still work. Websites don’t.`, standard: `Internal names resolve fine, but for ${d.name} the firewall forwards to its upstream DNS, ${d.upstream}, which isn’t a working DNS server. Every website name fails, even though the internet link itself is fine.`, engineer: `fw-01 forwarder → ${d.upstream}:53 no response. Upstream resolver misconfigured; IP connectivity unaffected (ICMP to 1.1.1.1 still succeeds).` },
    fix: { basic: 'Point the firewall at a real internet phone book like 1.1.1.1.', standard: 'Set the firewall’s upstream DNS to a working resolver (e.g. 1.1.1.1).', engineer: 'Set forwarder to 1.1.1.1 / 1.0.0.1.' },
  }),
  'dns-forward': (d) => ({
    layer: 'L7 · DNS',
    title: { basic: 'Looked up the website', standard: `${d.name} → ${d.ip}`, engineer: `A ${d.name} → ${d.ip} (forwarded)` },
    text: { basic: `It asked the firewall where “${d.name}” is. The firewall didn’t know, so it asked the internet’s phone book (${d.upstream}), then passed back the answer: ${d.ip}.`, standard: `DNS query to the firewall (${d.server}). It isn’t an internal name, so the firewall forwarded it to ${d.upstream} and relayed the answer: ${d.ip}.`, engineer: `udp/53 → ${d.server}; recursive forward to ${d.upstream}; A ${d.ip}, cached for TTL.` },
  }),
  'dns-not-a-server': (d) => ({ layer: 'L7 · DNS', title: { basic: 'Asked something that isn’t a phone book', standard: `${d.server} isn’t a DNS server`, engineer: `udp/53 → ${d.server}: port unreachable` }, text: { basic: `It’s set to ask ${d.server} for addresses, but that device doesn’t do lookups.`, standard: `The DNS setting points at ${d.server}, which doesn’t run DNS.`, engineer: `ICMP port unreachable from ${d.server}.` }, fix: 'Point DNS at the firewall.' }),
  'dns-public': (d) => ({ layer: 'L7 · DNS', title: { basic: 'Looked up the website', standard: `${d.name} → ${d.ip}`, engineer: `A ${d.name} → ${d.ip} via ${d.server}` }, text: { basic: `It asked the internet’s phone book directly and got ${d.ip}.`, standard: `Queried the public resolver ${d.server} directly: ${d.ip}.`, engineer: `Direct query to ${d.server}; bypasses internal DNS.` } }),

  // ---------- delivery ----------
  'bad-target': (d) => ({ layer: 'L3 · Network', title: 'Not an address', text: `“${d.ip}” isn’t an IP address.` }),
  'arp-ok': (d, { n }) => ({
    layer: 'L2 · ARP',
    title: { basic: 'Found it on the same network', standard: `ARP: ${d.ip} is ${n(d.owner)}`, engineer: `ARP ${d.ip} → ${d.mac}` },
    text: { basic: `${n(d.owner)} is on the same local network, so no need for the firewall. It shouted “who has ${d.ip}?” and ${n(d.owner)} answered.`, standard: `${d.ip} is in the same subnet, so it’s delivered directly. An ARP broadcast found the device’s hardware (MAC) address.`, engineer: `On-link. ARP who-has ${d.ip} (broadcast, VLAN ${d.vlan}); is-at ${d.mac}.` },
  }),
  'arp-no-reply': (d, { n, L }) => ({
    layer: 'L2 · ARP',
    title: { basic: 'Nobody answered', standard: `ARP for ${d.ip}: no reply`, engineer: `ARP ${d.ip} incomplete` },
    text: d.ghost && d.ghostCfg
      ? { basic: `It called out for ${d.ip} on ${vName(d.vlan, L)}. ${n(d.ghost)} has that address, but it’s ${d.ghostCfg.vlan == null ? 'not connected' : `plugged into ${vName(d.ghostCfg.vlan, L)}`}, so it never hears the call. Same address, wrong room.`, standard: `${d.routed ? 'The firewall' : 'The sender'} broadcast an ARP request for ${d.ip} in ${vName(d.vlan, L)}. ${n(d.ghost)} is configured with that IP, but it’s ${d.ghostCfg.vlan == null ? 'not connected' : `sitting in ${vName(d.ghostCfg.vlan, L)}`}, so the broadcast never reaches it.`, engineer: `ARP who-has ${d.ip} on VLAN ${d.vlan}: no is-at. ${n(d.ghost)} holds ${d.ip} but is ${d.ghostCfg.vlan == null ? 'link-down' : `in broadcast domain VLAN ${d.ghostCfg.vlan}`}. L3 address and L2 placement disagree.` }
      : { basic: `It called out for ${d.ip} and nobody has that address.`, standard: `No device in ${vName(d.vlan, L)} has ${d.ip}. Check the address or whether the device is on.`, engineer: `ARP who-has ${d.ip} on VLAN ${d.vlan}: no reply. Host absent.` },
    fix: d.ghost && d.ghostCfg?.vlan != null ? { basic: `Put ${n(d.ghost)} back on ${vName(d.vlan, L)}.`, standard: `Set ${n(d.ghost)}’s switch port back to VLAN ${d.vlan}.`, engineer: `switchport access vlan ${d.vlan} on ${n(d.ghost)}’s port.` } : { basic: 'Check the address and that the device is on.', standard: 'Check the IP and the device.', engineer: 'Verify host presence.' },
  }),
  'switch-local': (d, { n }) => ({
    layer: 'L2 · Switching',
    title: { basic: 'The switch passes it along', standard: `Switched to port ${d.outPort ?? '—'}`, engineer: `Forwarded VLAN ${d.vlan} → ${d.outPort ? gi(d.outPort) : 'AP'}` },
    text: { basic: `The switch is like a mail room. It knows which socket every device is behind, and sends this straight to ${n(d.owner)}.`, standard: `The switch looks up the destination MAC in its table and forwards the frame out of port ${d.outPort ?? '(via the AP)'}${d.routed ? ', after the firewall routed it into the right VLAN' : ''}.`, engineer: `MAC table hit for ${n(d.owner)} on VLAN ${d.vlan}; unicast out ${d.outPort ? gi(d.outPort) : 'AP trunk'}.` },
  }),
  'gw-none': () => ({ layer: 'L3 · Routing', title: { basic: 'No way out', standard: 'No default gateway', engineer: 'No default route' }, text: { basic: 'This needs to leave the local network, but nobody told the device where the exit is.', standard: 'The destination is in another subnet and the device has no default gateway set.', engineer: 'Off-net destination, no 0.0.0.0/0 route.' }, fix: 'Set the default gateway.' }),
  'gw-off-subnet': (d) => ({ layer: 'L3 · Routing', title: { basic: 'The exit is in the wrong place', standard: 'Gateway outside the subnet', engineer: `Gateway ${d.gw} not on-link` }, text: { basic: `The device was told the exit is ${d.gw}, but that isn’t on its own network, so it can’t get there.`, standard: `Gateway ${d.gw} isn’t inside ${d.ip}/${d.prefix}, so the device can’t ARP for it.`, engineer: `Next-hop ${d.gw} not within ${d.ip}/${d.prefix}; route invalid.` }, fix: 'Set the gateway to the firewall’s address in this subnet.' }),
  'gw-no-reply': (d, { L }) => ({
    layer: 'L2 · ARP',
    title: { basic: 'The exit doesn’t answer', standard: `Gateway ${d.gw} unreachable`, engineer: `ARP ${d.gw} incomplete` },
    text: !d.carried
      ? { basic: `The way out for ${vName(d.vlan, L)} goes up the cable to the firewall, but that cable has stopped carrying it.`, standard: `The uplink to the firewall (switch port 1) isn’t carrying ${vName(d.vlan, L)}, so the gateway can’t be reached.`, engineer: `VLAN ${d.vlan} not forwarding on ${gi(1)} trunk; gateway ARP unanswered.` }
      : { basic: `It knocked on the exit door at ${d.gw}, and nobody’s there.`, standard: `Nothing in this VLAN answers for the gateway address ${d.gw}. It’s probably mistyped.`, engineer: `No ARP reply for ${d.gw} on VLAN ${d.vlan}. Expected ${VLANS[d.vlan]?.gw}.` },
    fix: !d.carried ? { basic: 'Let the uplink carry this network again.', standard: `Allow VLAN ${d.vlan} on port 1.`, engineer: `switchport trunk allowed vlan add ${d.vlan} on ${gi(1)}` } : { basic: `Set the exit to ${VLANS[d.vlan]?.gw}.`, standard: `Set the default gateway to ${VLANS[d.vlan]?.gw}.`, engineer: `ip route 0.0.0.0/0 ${VLANS[d.vlan]?.gw}` },
  }),
  'arp-gw': (d) => ({
    layer: 'L2 · ARP',
    title: { basic: 'Heads for the exit', standard: `Off-subnet → gateway ${d.gw}`, engineer: `Next-hop ${d.gw} (${d.mac})` },
    text: { basic: `The destination isn’t on this local network, so it sends the message to the exit, the firewall at ${d.gw}, like handing a letter to the post office.`, standard: `The destination is in a different subnet, so the device sends it to its default gateway, ${d.gw} (the firewall). ARP gives it the firewall’s MAC address.`, engineer: `Longest-prefix match → default route via ${d.gw}. ARP resolved ${d.mac}. Frame dst MAC = gateway, IP dst unchanged.` },
  }),
  'switch-up': (d, { L }) => ({
    layer: 'L2 · Switching',
    title: { basic: 'Up to the firewall', standard: 'Up the trunk to the firewall', engineer: `Tagged VLAN ${d.vlan} → ${gi(1)}` },
    text: { basic: `The switch sends it up the one cable to the firewall, with a label saying it came from ${vName(d.vlan, L)}.`, standard: `The switch forwards it out port 1, the trunk to the firewall, tagged with VLAN ${d.vlan} so the firewall knows which network it came from.`, engineer: `Egress ${gi(1)} with 802.1Q tag ${d.vlan} to fw-01 subinterface.` },
  }),
  'route-none': (d) => ({ layer: 'L3 · Routing', title: { basic: 'Nowhere to send it', standard: `No route to ${d.ip}`, engineer: `No route to host ${d.ip}` }, text: { basic: `${d.ip} looks like an office address, but it’s not in any of the office’s networks. Probably a typo.`, standard: `${d.ip} is a private address that isn’t in any VLAN the firewall knows about.`, engineer: `No matching route for ${d.ip}; RFC 1918 not leaked to WAN. Dropped.` }, fix: 'Check the address for a typo.' }),
  route: (d) => ({
    layer: 'L3 · Routing',
    title: { basic: 'The firewall picks a direction', standard: `Route: ${zName(d.fromZone)} → ${zName(d.toZone)}`, engineer: `Route via ${d.out}` },
    text: { basic: d.toZone === 'internet' ? 'The firewall sees it’s for the outside world, so it’s going out to the internet.' : `The firewall sees it’s for the ${zName(d.toZone).toLowerCase()} network inside the office.`, standard: `The firewall (also the office router) checks the destination ${d.ip} and picks the way out: ${d.out}.`, engineer: `FIB lookup ${d.ip} → egress ${d.out}.` },
  }),
  'fw-deny': (d, { L }) => ({
    layer: 'L4 · Firewall',
    title: { basic: 'The firewall said no', standard: `Blocked by rule ${d.rule.id}`, engineer: `DENY ${d.fromZone}→${d.toZone} ${svcName(d.service, 'engineer')} (${d.rule.id})` },
    text: { basic: `The firewall is the bouncer. Its list says ${zName(d.fromZone).toLowerCase()} devices aren’t allowed into the ${zName(d.toZone).toLowerCase()} network, so it threw the message away.`, standard: `The firewall checks its rules top to bottom and uses the first match. Rule ${d.rule.id} (${zName(d.fromZone)} → ${zName(d.toZone)}: ${d.rule.action}) matched, so the traffic is dropped.`, engineer: `Policy ${d.rule.id} “${d.rule.note}” matched first: ${d.rule.from}→${d.rule.to} svc ${d.rule.service} action ${d.rule.action}. Dropped silently; client sees timeout.` },
    fix: { basic: 'If this should be allowed, change the firewall’s list.', standard: 'Add or reorder a rule that allows it, if it should be allowed.', engineer: 'Insert an allow above the matching deny, scoped to the service.' },
  }),
  'fw-allow': (d) => ({
    layer: 'L4 · Firewall',
    title: { basic: 'The firewall lets it through', standard: `Allowed by rule ${d.rule.id}`, engineer: `PERMIT ${d.rule.id}` },
    text: { basic: `The firewall checks its guest list: ${zName(d.fromZone).toLowerCase()} devices are allowed to reach ${d.toZone === 'internet' ? 'the internet' : `the ${zName(d.toZone).toLowerCase()} network`}. In it goes.`, standard: `Rule ${d.rule.id} matched first: “${d.rule.note}”. The firewall also remembers this connection so the reply is let back in.`, engineer: `Policy ${d.rule.id} ${d.rule.from}→${d.rule.to} ${d.rule.service} permit. Session created in state table; return traffic matched statefully.` },
  }),
  'nat-off': () => ({ layer: 'L3 · NAT', title: { basic: 'No public return address', standard: 'NAT disabled', engineer: 'No source NAT' }, text: { basic: 'Office addresses only work inside the office. The firewall is supposed to swap in the office’s public address on the way out, and that’s turned off, so replies can never find their way back.', standard: 'Traffic left with a private 10.x source address. The internet won’t route private addresses, so nothing comes back.', engineer: 'Egress with RFC 1918 source; upstream drops (BCP 38) or replies are unroutable.' }, fix: 'Turn NAT back on.' }),
  nat: (d) => ({
    layer: 'L3 · NAT',
    title: { basic: 'Swaps in the office’s address', standard: `NAT ${d.inside} → ${d.outside}`, engineer: `SNAT ${d.inside} → ${d.outside}` },
    text: { basic: `Every device in the office shares one public internet address. The firewall swaps the private return address for the office’s public one, and remembers who sent it so replies can be handed back.`, standard: `Source NAT: the private source ${d.inside} is replaced with the office’s public IP ${d.outside}. The translation is kept in a table for the reply.`, engineer: `PAT ${d.inside}:ephemeral → ${d.outside}:mapped. Conntrack entry created.` },
  }),
  'wan-down': (d) => ({ layer: 'L1 · WAN', title: { basic: 'The internet cable is out', standard: 'WAN link down', engineer: 'WAN interface down' }, text: { basic: 'The cable from the firewall to the internet box isn’t working, so nothing can leave the building.', standard: d.why === 'cable' ? 'The cable between the firewall’s WAN port and the fibre ONT is disconnected.' : 'The firewall’s WAN interface is disabled.', engineer: d.why === 'cable' ? 'WAN PHY no carrier to ONT.' : 'WAN interface admin-down.' }, fix: { basic: 'Reconnect the internet cable.', standard: 'Restore the WAN link.', engineer: 'Restore WAN.' } }),
  'isp-down': () => ({ layer: 'L1 · WAN', title: { basic: 'The internet company is down', standard: 'ISP outage', engineer: 'Upstream outage' }, text: { basic: 'Everything inside the office is fine; the problem is with the internet company.', standard: 'The link to the ISP is up but their network isn’t passing traffic. Nothing to fix on site; call the ISP.', engineer: 'ONT up, no upstream reachability. Open a ticket with AS64500.' }, fix: 'Wait for the ISP (or fail over to a backup line).' }),
  wan: (d) => ({ layer: 'L1 · WAN', title: { basic: 'Out of the building', standard: 'Out through the fibre ONT', engineer: `Egress WAN ${d.wan}` }, text: { basic: 'Out it goes through the internet box and into the fibre cable in the street.', standard: 'The firewall sends it out of its WAN port to the ISP’s fibre box (ONT), which turns it into light.', engineer: `WAN ${d.wan}/29 → ISP gw 203.0.113.9 via GPON ONT.` } }),
  internet: (d) => ({ layer: 'L3 · Internet', title: { basic: 'Across the internet', standard: 'Routed across the internet', engineer: 'Transit via AS64500' }, text: { basic: 'Your internet company passes it from network to network until it reaches the right place.', standard: `The ISP routes it across the internet toward ${d.ip}.`, engineer: `BGP-routed toward ${d.ip}; ~7 ms RTT.` } }),
  'host-timeout': (d) => ({ layer: 'L3 · Internet', title: { basic: 'Nobody’s there', standard: `${d.ip} doesn’t answer`, engineer: `Request timed out (${d.ip})` }, text: { basic: 'It got all the way out to the internet, but nothing lives at that address.', standard: `No host on the internet answered at ${d.ip}.`, engineer: `No response from ${d.ip}.` } }),
  'port-closed': (d, { n, L }) => ({ layer: 'L4 · Transport', title: { basic: 'Wrong door', standard: `${SERVICES[d.service]?.name} not offered`, engineer: `RST · ${svcName(d.service, 'engineer')} closed` }, text: { basic: `It reached ${n(d.host)}, but that device doesn’t do ${svcName(d.service, 'basic')}.`, standard: `${n(d.host)} answered, but nothing is listening for ${SERVICES[d.service]?.name} (port ${SERVICES[d.service]?.port}).`, engineer: `TCP SYN → ${d.ip}:${SERVICES[d.service]?.port}, RST received.` } }),
  'trunk-missing': (d) => ({ layer: 'L2 · Switching', title: { basic: 'Can’t get back down the cable', standard: `VLAN ${d.vlan} not on the uplink`, engineer: `VLAN ${d.vlan} not allowed on ${gi(1)}` }, text: { basic: 'The firewall knows where to send it, but the cable down to the switch isn’t carrying that network.', standard: `The firewall routes it into VLAN ${d.vlan}, but the trunk on switch port 1 doesn’t allow VLAN ${d.vlan}.`, engineer: `Trunk ${gi(1)} allowed list excludes ${d.vlan}.` }, fix: { basic: 'Let the uplink carry that network.', standard: `Allow VLAN ${d.vlan} on port 1.`, engineer: `switchport trunk allowed vlan add ${d.vlan}` } }),
  'switch-down': (d, { L }) => ({ layer: 'L2 · Switching', title: { basic: 'Back down to the switch', standard: `Down the trunk into VLAN ${d.vlan}`, engineer: `fw-01 → ${gi(1)} tag ${d.vlan}` }, text: { basic: `The firewall sends it back down the same cable, now labelled for ${vName(d.vlan, L)}.`, standard: `Routed into VLAN ${d.vlan} and sent back down the trunk to the switch.`, engineer: `Inter-VLAN route (router-on-a-stick); re-tagged ${d.vlan} on ${gi(1)}.` } }),
  'reply-lost': (d, { n }) => ({
    layer: 'L3 · Routing',
    title: { basic: 'It arrived, but the answer got lost', standard: 'Reply has no way back', engineer: `Asymmetric failure: ${n(d.owner)} gw ${d.gw}` },
    text: { basic: `The message reached ${n(d.owner)}. But to reply, it needs to send the answer to its own exit, and it’s been told the wrong one (${d.gw}). The answer never comes back, so from the outside it just looks dead.`, standard: `The request reached ${n(d.owner)}, but its default gateway is set to ${d.gw} instead of ${d.expect}. Replies to other subnets go nowhere. Devices on the same subnet can still reach it, which is a classic clue.`, engineer: `Forward path OK; return path broken. ${n(d.owner)} default route → ${d.gw} (no ARP reply). Correct next-hop ${d.expect}. Same-subnet peers unaffected.` },
    fix: { basic: `Set its exit back to ${d.expect}.`, standard: `Fix ${n(d.owner)}’s default gateway: ${d.expect}.`, engineer: `Set default gateway ${d.expect}.` },
  }),
  deliver: (d, { n, L }) => ({
    layer: 'L7 · Delivered',
    title: { basic: 'Made it!', standard: d.internet ? `Reached ${n(d.dst)}` : `Delivered to ${n(d.dst)}`, engineer: `${svcName(d.service, 'engineer')} ✓ ${d.ip} · ${d.rtt.toFixed(1)} ms` },
    text: { basic: `${n(d.dst)} got the message and the reply came back. It took about ${d.rtt < 1 ? 'a thousandth of a second' : `${Math.round(d.rtt)} thousandths of a second`}.`, standard: `${n(d.dst)} received the ${SERVICES[d.service]?.name ?? 'request'} and replied. Round trip: ${d.rtt.toFixed(1)} ms.`, engineer: `${svcName(d.service, 'engineer')} to ${d.ip} ok, RTT ${d.rtt.toFixed(1)} ms. Return path stateful via ${d.internet ? 'NAT/conntrack' : 'L2/L3 symmetric'}.` },
  }),
}

/** One-line summary of a whole trace, e.g. for a status chip. */
export function summarize(trace, level = 'standard') {
  if (trace.ok) return explainStep(trace.steps[trace.steps.length - 1], level).title
  return explainStep(trace.fail, level).title
}

// ---------- devices ----------
export const DEVICE_TEXT = {
  cloud: {
    basic: 'Everything outside the office: websites, banks, email. The office reaches it through one fibre line.',
    standard: 'The public internet, reached through the ISP (Lakeshore Fibre). The office has one public IP address that all its devices share.',
    engineer: 'Upstream AS64500. Static /29 203.0.113.8/29: gw .9, fw-01 WAN .10. Default route via ISP; no BGP on site.',
  },
  modem: {
    basic: 'The internet company’s box. It turns the light in the fibre cable into a normal network connection.',
    standard: 'The fibre ONT (optical network terminal): the ISP’s handoff. It converts the fibre signal to Ethernet for the firewall’s WAN port.',
    engineer: 'GPON ONT, bridge mode. 1000BASE-T handoff to fw-01 WAN. ISP-managed; no L3 on the ONT.',
  },
  firewall: {
    basic: 'The office’s front door and traffic cop. It gives out addresses, looks up names, keeps strangers out, and lets the whole office share one internet connection.',
    standard: 'Router + firewall in one. It routes between the VLANs (one gateway per VLAN), runs DHCP and DNS for the office, does NAT to the internet, and enforces firewall rules between zones.',
    engineer: 'fw-01: router-on-a-stick on LAN trunk (subinterfaces .10/.20/.30), DHCP scopes per VLAN, DNS forwarder with local zone cedar.lan, PAT to WAN, zone-based stateful policy, first-match.',
  },
  switch: {
    basic: 'The box with all the sockets. Every cable in the office runs here, and it passes messages to the right socket, like a mail room.',
    standard: 'A 24-port managed switch. It learns which device is on which port and forwards frames only where they need to go. It also splits the office into VLANs: separate networks sharing the same hardware.',
    engineer: 'sw-core-01: 24×1G PoE+, 802.1Q. Gi1/0/1 trunk to fw-01 (10,20,30). Gi1/0/2-3 trunks to APs (10,20). Access ports elsewhere. MAC table per VLAN.',
  },
  ap: {
    basic: 'The Wi-Fi point on the ceiling. It creates the Wi-Fi names you see on your phone and connects them to the cables.',
    standard: 'A wireless access point. It broadcasts two SSIDs (Cedar-Staff and Cedar-Guest) and puts each one into its own VLAN on the cable back to the switch.',
    engineer: 'Wi-Fi 6 AP, PoE-powered. SSID→VLAN: Cedar-Staff→10 (WPA3-Enterprise), Cedar-Guest→20 (WPA3-SAE, client isolation). Uplink trunk.',
  },
  server: {
    basic: 'The office’s shared filing cabinet. Everyone saves client files here so the whole team can open them.',
    standard: 'A NAS (network-attached storage) sharing folders over SMB. It has a fixed (static) IP so its address never changes, and a DNS name: files.cedar.lan.',
    engineer: 'NAS, 4×8 TB RAID 6, SMB3 on tcp/445, admin UI on tcp/443. Static 10.10.30.10/24 gw .1, VLAN 30.',
  },
  printer: {
    basic: 'The shared printer. Everyone’s computer sends it pages over the network.',
    standard: 'A network printer with a static IP (10.10.30.20) and a DNS name, printer.cedar.lan. Computers send jobs to it directly.',
    engineer: 'MFP, RAW/JetDirect tcp/9100, IPP tcp/631, web UI. Static 10.10.30.20/24, VLAN 30.',
  },
  pc: {
    basic: 'A desk computer. When it’s plugged in, it automatically asks the network for an address.',
    standard: 'A wired workstation using DHCP: it gets its IP, gateway and DNS server from the firewall when it connects.',
    engineer: 'Windows 11 workstation, DHCP client, access port VLAN 10.',
  },
  laptop: {
    basic: 'A laptop on the Wi-Fi.',
    standard: 'A laptop on the Cedar-Staff Wi-Fi, which lands it in the Staff VLAN. It gets its address by DHCP.',
    engineer: 'macOS, 802.11ax, SSID Cedar-Staff → VLAN 10, DHCP.',
  },
  phone: {
    basic: 'A visitor’s phone on the guest Wi-Fi. It should get internet, and nothing else.',
    standard: 'A guest device on Cedar-Guest (VLAN 20). Firewall rules should keep it off the staff and server networks.',
    engineer: 'Untrusted client, VLAN 20, client isolation on AP; zone guest → internet only.',
  },
}

// ---------- ideas (the glossary) ----------
export const CONCEPTS = {
  ip: { name: ['Address', 'IP address', 'IPv4 address'], basic: 'Like a phone number for a device. Every device on the network needs one so others can reach it.', standard: 'A number like 10.10.10.42 that identifies a device on a network. Inside the office we use private ranges (10.x.x.x).', engineer: '32-bit address in dotted-quad. RFC 1918 private space internally; translated by NAT at the edge.' },
  subnet: { name: ['Neighbourhood', 'Subnet', 'Subnet / prefix'], basic: 'A group of addresses that are “neighbours”. Neighbours talk directly; anything else goes through the exit (the gateway).', standard: 'The range a device considers local, set by the subnet mask (255.255.255.0 = /24 = 256 addresses).', engineer: 'Network/prefix (e.g. 10.10.10.0/24). Destinations within the prefix are on-link (ARP); others use the default route.' },
  gateway: { name: ['The exit', 'Default gateway', 'Default route'], basic: 'The door out of your neighbourhood. Anything not for a neighbour goes here first.', standard: 'The router address a device sends traffic to when it’s for another subnet or the internet. Here, the firewall: x.x.x.1 in each VLAN.', engineer: '0.0.0.0/0 next-hop. Must be on-link; resolved by ARP.' },
  dhcp: { name: ['Address-giver', 'DHCP', 'DHCP (RFC 2131)'], basic: 'When a device joins, it asks “can I have an address?” and the firewall hands one out from its list.', standard: 'Dynamic Host Configuration Protocol: the firewall leases each device an IP, mask, gateway and DNS server from a pool.', engineer: 'UDP 67/68, DORA exchange, per-VLAN scope, lease timers T1/T2. Fallback: APIPA 169.254/16.' },
  dns: { name: ['Phone book', 'DNS', 'DNS (RFC 1035)'], basic: 'Turns names like files.cedar.lan into numbers (addresses) a computer can use.', standard: 'Domain Name System. The firewall answers for office names and forwards everything else to a public DNS server (1.1.1.1).', engineer: 'udp/53. Local zone cedar.lan on fw-01; recursive forward to 1.1.1.1. Split-horizon by design.' },
  vlan: { name: ['Separate network', 'VLAN', 'VLAN (802.1Q)'], basic: 'One set of cables, several separate networks, like colour-coded floors in a building. Guests on one, staff on another.', standard: 'Virtual LAN: the switch keeps groups of ports in separate broadcast domains. Each VLAN is its own subnet; the firewall routes (and filters) between them.', engineer: '802.1Q tags on trunks; access ports untagged in one VLAN. One SVI/subinterface per VLAN on fw-01.' },
  trunk: { name: ['Shared cable', 'Trunk port', '802.1Q trunk'], basic: 'A cable that carries several networks at once, each with a label.', standard: 'A switch port that carries several VLANs, tagging each frame with its VLAN number. Used to the firewall and to Wi-Fi points.', engineer: 'Tagged port with an allowed-VLAN list; native VLAN untagged.' },
  arp: { name: ['Who has…?', 'ARP', 'ARP (RFC 826)'], basic: 'Before sending to a neighbour, a device shouts “who has this address?” and the owner answers.', standard: 'Address Resolution Protocol: maps an IP to the hardware (MAC) address on the local network.', engineer: 'Broadcast who-has / unicast is-at; cached per interface. Only within a broadcast domain (VLAN).' },
  nat: { name: ['Address swap', 'NAT', 'NAT / PAT'], basic: 'The whole office shares one public address. The firewall swaps addresses on the way out and back.', standard: 'Network Address Translation: private addresses are replaced with the office’s public IP on the way out; the firewall tracks each connection to hand replies back.', engineer: 'Source PAT on egress, conntrack table, ephemeral port mapping.' },
  firewall: { name: ['Bouncer', 'Firewall rules', 'Zone policy'], basic: 'A list of who is allowed to talk to whom. It checks the list from the top and stops at the first match.', standard: 'Rules between zones (Staff, Guest, Servers, Internet). First match wins, so order matters. Replies to allowed traffic are let back in automatically.', engineer: 'Stateful, first-match, implicit deny. Rules evaluated top-down per session; established/related permitted.' },
  apipa: { name: ['Made-up address', '169.254 address', 'APIPA / link-local'], basic: 'If nobody gives a device an address, it makes one up. It can’t reach the internet with it. Spotting 169.254 means “ask why DHCP failed.”', standard: 'Automatic Private IP Addressing: when DHCP fails the device self-assigns 169.254.x.x. No gateway, no internet.', engineer: 'RFC 3927 link-local, no default route. Diagnostic of DHCP failure.' },
}
