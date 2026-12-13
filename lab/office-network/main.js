// The Office Network
// A real office in 3D, full of people trying to get their work done. Help-desk tickets on the left, the thing (or
// person) you clicked on the right, and a test bar at the bottom that sends a packet across the floor and tells you,
// step by step, where it got and why it stopped.
import { Network, maskOf } from './shared/net.js'
import { DEVICE, DEVICES, VLANS, ROOMS, ZONES, COMPANY } from './shared/scenario.js'
import { MISSIONS, MISSION, goalStatus, CHAOS, runChecks, SENT, TRIED } from './shared/missions.js'
import { explainStep, DEVICE_TEXT, CONCEPTS } from './shared/explain.js'
import { $, esc, at, bindLevels, nameOf, traceRows, toast, markDone, doneMissions, resetDone, reduced, applyInlineStyles } from './shared/ui.js'
import { createOffice } from './office.js'
import { createPeople, PERSON, BY_NAME, CREW } from './people.js'
import { createGrowth, MILESTONES } from './growth.js'
import { WITNESS, CHAT, SAY_APP } from './shared/witness.js'
import { makeRandomTicket, workChecks, passes } from './shared/random.js'
import { renderMap, traceMarks } from './map.js'

const LV = { basic: 0, standard: 1, engineer: 2 }
const S = { level: 'standard', mission: null, hints: 0, selected: null, port: null, celebrated: false, running: false, concept: null, lastTrace: null, nudge: false, progress: { at: 0, n: 0 },
  // wrong fixes: what worked when the ticket opened, what has broken since (key → since), and everything broken at some point
  base: new Set(), damage: new Map(), damageEver: new Set(),
  asked: {}, // person id → [{ q, a }] answers they gave this ticket
  map: false, seen: { edges: new Map(), nodes: new Map() }, lastMarks: null, health: null }
const t3 = (arr) => arr[LV[S.level]]

// UI words that change with the level, so Basic never meets jargon cold.
const TX = {
  test: ['Try it', 'Test', 'Probe'],
  send: ['Send', 'Send', 'Run'],
  from: ['From', 'From', 'src'],
  to: ['To', 'To', 'dst'],
  brief: ['What to do', 'Your job', 'Task'],
  svc: { ping: ['Hello?', 'Ping', 'ICMP'], web: ['Website', 'Web', '443'], files: ['Files', 'Files', '445'], print: ['Print', 'Print', '9100'] },
  addr: ['Address', 'IP address', 'inet'],
  mask: ['Neighbourhood', 'Subnet mask', 'netmask'],
  gw: ['Exit (gateway)', 'Default gateway', 'gateway'],
  dns: ['Phone book', 'DNS server', 'nameserver'],
  net: ['Network', 'VLAN', 'vlan'],
  src: ['How it got it', 'Assigned by', 'source'],
  port: ['Switch socket', 'Switch port', 'switchport'],
}
const TARGETS = [
  { v: 'app.ledgerly.example', svc: 'web', label: ['The accounting website', 'app.ledgerly.example', 'app.ledgerly.example'] },
  { v: 'business.northbank.example', svc: 'web', label: ['The bank website', 'business.northbank.example', 'business.northbank.example'] },
  { v: 'files.cedar.lan', svc: 'files', label: ['The shared files', 'files.cedar.lan · file server', 'files.cedar.lan'] },
  { v: 'printer.cedar.lan', svc: 'print', label: ['The printer', 'printer.cedar.lan', 'printer.cedar.lan'] },
  { v: '1.1.1.1', svc: 'ping', label: ['The internet, by number', '1.1.1.1 · public DNS by IP', '1.1.1.1'] },
  { v: '10.10.10.1', svc: 'ping', label: ['The firewall', '10.10.10.1 · staff gateway', '10.10.10.1'] },
  { v: 'custom', svc: null, label: ['Something else…', 'Custom name or IP…', 'custom…'] },
]
const SOURCES = ['pc-reception', 'pc-1', 'pc-2', 'pc-3', 'pc-4', 'lap-partner', 'phone-guest', 'nas', 'prn']
const ICON = {
  pc: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></svg>',
  laptop: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/></svg>',
  server: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/></svg>',
  printer: '<svg viewBox="0 0 24 24"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/></svg>',
  switch: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 12h.01M10 12h.01M13 12h.01M16 12h.01"/></svg>',
  firewall: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>',
  ap: '<svg viewBox="0 0 24 24"><path d="M5 10a10 10 0 0 1 14 0M8 13a6 6 0 0 1 8 0M11 16a2 2 0 0 1 2 0"/><path d="M12 19h.01"/></svg>',
  modem: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="9" rx="2"/><path d="M8 14h.01M11 14h.01M17 9V5"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 0 1 17.5 18z"/></svg>',
  person: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/></svg>',
}
// What each kind of work is called at each level, for the person card.
const WORK = {
  ledgerly: ['Open the accounting website', 'Ledgerly (cloud accounting)', 'https → app.ledgerly.example'],
  bank: ['Open the bank website', 'NorthBank business portal', 'https → business.northbank.example'],
  files: ['Open the shared folders', 'Shared drive on the file server', 'smb → files.cedar.lan'],
  print: ['Print something', 'Print to the office printer', 'raw 9100 → printer.cedar.lan'],
  news: ['Browse the internet', 'Browse the web (guest Wi-Fi)', 'https → internet (guest VLAN)'],
}
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>'
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const KIND_CONCEPTS = { pc: ['ip', 'dhcp', 'gateway', 'dns', 'apipa'], laptop: ['dhcp', 'vlan', 'apipa'], phone: ['vlan', 'firewall'], server: ['ip', 'subnet', 'gateway'], printer: ['ip', 'subnet', 'vlan'], switch: ['vlan', 'trunk', 'arp'], firewall: ['gateway', 'dhcp', 'dns', 'nat', 'firewall'], ap: ['vlan', 'trunk'], modem: ['nat'], cloud: ['dns', 'nat'] }

// ---------- boot ----------
const net = new Network()
const office = createOffice($('stage'), { reduced })
const people = createPeople(office)
office.setPersonAnchor((id) => people.anchor(id))
office.onFrame((dt, t, cam) => people.frame(dt, t, cam))
office.update(net, net.health(), S.level)
people.update(net, S.level, null)
office.start()
const growth = createGrowth(office, { reduced })
growth.set(doneMissions().size, { animate: false })
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')))
if (!reduced) { office.camera.position.set(26, 15, 28); office.flyTo(null, 3.2) }

// the intro's numbers come from the data, so they can't drift from it
$('st-people').textContent = CREW.length
$('st-devices').textContent = DEVICES.length
$('st-tickets').textContent = MISSIONS.length

const levels = bindLevels((l) => { S.level = l; people.setLevel(l); renderAll() })

// ---------- render everything that depends on the level or the network ----------
function onNetChange() {
  const health = net.health()
  S.health = health
  office.update(net, health, S.level)
  people.update(net, S.level, MISSION[S.mission])
  const states = Object.values(health).map((h) => h.state)
  document.body.dataset.health = states.includes('down') ? 'down' : states.includes('warn') ? 'warn' : 'ok'
  trackDamage()
  renderTicket()
  if (S.selected) renderInspector()
  if (S.map) drawMap()
  checkComplete()
}

// ---------- wrong fixes have consequences ----------
// When a ticket opens we note everyone whose work goes through. A change that stops one of them is a new problem:
// they complain, it joins the ticket, and the ticket can't close until it's put right.
const WORK_CHECKS = workChecks()
function snapshotBase() {
  S.base = new Set(WORK_CHECKS.filter((c) => passes(net, c)).map((c) => c.key))
  S.damage = new Map()
  S.damageEver = new Set()
}
const damaged = () => (MISSION[S.mission] ? WORK_CHECKS.filter((c) => S.base.has(c.key) && !passes(net, c)) : [])
function trackDamage() {
  if (!MISSION[S.mission] || S.celebrated) { S.damage.clear(); return }
  const now = damaged()
  const keys = new Set(now.map((c) => c.key))
  for (const k of [...S.damage.keys()]) if (!keys.has(k)) S.damage.delete(k)
  for (const c of now) {
    if (S.damage.has(c.key)) continue
    S.damage.set(c.key, performance.now())
    // a short grace period: re-plugging a cable breaks things for a moment on purpose
    setTimeout(() => {
      if (!S.damage.has(c.key) || S.damageEver.has(c.key)) return
      // everyone hit by the same change speaks up together
      const fresh = WORK_CHECKS.filter((x) => S.damage.has(x.key) && !S.damageEver.has(x.key))
      for (const x of fresh) S.damageEver.add(x.key)
      const g = harmGroups(fresh)[0]
      const what = g.iso ? t3(['Guests can open our private files now!', 'The guest network can reach the file server again.', 'guest → files permitted (regression)']) : harmSay(g.checks[0])
      const names = g.checks.map((x) => PERSON[x.pid].name.split(' ')[0])
      toast(`${names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(' and ')}: “${what}”`, 'bad')
      renderTicket()
    }, 2200)
  }
}
function harmSay(c) {
  const app = SAY_APP[c.app]?.[0] ?? 'it'
  return c.app === 'print' ? 'Printing just stopped working!' : `${app.charAt(0).toUpperCase() + app.slice(1)} just stopped working for me!`
}
/** Damage grouped by what broke (“the shared files”), not by person, so one mistake is one line. */
function harmGroups(checks) {
  const by = new Map()
  for (const c of checks) { const k = c.expectFail ? 'iso' : c.app; if (!by.has(k)) by.set(k, { key: k, iso: !!c.expectFail, checks: [] }); by.get(k).checks.push(c) }
  return [...by.values()]
}
function harmLabel(g) {
  const c = g.checks[0]
  const names = g.checks.map((x) => PERSON[x.pid].name.split(' ')[0])
  const name = list(names)
  if (c.expectFail) return t3(['Keep guests out of the office files again', 'Guests can reach files.cedar.lan: block them again', 'regression: guest → files permitted'])
  const what = { ledgerly: ['open the accounting website', 'reach Ledgerly', 'https → ledgerly'], bank: ['open the bank website', 'reach the bank portal', 'https → bank'], files: ['open the shared files', 'reach files.cedar.lan', 'smb → files'], print: ['print', 'print', '9100 → printer'], news: ['get online', 'browse the web', 'guest https'] }[c.app]
  return t3([`You broke this: ${name} can’t ${what[0]} any more`, `Collateral: ${name} can no longer ${what[1]}`, `regression: ${g.checks.map((x) => PERSON[x.pid].device).join(', ')} ${what[2]}`])
}
net.on(onNetChange)

