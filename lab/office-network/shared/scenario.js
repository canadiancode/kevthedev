// The office: Cedar & Co., a small accounting firm on one floor.
// Everything here is the factory-fresh, working network. Missions break pieces of it (missions.js);
// the engine (net.js) turns it into who-can-reach-what.
//
// Addressing: the LAN uses RFC 1918 space (10.10.x.0/24, one /24 per VLAN). The office's public WAN uses the
// RFC 5737 documentation range 203.0.113.0/29 and internet services use 198.51.100.0/24 under the reserved
// .example TLD, the way real network docs do. 1.1.1.1 is the real, well-known public resolver.

export const COMPANY = {
  name: 'Cedar & Co.',
  full: 'Cedar & Co. Chartered Accountants',
  domain: 'cedar.lan',
  floor: 'Level 4 · open-plan office',
}

// One VLAN per kind of user. Each gets its own subnet and its own gateway on the firewall.
export const VLANS = {
  10: { id: 10, name: 'Staff', zone: 'staff', color: '#5aa9ff', net: '10.10.10.0', prefix: 24, gw: '10.10.10.1', plain: 'Staff network', why: 'Company computers and laptops.' },
  20: { id: 20, name: 'Guest', zone: 'guest', color: '#e9c46a', net: '10.10.20.0', prefix: 24, gw: '10.10.20.1', plain: 'Guest network', why: 'Visitors’ phones. Internet only.' },
  30: { id: 30, name: 'Servers', zone: 'servers', color: '#7fd18b', net: '10.10.30.0', prefix: 24, gw: '10.10.30.1', plain: 'Server network', why: 'The file server and the printer.' },
}
export const ZONES = {
  staff: { name: 'Staff', color: '#5aa9ff' },
  guest: { name: 'Guest', color: '#e9c46a' },
  servers: { name: 'Servers', color: '#7fd18b' },
  internet: { name: 'Internet', color: '#ff8a3d' },
}

// Things you can ask for. port is the real TCP/UDP port.
export const SERVICES = {
  ping: { name: 'Ping', proto: 'ICMP', port: null, plain: 'a quick “are you there?”' },
  web: { name: 'Web (HTTPS)', proto: 'TCP', port: 443, plain: 'a website' },
  files: { name: 'File share (SMB)', proto: 'TCP', port: 445, plain: 'the shared files' },
  print: { name: 'Printing (RAW)', proto: 'TCP', port: 9100, plain: 'a print job' },
  dns: { name: 'DNS', proto: 'UDP', port: 53, plain: 'a name lookup' },
}

// Rooms of the floor plan. A uses them to place furniture; B and C use them for grouping.
export const ROOMS = {
  closet: { name: 'Server closet', plain: 'The small locked room with the network gear' },
  reception: { name: 'Reception', plain: 'The front desk and waiting area' },
  office: { name: 'Open office', plain: 'Where the accountants sit' },
  partner: { name: 'Partner’s office', plain: 'The corner office' },
  internet: { name: 'Outside the building', plain: 'The rest of the world' },
}

