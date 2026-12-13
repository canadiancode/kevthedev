// The people of Cedar & Co. Fifteen rigged characters (Quaternius, CC0; see characters.js) who type, use the mouse,
// take calls, walk to the printer and the coffee machine, present in the meeting room and wait in reception. Their
// legs and arms are driven by two-bone IK so they sit on real chairs and their hands land on keyboards, mice, phones
// and printer trays.
//
// Each person is wired to the simulation. They have work to do (open Ledgerly, print an invoice, open the shared
// drive). Every time the network changes we trace that work through the engine. If it fails they get stuck:
// their screen shows the real error, they react, and the ticket's sender phones IT. Fix it and they cheer.
import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SEATS, SPOTS, route } from './plan.js'
import { DEVICE } from './shared/scenario.js'
import { Body } from './characters.js'

const PI = Math.PI
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const damp = (k, dt) => 1 - Math.exp(-k * dt)
// shortest signed angle from b to a
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI
// distance on the floor (ignores height)
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// chairs are solid: a walker (about 0.18 m round) can't come closer to a chair's centre than this
let CHAIRS = []
// people are solid too: two people's centres never get closer than this
let PEOPLE = []
const BODY_R = 0.5
const CHAIR_R = 0.47
// Touch typing, one key at a time: which hand and finger is pressing now, and how far down it is.
// Bursts of keys with short pauses to think, like real typing.
const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
function typingAt(t, seed, rate = 7) {
  if (hash(Math.floor(t * 0.55 + seed * 3.7) + seed) < 0.2) return null // a pause to think
  const x = t * rate + seed * 13.1, slot = Math.floor(x), f = x - slot
  const h = hash(slot * 1.37 + seed)
  const space = hash(slot * 0.91 + seed * 2) < 0.14
  return { hand: space ? 1 : h < 0.5 ? 0 : 1, finger: space ? 4 : Math.floor(hash(slot * 2.71 + seed) * 4), amt: Math.sin(Math.PI * Math.min(1, f / 0.55)) * (f < 0.55 ? 1 : 0) }
}
const LV = { basic: 0, standard: 1, engineer: 2 }