function renderAll() {
  office.update(net, net.health(), S.level)
  people.update(net, S.level, MISSION[S.mission])
  renderTestbar()
  renderTicket()
  if (S.selected) renderInspector()
  if (S.lastTrace && !$('result').hidden) renderResult(S.lastTrace, S.shownSteps ?? S.lastTrace.steps.length, S.pick)
  if (!$('missions').hidden) renderMissions()
  $('done-count').textContent = `${doneMissions().size}/${MISSIONS.length}`
  drawMap()
}

// ---------- layout: who is on top, and how much of the floor is still in view ----------
const phone = matchMedia('(max-width: 599px)')
const narrow = matchMedia('(max-width: 860px), (max-height: 500px)')
// a phone on its side: wide enough for side panels, too short to show two of them and the floor
const short = matchMedia('(max-height: 500px) and (min-width: 600px)')
const shown = (el) => !el.hidden && getComputedStyle(el).display !== 'none'
/** Measure the bars, publish their sizes to CSS, and tell the camera which part of the screen is still free. */
function layout() {
  const root = document.documentElement.style
  const W = innerWidth, H = innerHeight
  const top = Math.round(document.querySelector('.topbar').getBoundingClientRect().bottom + 8)
  root.setProperty('--top', `${top}px`)
  const tb = $('testbar'), res = $('result'), insp = $('inspector'), tk = $('ticket')
  const tbOn = shown(tb)
  const tbTop = tbOn ? Math.round(parseFloat(getComputedStyle(tb).bottom) + tb.offsetHeight) : 0
  root.setProperty('--tb', `${tbTop}px`)
  const resOn = shown(res)
  root.setProperty('--rs', `${resOn ? Math.round(res.offsetHeight + 8) : 0}px`)
  if (S.map) placeMap(W, H, top, tbTop, resOn ? res.offsetHeight + 8 : 0)
  if (!narrow.matches || document.body.classList.contains('pre')) return office.setInsets({ top: 0, right: 0, bottom: 0, left: 0 })
  const open = !tk.classList.contains('collapsed')
  const tr = tk.getBoundingClientRect()
  const inset = { top, right: 0, left: 0, bottom: tbTop + (resOn ? res.offsetHeight + 8 : 0) }
  if (phone.matches) {
    if (open) return // the ticket covers the floor: leave the camera where it was
    inset.top = Math.round(tr.bottom + 6)
    if (shown(insp)) inset.bottom = Math.round(H - insp.getBoundingClientRect().top + 6)
  } else {
    const ir = shown(insp) ? insp.getBoundingClientRect() : null
    if (ir) inset.right = Math.round(W - ir.left)
    if (ir && H - tr.bottom - inset.bottom > H * 0.25) inset.top = Math.round(tr.bottom + 6)
    else if (!ir && open) inset.left = Math.round(tr.right)
    else if (!open) inset.top = Math.round(tr.bottom + 6)
  }
  office.setInsets(inset)
}
// ---------- network map ----------
/** Fit the map into the space the ticket, inspector and bottom bars leave. */
function placeMap(W, H, top, tbTop, resH) {
  const tk = $('ticket'), insp = $('inspector')
  const tr = tk.getBoundingClientRect()
  const open = !tk.classList.contains('collapsed')
  let t = top, l = 14, r = 14, b = tbTop + resH + 10
  if (shown(tk)) { if (open && !narrow.matches) l = Math.round(tr.right + 10); else t = Math.max(t, Math.round(tr.bottom + 8)) }
  if (shown(insp)) { const ir = insp.getBoundingClientRect(); if (phone.matches) b = Math.max(b, Math.round(H - ir.top + 8)); else r = Math.round(W - ir.left + 10) }
  // too little room left to read it: keep the map whole and let the result or inspector sit over it until they close
  if (H - t - b < 300) b = tbTop + 10
  const st = $('map').style
  const was = [st.top, st.left, st.right, st.bottom].join()
  Object.assign(st, { top: `${t}px`, left: `${l}px`, right: `${r}px`, bottom: `${b}px` })
  if (was !== [st.top, st.left, st.right, st.bottom].join()) drawMap()
}
function drawMap() {
  if (!S.map) return
  renderMap($('map'), net, { level: S.level, seen: S.seen, last: S.lastMarks, sel: S.selected, health: S.health ?? net.health() })
}
function setMap(on) {
  S.map = on
  $('map').hidden = !on
  $('btn-map').setAttribute('aria-pressed', on)
  document.body.classList.toggle('mapping', on)
  if (on && (phone.matches || narrow.matches || short.matches) && !$('ticket').classList.contains('collapsed')) setTicketOpen(false, true)
  layout()
  drawMap()
}
$('btn-map').addEventListener('click', () => setMap(!S.map))
$('map-close').addEventListener('click', () => setMap(false))
$('map').addEventListener('click', (e) => { const n = e.target.closest('[data-id]'); if (n) { openInspector(n.dataset.id); drawMap() } })
$('map').addEventListener('keydown', (e) => { const n = e.target.closest('[data-id]'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openInspector(n.dataset.id); drawMap() } })

/** On a phone only one sheet shows at a time: 'ticket', 'inspector', 'result' or 'none'. */
function setFront(f) {
  document.body.dataset.front = f
  // phones show one sheet at a time; on tablets the inspector and an open ticket would cover the whole floor
  if (((phone.matches || short.matches) && f !== 'ticket') || (narrow.matches && f === 'inspector')) setTicketOpen(false, true)
  layout()
}
const sheetBehind = () => (S.sheet === 'result' && !$('result').hidden ? 'result' : S.selected ? 'inspector' : !$('result').hidden ? 'result' : 'none')
function setTicketOpen(open, quiet) {
  $('ticket').classList.toggle('collapsed', !open)
  $('t-collapse').setAttribute('aria-expanded', open)
  $('t-collapse').title = open ? 'Collapse' : 'Expand'
  if (!quiet) setFront(open ? 'ticket' : sheetBehind())
}
const ro = new ResizeObserver(() => layout())
for (const el of [document.querySelector('.topbar'), $('testbar'), $('result'), $('ticket'), $('inspector')]) ro.observe(el)
addEventListener('resize', layout)

// ---------- tickets ----------
// random tickets: unlocked once all the written ones are closed; each one is freshly generated
const RKEY = 'onl-random-v1'
const randomClosed = () => { try { return +localStorage.getItem(RKEY) || 0 } catch { return 0 } }
const allClosed = () => MISSIONS.every((m) => doneMissions().has(m.id))

function startMission(id) {
  if (id === 'random') MISSION.random = makeRandomTicket(randomClosed())
  S.mission = id
  S.asked = {}
  S.seen = { edges: new Map(), nodes: new Map() }
  S.lastMarks = null
  S.hints = 0
  S.nudge = false
  S.progress = { at: performance.now(), n: 0 }
  S.celebrated = false
  SENT.clear()
  TRIED.clear()
  closeResult()
  const m = MISSION[id]
  net.reset(m?.setup)
  snapshotBase()
  if (S.map) drawMap()
  if (m) {
    const [src, target, svc] = m.goals.find((g) => g.test)?.test ?? [m.focus[0], 'app.ledgerly.example', 'web']
    if (SOURCES.includes(src)) { $('tb-from').value = src; setTarget(target, svc) }
    openInspector(null)
    office.flyTo(null)
  } else {
    office.flyTo(null)
  }
  renderTicket()
  document.body.classList.remove('pre')
  setTicketOpen(true)
}

function renderTicket() {
  const m = MISSION[S.mission]
  const sandbox = S.mission === 'sandbox'
  if (!m) { $('t-prog').textContent = ''; $('ticket').classList.remove('has-nudge') }
  $('t-mail').hidden = !m
  $('t-hints-wrap').hidden = !m
  $('t-sandbox').hidden = !sandbox
  $('t-brief-h').textContent = t3(TX.brief)
  if (sandbox) {
    $('t-type').textContent = 'Sandbox'; $('t-type').dataset.type = 'Sandbox'
    $('t-num').textContent = ''
    $('t-diff').textContent = 'Free play'
    $('t-title').textContent = t3(['Play with the office', 'Sandbox: break it, then fix it', 'Sandbox · fault injection'])
    $('t-brief').textContent = t3([
      'Nothing is broken yet. Press “Break something” and the office will quietly go wrong somewhere. Use the health checks and tests to find out what, then fix it.',
      'A healthy office. “Break something” injects a random, realistic fault without telling you what it is. The health checks show symptoms; the tests show causes.',
      'Clean baseline. Inject a random fault, triage from the synthetic checks, isolate with traces, remediate.',
    ])
    $('t-goals').parentElement.hidden = true
    renderChecks()
  } else if (m) {
    $('t-goals').parentElement.hidden = false
    $('t-type').textContent = m.type; $('t-type').dataset.type = m.type
    $('t-num').textContent = `#${String(1040 + m.n)}`
    $('t-diff').textContent = `${m.difficulty} · ~${m.minutes} min`
    $('t-title').textContent = at(m.title, S.level)
    const [first, last] = m.ticket.from.split(' ')
    $('t-avatar').textContent = first[0] + (last?.[0] ?? '')
    $('t-from').textContent = m.ticket.from
    $('t-findp').hidden = !BY_NAME[m.ticket.from]
    $('t-findp').textContent = t3([`Go and ask ${first}`, `Ask ${first} about it`, `interview ${first.toLowerCase()}`])
    $('t-role').textContent = m.ticket.role
    $('t-time').textContent = m.ticket.time
    $('t-msg').textContent = m.message
    $('t-prio').textContent = m.ticket.priority
    $('t-prio').dataset.p = m.ticket.priority
    $('t-brief').textContent = at(m.brief, S.level)
    const goals = goalStatus(net, m)
    const harm = harmGroups(WORK_CHECKS.filter((c) => S.damage.has(c.key) && S.damageEver.has(c.key)))
    $('t-goals').innerHTML = goals.map((g) => `<li class="goal${g.done ? ' done' : ''}"><span class="box">${CHECK}</span><span>${esc(at(g.label, S.level))}</span>${g.test ? `<button type="button" data-test="${esc(g.test.join('|'))}">${esc(t3(TX.test))}</button>` : '<i></i>'}</li>`).join('') +
      harm.map((g) => { const c = g.checks[0]; return `<li class="goal harm"><span class="box">${CROSS}</span><span>${esc(harmLabel(g))}</span><button type="button" data-test="${esc([c.src, c.target, c.svc].join('|'))}">${esc(t3(TX.test))}</button></li>` }).join('')
    const allDone = goals.every((g) => g.done) && !S.damage.size
    $('t-prog').textContent = `${goals.filter((g) => g.done).length}/${goals.length}${harm.length ? ` · ${harm.length}✕` : ''}`
    $('t-prog').classList.toggle('all', allDone)
    $('ticket').classList.toggle('has-nudge', !!S.nudge && left0(m) > 0 && !allDone)
    $('t-hints').innerHTML = m.hints.slice(0, S.hints).map((h, i) => `<li${i === m.hints.length - 1 ? ' class="answer"' : ''}>${esc(at(h, S.level))}${h.show ? `<button type="button" class="link show" data-show="${esc(h.show)}">${esc(t3(['Show me', 'Show me', 'Go']))} →</button>` : ''}</li>`).join('')
    const left = m.hints.length - S.hints
    $('t-hint').hidden = left <= 0 || allDone
    $('t-hint').textContent = left === 1 ? t3(['Show me exactly what to do', 'Show me the answer', 'Show solution']) : S.hints ? t3(['I’m still stuck: another hint', 'Another hint', 'Next hint']) : t3(['Stuck? Get a hint', 'Show a hint', 'Hint'])
    $('t-hint').classList.toggle('nudge', !!S.nudge && left > 0 && !allDone)
    $('t-hint-more').hidden = left > 0 || allDone
    $('t-hint-more').textContent = t3(['That last hint is the whole answer. Follow its steps one at a time, and use “Show me” to jump to the right place.', 'The last hint is the full solution. “Show me” takes you straight there.', 'Solution shown above.'])
  } else {
    $('t-goals').parentElement.hidden = true
    $('t-type').textContent = 'Explore'; $('t-type').dataset.type = 'Sandbox'
    $('t-num').textContent = ''
    $('t-diff').textContent = COMPANY.floor
    $('t-title').textContent = t3(['Walk around the office', 'Explore the office network', 'Explore · baseline config'])
    $('t-brief').textContent = t3([
      'Everything works right now. Click on any computer, the printer, or the cabinet in the server closet to see what it does. Use the bar at the bottom to send a message from one device to another and watch it travel.',
      'A healthy small office: three VLANs, a firewall doing DHCP, DNS and NAT, a core switch and two Wi-Fi access points. Click any device to inspect it, or send a test from the bar below.',
      'Baseline: VLAN 10/20/30, fw-01 router-on-a-stick, sw-core-01 access + trunks, two APs. Inspect any node or trace from the bar.',
    ])
  }
  // change log
  const log = net.log.filter((l) => l.text).slice(-6)
  $('t-changes').hidden = !log.length
  $('t-log').innerHTML = log.map((l) => `<li>${esc(l.text)}</li>`).join('')
}