// The equipment. `link` is how it physically joins the network: a cable into a switch port, or Wi-Fi to an AP.
// `ip` is the initial config: dhcp (ask the firewall) or static (typed in by hand, for servers and printers).
export const DEVICES = [
  { id: 'isp', kind: 'cloud', name: 'Internet', plain: 'The internet', host: 'Lakeshore Fibre · AS64500', room: 'internet' },
  { id: 'ont', kind: 'modem', name: 'Fibre ONT', plain: 'Internet box', host: 'ISP handoff · 1 Gb/s', room: 'closet', mac: '00:1b:21:4e:77:a0' },
  { id: 'fw', kind: 'firewall', name: 'Edge firewall', plain: 'Firewall / router', host: 'fw-01', room: 'closet', mac: 'c0:56:27:8a:10:01', model: 'Security gateway · 8-port' },
  { id: 'sw', kind: 'switch', name: 'Core switch', plain: 'Network switch', host: 'sw-core-01', room: 'closet', mac: '70:69:5a:03:2e:00', model: '24-port managed · PoE+' },
  { id: 'nas', kind: 'server', name: 'File server', plain: 'File server', host: 'files', room: 'closet', mac: '00:11:32:9c:40:aa', model: '4-bay NAS', link: { type: 'wired', port: 4 }, ip: { mode: 'static', ip: '10.10.30.10', prefix: 24, gw: '10.10.30.1', dns: '10.10.30.1' }, services: ['ping', 'files', 'web'] },
  { id: 'ap-office', kind: 'ap', name: 'Wi-Fi · Open office', plain: 'Wi-Fi point (office)', host: 'ap-office', room: 'office', mac: 'f0:9f:c2:11:aa:01', model: 'Wi-Fi 6 · ceiling mount', link: { type: 'wired', port: 2 }, ssids: [{ ssid: 'Cedar-Staff', vlan: 10 }, { ssid: 'Cedar-Guest', vlan: 20 }] },
  { id: 'ap-lobby', kind: 'ap', name: 'Wi-Fi · Reception', plain: 'Wi-Fi point (reception)', host: 'ap-lobby', room: 'reception', mac: 'f0:9f:c2:11:aa:02', model: 'Wi-Fi 6 · ceiling mount', link: { type: 'wired', port: 3 }, ssids: [{ ssid: 'Cedar-Staff', vlan: 10 }, { ssid: 'Cedar-Guest', vlan: 20 }] },
  { id: 'prn', kind: 'printer', name: 'Office printer', plain: 'Printer', host: 'printer', room: 'office', mac: '3c:2a:f4:51:0b:7e', model: 'A3 colour laser MFP', link: { type: 'wired', port: 5 }, ip: { mode: 'static', ip: '10.10.30.20', prefix: 24, gw: '10.10.30.1', dns: '10.10.30.1' }, services: ['ping', 'print', 'web'] },
  { id: 'pc-reception', kind: 'pc', name: 'Reception PC', plain: 'Reception computer', host: 'cc-rec-01', user: 'Maya · Reception', room: 'reception', mac: 'a4:83:e7:2c:91:5e', link: { type: 'wired', port: 6 }, ip: { mode: 'dhcp' }, services: ['ping'] },
  { id: 'pc-1', kind: 'pc', name: 'Desk 1 · Daniel', plain: 'Daniel’s computer', host: 'cc-acc-01', user: 'Daniel · Accountant', room: 'office', mac: 'a4:83:e7:2c:91:61', link: { type: 'wired', port: 7 }, ip: { mode: 'dhcp' }, services: ['ping'] },
  { id: 'pc-2', kind: 'pc', name: 'Desk 2 · Aisha', plain: 'Aisha’s computer', host: 'cc-acc-02', user: 'Aisha · Accountant', room: 'office', mac: 'a4:83:e7:2c:91:62', link: { type: 'wired', port: 8 }, ip: { mode: 'dhcp' }, services: ['ping'] },
  { id: 'pc-3', kind: 'pc', name: 'Desk 3 · Tom', plain: 'Tom’s computer', host: 'cc-acc-03', user: 'Tom · Bookkeeper', room: 'office', mac: 'a4:83:e7:2c:91:63', link: { type: 'wired', port: 9 }, ip: { mode: 'dhcp' }, services: ['ping'] },
  { id: 'pc-4', kind: 'pc', name: 'Desk 4 · Lena', plain: 'Lena’s computer', host: 'cc-acc-04', user: 'Lena · Payroll', room: 'office', mac: 'a4:83:e7:2c:91:64', link: { type: 'wired', port: 10 }, ip: { mode: 'dhcp' }, services: ['ping'] },
  { id: 'lap-partner', kind: 'laptop', name: 'Partner’s laptop', plain: 'Ruth’s laptop', host: 'cc-ptn-01', user: 'Ruth · Partner', room: 'partner', mac: '8c:85:90:7d:22:13', link: { type: 'wifi', ap: 'ap-office', ssid: 'Cedar-Staff' }, ip: { mode: 'dhcp' }, services: ['ping'] },
  { id: 'phone-guest', kind: 'phone', name: 'Visitor’s phone', plain: 'A visitor’s phone', host: 'guest-iphone', user: 'Visitor · Waiting area', room: 'reception', mac: 'e2:41:6c:9a:03:f7', link: { type: 'wifi', ap: 'ap-lobby', ssid: 'Cedar-Guest' }, ip: { mode: 'dhcp' }, services: ['ping'] },
]
export const DEVICE = Object.fromEntries(DEVICES.map((d) => [d.id, d]))
export const ENDPOINTS = DEVICES.filter((d) => d.ip)
export const CLIENTS = DEVICES.filter((d) => ['pc', 'laptop', 'phone'].includes(d.kind))