// ---------- the crew ----------
// look: sex (body shape), h (height scale), skin, hair colour + style, top/sleeves/jacket, bottom, shoes, extras.
const SKIN = { a: '#f3cfb3', b: '#e8b48f', c: '#d19a74', d: '#a8714f', e: '#7a4e34', f: '#5a3826' }
export const CREW = [
  {
    id: 'maya', name: 'Maya Chen', role: 'Receptionist · started Monday', device: 'pc-reception', seat: 'reception', plan: 'reception',
    look: { body: 'dress', sex: 'f', h: 0.97, skin: SKIN.a, hair: '#1a1412', style: 'long', top: '#2f6f6a', sleeves: 'long', bottom: '#23252b', shoes: '#1b1b1d', badge: true },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['printer.cedar.lan', 'print', 'print']], apps: ['mail', 'mail', 'ledgerly'],
    does: ['Answers the door and the phone, books meetings, signs for parcels.', 'Front desk: visitors, calls, post, meeting-room bookings. Uses Ledgerly for expenses.', 'Front-of-house. Wired on Gi1/0/6, VLAN 10. Web 443, print 9100.'],
  },
  {
    id: 'daniel', name: 'Daniel Okafor', role: 'Accountant', device: 'pc-1', seat: 'pc-1', plan: 'printer',
    look: { body: 'suit', shirt: '#f4f2ee', accent: '#5a6b85', sex: 'm', h: 1.04, skin: SKIN.e, hair: '#121010', style: 'crop', top: '#e9edf2', sleeves: 'long', bottom: '#2b3242', shoes: '#3a2a20', glasses: true },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['printer.cedar.lan', 'print', 'print'], ['files.cedar.lan', 'files', 'files']], apps: ['ledgerly', 'ledgerly', 'sheet'],
    does: ['Sends invoices to clients and prints them for the post.', 'Raises invoices in Ledgerly, prints them, and saves PDFs to the shared drive.', 'Ledgerly 443 · RAW 9100 → printer.cedar.lan · SMB 445 → files.'],
  },
  {
    id: 'aisha', name: 'Aisha Rahman', role: 'Accountant', device: 'pc-2', seat: 'pc-2', plan: 'desk',
    look: { body: 'jacket-w', shirt: '#efe6d8', sex: 'f', h: 0.98, skin: SKIN.c, hair: '#1f1612', style: 'bob', top: '#c9b8a2', sleeves: 'long', bottom: '#3a3530', shoes: '#2a2422' },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['business.northbank.example', 'web', 'bank']], apps: ['ledgerly', 'bank', 'ledgerly'],
    does: ['Keeps clients’ books up to date and checks their bank payments.', 'Reconciles bank feeds against Ledgerly for her client list.', 'Two SaaS apps over 443; needs DNS + NAT.'],
  },
  {
    id: 'tom', name: 'Tom Becker', role: 'Bookkeeper', device: 'pc-3', seat: 'pc-3', plan: 'desk',
    look: { body: 'casual-m', sex: 'm', h: 1.0, skin: SKIN.a, hair: '#8a5a32', style: 'short', top: '#3f5f8c', sleeves: 'long', bottom: '#2c2b29', shoes: '#141414', beard: true },
    tasks: [['files.cedar.lan', 'files', 'files'], ['app.ledgerly.example', 'web', 'ledgerly']], apps: ['files', 'sheet', 'files'],
    does: ['Looks after the shared folders with every client’s paperwork.', 'Works from the file server: client folders, year-end packs, scans.', 'SMB 445 → files (VLAN 30) all day.'],
  },
  {
    id: 'lena', name: 'Lena Kowalski', role: 'Payroll', device: 'pc-4', seat: 'pc-4', plan: 'desk',
    look: { body: 'casual-w', sex: 'f', h: 1.0, skin: SKIN.a, hair: '#d6b47a', style: 'ponytail', top: '#8c3f4c', sleeves: 'long', bottom: '#1f2330', shoes: '#151515' },
    tasks: [['business.northbank.example', 'web', 'bank'], ['files.cedar.lan', 'files', 'files']], apps: ['bank', 'sheet', 'bank'],
    does: ['Pays everyone’s wages through the bank website.', 'Runs payroll in the bank portal, using timesheets from the shared drive.', 'Bank 443 + SMB 445.'],
  },
  {
    id: 'ruth', name: 'Ruth Calloway', role: 'Partner', device: 'lap-partner', seat: 'partner', plan: 'caller',
    look: { body: 'jacket-w', shirt: '#e9e4dc', sex: 'f', h: 1.01, skin: SKIN.b, hair: '#b9b4ad', style: 'bob', top: '#1f2a3a', jacket: true, sleeves: 'long', bottom: '#1f2a3a', shoes: '#101010', glasses: true },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['files.cedar.lan', 'files', 'files']], apps: ['ledgerly', 'mail', 'ledgerly'],
    does: ['Runs the firm. On her laptop over Wi-Fi, usually on the phone.', 'Partner. Laptop on Wi-Fi (Cedar-Staff), signs off client accounts.', 'Wireless client, SSID Cedar-Staff → VLAN 10 via ap-office.'],
  },
  {
    id: 'visitor', name: 'Ben Hart', role: 'Visitor · Harbour Bakery', device: 'phone-guest', seat: 'sofa', plan: 'visitor',
    look: { body: 'casual-m', sex: 'm', h: 1.02, skin: SKIN.c, hair: '#2a1d16', style: 'curly', top: '#7a6b4f', sleeves: 'long', bottom: '#3b4a5c', shoes: '#5a4632' },
    tasks: [['business.northbank.example', 'web', 'news']], apps: ['news'],
    does: ['Waiting for his 10:00 meeting, on the guest Wi-Fi.', 'A client in reception on Cedar-Guest. Should get the internet and nothing else.', 'Guest SSID → VLAN 20; internet only (r3), servers denied (r4).'],
  },
  {
    id: 'priya', name: 'Priya Shah', role: 'Office manager', seat: 'd-priya', plan: 'chatter', proxy: true,
    look: { body: 'dress', sex: 'f', h: 0.96, skin: SKIN.d, hair: '#120d0b', style: 'bun', top: '#e3c46a', sleeves: 'long', bottom: '#2b2a33', shoes: '#2c1c14', badge: true },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['files.cedar.lan', 'files', 'files']], apps: ['mail', 'sheet', 'ledgerly'],
    does: ['Keeps the office running. Files most of the IT tickets.', 'Office manager: new starters, suppliers, the IT ticket queue.', 'Staff VLAN, spare port. Ticket originator.'],
  },
  {
    id: 'grace', name: 'Grace Liu', role: 'Tax accountant', seat: 'd-grace', plan: 'desk', proxy: true,
    look: { body: 'casual-w', sex: 'f', h: 0.95, skin: SKIN.a, hair: '#0f0c0b', style: 'bob', top: '#f2efe9', sleeves: 'long', bottom: '#3c4a3f', shoes: '#1a1a1a', glasses: true },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['files.cedar.lan', 'files', 'files']], apps: ['sheet', 'ledgerly', 'sheet'],
    does: ['Does clients’ tax returns.', 'Tax returns from Ledgerly data and client folders.', 'Staff VLAN client.'],
  },
  {
    id: 'sam', name: 'Sam Whitford', role: 'Audit senior', seat: 'd-sam', plan: 'desk', proxy: true,
    look: { body: 'casual-m', sex: 'm', h: 1.06, skin: SKIN.b, hair: '#3b2a1e', style: 'short', top: '#5d7a5a', sleeves: 'long', bottom: '#2a2a2c', shoes: '#2e2016' },
    tasks: [['files.cedar.lan', 'files', 'files'], ['app.ledgerly.example', 'web', 'ledgerly']], apps: ['sheet', 'files', 'sheet'],
    does: ['Checks other companies’ accounts are right.', 'Audit fieldwork: client folders and spreadsheets.', 'Staff VLAN client.'],
  },
  {
    id: 'jonah', name: 'Jonah Price', role: 'Junior accountant', seat: 'd-jonah', plan: 'coffee', proxy: true,
    look: { body: 'suit', jacketCol: '#2c3a52', shirt: '#dfe7f0', accent: '#8a3b3b', sex: 'm', h: 0.99, skin: SKIN.f, hair: '#0e0b0a', style: 'buzz', top: '#2b2f38', sleeves: 'short', bottom: '#4a5568', shoes: '#e8e6e1' },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['files.cedar.lan', 'files', 'files']], apps: ['ledgerly', 'sheet', 'ledgerly'],
    does: ['New-ish. Learning the ropes, drinks a lot of coffee.', 'Junior: data entry into Ledgerly, bank-feed matching.', 'Staff VLAN client.'],
  },
  {
    id: 'hannah', name: 'Hannah Moreau', role: 'Bookkeeper', seat: 'd-hannah', plan: 'coffee', proxy: true,
    look: { body: 'casual-w', sex: 'f', h: 0.99, skin: SKIN.b, hair: '#7a3b22', style: 'long', top: '#a7b6c9', sleeves: 'long', bottom: '#2c2a2a', shoes: '#3a2a20' },
    tasks: [['app.ledgerly.example', 'web', 'ledgerly'], ['files.cedar.lan', 'files', 'files']], apps: ['ledgerly', 'sheet', 'files'],
    does: ['Bookkeeping for small clients.', 'Bookkeeping in Ledgerly; scans to the shared drive.', 'Staff VLAN client.'],
  },
  {
    id: 'marco', name: 'Marco Silva', role: 'Senior manager', seat: null, plan: 'presenter',
    look: { body: 'suit', shirt: '#ffffff', accent: '#2f5bea', sex: 'm', h: 1.03, skin: SKIN.c, hair: '#2a2420', style: 'receding', top: '#ffffff', jacket: true, jacketCol: '#3a3f4a', sleeves: 'long', bottom: '#3a3f4a', shoes: '#16110e', beard: true },
    tasks: [], apps: [],
    does: ['Presenting year-end results to a client.', 'Client meeting: year-end review on the meeting-room screen.', 'Meeting room. Ports 19–20 are guest VLAN for visitors’ laptops.'],
  },
  {
    id: 'client1', name: 'Rosa Pereira', role: 'Client · Harbour Bakery', seat: 'meet-n0', plan: 'client',
    look: { body: 'dress', sex: 'f', h: 0.97, skin: SKIN.c, hair: '#3a2418', style: 'long', top: '#b5654d', sleeves: 'long', bottom: '#2f2f35', shoes: '#2d1f17' },
    tasks: [], apps: [],
    does: ['Owner of Harbour Bakery, here for her year-end review.', 'Client in a meeting.', 'Not on the network.'],
  },
  {
    id: 'client2', name: 'Will Archer', role: 'Client · Harbour Bakery', seat: 'meet-n1', plan: 'client',
    look: { body: 'suit', jacketCol: '#4a4036', shirt: '#f3efe6', accent: '#6d7f99', sex: 'm', h: 1.02, skin: SKIN.a, hair: '#c8a46e', style: 'short', top: '#6d7f99', sleeves: 'long', bottom: '#3b3b3b', shoes: '#4a3526' },
    tasks: [], apps: [],
    does: ['Harbour Bakery’s finance lead.', 'Client in a meeting.', 'Not on the network.'],
  },
]
export const PERSON = Object.fromEntries(CREW.map((c) => [c.id, c]))
/** Whose ticket is it? (ticket.from → person id) */
export const BY_NAME = Object.fromEntries(CREW.map((c) => [c.name, c.id]))