const left0 = (m) => m.hints.length - S.hints

function renderChecks() {
  const res = runChecks(net)
  $('sb-checks').innerHTML = res.map((c) => `<li class="check${c.pass ? '' : ' fail'}"><i></i><span>${esc(at(c.label, S.level))}</span><button type="button" data-test="${esc(c.test.join('|'))}">${esc(t3(TX.test))}</button></li>`).join('')
}

function checkComplete() {
  const m = MISSION[S.mission]
  if (!m || S.celebrated) return
  if (goalStatus(net, m).every((g) => g.done) && !damaged().length) {
    S.celebrated = true
    let fresh = []
    if (m.random) { try { localStorage.setItem(RKEY, String(randomClosed() + 1)) } catch {} }
    else { markDone(m.id); fresh = growth.set(doneMissions().size) }
    $('done-count').textContent = `${doneMissions().size}/${MISSIONS.length}`
    setTimeout(() => showDebrief(m, fresh), S.running ? 2600 : 900)
  }
}

/** The ticket to offer after this one: the next open one, then any open one, then a random one. */
function nextAfter(m) {
  const done = doneMissions()
  const idx = MISSIONS.findIndex((x) => x.id === m.id)
  const open = MISSIONS.slice(idx + 1).find((x) => !done.has(x.id)) ?? MISSIONS.find((x) => !done.has(x.id))
  return open?.id ?? 'random'
}

function showDebrief(m, fresh = []) {
  $('d-title').textContent = at(m.title, S.level)
  $('d-text').textContent = at(m.debrief, S.level)
  const broke = harmGroups(WORK_CHECKS.filter((c) => S.damageEver.has(c.key))).length
  $('d-harm').dataset.kind = broke ? 'bad' : 'ok'
  $('d-harm').textContent = broke
    ? t3([`Along the way you broke ${broke} thing${broke > 1 ? 's' : ''} for other people, then put ${broke > 1 ? 'them' : 'it'} right. Next time, test what else uses a setting before you change it.`, `${broke} collateral fault${broke > 1 ? 's' : ''} along the way, all reverted. Check what else depends on a setting before changing it.`, `${broke} regression${broke > 1 ? 's' : ''} introduced and fixed. Assess blast radius before changing shared config.`])
    : t3(['A clean fix: nothing else broke along the way.', 'Clean fix: no collateral damage.', 'No regressions.'])
  const g = fresh[fresh.length - 1]
  const nx = m.random ? null : growth.next(doneMissions().size)
  $('d-grow').hidden = !g && !nx
  $('d-grow').innerHTML = g
    ? `<span class="d-grow-ic" aria-hidden="true">✦</span><span><b>${esc(t3(g.name))}</b>${esc(t3(g.text))}</span><button type="button" class="btn small ghost" id="d-grow-show">${esc(t3(['Show me', 'Show me', 'Go']))}</button>`
    : nx ? `<span class="d-grow-ic dim" aria-hidden="true">✦</span><span><small>${esc(t3([`Close ${nx.at - doneMissions().size} more and the office will change again.`, `${nx.at - doneMissions().size} more ticket${nx.at - doneMissions().size > 1 ? 's' : ''} until the next office upgrade.`, `next unlock in ${nx.at - doneMissions().size}`]))}</small></span>` : ''
  if (g) $('d-grow-show').onclick = () => { closeModal('debrief'); openInspector(null); growth.show(g) }
  const kinds = [...new Set(m.focus.map((id) => DEVICE[id]?.kind).filter(Boolean))]
  const cs = (m.learn ?? [...new Set(kinds.flatMap((k) => KIND_CONCEPTS[k] ?? []))]).slice(0, 5)
  $('d-learned').innerHTML = cs.map((c) => `<span class="concept">${esc(CONCEPTS[c].name[LV[S.level]])}</span>`).join('')
  const next = nextAfter(m)
  $('d-next').textContent = next !== 'random' ? 'Next ticket' : m.random ? 'Another random ticket' : 'Try a random ticket'
  $('d-next').onclick = () => { closeModal('debrief'); startMission(next) }
  openModal('debrief')
}

function renderMissions() {
  const done = doneMissions()
  const GROUP = { 'Super easy': ['First day: one thing to spot', 'Super easy', 'L1 basics'], Easy: ['Easy', 'Easy', 'Easy'], Medium: ['Getting the hang of it', 'Medium', 'Medium'], Hard: ['Hard: think it through', 'Hard', 'Hard'] }
  let lastDiff = null
  $('m-grid').innerHTML = MISSIONS.map((m) => { const head = m.difficulty !== lastDiff ? (lastDiff = m.difficulty, (() => { const all = MISSIONS.filter((x) => x.difficulty === m.difficulty); return `<li class="m-head"><h3>${esc(t3(GROUP[m.difficulty] ?? [m.difficulty, m.difficulty, m.difficulty]))}</h3><span>${all.filter((x) => done.has(x.id)).length}/${all.length} ${esc(t3(['closed', 'closed', 'closed']))}</span></li>` })()) : ''; return head + `<li><button type="button" class="mc${S.mission === m.id ? ' active' : ''}" data-mission="${m.id}">
      <span class="top"><span class="chip" data-type="${m.type}">${m.type}</span>#${1040 + m.n} · ${m.difficulty}${done.has(m.id) ? `<span class="done">${CHECK}Closed</span>` : ''}</span>
      <h3>${esc(at(m.title, S.level))}</h3>
      <p>${esc(at(m.brief, S.level))}</p>
      <span class="who">${esc(m.ticket.from)} · ${esc(m.ticket.role)}</span>
    </button></li>` }).join('') +
    (() => { const unlocked = MISSIONS.every((m) => done.has(m.id)); const n = randomClosed(); return `<li><button type="button" class="mc random${unlocked ? '' : ' locked'}" data-mission="random"${unlocked ? '' : ' disabled aria-disabled="true"'}><span class="top"><span class="chip" data-type="Fix">Random</span>${unlocked ? (n ? `${n} closed` : 'Endless') : `${done.size}/${MISSIONS.length}`}</span><h3>${esc(t3(['A random ticket', 'Random ticket', 'Random fault']))}</h3><p>${esc(unlocked ? t3(['Something different breaks every time, sometimes two things at once. Nobody tells you what.', 'A freshly generated fault (sometimes two). Scope it, trace it, fix it.', 'Generated 1–2 fault scenarios. No hints in the title.']) : t3(['Close all the tickets above to unlock endless random ones.', 'Unlocks when every ticket above is closed.', 'Locked until 26/26.']))}</p></button></li>` })() +
    (done.size ? `<li class="reopen"><button type="button" class="btn small ghost" data-act="reopen-all">${esc(t3(['Mark every ticket as not done', 'Reopen all tickets', 'Reset progress']))}</button></li>` : '') +
    `<li><button type="button" class="mc sandbox" data-mission="sandbox"><span class="top">Free play</span><h3>${esc(t3(['Sandbox: break it yourself', 'Sandbox', 'Sandbox · fault injection']))}</h3><p>${esc(t3(['A working office and a button that breaks something at random. Find it and fix it.', 'Inject random realistic faults and troubleshoot from symptoms.', 'Random fault injection; triage from synthetic checks.']))}</p></button></li>`
}

// ---------- modals ----------
let lastFocus = null
function openModal(id) { lastFocus = document.activeElement; $(id).hidden = false; $(id).querySelector('button')?.focus() }
function closeModal(id) { $(id).hidden = true; lastFocus?.focus?.() }

// ---------- inspector ----------
function openInspector(id) {
  if (!id?.startsWith('person:')) office.follow(null)
  S.selected = id
  S.port = null
  S.concept = null
  office.select(id)
  people.select(id?.startsWith('person:') ? id.slice(7) : null)
  $('inspector').hidden = !id
  if (id) renderInspector()
  if (id) { S.sheet = 'inspector'; setFront('inspector') }
  else if (document.body.dataset.front !== 'ticket') setFront(sheetBehind())
  else layout()
  drawMap()
}