// Out on the internet.
export const INTERNET = [
  { id: 'resolver', name: 'Public DNS resolver', plain: 'The internet’s phone book', host: 'one.one.one.one', ip: '1.1.1.1', services: ['ping', 'dns'] },
  { id: 'cloud', name: 'Ledgerly · cloud accounting', plain: 'The accounting website', host: 'app.ledgerly.example', ip: '198.51.100.80', services: ['ping', 'web'] },
  { id: 'bank', name: 'Bank portal', plain: 'The bank’s website', host: 'business.northbank.example', ip: '198.51.100.44', services: ['ping', 'web'] },
]
export const PUBLIC_DNS = Object.fromEntries(INTERNET.map((h) => [h.host, h.ip]))

// 24-port switch. Port 1 is the trunk to the firewall; APs get trunks so each SSID can ride its own VLAN.
export function defaultPorts() {
  const p = {}
  for (let n = 1; n <= 24; n++) p[n] = { n, enabled: true, mode: 'access', vlan: 10, desc: '' }
  Object.assign(p[1], { mode: 'trunk', vlans: [10, 20, 30], desc: 'Uplink → fw-01' })
  Object.assign(p[2], { mode: 'trunk', vlans: [10, 20], desc: 'ap-office' })
  Object.assign(p[3], { mode: 'trunk', vlans: [10, 20], desc: 'ap-lobby' })
  Object.assign(p[4], { vlan: 30, desc: 'files (NAS)' })
  Object.assign(p[5], { vlan: 30, desc: 'printer' })
  Object.assign(p[6], { desc: 'Reception desk' })
  for (let n = 7; n <= 10; n++) p[n].desc = `Desk ${n - 6}`
  for (let n = 11; n <= 18; n++) p[n].desc = 'Spare · staff'
  Object.assign(p[19], { vlan: 20, desc: 'Meeting room · guest' })
  Object.assign(p[20], { vlan: 20, desc: 'Meeting room · guest' })
  Object.assign(p[21], { vlan: 30, desc: 'Spare · servers' })
  Object.assign(p[22], { vlan: 30, desc: 'Spare · servers' })
  Object.assign(p[23], { enabled: false, desc: 'Shut · unused' })
  Object.assign(p[24], { enabled: false, desc: 'Shut · unused' })
  return p
}

// The firewall's view of the world: one interface per VLAN (router-on-a-stick over port 1), a WAN side, DHCP
// scopes, a DNS forwarder with local records, NAT, and an ordered rule list (first match wins).
export function defaultFirewall() {
  return {
    wan: { up: true, ip: '203.0.113.10', prefix: 29, gw: '203.0.113.9' },
    nat: true,
    dns: { on: true, upstream: '1.1.1.1', records: { 'files.cedar.lan': '10.10.30.10', 'printer.cedar.lan': '10.10.30.20', 'fw.cedar.lan': '10.10.10.1' } },
    dhcp: {
      10: { on: true, start: '10.10.10.100', end: '10.10.10.199', lease: '8 h' },
      20: { on: true, start: '10.10.20.100', end: '10.10.20.250', lease: '2 h' },
      30: { on: false, start: '10.10.30.100', end: '10.10.30.150', lease: '8 h' },
    },
    rules: [
      { id: 'r1', from: 'staff', to: 'any', service: 'any', action: 'allow', note: 'Staff can reach everything' },
      { id: 'r2', from: 'servers', to: 'internet', service: 'any', action: 'allow', note: 'Servers get updates' },
      { id: 'r3', from: 'guest', to: 'internet', service: 'any', action: 'allow', note: 'Guests get internet' },
      { id: 'r4', from: 'guest', to: 'servers', service: 'any', action: 'deny', note: 'Guests stay off the servers' },
      { id: 'r5', from: 'guest', to: 'staff', service: 'any', action: 'deny', note: 'Guests stay off staff PCs' },
      { id: 'r6', from: 'any', to: 'any', service: 'any', action: 'deny', note: 'Default: block anything else' },
    ],
  }
}