// ---------- what a person sees when their work fails ----------
const APP_WORD = {
  ledgerly: ['Ledgerly', 'Ledgerly', 'app.ledgerly.example'],
  bank: ['the bank website', 'the bank portal', 'business.northbank.example'],
  news: ['this website', 'websites', 'the web'],
  files: ['the shared drive', 'files.cedar.lan', 'SMB → files'],
  print: ['the printer', 'the printer', '9100 → printer'],
}
/** Turn a failed trace into the person's words (3 levels) and the error on their screen. */
export function symptom(tr, svc, wifi, app) {
  const c = tr.fail?.code ?? ''
  const cat = c.startsWith('link-') ? (c === 'link-host-off' ? 'off' : 'link')
    : c.startsWith('dhcp-') ? 'apipa'
      : c.startsWith('dns-') ? 'dns'
        : c === 'fw-deny' ? 'blocked'
          : ['wan-down', 'isp-down', 'nat-off'].includes(c) ? 'internet'
            : c === 'port-closed' ? 'refused' : 'timeout'
  const what = APP_WORD[app] ?? APP_WORD[svc] ?? APP_WORD.news
  const say = {
    off: ['My computer’s turned off.', 'Computer is powered off.', 'Host down.'],
    link: wifi ? ['My Wi-Fi won’t connect.', 'Can’t connect to the Wi-Fi.', 'Wi-Fi: not associated.'] : ['My computer says there’s no network.', 'No network: “cable unplugged”.', 'Ethernet: media disconnected.'],
    apipa: ['It says connected, but nothing works.', 'No internet, and a weird 169.254 address.', 'APIPA 169.254.x.x: no DHCP lease.'],
    dns: [`${cap(what[0])} says it can’t be found.`, `Can’t find ${what[1]}: the name lookup fails.`, `DNS resolution failing for ${what[2]}.`],
    blocked: [`It says I’m not allowed to open ${what[0]}.`, `Blocked from ${what[1]} by the firewall.`, `Policy deny → ${what[2]}.`],
    internet: ['The internet’s down. Is it just me?', 'No internet for anyone.', 'WAN/egress down.'],
    refused: [`${cap(what[0])} refuses to answer.`, `Connection refused by ${what[1]}.`, `RST from ${what[2]}.`],
    timeout: svc === 'print' ? ['The printer’s offline. Again.', 'Printer offline: jobs stuck in the queue.', 'No reply on 9100 → printer.'] : [`${cap(what[0])} just spins and gives up.`, `${cap(what[1])} times out.`, `Timeout → ${what[2]}.`],
  }[cat]
  const errs = {
    web: {
      link: { title: 'No internet', detail: 'Try checking the network cables, modem and router, or reconnecting to Wi-Fi.', code: 'ERR_INTERNET_DISCONNECTED' },
      apipa: { title: 'No internet', detail: 'Your computer has a self-assigned address. Check the network connection.', code: 'ERR_INTERNET_DISCONNECTED' },
      dns: { title: 'This site can’t be reached', detail: 'Check if there is a typo in the address. DNS address could not be found.', code: 'DNS_PROBE_FINISHED_NXDOMAIN' },
      internet: { title: 'No internet', detail: 'Your computer is on the office network, but the office has no internet connection.', code: 'ERR_INTERNET_DISCONNECTED' },
      blocked: { title: 'This site can’t be reached', detail: 'The connection was blocked.', code: 'ERR_CONNECTION_TIMED_OUT' },
      refused: { title: 'This site can’t be reached', detail: 'The server refused to connect.', code: 'ERR_CONNECTION_REFUSED' },
      timeout: { title: 'This site can’t be reached', detail: 'The server took too long to respond.', code: 'ERR_CONNECTION_TIMED_OUT' },
    },
    files: { title: 'Windows cannot access \\\\files.cedar.lan', detail: 'Check the spelling of the name. Otherwise, there might be a problem with your network.', code: 'Error code: 0x80070035 · The network path was not found' },
    print: { title: 'Printer offline', detail: 'invoice_0412.pdf · 1 document waiting. The printer isn’t responding.', code: 'printer.cedar.lan · port 9100 · no response', where: 'dialog' },
  }
  const error = svc === 'files' ? { ...errs.files, where: 'dialog' } : svc === 'print' ? errs.print : errs.web[cat] ?? errs.web.timeout
  if (cat === 'dns' && svc === 'files') error.detail = 'Windows can’t find a computer with that name (DNS).'
  return { cat, say, error, code: c }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// ---------- geometry + materials ----------
const geo = new Map()
const cached = (k, make) => { if (!geo.has(k)) geo.set(k, make()); return geo.get(k) }
const capsule = (r, len) => cached(`cap${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14))
const sphere = (r, ws = 22, hs = 16, ps = 0, pl = PI * 2, ts = 0, tl = PI) => cached(`sph${r}|${ws}|${ps}|${pl}|${ts}|${tl}`, () => new THREE.SphereGeometry(r, ws, hs, ps, pl, ts, tl))
const rbox = (w, h, d, r) => cached(`rb${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r))
const box = (w, h, d) => cached(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d))
const cyl = (a, b, h, s = 16) => cached(`cy${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s))
const mats = new Map()
const M = (hex, rough = 0.85, metal = 0) => { const k = `${hex}|${rough}|${metal}`; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal })); return mats.get(k) }
function part(g, m, x = 0, y = 0, z = 0, shadow = false) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = false; return o }

// ---------- poses ----------
// Hand targets are either in the spine's frame ('l') or the world ('w'). Spine angles are [lean fwd, twist, side].
const L = (x, y, z) => ({ s: 'l', p: V(x, y, z) })
// W: the fingertips touch this world point (keys, mouse, desk, tray); k is how far along the hand the contact is
// (1 = fingertips, 0.5 = middle of the palm). A: a hand against the body; side +1 is the figure's left.
// grip: f = which way the fingers point, palm = which way the palm faces, both in the spine frame (+z ahead, +x left).
const W = (p, k) => ({ s: 'w', p, k })
const A = (at, side, off, f, palm, k) => ({ s: 'a', at, side, off, grip: { f, palm }, k })
const REST = (side) => ({ ...L(side * 0.21, -0.06, 0.03), rest: true }) // arms hang: the clip's own idle
// palm flat on the middle of the thigh, fingers towards the knee
const LAP = (side) => A('thigh', side, [0, 0, 0], [-side * 0.12, -0.3, 1], [0, -1, 0.05], 0.55)
// one hand tucked against the other arm's biceps
const TUCK = (side) => A('arm', -side, [0, 0, 0.055], [-side * 0.55, 0, -0.85], [-side * 0.35, 0, -1], 0.5)
const OPEN = (side) => ({ f: V(side * 0.35, 0.1, 1), palm: V(-side * 0.35, 1, 0) }) // open hand, palm up

/** Both hands (or just the right) cradling the visitor's phone: wrists at its lower corners, fingers up its sides,
 *  palms turned in towards the screen. ph = [x, y, z, tilt] in the spine frame; tilt leans the screen towards the face. */
function holdPhone(ph, tap = 0, oneHand = false) {
  const [x, y, z, a] = ph
  const c = V(x, y, z)
  const up = V(0, Math.sin(a), Math.cos(a)) // along the phone, towards its top edge
  const face = V(0, Math.cos(a), -Math.sin(a)) // out of the screen, towards the eyes
  const side = (s) => {
    const w = c.clone().addScaledVector(up, -0.07).addScaledVector(V(1, 0, 0), s * 0.06).addScaledVector(face, -0.03)
    if (s < 0) w.addScaledVector(face, tap) // right thumb taps: the wrist dips with it
    return {
      p: L(w.x, w.y, w.z),
      grip: { f: up.clone().addScaledVector(V(1, 0, 0), -s * 0.08).addScaledVector(face, -0.25), palm: face.clone().multiplyScalar(0.6).add(V(-s, 0, 0)) },
      pole: V(s * 0.8, -1, -0.3),
    }
  }
  const r = side(-1), l = side(1)
  const out = { R: r.p, Rgrip: r.grip, Rpole: r.pole, phone: ph }
  if (!oneHand) Object.assign(out, { L: l.p, Lgrip: l.grip, Lpole: l.pole })
  return out
}
function seatedPose(name, p, t) {
  const si = p.seatInfo
  const r = p.right
  // Sofas and meeting chairs have no keyboard, mouse or screen: stand in a point on the lap / straight ahead.
  const ahead = p.pos.clone().addScaledVector(p.fwd, 2.2).add(V(0, 1.05, 0))
  const s = { ...si, screen: si.screen ?? si.look ?? ahead }
  const kb = si.kb ?? p.pos.clone().addScaledVector(p.fwd, 0.36).add(V(0, si.height + 0.12, 0))
  const mouse = si.mouse ?? kb.clone().addScaledVector(r, 0.18)
  // typing: the fingers do the work, the hands only drift a few millimetres, a couple of times a second
  const jig = (k) => Math.sin(t * 4.2 + k) * 0.003 + Math.sin(t * 6.7 + k * 2.1) * 0.002
  const desk = (dx, dz = 0, dy = 0) => kb.clone().addScaledVector(r, dx).addScaledVector(p.fwd, dz).add(V(0, dy + 0.012, 0))
  // hand over the mouse: the palm, not the fingertips, sits on top of it
  const onMouse = (wobble = V()) => W(mouse.clone().add(V(0, 0.03, 0)).add(wobble), 0.62)
  switch (name) {
    case 'type': case 'type-hard': {
      // one finger at a time presses a key; the hand doing it dips a few millimetres and leans towards that key
      const hard = name === 'type-hard'
      const k = typingAt(t, p.seed, hard ? 9.5 : 7)
      const dip = (h) => (k && k.hand === h ? -0.005 * k.amt : 0)
      const lean = (h) => (k && k.hand === h && k.finger < 4 ? (h ? 1 : -1) * (k.finger - 1) * 0.004 * k.amt : 0)
      return { spine: [hard ? 0.24 : 0.16, 0, 0], L: W(desk(-0.09 + lean(0), 0.01, jig(1) * (hard ? 1.6 : 1) + dip(0)), 0.74), R: W(desk(0.09 + lean(1), 0.01, jig(2) * (hard ? 1.6 : 1) + dip(1)), 0.74), look: s.screen, typing: k ?? { hand: -1 } }
    }
    case 'mouse': return { spine: [0.12, -0.08, 0], L: W(desk(-0.12, -0.03)), R: onMouse(V(Math.sin(t * 0.7) * 0.02, 0, Math.cos(t * 0.9) * 0.015)), look: s.screen }
    case 'click': return { spine: [0.26, -0.06, 0], L: W(desk(-0.12, -0.03)), R: onMouse(V(0, Math.max(0, Math.sin(t * 3.2)) * 0.008, 0)), look: s.screen }
    case 'read': return { spine: [-0.06, 0, 0], L: LAP(1), R: onMouse(), look: s.screen }
    // chin on the knuckles, elbow down towards the desk
    case 'think': return { spine: [0.1, 0.05, 0], L: W(desk(-0.14, 0.04)), R: A('chin', -1, [0, -0.015, 0.01], [0.25, 1, 0.35], [0.5, 0.1, -0.9], 0.95), Rpole: V(-0.2, -1, 0.3), look: s.screen.clone().add(V(0, 0.15, 0)) }
    case 'glance': return { spine: [0.06, 0.25, 0], L: W(desk(-0.1, -0.02)), R: onMouse(), look: p.glanceAt ?? s.screen }
    // desk phone: handset between the palm and the right ear, fingers up the side of the head
    case 'phone': return { spine: [-0.08, 0.15, 0.03], L: W(desk(-0.12, 0.02)), R: A('ear', -1, [-0.03, -0.03, 0.02], [0.05, 1, 0.25], [1, 0, 0.15], 0.5), Rpole: V(-1, -0.6, 0.2), look: p.pos.clone().addScaledVector(p.fwd, 3).addScaledVector(r, 1.2).add(V(0, 1.2, 0)), headTilt: 0.12 }
    // fingers laced behind the head, elbows out
    case 'hands-head': return { spine: [-0.16, 0, 0], L: A('back', 1, [0, 0, 0], [-1, 0.45, 0.25], [-0.25, -0.2, 1], 0.6), R: A('back', -1, [0, 0, 0], [1, 0.45, 0.25], [0.25, -0.2, 1], 0.6), Lpole: V(1, 0.3, 0.2), Rpole: V(-1, 0.3, 0.2), look: s.screen }
    // palm over the eyes, fingers up the forehead
    case 'facepalm': return { spine: [0.28, 0, 0], L: W(desk(-0.14, 0.05)), R: A('face', -1, [0.01, -0.02, 0.012], [0.12, 1, -0.1], [0, 0.05, -1], 0.42), Rpole: V(-0.4, -1, 0.1), look: s.kb ?? s.screen, headDown: 0.3 }
    case 'crossed': return { spine: [-0.18, 0, 0], L: TUCK(1), R: TUCK(-1), Lpole: V(0.8, -0.6, 0.4), Rpole: V(-0.8, -0.6, 0.4), look: s.screen }
    case 'shrug': return { spine: [-0.04, 0, 0], L: L(0.3, 0.12, 0.26), R: L(-0.3, 0.12, 0.26), Lgrip: OPEN(1), Rgrip: OPEN(-1), Lpole: V(1, -1, -0.2), Rpole: V(-1, -1, -0.2), shrug: 1, look: s.screen, headTilt: 0.18 }
    case 'look-around': return { spine: [-0.02, 0.35 * Math.sin(t * 0.8), 0], L: LAP(1), R: LAP(-1), look: p.pos.clone().addScaledVector(p.fwd, -1).addScaledVector(r, 3 * Math.sin(t * 0.8)).add(V(0, 1.3, 0)) }
    case 'relief': return { spine: [-0.14, 0, 0], L: L(0.24, 0.92 + Math.sin(t * 4) * 0.03, 0.08), R: L(-0.24, 0.92 + Math.cos(t * 4) * 0.03, 0.08), Lpole: V(1, 0, 0), Rpole: V(-1, 0, 0), Lgrip: { f: V(0.15, 1, 0.1), palm: V(-0.3, 0, 1) }, Rgrip: { f: V(-0.15, 1, 0.1), palm: V(0.3, 0, 1) }, look: s.screen.clone().add(V(0, 0.3, 0)) }
    case 'lap': return { spine: [0.02, 0, 0], L: LAP(1), R: LAP(-1), look: s.screen }
    // visitor on the sofa
    case 'phone-scroll': return { spine: [0.2, 0, 0], ...holdPhone([0, 0.37, 0.33, 0.85], Math.max(0, Math.sin(t * 1.2)) * 0.004), look: p.phonePoint() }
    case 'phone-raise': return { spine: [0.02, 0.15 * Math.sin(t * 1.3), 0], L: LAP(1), ...holdPhone([-0.08, 0.66, 0.34, 0.25], 0, true), look: p.phonePoint() }
    case 'phone-tap': return { spine: [0.18, 0, 0], ...holdPhone([0.01, 0.38, 0.33, 0.8], Math.max(0, Math.sin(t * 2.6)) * 0.006), look: p.phonePoint() }
    // clients in the meeting
    case 'listen': return { spine: [0.06, 0, 0], L: W(desk(-0.16, -0.02)), R: W(desk(0.16, -0.02)), look: p.lookAt ?? s.screen, nod: Math.sin(t * 1.6) > 0.92 ? 0.12 : 0 }
    case 'note': return { spine: [0.24, 0, 0], L: W(desk(-0.12, 0.02)), R: W(desk(0.08, 0.0, jig(3) * 1.5)), look: desk(0, 0, -0.75) }
  }
  return seatedPose('type', p, t)
}
function standingPose(name, p, t) {
  switch (name) {
    case 'stand': return { spine: [0.02, 0, 0], L: REST(1), R: REST(-1), look: p.lookAt }
    case 'crossed': return { spine: [-0.06, 0, 0], L: TUCK(1), R: TUCK(-1), Lpole: V(0.8, -0.6, 0.4), Rpole: V(-0.8, -0.6, 0.4), look: p.lookAt, sway: 1 }
    case 'panel': return { spine: [0.18, 0, 0], L: REST(1), R: W(p.reach.clone().add(V(0, Math.max(0, Math.sin(t * 2.4)) * 0.012, 0)), 1), look: p.reach }
    case 'take': return { spine: [0.4, 0, 0], L: REST(1), R: W(p.reach), look: p.reach }
    case 'counter': return { spine: [0.2, 0, 0], L: W(p.reachL), R: W(p.reachR.clone().add(V(0, Math.max(0, Math.sin(t * 1.1)) * 0.025, 0))), look: p.lookAt }
    case 'shrug': return { spine: [-0.04, 0, 0], L: L(0.3, 0.12, 0.26), R: L(-0.3, 0.12, 0.26), Lgrip: OPEN(1), Rgrip: OPEN(-1), Lpole: V(1, -1, -0.2), Rpole: V(-1, -1, -0.2), shrug: 1, look: p.lookAt, headTilt: 0.18 }
    case 'present-point': return { spine: [0, -0.35, 0], L: REST(1), R: L(-0.5, 0.42, 0.2), Rgrip: { f: V(-1, 0.25, 0.35), palm: V(0, -0.5, 1) }, Rpole: V(-0.5, -1, -0.5), look: p.tv }
    case 'present-talk': return { spine: [0.04, 0.1 * Math.sin(t * 0.7), 0], L: L(0.16, 0.12 + Math.sin(t * 1.4) * 0.03, 0.3), R: L(-0.16, 0.14 + Math.cos(t * 1.1) * 0.03, 0.3), Lgrip: OPEN(1), Rgrip: OPEN(-1), Lpole: V(1, -1, -0.4), Rpole: V(-1, -1, -0.4), look: p.audience }
    case 'present-click': return { spine: [0.02, -0.1, 0], L: L(0.12, 0.1, 0.24), Lgrip: { f: V(-0.3, 0.1, 1), palm: V(-1, 0.2, 0) }, R: REST(-1), look: p.audience }
    case 'carry': return { spine: [0.02, 0, 0], L: REST(1), R: L(-0.13, 0.12, 0.3), Rgrip: { f: V(0.25, 0.05, 1), palm: V(1, 0.1, 0) }, Rpole: V(-0.6, -1, -0.4), look: p.lookAt }
  }
  return standingPose('stand', p, t)
}

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }
const pick = (r, list) => { const tot = list.reduce((a, [, w]) => a + w, 0); let k = r() * tot; for (const [v, w] of list) { if ((k -= w) <= 0) return v } return list[0][0] }

// ---------- a person ----------
class Person {
  constructor(def, i) {
    this.seed = i * 1.618 + 0.37
    this.def = def
    this.id = def.id
    this.rand = rng(1013 * (i + 7))
    this.root = new THREE.Group()
    this.body = new Body(this.root, def.look)
    this.root.userData.person = def.id
    this.pos = V(); this.yaw = 0
    this.fwd = V(0, 0, 1); this.right = V(-1, 0, 0)
    this.sit = 0 // 0 standing … 1 seated
    this.lean = 0; this.chairOut = 0; this.chair = null
    this.walkPhase = 0; this.walking = false
    this.queue = []; this.act = null
    this.pose = 'type'; this.poseT = 0; this.poseLeft = 0
    this.mood = { stuck: false, tasks: [], worst: null }
    this.relief = 0
    this.callingIT = false
    this.spineCur = V(); this.headCur = V(); this.shrugCur = 0; this.nodCur = 0
    this.props = {}
    this.seatInfo = def.seat ? SEATS[def.seat] : null
    // invisible pick volume
    const hit = new THREE.Mesh(cyl(0.3, 0.3, 1.8, 8), new THREE.MeshBasicMaterial({ visible: false }))
    hit.position.y = 0.9; hit.userData.id = `person:${def.id}`
    this.root.add(hit); this.hit = hit
    // things carried in the right hand; placed at the hand every frame
    const paper = part(box(0.21, 0.003, 0.297), M('#fbfaf7', 0.6)); paper.visible = false
    const mug = part(cyl(0.04, 0.036, 0.095, 18), M('#e9e4dc', 0.4), 0, 0, 0, true); mug.visible = false
    const handset = part(rbox(0.07, 0.15, 0.012, 0.008), M('#17181b', 0.35, 0.3)); handset.visible = false
    for (const o of [paper, mug, handset]) this.root.add(o)
    Object.assign(this.props, { paper, mug, handset })
    if (this.seatInfo) this.placeSeated(this.seatInfo)
  }
  setYaw(y) { this.yaw = y; this.fwd.set(Math.sin(y), 0, Math.cos(y)); this.right.set(-Math.cos(y), 0, Math.sin(y)) }
  placeSeated(s) { this.pos.copy(s.pos).addScaledVector(V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), 0.04); this.setYaw(s.yaw); this.sit = 1; this.seatH = s.height }
  placeStanding(p, yaw) { this.pos.copy(p); this.setYaw(yaw); this.sit = 0 }
  phonePoint() { return this.phoneHolder ? this.phoneHolder.getWorldPosition(V()) : this.pos.clone().add(V(0, 0.9, 0)) }
  headWorld() { return this.body.headWorld() }

  // --- action queue ---
  push(...acts) { this.queue.push(...acts) }
  next(ctx) {
    this.act = this.queue.shift() ?? null
    if (!this.act) { this.plan(ctx); this.act = this.queue.shift() ?? { do: 'pose', pose: 'type', dur: 3 } }
    const a = this.act
    a.t = 0
    if (a.do === 'pose') { this.pose = a.pose; this.poseT = 0 }
    if (a.do === 'walk') { a.i = 1; this.walking = true }
    if (a.do === 'stand-up') { a.from = this.pos.clone(); a.to = this.risePoint() }
    if (a.do === 'sit-down') { a.from = this.pos.clone(); const s = this.seatInfo; a.to = s.pos.clone().addScaledVector(V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), 0.04); a.yaw = s.yaw; a.turned = 0 }
    if (a.onStart) a.onStart(this, ctx)
  }

  /** Decide what to do next. Seated people pick a desk activity; some go on errands. */
  plan(ctx) {
    const r = this.rand
    const d = this.def
    const stuck = this.mood.stuck
    if (this.relief > 0) { this.push({ do: 'pose', pose: 'relief', dur: 2.2 }); this.relief = 0; return }
    if (d.plan === 'presenter') { this.push({ do: 'pose', pose: pick(r, [['present-talk', 5], ['present-point', 3], ['present-click', 1]]), dur: 3 + r() * 4, standing: true }); return }
    if (d.plan === 'client') { this.push({ do: 'pose', pose: pick(r, [['listen', 6], ['note', 2]]), dur: 3 + r() * 5 }); return }
    if (d.plan === 'visitor') { this.push({ do: 'pose', pose: stuck ? pick(r, [['phone-raise', 3], ['phone-tap', 2], ['look-around', 2]]) : pick(r, [['phone-scroll', 6], ['phone-tap', 2], ['look-around', 1]]), dur: 3 + r() * 4 }); return }
    // errands
    this.errandIn = (this.errandIn ?? 12 + r() * 25) - (this.lastDur ?? 0)
    if (this.errandIn <= 0 && ctx.errandsOk) {
      this.errandIn = 35 + r() * 40
      if (d.plan === 'printer') return this.errand(ctx, 'printer')
      if (d.plan === 'coffee') return this.errand(ctx, 'coffee')
      if (d.plan === 'chatter') return this.errand(ctx, 'reception-front')
    }
    let pose
    if (stuck) {
      const list = [['click', 3], ['type-hard', 2], ['hands-head', 2], ['crossed', 2], ['shrug', 1], ['look-around', 1], ['facepalm', 1]]
      if (this.callingIT) list.push(['phone', 6])
      pose = pick(r, list)
    } else {
      const list = [['type', 6], ['mouse', 4], ['read', 2], ['think', 1], ['glance', 1]]
      if (d.plan === 'caller' || d.plan === 'reception') list.push(['phone', 2])
      pose = pick(r, list)
      if (pose === 'glance') this.glanceAt = ctx.glanceTarget(this)
    }
    const dur = (pose === 'shrug' || pose === 'facepalm' ? 1.8 : 2.5) + r() * (stuck ? 3 : 6)
    this.lastDur = dur
    this.push({ do: 'pose', pose, dur })
  }

  errand(ctx, where) {
    const s = this.seatInfo
    const spot = SPOTS[where]
    const route0 = route(s.stand, s.entry, spot.pos, spot.entry)
    // get out of the chair properly: rise in front of it (the chair rolls back), then step out to the side
    // of it, never backwards through it. Coming back is the same in reverse.
    const sf = V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), sr = V(-Math.cos(s.yaw), 0, Math.sin(s.yaw))
    const sides = [1, -1].map((k) => s.pos.clone().addScaledVector(sr, 0.6 * k).addScaledVector(sf, -0.1))
    const aim = route0[1] ?? spot.pos
    const side = sides[0].distanceTo(aim) <= sides[1].distanceTo(aim) ? sides[0] : sides[1]
    // …and round the back of it (it's rolled out behind them) before heading off
    const behind = side.clone().addScaledVector(sf, -0.85)
    const there = [this.risePoint(), side, behind, ...route0.slice(1)]
    const back = [...route0.slice(1).reverse(), behind, side, this.risePoint()]
    const P = this
    this.push({ do: 'stand-up' }, { do: 'walk', path: there, look: null })
    if (where === 'printer') {
      const works = ctx.printWorks(this)
      this.push({ do: 'stand', yaw: spot.yaw, pose: 'panel', dur: 1.6, onStart: () => { P.reach = spot.panel; P.lookAt = spot.look } })
      if (works) this.push({ do: 'stand', yaw: spot.yaw, pose: 'take', dur: 1.2, onStart: () => { P.reach = spot.tray }, onEnd: () => { P.props.paper.visible = true } })
      else this.push({ do: 'stand', yaw: spot.yaw, pose: 'crossed', dur: 3.2, onStart: () => { P.lookAt = spot.look; P.say = 'printer' } }, { do: 'stand', yaw: spot.yaw, pose: 'shrug', dur: 1.4 })
      this.push({ do: 'walk', path: back, pose: works ? 'carry' : null, onEnd: () => { P.say = null } }, { do: 'sit-down', onEnd: () => { P.props.paper.visible = false } })
    } else if (where === 'coffee') {
      this.push({ do: 'stand', yaw: spot.yaw, pose: 'counter', dur: 4.5, onStart: () => { P.reachL = spot.counterL; P.reachR = spot.counterR; P.lookAt = spot.look }, onEnd: () => { P.props.mug.visible = true } })
      this.push({ do: 'walk', path: back, pose: 'carry' }, { do: 'sit-down', onEnd: () => { P.props.mug.visible = false } })
    } else {
      this.push({ do: 'stand', yaw: spot.yaw, pose: 'stand', dur: 6, onStart: () => { P.lookAt = spot.look } })
      this.push({ do: 'walk', path: back }, { do: 'sit-down' })
    }
  }

  update(dt, t, ctx) {
    if (!this.act) this.next(ctx)
    const a = this.act
    a.t += dt
    let standingPoseName = null
    switch (a.do) {
      case 'pose':
        this.poseT += dt
        if (a.standing) standingPoseName = a.pose
        if (a.t >= a.dur || (a.pose !== 'relief' && ((this.mood.stuck && !a.stuckPose && this.isCalmPose(a.pose)) || this.relief > 0))) this.done(ctx)
        break
      case 'stand-up': {
        // lean forward over the feet, push up, and the chair rolls back behind you
        const k = Math.min(1, a.t / 1.15)
        const up = ease(clamp((k - 0.15) / 0.85, 0, 1))
        this.sit = 1 - up
        this.pos.lerpVectors(a.from, a.to, ease(Math.min(1, k * 1.4)))
        this.lean = Math.sin(Math.PI * Math.min(1, k * 1.15))
        this.chairOut = ease(clamp((k - 0.25) / 0.75, 0, 1))
        standingPoseName = 'stand'
        if (k >= 1) { this.lean = 0; this.done(ctx) }
        break
      }
      case 'sit-down': {
        // turn round to face the desk first, then lower down while pulling the chair in
        if (!a.turned) {
          this.turnTo(a.yaw, dt)
          standingPoseName = 'stand'
          if (Math.abs(angDiff(a.yaw, this.yaw)) < 0.04 || a.t > 1.6) { a.turned = a.t; a.from = this.pos.clone() }
          break
        }
        const k = Math.min(1, (a.t - a.turned) / 1.2)
        this.turnTo(a.yaw, dt)
        this.sit = ease(clamp(k / 0.85, 0, 1))
        this.pos.lerpVectors(a.from, a.to, ease(clamp((k - 0.3) / 0.7, 0, 1)))
        this.lean = Math.sin(Math.PI * k) * 0.9
        this.chairOut = 1 - ease(clamp((k - 0.2) / 0.8, 0, 1))
        if (k < 0.6) standingPoseName = 'stand'
        if (k >= 1) { this.lean = 0; this.chairOut = 0; this.done(ctx) }
        break
      }
      case 'walk': {
        // follow the path towards a point a little way ahead on it, so corners become gentle curves,
        // and turn at a human rate (slowing down for a sharp turn) instead of snapping round
        const P0 = this.pos, path = a.path, end = path[path.length - 1]
        while (a.i < path.length - 1 && flat(path[a.i], P0) < 0.3) a.i++
        const dEnd = flat(end, P0)
        if (dEnd < 0.03) { this.pos.x = end.x; this.pos.z = end.z; this.walking = false; this.done(ctx); break }
        let left = 0.5, from = P0.clone(), carrot = end.clone()
        for (let j = a.i; j < path.length; j++) {
          const seg = flat(path[j], from)
          if (seg >= left) { carrot = from.clone().lerp(path[j], left / seg); break }
          left -= seg; from = path[j].clone()
        }
        const to = carrot.sub(P0); to.y = 0
        if (to.lengthSq() > 1e-8) to.normalize()
        // steer round any chair that's close and ahead, so people walk round furniture rather than through it
        for (const c of CHAIRS) {
          if (c === this.chair) continue // our own chair: the route already goes round it
          const ox = P0.x - c.position.x, oz = P0.z - c.position.z, d = Math.hypot(ox, oz)
          const near = CHAIR_R + 0.4
          if (d > near || d < 1e-4 || ox * to.x + oz * to.z > 0.15 * d) continue // far away, or already behind us
          const push = (near - d) / 0.4
          // mostly sideways round it (whichever side we're already heading), a little away from it
          let tx = -oz / d, tz = ox / d
          if (tx * to.x + tz * to.z < 0) { tx = -tx; tz = -tz }
          to.x += (tx * 1.2 + (ox / d) * 0.4) * push; to.z += (tz * 1.2 + (oz / d) * 0.4) * push
        }
        // …and round other people: pass on the right, and slow down (or wait) if someone is right in front
        let yieldK = 1
        for (const o of PEOPLE) {
          if (o === this || o.sit > 0.5) continue // seated people are behind their chair, which is already solid
          const ox = P0.x - o.pos.x, oz = P0.z - o.pos.z, d = Math.hypot(ox, oz)
          const near = BODY_R + 0.6
          if (d > near || d < 1e-4) continue
          const ahead = -(ox * to.x + oz * to.z) / d // 1 = dead ahead
          if (ahead < -0.1) continue // behind us
          const push = (near - d) / 0.6
          // sidestep to our right (people heading at each other both keep right, so they pass cleanly)
          let tx = -to.z, tz = to.x
          if (tx * ox + tz * oz < -0.3 * d) { tx = -tx; tz = -tz } // they're already off to our right: go left of them
          to.x += (tx * 1.1 + (ox / d) * 0.3) * push; to.z += (tz * 1.1 + (oz / d) * 0.3) * push
          if (ahead > 0.6 && d < BODY_R + 0.25) yieldK = Math.min(yieldK, o.walking ? 0.35 : 0.5)
        }
        to.y = 0; if (to.lengthSq() > 1e-8) to.normalize()
        const want = Math.atan2(to.x, to.z)
        this.turnTo(want, dt)
        const err = Math.abs(angDiff(want, this.yaw))
        const align = Math.max(0, Math.cos(Math.min(err * 1.3, PI / 2))) // face roughly the right way before striding off
        const speed = 1.0 * align * yieldK * Math.min(1, 0.35 + dEnd / 0.5) // an unhurried office walk, m/s, easing into the stop
        this.walkSpeed = Math.max(0.5, speed)
        this.pos.addScaledVector(to, Math.min(dEnd, speed * dt))
        // and never inside one: slide round its edge
        for (const c of CHAIRS) {
          if (c === this.chair && this.chairOut < 0.5) continue
          const ox = this.pos.x - c.position.x, oz = this.pos.z - c.position.z, d = Math.hypot(ox, oz)
          if (d < CHAIR_R && d > 1e-4) { this.pos.x = c.position.x + (ox / d) * CHAIR_R; this.pos.z = c.position.z + (oz / d) * CHAIR_R }
        }
        let blocked = false
        for (const o of PEOPLE) {
          if (o === this || o.sit > 0.5) continue
          const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z, d = Math.hypot(ox, oz)
          if (d < BODY_R && d > 1e-4) { this.pos.x = o.pos.x + (ox / d) * BODY_R; this.pos.z = o.pos.z + (oz / d) * BODY_R; blocked = true }
        }
        // someone is standing where we're going (at the printer, say): stop politely beside them instead of pushing forever
        a.blockedT = blocked && dEnd < 0.9 ? (a.blockedT ?? 0) + dt : 0
        if (a.blockedT > 1.2) { this.walking = false; this.done(ctx); break }
        this.walkPhase += dt * this.walkSpeed * (2 * PI / 1.25)
        standingPoseName = a.pose ?? 'stand'
        this.lookAt = this.pos.clone().addScaledVector(to, 2.5).add(V(0, 1.55, 0))
        break
      }
      case 'stand':
        this.turnTo(a.yaw, dt)
        standingPoseName = a.pose
        if (a.t >= a.dur) this.done(ctx)
        break
    }
    if (a.do !== 'stand-up' && a.do !== 'sit-down') this.lean *= 1 - damp(6, dt)
    // the chair follows: rolled back (and a little askew) while its owner is up and about
    if (this.chair) {
      const c = this.chair, h = c.userData.home
      c.position.set(h.x - Math.sin(h.yaw) * 0.38 * this.chairOut, 0, h.z - Math.cos(h.yaw) * 0.38 * this.chairOut)
      c.rotation.y = h.yaw + 0.14 * this.chairOut
    }
    this.apply(dt, t, standingPoseName)
  }
  risePoint() { const s = this.seatInfo; return s.pos.clone().addScaledVector(V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), 0.14) }
  isCalmPose(p) { return ['type', 'mouse', 'read', 'think', 'glance', 'phone-scroll', 'listen', 'note'].includes(p) }
  done(ctx) { this.act?.onEnd?.(this, ctx); this.act = null; this.next(ctx) }
  // turn like a person: eases in and out, never faster than about a half-turn a second
  turnTo(y, dt) { const d = angDiff(y, this.yaw); this.setYaw(this.yaw + clamp(d * Math.min(1, dt * 5), -3.2 * dt, 3.2 * dt)) }

  apply(dt, t, standingName) {
    const seated = this.sit > 0.5 && !standingName
    const P = seated && this.seatInfo ? seatedPose(this.pose, this, t) : standingPose(standingName ?? 'stand', this, t)
    this.root.position.copy(this.pos)
    this.root.rotation.y = this.yaw
    this.root.updateMatrixWorld(true)
    // spine, shoulders and head ease towards the pose (in the spine frame: x lean, y twist, z side-bend)
    const sp = P.spine ?? [0, 0, 0]
    this.spineCur.x += (sp[0] + this.lean * 0.5 - this.spineCur.x) * damp(5, dt)
    this.spineCur.y += (sp[1] - this.spineCur.y) * damp(5, dt)
    this.spineCur.z += (sp[2] - this.spineCur.z) * damp(5, dt)
    this.shrugCur += ((P.shrug ?? 0) - this.shrugCur) * damp(8, dt)
    const B = this.body
    const look = P.look ?? this.pos.clone().addScaledVector(this.fwd, 3).add(V(0, 1.5, 0))
    const loc = B.spine.worldToLocal(look.clone()).sub(V(0, 0.65, 0))
    let yaw = Math.atan2(loc.x, loc.z), pitch = -Math.atan2(loc.y, Math.hypot(loc.x, loc.z))
    yaw = clamp(yaw, -1.15, 1.15); pitch = clamp(pitch - this.spineCur.x * 0.6, -0.55, 0.75)
    this.nodCur += ((P.nod ?? 0) + (P.headDown ?? 0) - this.nodCur) * damp(6, dt)
    this.headCur.x += (pitch + this.nodCur - this.headCur.x) * damp(6, dt)
    this.headCur.y += (yaw - this.headCur.y) * damp(5, dt)
    this.headCur.z += ((P.headTilt ?? 0) - this.headCur.z) * damp(4, dt)
    // the visitor's phone floats with the hands
    if (this.phoneHolder) {
      const ph = P.phone ?? [0, 0.32, 0.31, 0.75]
      this.phoneHolder.position.lerp(V(ph[0], ph[1], ph[2]), damp(8, dt))
      this.phoneHolder.rotation.x += (-ph[3] - this.phoneHolder.rotation.x) * damp(8, dt)
    }
    B.pose(this, P, dt, t, { carry: standingName === 'carry' })
    // props in the right hand
    this.props.handset.visible = seated && this.pose === 'phone' && this.act?.do === 'pose' && B.ready
    const { paper, mug, handset } = this.props
    if (paper.visible || mug.visible || handset.visible) {
      // held against the right palm: along the fingers, just off the palm surface
      const arm = B.arms[1], hw = B.handWorld(1), len = B.handLen?.[1] ?? 0.18
      const f = (arm.fingers ?? B.fingersWorld(1)).clone().normalize()
      const palm = (arm.palm ?? V(0, -1, 0)).clone().normalize()
      const put = (o, along, off) => o.position.copy(this.root.worldToLocal(hw.clone().addScaledVector(f, along * len).addScaledVector(palm, off)))
      const face = (o, up, out) => { // object +y along `up`, +z along `out`, in world terms
        const y = up.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(), x = V().crossVectors(y, z)
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
        o.quaternion.copy(this.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q))
      }
      if (mug.visible) { put(mug, 0.45, 0.05); mug.rotation.set(0, 0, 0) } // upright, fingers round it
      if (paper.visible) { put(paper, 0.6, 0.01); face(paper, palm, f) } // flat against the palm, long side along the fingers
      if (handset.visible) { put(handset, 0.5, 0.025); face(handset, f, palm) }
    }
  }
}
const ease = (k) => k * k * (3 - 2 * k)

// ---------- the crowd ----------
export function createPeople(office) {
  const group = new THREE.Group()
  office.scene.add(group)
  const people = CREW.map((d, i) => new Person(d, i))
  const byId = Object.fromEntries(people.map((p) => [p.id, p]))
  CHAIRS = office.chairList ?? []
  PEOPLE = people
  people.forEach((p, i) => { const c = office.chairs?.[CREW[i].seat]; if (c) { c.userData.home = { x: c.position.x, z: c.position.z, yaw: c.rotation.y }; p.chair = c } })
  for (const p of people) { group.add(p.root); office.addPickable(p.hit) }
  // starting positions for those without a seat
  byId.marco.placeStanding(SPOTS.present.pos, SPOTS.present.yaw)
  byId.marco.tv = SPOTS.present.tv; byId.marco.audience = SPOTS.present.audience
  for (const c of ['client1', 'client2']) byId[c].lookAt = SPOTS.present.tv
  // the visitor holds the guest phone: the device moves from the coffee table into his hands
  {
    const v = byId.visitor
    const holder = new THREE.Group()
    holder.position.set(0, 0.32, 0.31)
    v.body.spine.add(holder)
    v.phoneHolder = holder
    office.attachDevice('phone-guest', holder)
  }

  // speech bubbles
  for (const p of people) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'bubble'
    el.dataset.pid = p.id
    el.innerHTML = '<i class="ic" aria-hidden="true"></i><span class="bt"><b></b><span></span></span>'
    const o = new CSS2DObject(el)
    o.center.set(0.5, 1)
    group.add(o)
    p.bubble = { el, o }
  }

  let net = null, level = 'standard', sender = null, selected = null, hovered = null
  const ctx = {
    errandsOk: true,
    printWorks: () => !!net && net.trace('pc-1', 'printer.cedar.lan', 'print').ok,
    glanceTarget: (p) => {
      const others = people.filter((o) => o !== p && o.pos.distanceTo(p.pos) < 3.2)
      const o = others[Math.floor(p.rand() * others.length)]
      return o ? o.headWorld() : null
    },
  }

  // --- network → moods ---
  const STAFF = ['pc-1', 'pc-2', 'pc-3', 'pc-4']
  function evalTasks(p) {
    const d = p.def
    const out = []
    for (const [target, svc, app] of d.tasks) {
      let tr = null
      if (d.device) tr = net.trace(d.device, target, svc)
      else if (d.proxy) {
        // colleagues on spare staff ports: hit only by faults that take out the staff network as a whole
        const live = STAFF.filter((id) => net.s.hosts[id]?.up && net.s.links[id]?.up)
        const fails = live.map((id) => net.trace(id, target, svc)).filter((x) => !x.ok)
        tr = fails.length >= Math.max(3, live.length - 1) && fails.length ? fails[0] : { ok: true }
      }
      if (tr) out.push({ target, svc, app, ok: tr.ok, trace: tr })
    }
    return out
  }
  function update(netNow, levelNow, mission) {
    net = netNow
    level = levelNow ?? level
    sender = mission ? BY_NAME[mission.ticket?.from] ?? null : null
    for (const p of people) {
      const was = p.mood.stuck
      const tasks = evalTasks(p)
      const bad = tasks.find((x) => !x.ok)
      const wifi = p.def.device && DEVICE[p.def.device]?.link?.type === 'wifi'
      p.mood = { stuck: !!bad, tasks, worst: bad ? { ...symptom(bad.trace, bad.svc, wifi, bad.app), task: bad } : null }
      p.callingIT = !!bad && p.id === sender
      if (was && !bad) p.relief = 1
      if (!was && bad && p.act?.do === 'pose') p.act.t = p.act.dur // react straight away
    }
    redrawScreens()
    refreshBubbles(true)
  }

  // --- screens ---
  const lastScreen = {}
  function screenFor(p) {
    const d = p.def
    const id = d.device ?? d.seat
    if (!id) return null
    const hostUp = d.device ? net.s.hosts[d.device]?.up !== false : true
    const cfg = d.device ? net.config(d.device) : null
    const w = p.mood.worst
    const wifi = d.device && DEVICE[d.device]?.link?.type === 'wifi'
    let netState = 'ok'
    if (d.device) { const h = net.health()[d.device]; netState = h?.state === 'ok' ? 'ok' : h?.state === 'warn' ? 'warn' : 'down' }
    if (w?.cat === 'internet' || w?.cat === 'dns') netState = 'warn'
    const app = w ? w.task.app === 'print' ? (d.apps[0] ?? 'ledgerly') : w.task.app : d.apps[Math.floor((performance.now() / 20000 + d.id.length) % Math.max(1, d.apps.length))] ?? 'sheet'
    const view = { off: !hostUp, app, error: w ? { ...w.error } : null, net: netState, wifi, seed: d.id.length * 7, clock: '09:41' }
    if (w?.task.app === 'print') view.error.where = 'dialog'
    if (cfg?.source === 'apipa') view.toast = { title: 'No internet access', sub: `${cfg.ip} · self-assigned` }
    else if (w?.cat === 'link') view.toast = { title: wifi ? 'Not connected' : 'Network cable unplugged', sub: wifi ? 'No Wi-Fi networks joined' : 'Ethernet · media disconnected' }
    return { id, view }
  }
  function redrawScreens() {
    for (const p of people) {
      const s = screenFor(p)
      if (!s) continue
      const key = JSON.stringify(s.view)
      if (lastScreen[s.id] === key) continue
      lastScreen[s.id] = key
      office.drawScreen(s.id, s.view)
    }
  }
  setInterval(() => net && redrawScreens(), 20000)

  // --- bubbles ---
  function bubbleText(p) {
    const w = p.mood.worst
    if (p.relief > 0 || p.act?.pose === 'relief') return { mood: 'happy', text: ['It works again!', 'Back online. Thanks!', 'Resolved.'][LV[level]] }
    if (p.callingIT && w && (p.act?.pose === 'phone')) return { mood: 'call', text: ['Calling IT…', 'On the phone to IT…', 'Escalating to IT…'][LV[level]] }
    if (w) return { mood: 'stuck', text: w.say[LV[level]] }
    return null
  }
  function refreshBubbles(force) {
    for (const p of people) {
      const b = bubbleText(p)
      const show = !!b || p.id === selected || p.id === hovered
      const el = p.bubble.el
      el.hidden = !show
      if (!show) continue
      const mood = b?.mood ?? 'idle'
      const txt = b?.text ?? p.def.role
      if (force || el.dataset.mood !== mood || el._txt !== txt) {
        el.dataset.mood = mood
        el.querySelector('b').textContent = p.def.name.split(' ')[0]
        el.querySelector('.bt span').textContent = txt
        el._txt = txt
      }
      el.classList.toggle('is-sel', p.id === selected)
    }
  }

  // --- frame ---
  const camPos = V()
  let bubbleTick = 0
  function frame(dt, t, camera) {
    for (const p of people) p.update(dt, t, ctx)
    camera.getWorldPosition(camPos)
    bubbleTick += dt
    const tick = bubbleTick > 0.25
    if (tick) { bubbleTick = 0; refreshBubbles(false) }
    for (const p of people) {
      const hw = p.headWorld()
      p.bubble.o.position.copy(hw).add(V(0, 0.24, 0))
      if (tick) p.bubble.el.classList.toggle('far', hw.distanceTo(camPos) > 19 && p.id !== selected && p.id !== hovered)
    }
  }

  return {
    people, byId, group,
    update, frame,
    setLevel: (l) => { level = l; refreshBubbles(true) },
    select: (id) => { selected = id; refreshBubbles(true) },
    hover: (id) => { if (hovered !== id) { hovered = id; refreshBubbles(true) } },
    anchor: (id) => byId[id]?.root.getWorldPosition(V()) ?? null,
    head: (id) => byId[id]?.headWorld() ?? null,
    facing: (id) => byId[id]?.fwd.clone() ?? V(0, 0, 1),
    mood: (id) => byId[id]?.mood,
  }
}