function statusFor(id) {
  const h = net.health()[id] ?? { state: 'ok' }
  const d = DEVICE[id]
  if (net.s.hosts[id]) {
    const cfg = net.config(id)
    const gw = VLANS[cfg.vlan]?.gw ?? cfg.gw ?? '0.0.0.0'
    const tr = net.trace(id, gw, 'ping')
    if (tr.ok) return { state: 'ok', title: t3(['Working', 'Online', 'Up · gateway reachable']), sub: t3(['It can reach the rest of the office.', `Reaches its gateway ${gw}.`, `ICMP ${gw} ${tr.rtt?.toFixed(1)} ms`]) }
    const e = explainStep(tr.fail, S.level)
    return { state: h.state === 'ok' ? 'warn' : h.state, title: e.title, sub: e.fix ?? e.text }
  }
  if (d.kind === 'firewall') return net.wanUp() ? { state: 'ok', title: t3(['Working', 'Online · internet up', 'Up · WAN up']) } : { state: 'warn', title: t3(['No internet', 'WAN down', 'WAN down']), sub: t3(['The office can’t reach the outside world.', 'Inside traffic still works; the internet doesn’t.', 'LAN routing OK; egress down.']) }
  if (d.kind === 'ap') return net.s.aps[id].up ? (h.state === 'ok' ? { state: 'ok', title: t3(['Wi-Fi is on', 'Broadcasting 2 SSIDs', 'Up · 2 BSSIDs']) } : { state: 'down', title: t3(['Its cable has a problem', 'Uplink problem', 'Uplink down']) }) : { state: 'down', title: t3(['Switched off', 'Powered off', 'Down']) }
  if (d.kind === 'modem') return net.s.ontLink ? { state: net.s.isp.up ? 'ok' : 'warn', title: net.s.isp.up ? t3(['Working', 'Link up', 'Up · sync']) : t3(['The internet company is down', 'ISP outage', 'Upstream down']) } : { state: 'down', title: t3(['Cable unplugged', 'WAN cable disconnected', 'No carrier']) }
  if (d.kind === 'cloud') return net.s.isp.up ? { state: 'ok', title: t3(['Reachable', 'ISP up', 'Upstream OK']) } : { state: 'down', title: t3(['Outage', 'ISP outage', 'Upstream down']) }
  if (d.kind === 'switch') return { state: 'ok', title: t3(['Working', 'Online · 24 ports', 'Up']), sub: t3([`${Object.values(net.s.ports).filter((p) => net.whoIsOnPort(p.n)).length} sockets in use.`, `${Object.values(net.s.ports).filter((p) => net.whoIsOnPort(p.n)).length} ports connected.`, `${Object.values(net.s.ports).filter((p) => net.whoIsOnPort(p.n) && p.enabled).length} up/up`]) }
  return { state: h.state, title: h.state }
}

function addressCard(id) {
  const c = net.config(id)
  const d = DEVICE[id]
  const srcTxt = { dhcp: t3(['Given automatically', 'DHCP', 'dhcp']), static: t3(['Typed in by hand', 'Static', 'static']), apipa: t3(['Made up (no one gave it one)', 'Self-assigned (APIPA)', 'apipa 169.254/16']), none: t3(['None', 'None', 'none']) }[c.source]
  const rows = [
    [t3(TX.src), srcTxt, c.source === 'apipa'],
    [t3(TX.addr), c.ip ?? '—', c.source === 'apipa'],
  ]
  if (S.level !== 'basic') rows.push([t3(TX.mask), c.prefix ? (S.level === 'engineer' ? `/${c.prefix} (${maskOf(c.prefix)})` : maskOf(c.prefix)) : '—'])
  rows.push([t3(TX.gw), c.gw ?? '—'], [t3(TX.dns), c.dns ?? '—'])
  if (c.vlan) rows.push([t3(TX.net), S.level === 'basic' ? VLANS[c.vlan].plain : S.level === 'engineer' ? `${c.vlan} · ${VLANS[c.vlan].name.toLowerCase()}` : `${c.vlan} · ${VLANS[c.vlan].name}`])
  if (S.level === 'engineer') rows.push(['mac', d.mac])
  return `<section class="card"><p class="eyebrow">${t3(['Its address', 'Address', 'L3 config'])}</p><dl class="kv">${rows.map(([k, v, bad]) => `<dt>${esc(k)}</dt><dd class="${bad ? 'bad' : ''}">${esc(v)}</dd>`).join('')}</dl></section>`
}

function cableCard(id) {
  const l = net.s.links[id]
  if (!l) return ''
  if (l.type === 'wifi') {
    const ap = DEVICE[l.ap]
    return `<section class="card"><p class="eyebrow">${t3(['Wi-Fi', 'Wireless', '802.11'])}</p>
      <div class="row between"><span>${esc(t3(['Wi-Fi switched on', 'Wi-Fi enabled', 'radio']))}</span><button type="button" class="toggle" role="switch" aria-checked="${l.up}" data-act="wifi-toggle" aria-label="Wi-Fi"></button></div>
      <div class="form"><label>${esc(t3(['Wi-Fi name', 'Network (SSID)', 'SSID']))}<select data-act="ssid">${net.s.aps[l.ap].ssids.map((s) => `<option value="${s.ssid}"${s.ssid === l.ssid ? ' selected' : ''}>${s.ssid}${S.level !== 'basic' ? ` → VLAN ${s.vlan}` : ''}</option>`).join('')}</select></label></div>
      <p class="note">${esc(t3([`Connected through ${ap.plain.toLowerCase()}.`, `Associated to ${ap.name}.`, `AP ${ap.host}, uplink Gi1/0/${net.s.links[l.ap].port}`]))}</p></section>`
  }
  const portOpt = (n) => { const p = net.s.ports[n]; return `<option value="${n}">${S.level === 'engineer' ? `Gi1/0/${n}` : `Port ${n}`} · ${esc(p.desc)} · ${p.enabled ? (S.level === 'basic' ? VLANS[p.vlan]?.plain ?? '' : `VLAN ${p.vlan} ${VLANS[p.vlan]?.name ?? ''}`) : 'shut'}</option>` }
  if (!l.up || !l.port) {
    return `<section class="card"><p class="eyebrow">${t3(['Cable', 'Cable', 'Physical'])}</p>
      <p class="note">${esc(t3(['Not plugged in. Choose a socket on the switch for its cable.', 'Not connected. Patch it into a free switch port: the port’s VLAN decides which network it joins.', 'No link. Patch to a free access port.']))}</p>
      <div class="row"><select data-act="port-pick" class="grow">${net.freePorts().map(portOpt).join('')}</select><button type="button" class="btn small primary" data-act="plug">${t3(['Plug in', 'Connect', 'Patch'])}</button></div></section>`
  }
  const p = net.s.ports[l.port]
  return `<section class="card"><p class="eyebrow">${t3(['Cable', 'Cable', 'Physical'])}</p>
    <div class="row between"><span>${esc(t3([`Plugged into socket ${p.n} (${p.desc})`, `Switch port ${p.n} · ${p.desc}`, `Gi1/0/${p.n} · ${p.desc}`]))}</span><span class="zone" data-css="--zc:${VLANS[p.vlan]?.color ?? '#999'}">${esc(p.mode === 'trunk' ? 'trunk' : S.level === 'basic' ? VLANS[p.vlan]?.plain ?? '' : `VLAN ${p.vlan}`)}</span></div>
    <div class="row"><button type="button" class="btn small ghost" data-act="unplug">${t3(['Unplug', 'Unplug', 'Unpatch'])}</button><button type="button" class="btn small ghost" data-act="goto-port" data-port="${p.n}">${t3(['Show the socket', 'Open port on switch', 'Edit switchport'])}</button></div></section>`
}

function ipForm(id) {
  const h = net.s.hosts[id]
  const isClient = ['pc', 'laptop', 'phone'].includes(DEVICE[id].kind)
  if (isClient && S.level === 'basic' && h.mode === 'dhcp') return ''
  return `<section class="card"><p class="eyebrow">${t3(['Address settings', 'IP settings', 'Interface config'])}</p>
    ${isClient ? `<div class="segs" role="group"><button type="button" data-act="mode" data-mode="dhcp" aria-pressed="${h.mode === 'dhcp'}">${t3(['Automatic', 'DHCP', 'dhcp'])}</button><button type="button" data-act="mode" data-mode="static" aria-pressed="${h.mode === 'static'}">${t3(['By hand', 'Static', 'static'])}</button></div>` : ''}
    ${h.mode === 'static' ? `<div class="form">
      <label>${esc(t3(TX.addr))}<input class="mono" data-f="ip" value="${esc(h.ip ?? '')}" spellcheck="false" /></label>
      <label>${esc(t3(TX.gw))}<input class="mono" data-f="gw" value="${esc(h.gw ?? '')}" spellcheck="false" /></label>
      <label>${esc(t3(TX.dns))}<input class="mono" data-f="dns" value="${esc(h.dns ?? '')}" spellcheck="false" /></label>
      <div class="row"><button type="button" class="btn small primary" data-act="save-ip">${t3(['Save', 'Apply', 'Commit'])}</button><span class="note">${esc(t3(['Mask stays 255.255.255.0.', 'Mask is /24 (255.255.255.0).', 'prefix /24']))}</span></div>
    </div>` : ''}</section>`
}

function powerRow(id) {
  const up = net.s.hosts[id]?.up ?? net.s.aps[id]?.up
  return `<div class="row between card"><span>${esc(t3(['Switched on', 'Power', 'Power state']))}</span><button type="button" class="toggle" role="switch" aria-checked="${up}" data-act="power" aria-label="Power"></button></div>`
}

function quickTests(id) {
  const kind = DEVICE[id].kind
  const list = kind === 'server' || kind === 'printer'
    ? [['1.1.1.1', 'ping', ['Can it reach the internet?', 'Ping 1.1.1.1', 'icmp 1.1.1.1']]]
    : [['app.ledgerly.example', 'web', ['Open the accounting website', 'Web → app.ledgerly.example', '443 → app.ledgerly.example']], ['files.cedar.lan', 'files', ['Open the shared files', 'Files → files.cedar.lan', '445 → files.cedar.lan']], ['printer.cedar.lan', 'print', ['Print a test page', 'Print → printer.cedar.lan', '9100 → printer.cedar.lan']]]
  return `<section class="quick"><p class="eyebrow">${t3(['Try something from here', 'Test from this device', 'Probe from here'])}</p>${list.map(([tg, svc, lab]) => `<button type="button" data-test="${id}|${tg}|${svc}">${esc(t3(lab))}${PLAY}</button>`).join('')}</section>`
}

function conceptsRow(kind) {
  const cs = KIND_CONCEPTS[kind] ?? []
  if (!cs.length) return ''
  return `<section><p class="eyebrow">${t3(['Words worth knowing', 'Concepts', 'Concepts'])}</p><div class="concepts mt8">${cs.map((c) => `<button type="button" class="concept" data-concept="${c}" aria-expanded="${S.concept === c}">${esc(CONCEPTS[c].name[LV[S.level]])}</button>`).join('')}</div>${S.concept && cs.includes(S.concept) ? `<div class="concept-card mt8"><b>${esc(CONCEPTS[S.concept].name[LV[S.level]])}</b>${esc(CONCEPTS[S.concept][S.level])}</div>` : ''}</section>`
}

function switchBody() {
  const P = net.s.ports
  const sel = S.port
  const cell = (n) => {
    const p = P[n]
    const who = net.whoIsOnPort(n)
    const cls = !p.enabled ? 'off' : p.mode === 'trunk' ? 'trunk' : who ? '' : 'empty'
    return `<button type="button" class="port ${cls}" data-port="${n}" aria-pressed="${sel === n}" data-css="--pc:${VLANS[p.vlan]?.color ?? '#b7aea3'}" title="Port ${n} · ${esc(p.desc)}${who ? ' · ' + esc(DEVICE[who]?.name ?? who) : ''}">${n}</button>`
  }
  const odd = [], even = []
  for (let n = 1; n <= 24; n++) (n % 2 ? odd : even).push(cell(n))
  let detail = ''
  if (sel) {
    const p = P[sel]
    const who = net.whoIsOnPort(sel)
    detail = `<section class="card"><p class="eyebrow">${esc(S.level === 'engineer' ? `GigabitEthernet1/0/${sel}` : `${t3(['Socket', 'Port', 'Port'])} ${sel}`)} · ${esc(p.desc)}</p>
      <dl class="kv"><dt>${t3(['Plugged in', 'Connected', 'link'])}</dt><dd>${esc(who ? nameOf(who, S.level) : t3(['Nothing', 'Nothing', 'notconnect']))}</dd>
      <dt>${t3(['Mode', 'Mode', 'mode'])}</dt><dd>${p.mode === 'trunk' ? t3(['Carries several networks', 'Trunk (tagged)', 'trunk 802.1Q']) : t3(['One network', 'Access (one VLAN)', 'access'])}</dd></dl>
      ${p.mode === 'access' ? `<div class="segs" role="group" aria-label="VLAN">${Object.values(VLANS).map((v) => `<button type="button" data-act="port-vlan" data-vlan="${v.id}" aria-pressed="${p.vlan === v.id}">${esc(S.level === 'basic' ? v.name : `${v.id} · ${v.name}`)}</button>`).join('')}</div>`
        : `<div class="segs" role="group" aria-label="Allowed VLANs">${Object.values(VLANS).map((v) => `<button type="button" data-act="trunk-vlan" data-vlan="${v.id}" aria-pressed="${p.vlans.includes(v.id)}">${esc(`${v.id} · ${v.name}`)}</button>`).join('')}</div>`}
      <div class="row between"><span>${esc(t3(['Socket switched on', 'Port enabled', 'no shutdown']))}</span><button type="button" class="toggle" role="switch" aria-checked="${p.enabled}" data-act="port-enable" aria-label="Port enabled"></button></div>
      ${S.level === 'engineer' ? `<pre class="mono note cfg">interface Gi1/0/${sel}\n description ${esc(p.desc)}\n switchport mode ${p.mode}\n ${p.mode === 'trunk' ? `switchport trunk allowed vlan ${p.vlans.join(',')}` : `switchport access vlan ${p.vlan}`}${p.enabled ? '' : '\n shutdown'}</pre>` : ''}
    </section>`
  }
  return `<section class="card"><p class="eyebrow">${t3(['The sockets', 'Ports', 'Interface status'])}</p>
    <div class="ports">${odd.join('')}${even.join('')}</div>
    <div class="legend">${Object.values(VLANS).map((v) => `<span><i data-css="background:${v.color}"></i>${esc(S.level === 'basic' ? v.plain : `${v.id} ${v.name}`)}</span>`).join('')}<span><i data-css="background:linear-gradient(135deg,#2f7de1,#c4900f,#2f9e5a)"></i>${t3(['Shared cable', 'Trunk', 'trunk'])}</span></div>
    <p class="note">${esc(t3(['Pick a socket to see what’s plugged in and which network it’s on.', 'Select a port to change its VLAN or shut it down.', 'Select a port to edit.']))}</p></section>${detail}`
}

function firewallBody() {
  const F = net.s.fw
  const leases = net.leases()
  const dhcp = Object.entries(F.dhcp).map(([v, sc]) => {
    const used = Object.values(leases).filter((l) => l.ok && l.vlan === +v).length
    const full = Object.values(leases).some((l) => l.code === 'dhcp-pool-full' && l.vlan === +v)
    const size = Math.max(0, (sc.end.split('.')[3] ?? 0) - (sc.start.split('.')[3] ?? 0) + 1)
    return `<div class="card" data-vlan="${v}"><div class="row between"><span class="zone" data-css="--zc:${VLANS[v].color}">${esc(S.level === 'basic' ? VLANS[v].plain : `VLAN ${v} · ${VLANS[v].name}`)}</span><button type="button" class="toggle" role="switch" aria-checked="${sc.on}" data-act="dhcp-on" data-vlan="${v}" aria-label="DHCP on"></button></div>
      ${sc.on ? `<div class="form"><label>${t3(['First address', 'Pool start', 'start'])}<input class="mono" data-f="start" value="${esc(sc.start)}" /></label><label>${t3(['Last address', 'Pool end', 'end'])}<input class="mono" data-f="end" value="${esc(sc.end)}" /></label>
      <div class="row between"><span class="note">${full ? `<b class="badtxt">${t3(['All handed out!', 'Pool exhausted', 'EXHAUSTED'])}</b> · ` : ''}${used} ${t3(['of', 'of', '/'])} ${size} ${t3(['in use', 'leased', 'bound'])}</span><button type="button" class="btn small ghost" data-act="save-dhcp" data-vlan="${v}">${t3(['Save', 'Apply', 'Commit'])}</button></div></div>` : `<p class="note">${esc(t3(['Not handing out addresses here.', 'DHCP off for this VLAN (servers use static IPs).', 'scope disabled']))}</p>`}</div>`
  }).join('')
  const zoneLab = (z) => (z === 'any' ? t3(['Anyone', 'Any', 'any']) : esc(ZONES[z]?.name ?? z))
  const rules = F.rules.map((r, i) => `<li class="rule${S.lastTrace?.fail?.data?.rule?.id === r.id ? ' hot' : ''}"><span class="id">${r.id}</span><span class="what2"><span><span class="zone" data-css="--zc:${ZONES[r.from]?.color ?? '#999'}">${zoneLab(r.from)}</span> → <span class="zone" data-css="--zc:${ZONES[r.to]?.color ?? '#999'}">${zoneLab(r.to)}</span>${r.service !== 'any' ? ` · ${r.service}` : ''}</span><small>${esc(r.note)}</small></span>
    <span class="row">${S.level === 'engineer' ? `<button type="button" class="link" data-act="rule-up" data-rule="${r.id}" aria-label="Move up"${i === 0 ? ' disabled' : ''}>↑</button>` : ''}<button type="button" class="act" data-a="${r.action}" data-act="rule" data-rule="${r.id}">${r.action === 'allow' ? t3(['LET IN', 'ALLOW', 'PERMIT']) : t3(['BLOCK', 'DENY', 'DENY'])}</button></span></li>`).join('')
  return `<section class="card"><p class="eyebrow">${t3(['Internet connection', 'WAN + NAT', 'wan0 / SNAT'])}</p>
      <dl class="kv"><dt>${t3(['Office’s public address', 'Public IP', 'wan0'])}</dt><dd>${F.wan.ip}${S.level === 'engineer' ? '/29' : ''}</dd><dt>${t3(['Status', 'WAN', 'link'])}</dt><dd class="${net.wanUp() ? '' : 'bad'}">${net.wanUp() ? t3(['Connected', 'Up', 'up']) : t3(['Down', 'Down', 'down'])}</dd></dl>
      <div class="row between"><span>${esc(t3(['Share one public address (NAT)', 'NAT (masquerade)', 'source NAT']))}</span><button type="button" class="toggle" role="switch" aria-checked="${F.nat}" data-act="nat" aria-label="NAT"></button></div></section>
    <section class="card"><p class="eyebrow">${t3(['Phone book (DNS)', 'DNS forwarder', 'dns']) }</p>
      <div class="row between"><span>${esc(t3(['Look up names for the office', 'Answer DNS for clients', 'listen udp/53']))}</span><button type="button" class="toggle" role="switch" aria-checked="${F.dns.on}" data-act="dns-on" aria-label="DNS on"></button></div>
      <div class="form"><label>${t3(['Asks the internet at', 'Upstream DNS', 'forwarder'])}<input class="mono" data-f="upstream" value="${esc(F.dns.upstream)}" /></label><div class="row"><button type="button" class="btn small ghost" data-act="save-dns">${t3(['Save', 'Apply', 'Commit'])}</button></div></div>
      <dl class="kv">${Object.entries(F.dns.records).map(([n, ip]) => `<dt class="mono">${esc(n)}</dt><dd>${esc(ip)}</dd>`).join('')}</dl></section>
    <section class="card"><p class="eyebrow">${t3(['Address-giver (DHCP)', 'DHCP scopes', 'dhcpd scopes'])}</p>${dhcp}</section>
    <section class="card"><p class="eyebrow">${t3(['Who may talk to whom', 'Firewall rules · first match wins', 'Policy (top-down, first match)'])}</p><ol class="rules">${rules}</ol>
      <p class="note">${esc(t3(['The firewall reads this list from the top and stops at the first line that fits.', 'Checked top to bottom; the first matching rule decides. Replies to allowed traffic are let back in automatically.', 'Stateful; implicit deny after r6.']))}</p></section>`
}

function apBody(id) {
  const ap = net.s.aps[id]
  const clients = Object.entries(net.s.links).filter(([, l]) => l.type === 'wifi' && l.ap === id).map(([c]) => c)
  return `<section class="card"><p class="eyebrow">${t3(['Wi-Fi names it makes', 'SSIDs', 'WLANs'])}</p><dl class="kv">${ap.ssids.map((s) => `<dt>${esc(s.ssid)}</dt><dd>${esc(S.level === 'basic' ? VLANS[s.vlan].plain : `VLAN ${s.vlan} · ${VLANS[s.vlan].name}`)}</dd>`).join('')}</dl>
    <p class="note">${esc(t3([`Connected: ${clients.map((c) => DEVICE[c].plain).join(', ') || 'nobody'}.`, `Clients: ${clients.map((c) => DEVICE[c].name).join(', ') || 'none'} · uplink port ${net.s.links[id].port} (trunk).`, `clients ${clients.map((c) => DEVICE[c].host).join(', ') || '—'} · uplink Gi1/0/${net.s.links[id].port} trunk ${net.s.ports[net.s.links[id].port].vlans?.join(',')}`]))}</p></section>${powerRow(id)}`
}

/** The camera finds a person and frames their face (and their screen, if they sit at one). */
function flyToPerson(pid) {
  const p = people.byId[pid]
  if (!p) return
  const head = p.headWorld()
  const pos = head.clone().addScaledVector(p.fwd, 2.6).addScaledVector(p.right, 1.6).add({ x: 0, y: 1.1, z: 0 })
  const look = head.clone().add({ x: 0, y: -0.22, z: 0 })
  // a narrow screen sees a narrower slice of the room, so stand further back
  pos.sub(look).multiplyScalar(office.viewScale()).add(look)
  office.flyToPoint(pos, look)
  office.follow(() => p.root.position)
}
function openPerson(pid) { openInspector(`person:${pid}`); flyToPerson(pid) }

function personBody(pid) {
  const d = PERSON[pid]
  const mood = people.mood(pid)
  const w = mood?.worst
  const busy = { marco: t3(['Presenting to a client', 'In a client meeting', 'Meeting room · presenting']), client1: t3(['In a meeting', 'Client meeting', 'Visitor · no network access']), client2: t3(['In a meeting', 'Client meeting', 'Visitor · no network access']) }[pid]
  const st = w
    ? { state: w.cat === 'internet' || w.cat === 'dns' ? 'warn' : 'down', title: w.say[LV[S.level]], sub: t3(['Something on the network is stopping them. Try what they’re trying, below.', `Their ${w.task.svc === 'web' ? 'web' : w.task.svc} traffic fails at: ${explainStep(w.task.trace.fail, 'standard').title}.`, `${w.code} @ ${w.task.trace.fail?.at ?? '?'}`]) }
    : { state: 'ok', title: busy ?? t3(['Getting on with their work', 'Working normally', 'All flows OK']) }
  let body = `<div class="status" data-state="${st.state}"><i></i><span>${esc(st.title)}${st.sub ? `<small>${esc(st.sub)}</small>` : ''}</span></div>
    <p class="what">${esc(t3(d.does))}</p>`
  if (mood?.tasks.length) {
    body += `<section class="card"><p class="eyebrow">${t3(['What they need to do today', 'Their work', 'Flows'])}</p><ul class="work">${mood.tasks.map((x) => {
      const lab = t3(WORK[x.app] ?? WORK.ledgerly)
      const src = d.device ?? 'pc-1'
      return `<li class="${x.ok ? 'ok' : 'bad'}"><i>${x.ok ? CHECK : CROSS}</i><span>${esc(lab)}</span><button type="button" data-test="${src}|${x.target}|${x.svc}">${esc(t3(TX.test))}</button></li>`
    }).join('')}</ul></section>`
  }
  if (w) body += `<section class="card"><p class="eyebrow">${t3(['What their screen says', 'On their screen', 'Client-side error'])}</p><p class="err-title">${esc(w.error.title)}</p><p class="mono note">${esc(w.error.code ?? '')}</p></section>`
  body += askCard(pid)
  if (d.device) body += `<div class="row"><button type="button" class="btn small primary" data-goto="${d.device}">${esc(t3([`See ${d.name.split(' ')[0]}’s ${DEVICE[d.device].kind === 'phone' ? 'phone' : DEVICE[d.device].kind === 'laptop' ? 'laptop' : 'computer'}`, `Inspect ${DEVICE[d.device].name}`, `Open ${DEVICE[d.device].host}`]))}</button></div>`
  else if (d.proxy) body += `<p class="note">${esc(t3(['Their computer isn’t one you can change here. It sits on the staff network like Daniel’s, so it breaks when the whole staff network does.', 'Not modelled individually: plugged into a spare staff port (11–18). Affected by faults that hit the whole Staff VLAN.', 'Unmodelled host on Gi1/0/11–18, VLAN 10. Mirrors staff-wide faults only.']))}</p>`
  const filed = MISSIONS.filter((m) => BY_NAME[m.ticket.from] === pid)
  if (filed.length) body += `<p class="note">${esc(t3(['Tickets they sent: ', 'Tickets filed: ', 'Originator of: ']))}${filed.map((m) => `#${1040 + m.n}`).join(', ')}</p>`
  return body
}

// ---------- people are the evidence ----------
const QUESTIONS = {
  what: ['What’s going wrong?', 'What’s the problem?', 'Symptoms?'],
  works: ['What still works for you?', 'What still works?', 'Scope: what works?'],
  changed: ['Has anything changed?', 'Anything change recently?', 'Recent changes?'],
}
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** What a person says. Answers come from the live network at the moment you ask, so asking again after a fix changes them. */
function answer(pid, q) {
  const mood = people.mood(pid)
  const tasks = mood?.tasks ?? []
  if (!tasks.length && q !== 'changed' && !(q === 'what' && MISSION[S.mission]?.ticket && BY_NAME[MISSION[S.mission].ticket.from] === pid)) return PERSON[pid].id === 'marco' ? 'I’m presenting, I’m not using the network right now.' : 'I’m not on your network, sorry. I’m just here for a meeting.'
  // whoever filed the ticket talks about the ticket, even when the fault isn't on their own desk
  const m0 = MISSION[S.mission]
  const reporter = m0?.ticket && BY_NAME[m0.ticket.from] === pid
  const fixed = reporter && goalStatus(net, m0).every((g) => g.done)
  if (q === 'what') {
    const w = mood.worst
    if (reporter && fixed) return 'It’s sorted now, thank you! That’s exactly what I needed.'
    if (reporter && !w) return `Like I said in the ticket: ${m0.message.split(/(?<=[.!?…])\s/).filter((x) => !/^(hi|hello|welcome)\b/i.test(x)).slice(0, 2).join(' ')}`
    if (!w) return 'Nothing, honestly. Everything’s working for me.'
    return `${w.say[0]} My screen says “${w.error.title}”.`
  }
  if (q === 'works') {
    const ok = [...new Set(tasks.filter((x) => x.ok).map((x) => SAY_APP[x.app]?.[0] ?? x.app))]
    const bad = [...new Set(tasks.filter((x) => !x.ok).map((x) => SAY_APP[x.app]?.[0] ?? x.app))]
    if (!bad.length) return reporter && !fixed ? `My own things are fine: ${list(ok)}. It’s the problem in my ticket I’m stuck on.` : `Everything I use works: ${list(ok)}.`
    if (!ok.length) return bad.length === 1 ? `Nothing I need works: ${bad[0]} is broken.` : `Nothing I need works: ${list(bad)} ${bad.length === 2 ? 'both' : 'all'} fail.`
    return `${list(ok).replace(/^./, (c) => c.toUpperCase())} ${ok.length > 1 ? 'work' : 'works'} fine. ${list(bad).replace(/^./, (c) => c.toUpperCase())} ${bad.length > 1 ? 'don’t' : 'doesn’t'}.`
  }
  const m = m0
  return m?.witness?.[pid] ?? (m && WITNESS[m.id]?.[pid]) ?? CHAT[pid] ?? 'Not that I know of.'
}
function askCard(pid) {
  const said = S.asked[pid] ?? []
  const first = PERSON[pid].name.split(' ')[0]
  // a question already answered is offered again only once the answer would be different (you changed something)
  const open = Object.keys(QUESTIONS).filter((q) => { const last = said.findLast((x) => x.q === q); return !last || last.a !== answer(pid, q) })
  return `<section class="card ask"><p class="eyebrow">${esc(t3([`Ask ${first}`, `Ask ${first}`, 'Interview']))}</p>
    ${said.length ? `<ol class="chat">${said.map((x) => `<li><span class="q">${esc(t3(QUESTIONS[x.q]))}</span><span class="a">${esc(x.a)}</span></li>`).join('')}</ol>` : `<p class="note">${esc(t3(['People notice things. Ask them, but remember they can be wrong.', 'Witnesses help you scope the problem. They aren’t always right.', 'User reports: useful, unreliable.']))}</p>`}
    <div class="asks">${open.map((q) => `<button type="button" data-ask="${q}">${esc(t3(QUESTIONS[q]))}</button>`).join('')}</div></section>`
}

function renderInspector() {
  const id = S.selected
  if (!id) return
  if (id.startsWith('person:')) {
    const pid = id.slice(7)
    const d = PERSON[pid]
    $('i-icon').innerHTML = ICON.person
    $('i-room').textContent = t3(['Person', 'Staff', 'User']) + (d.device ? ` · ${DEVICE[d.device].name}` : '')
    $('i-name').textContent = d.name
    $('i-host').textContent = d.role
    const scroll = $('i-body').scrollTop
    $('i-body').innerHTML = personBody(pid)
    $('i-body').scrollTop = scroll
    return
  }
  const d = DEVICE[id]
  $('i-icon').innerHTML = ICON[d.kind] ?? ICON.pc
  $('i-room').textContent = S.level === 'basic' ? ROOMS[d.room]?.name : `${ROOMS[d.room]?.name}${d.model ? ' · ' + d.model : ''}`
  $('i-name').textContent = nameOf(id, S.level)
  $('i-host').textContent = S.level === 'basic' ? (d.user ?? '') : `${d.host}${d.user ? ' · ' + d.user : ''}`
  const st = statusFor(id)
  let body = `<div class="status" data-state="${st.state}"><i></i><span>${esc(st.title)}${st.sub ? `<small>${esc(st.sub)}</small>` : ''}</span></div>
    <p class="what">${esc(DEVICE_TEXT[d.kind]?.[S.level] ?? '')}</p>`
  if (net.s.hosts[id]) {
    body += addressCard(id) + cableCard(id) + ipForm(id) + quickTests(id)
    if (d.kind !== 'pc' || S.level !== 'basic') body += powerRow(id)
  } else if (d.kind === 'switch') body += switchBody()
  else if (d.kind === 'firewall') body += firewallBody()
  else if (d.kind === 'ap') body += apBody(id)
  else if (d.kind === 'modem') body += `<div class="row between card"><span>${esc(t3(['Cable to the firewall plugged in', 'WAN cable connected', 'WAN PHY']))}</span><button type="button" class="toggle" role="switch" aria-checked="${net.s.ontLink}" data-act="ont" aria-label="WAN cable"></button></div>`
  else if (d.kind === 'cloud') body += `<section class="card"><dl class="kv"><dt>${t3(['Internet company', 'ISP', 'upstream'])}</dt><dd>Lakeshore Fibre</dd><dt>${t3(['Office’s address', 'Public IP', 'wan'])}</dt><dd>203.0.113.10</dd></dl>${S.mission === 'sandbox' ? `<div class="row between"><span>${esc(t3(['Pretend the internet company has an outage', 'Simulate an ISP outage', 'Simulate upstream outage']))}</span><button type="button" class="toggle" role="switch" aria-checked="${!net.s.isp.up}" data-act="isp" aria-label="ISP outage"></button></div>` : ''}</section>`
  const owner = Object.values(PERSON).find((p) => p.device === id)
  if (owner) body += `<div class="row"><button type="button" class="btn small ghost" data-person="${owner.id}">${esc(t3([`Look at ${owner.name.split(' ')[0]}`, `Who uses it: ${owner.name}`, `user: ${owner.name}`]))}</button></div>`
  body += conceptsRow(d.kind)
  const scroll = $('i-body').scrollTop
  $('i-body').innerHTML = body
  applyInlineStyles($('i-body'))
  $('i-body').scrollTop = scroll
}

// inspector actions
$('i-body').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const id = S.selected
  const act = b.dataset.act
  if (b.dataset.test) return runTest(...b.dataset.test.split('|'))
  if (b.dataset.goto) { openInspector(b.dataset.goto); office.flyTo(b.dataset.goto); return }
  if (b.dataset.person) { openPerson(b.dataset.person); return }
  if (b.dataset.ask && id?.startsWith('person:')) {
    const pid = id.slice(7)
    const said = (S.asked[pid] ??= []).filter((x) => x.q !== b.dataset.ask)
    said.push({ q: b.dataset.ask, a: answer(pid, b.dataset.ask) })
    S.asked[pid] = said
    renderInspector()
    $('i-body').querySelector('.chat li:last-child')?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    return
  }
  if (b.dataset.concept) { S.concept = S.concept === b.dataset.concept ? null : b.dataset.concept; renderInspector(); return }
  if (b.dataset.port && !act) { S.port = S.port === +b.dataset.port ? null : +b.dataset.port; renderInspector(); return }
  const card = b.closest('.card')
  const val = (f) => card?.querySelector(`[data-f="${f}"]`)?.value.trim()
  switch (act) {
    case 'plug': { const n = +$('i-body').querySelector('[data-act="port-pick"]').value; if (n) { net.plug(id, n); toast(t3([`Plugged into socket ${n}`, `Connected to port ${n}`, `Patched to Gi1/0/${n}`]), 'ok') } break }
    case 'unplug': net.unplug(id); break
    case 'goto-port': openInspector('sw'); S.port = +b.dataset.port; renderInspector(); office.flyTo('sw'); break
    case 'mode': net.setHost(id, b.dataset.mode === 'dhcp' ? { mode: 'dhcp' } : { mode: 'static', ip: net.config(id).ip?.startsWith('169.254') ? '' : net.config(id).ip ?? '', prefix: 24, gw: net.config(id).gw ?? '', dns: net.config(id).dns ?? '' }); break
    case 'save-ip': net.setHost(id, { ip: val('ip'), gw: val('gw'), dns: val('dns'), prefix: 24 }); toast(t3(['Saved', 'Applied', 'Committed']), 'ok'); break
    case 'power': net.power(id, !(net.s.hosts[id]?.up ?? net.s.aps[id]?.up)); break
    case 'wifi-toggle': net.setWifi(id, { up: !net.s.links[id].up }); break
    case 'port-vlan': net.setPort(S.port, { vlan: +b.dataset.vlan }); break
    case 'trunk-vlan': { const p = net.s.ports[S.port]; const v = +b.dataset.vlan; net.setPort(S.port, { vlans: p.vlans.includes(v) ? p.vlans.filter((x) => x !== v) : [...p.vlans, v].sort() }); break }
    case 'port-enable': net.setPort(S.port, { enabled: !net.s.ports[S.port].enabled }); break
    case 'nat': net.setFw({ nat: !net.s.fw.nat }); break
    case 'dns-on': net.setDns({ on: !net.s.fw.dns.on }); break
    case 'save-dns': net.setDns({ upstream: val('upstream') }); toast(t3(['Saved', 'Upstream DNS updated', 'forwarder set']), 'ok'); break
    case 'dhcp-on': net.setDhcp(+b.dataset.vlan, { on: !net.s.fw.dhcp[b.dataset.vlan].on }); break
    case 'save-dhcp': net.setDhcp(+b.dataset.vlan, { start: val('start'), end: val('end') }); toast(t3(['Saved', 'Scope updated', 'scope committed']), 'ok'); break
    case 'rule': { const r = net.s.fw.rules.find((x) => x.id === b.dataset.rule); net.setRule(r.id, { action: r.action === 'allow' ? 'deny' : 'allow' }); break }
    case 'rule-up': net.moveRule(b.dataset.rule, -1); break
    case 'ont': net.setOntLink(!net.s.ontLink); break
    case 'isp': net.setIsp(!net.s.isp.up); break
  }
})
$('i-body').addEventListener('change', (e) => {
  const s = e.target.closest('select[data-act="ssid"]')
  if (s) net.setWifi(S.selected, { ssid: s.value })
})
$('i-body').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches('input')) return
  e.target.closest('.card')?.querySelector('[data-act^="save"]')?.click()
})
$('i-close').addEventListener('click', () => openInspector(null))

// ---------- test bar ----------
function renderTestbar() {
  $('tb-label').textContent = t3(TX.test)
  $('tb-from-l').textContent = t3(TX.from)
  $('tb-to-l').textContent = t3(TX.to)
  $('tb-run').querySelector('span').textContent = t3(TX.send)
  const from = $('tb-from').value || 'pc-1'
  $('tb-from').innerHTML = SOURCES.map((id) => `<option value="${id}">${esc(nameOf(id, S.level))}</option>`).join('')
  $('tb-from').value = from
  const to = $('tb-to').value || 'app.ledgerly.example'
  $('tb-to').innerHTML = TARGETS.map((t) => `<option value="${t.v}">${esc(t3(t.label))}</option>`).join('')
  $('tb-to').value = to
  const svc = $('tb-svc').querySelector('[aria-checked="true"]')?.dataset.svc ?? 'web'
  $('tb-svc').innerHTML = Object.keys(TX.svc).map((k) => `<button type="button" role="radio" data-svc="${k}" aria-checked="${k === svc}">${esc(t3(TX.svc[k]))}</button>`).join('')
}
function setService(svc) { for (const b of $('tb-svc').children) b.setAttribute('aria-checked', b.dataset.svc === svc) }
function setTarget(v, svc) {
  const known = TARGETS.find((t) => t.v === v)
  $('tb-to').value = known ? v : 'custom'
  $('tb-to-custom').hidden = !!known
  if (!known) $('tb-to-custom').value = v
  if (svc) setService(svc)
}
$('tb-to').addEventListener('change', () => {
  const t = TARGETS.find((x) => x.v === $('tb-to').value)
  $('tb-to-custom').hidden = t.v !== 'custom'
  if (t.v === 'custom') $('tb-to-custom').focus()
  if (t.svc) setService(t.svc)
})
$('tb-svc').addEventListener('click', (e) => { const b = e.target.closest('[data-svc]'); if (b) setService(b.dataset.svc) })
$('tb-run').addEventListener('click', () => {
  const to = $('tb-to').value === 'custom' ? $('tb-to-custom').value.trim() : $('tb-to').value
  if (!to) { $('tb-to-custom').focus(); return }
  runTest($('tb-from').value, to, $('tb-svc').querySelector('[aria-checked="true"]').dataset.svc)
})
$('tb-to-custom').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('tb-run').click() })

/** Where the packet physically goes for a trace, including DHCP / DNS round trips and the reply. */
function walkFor(trace) {
  const src = trace.src
  const walk = [src]
  const go = (to) => { if (!to || walk[walk.length - 1] === to) return; const p = net.pathBetween(walk[walk.length - 1], to); walk.push(...p.slice(1)) }
  for (const s of trace.steps) {
    if (s.code === 'dhcp-ok') { go('fw'); go(src); continue }
    if (s.code.startsWith('dns-')) {
      if (!s.ok) { go(s.hop?.[1] ?? s.at); break }
      if (s.code === 'dns-public') { go('isp'); go(src); continue }
      go('fw')
      if (s.code === 'dns-forward') { go('isp'); go('fw') }
      go(src)
      continue
    }
    if (!s.ok) { go(s.hop?.[1] ?? s.at); break }
    if (s.hop) go(s.hop[1])
    if (s.code === 'deliver') go(s.at === 'isp' ? 'isp' : s.data.dst ?? s.at)
  }
  if (trace.ok) go(src) // and the reply comes home
  return walk
}

async function runTest(src, target, svc) {
  if (S.running) return
  const trace = net.trace(src, target, svc)
  TRIED.add(`${src}|${target}|${svc}`)
  if (trace.ok) SENT.add(`${src}|${target}|${svc}`)
  else if (MISSION[S.mission]) setTimeout(nudgeHint, 2500)
  S.lastTrace = trace
  S.running = true
  $('tb-from').value = src
  setTarget(target, svc)
  $('tb-run').classList.add('busy')
  if (S.selected === 'fw') renderInspector()
  const walk = walkFor(trace)
  const n = trace.steps.length
  S.pick = null
  $('result').classList.add('flying')
  renderResult(trace, 0, null)
  S.sheet = 'result'
  setFront('result')
  for (const e of Object.values(office.labelEls)) e.classList.remove('is-path', 'is-fail')
  for (const id of walk) office.labelEls[id]?.classList.add('is-path')
  const dur = reduced ? 0.01 : Math.min(7, 2.2 + walk.length * 0.32)
  let shown = 0
  const timer = reduced ? null : setInterval(() => { shown = Math.min(n - 1, shown + 1); renderResult(trace, shown, null) }, (dur * 1000) / Math.max(1, n))
  await office.playJourney(walk, { ok: trace.ok, duration: dur, color: '#2f5bea' })
  clearInterval(timer)
  S.running = false
  $('tb-run').classList.remove('busy')
  $('result').classList.remove('flying')
  if (!trace.ok && office.labelEls[trace.fail.at]) office.labelEls[trace.fail.at].classList.add('is-fail')
  S.lastMarks = traceMarks(walk, trace.ok, trace.ok ? null : trace.fail.at)
  for (const [k, v] of S.lastMarks.edges) S.seen.edges.set(k, v)
  for (const [k, v] of S.lastMarks.nodes) if (v === 'bad' || S.seen.nodes.get(k) !== 'bad') S.seen.nodes.set(k, v)
  if (S.map) drawMap()
  renderResult(trace, n, null)
  const e = explainStep(trace.ok ? trace.steps[n - 1] : trace.fail, S.level)
  $('sr-status').textContent = `${trace.ok ? 'Success' : 'Failed'}: ${e.title}. ${e.text}`
  setTimeout(() => { for (const el of Object.values(office.labelEls)) el.classList.remove('is-path') }, 2400)
  if (S.selected?.startsWith('person:')) renderInspector()
  // some goals are about sending a test (the first-day ticket), so re-check once it lands
  renderTicket()
  checkComplete()
}

/** On a phone the ticket is folded away while a result shows, so the strip offers the ticket's next unchecked test itself. */
function nextGoal(trace, done) {
  const m = MISSION[S.mission]
  if (!done || !m) return ''
  const g = goalStatus(net, m).find((x) => x.test && !x.done && x.test.join('|') !== `${trace.src}|${trace.target}|${trace.service}`)
  return g ? `<div class="r-next"><span>${esc(t3(['Next:', 'Next:', 'next:']))} ${esc(at(g.label, S.level))}</span><button type="button" data-test="${esc(g.test.join('|'))}">${esc(t3(TX.test))}</button></div>` : ''
}

function renderResult(trace, shown, pick) {
  S.shownSteps = shown
  const rows = traceRows(trace, S.level)
  const done = shown >= rows.length
  $('result').hidden = false
  const st = $('r-status')
  st.dataset.s = done ? (trace.ok ? 'ok' : 'fail') : ''
  st.innerHTML = done ? (trace.ok ? `${CHECK.replace('<svg', '<svg width="14" height="14"')} ${esc(t3(['It worked', 'Reached', 'OK']))}` : `${CROSS.replace('<svg', '<svg width="14" height="14"')} ${esc(t3(['It got stuck', 'Failed', 'FAIL']))}`) : esc(t3(['On its way…', 'Tracing…', 'tracing…']))
  const tgt = trace.target
  $('r-route').textContent = `${nameOf(trace.src, S.level)} → ${tgt}${trace.ip && trace.ip !== tgt && S.level !== 'basic' ? ` (${trace.ip})` : ''} · ${t3(TX.svc[trace.service] ?? TX.svc.ping)}`
  const focus = pick ?? (done ? (trace.ok ? rows.length - 1 : rows.length - 1) : Math.max(0, shown - 1))
  $('r-steps').innerHTML = rows.map((r, i) => `<li><button type="button" class="step${i < Math.max(shown, 1) || done ? ' shown' : ''}${r.ok ? '' : ' bad'}" data-step="${i}" aria-pressed="${i === focus}"><i>${r.ok ? CHECK : CROSS}</i>${esc(r.title)}${S.level === 'engineer' ? `<small>${esc(r.layer.split(' ')[0])}</small>` : ''}</button></li>`).join('')
  const r = rows[focus]
  if (!r) return
  $('r-detail').innerHTML = `<h3>${esc(r.title)}</h3><span class="layer">${esc(S.level === 'basic' ? (r.ok ? 'OK' : 'Problem here') : r.layer)}</span><p>${esc(r.text)}</p>${!r.ok && r.fix ? `<div class="fix"><b>${esc(t3(['Try:', 'Fix:', 'Remediate:']))}</b><span>${esc(r.fix)}</span><button type="button" class="link" data-inspect="${r.at}">${esc(t3(['Show me', 'Inspect', 'Open']))} ${esc(nameOf(r.at, S.level))}</button></div>` : ''}${nextGoal(trace, done)}`
  const cur = $('r-steps').querySelector('[aria-pressed="true"]')
  cur?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
$('r-steps').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b && S.lastTrace) { S.pick = +b.dataset.step; renderResult(S.lastTrace, S.lastTrace.steps.length, S.pick) } })
$('r-detail').addEventListener('click', (e) => {
  const t = e.target.closest('[data-test]')
  if (t) return runTest(...t.dataset.test.split('|'))
  const b = e.target.closest('[data-inspect]'); if (b) { openInspector(b.dataset.inspect); office.flyTo(b.dataset.inspect) }
})
function closeResult() {
  $('result').hidden = true; S.lastTrace = null; office.stopPulse()
  for (const e of Object.values(office.labelEls)) e.classList.remove('is-path', 'is-fail')
  if (document.body.dataset.front !== 'ticket') setFront(sheetBehind())
  else layout()
}
$('r-close').addEventListener('click', closeResult)

// ---------- ticket interactions ----------
$('ticket').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.test) runTest(...b.dataset.test.split('|'))
})
$('t-hint').addEventListener('click', () => { S.hints++; S.nudge = false; S.progress.at = performance.now(); renderTicket() })
$('t-hints').addEventListener('click', (e) => {
  const b = e.target.closest('[data-show]')
  if (!b) return
  const [id, port] = b.dataset.show.split(':')
  openInspector(id)
  if (port) { S.port = +port; renderInspector() }
  office.flyTo(id)
})
// Nobody should sit stuck: if a ticket makes no progress for a while, or a test fails, the hint button speaks up.
function nudgeHint() {
  const m = MISSION[S.mission]
  if (!m || S.celebrated || S.hints >= m.hints.length || S.nudge) return
  S.nudge = true
  renderTicket()
}
setInterval(() => {
  const m = MISSION[S.mission]
  if (!m || !S.progress) return
  const n = goalStatus(net, m).filter((g) => g.done).length
  if (n !== S.progress.n) { S.progress = { at: performance.now(), n }; if (S.nudge) { S.nudge = false; renderTicket() } return }
  if (performance.now() - S.progress.at > 45000) nudgeHint()
}, 3000)
$('t-findp').addEventListener('click', () => { const pid = BY_NAME[MISSION[S.mission]?.ticket.from]; if (pid) openPerson(pid) })
$('t-collapse').addEventListener('click', () => setTicketOpen($('ticket').classList.contains('collapsed')))
// on a phone the collapsed ticket is a one-line strip: the whole strip opens it
$('ticket').querySelector('.t-head').addEventListener('click', (e) => { if (!e.target.closest('button') && $('ticket').classList.contains('collapsed')) setTicketOpen(true) })
$('sb-break').addEventListener('click', () => {
  const c = CHAOS[Math.floor(Math.random() * CHAOS.length)]
  c.apply(net)
  net.log.pop() // keep the culprit secret
  renderTicket()
  toast(t3(['Something just broke. Can you find it?', 'A fault was injected somewhere. Start with the health checks.', 'Fault injected.']), 'bad')
})
$('sb-reset').addEventListener('click', () => { net.reset(); closeResult(); toast(t3(['Back to normal', 'Office reset', 'baseline restored']), 'ok') })

// ---------- missions dialog ----------
$('btn-missions').addEventListener('click', () => { renderMissions(); openModal('missions') })
$('m-close').addEventListener('click', () => closeModal('missions'))
$('m-grid').addEventListener('click', (e) => {
  if (e.target.closest('[data-act="reopen-all"]')) { resetDone(); growth.set(0, { animate: false }); renderMissions(); $('done-count').textContent = `0/${MISSIONS.length}`; return }
  const b = e.target.closest('[data-mission]'); if (!b) return; closeModal('missions'); startMission(b.dataset.mission) })
$('d-stay').addEventListener('click', () => closeModal('debrief'))
for (const id of ['missions', 'debrief']) $(id).addEventListener('click', (e) => { if (e.target === $(id)) closeModal(id) })

// ---------- intro ----------
$('go').addEventListener('click', () => startMission(MISSIONS.find((m) => !doneMissions().has(m.id))?.id ?? 'random'))
$('explore').addEventListener('click', () => { S.mission = null; renderTicket(); document.body.classList.remove('pre'); setTicketOpen(!phone.matches); office.flyTo(null) })
$('btn-home').addEventListener('click', () => office.flyTo(null))

// ---------- picking in 3D ----------
const stage = $('stage')
let down = null
stage.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY } })
stage.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
  if (e.target.closest('.dlabel')) return
  const id = office.pickAt(e.clientX, e.clientY)
  if (document.body.classList.contains('pre')) return
  if (id?.startsWith('person:')) openPerson(id.slice(7))
  else if (id) { openInspector(id); office.flyTo(id) }
})
let hoverRaf = 0
stage.addEventListener('pointermove', (e) => {
  if (hoverRaf) return
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0
    const id = office.pickAt(e.clientX, e.clientY)
    office.setHover(id)
    people.hover(id?.startsWith('person:') ? id.slice(7) : null)
    stage.classList.toggle('grab', !!id)
  })
})
stage.addEventListener('click', (e) => {
  const bub = e.target.closest('.bubble')
  if (bub && !document.body.classList.contains('pre')) { openPerson(bub.dataset.pid); return }
  const l = e.target.closest('.dlabel')
  if (!l || document.body.classList.contains('pre')) return
  openInspector(l.dataset.id)
  office.flyTo(l.dataset.id)
})

// ---------- keys ----------
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea, select')) return
  if (e.key === 'Escape') {
    if (!$('debrief').hidden) closeModal('debrief')
    else if (!$('missions').hidden) closeModal('missions')
    else if (S.selected) openInspector(null)
    else if (S.map) setMap(false)
    else if (!$('result').hidden) closeResult()
  } else if (e.key === 'h' || e.key === 'H') office.flyTo(null)
  else if ((e.key === 'm' || e.key === 'M') && !document.body.classList.contains('pre')) setMap(!S.map)
  else if (e.key === 't' || e.key === 'T') { e.preventDefault(); $('tb-run').focus() }
})

renderAll()
document.body.dataset.front = 'ticket'
layout()
