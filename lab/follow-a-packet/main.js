// Follow a Packet · Flight. A cinematic world: the packet flies the real route of one HTTPS page load
// while the camera tracks it, and every step can be paused, scrubbed and opened down to the byte.
import * as THREE from 'three'
import gsap from 'gsap'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { STEPS, NODES, LINKS, ADDR, TOTAL_MS, SITE, packetFor, node as nodeDef } from './shared/journey.js'
import { layers } from './shared/packets.js'
import { createWorld } from './world.js'
import { buildNode, dnsStairs, groundCaption, tickLeds } from './models.js'
import { createLinks } from './fibre.js'
import { createPacket } from './packet.js'
import { createDirector } from './director.js'
import { createInspector } from './inspector.js'
import { renderPanel, plainLayer } from './panel.js'
import { renderMachine } from './machine.js'
import { NODE_PLAIN, LEVELS } from './shared/basic.js'
import { createTimeline } from './timeline.js'
import { NODE_ACCENT, LAYER_COLORS, LAYER_SHORT, chapterColor, esc, applyInlineStyles } from './theme.js'

const $ = (id) => document.getElementById(id)
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const N = STEPS.length
const A = 0.16 // end of the "build" phase (encapsulation at the sender)
const B = 0.82 // end of the flight; after this the packet lands and opens
const LAND = 0.93 // where a paused "next" comes to rest: landed, layers peeled
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const q = (x, n) => Math.round(x * n) / n

// presentation time per step (seconds): long enough to watch the flight and read the story
const DUR = STEPS.map((s) => {
  const segs = s.path.length - 1
  const words = s.simple.split(/\s+/).length
  return Math.min(13, Math.max(segs ? 5 + segs * 1.0 : 6.5, words * 0.19, 6))
})
const DUR_TOTAL = DUR.reduce((a, b) => a + b, 0)

const STATUS = {
  stub: 'Resolving host...', arp: 'Resolving host...', 'dns-out': 'Resolving host...', nat: 'Resolving host...', isp: 'Resolving host...',
  recurse: 'Resolving host...', 'dns-ans': 'Resolving host...',
  syn: 'Establishing secure connection...', tls: 'Establishing secure connection...', cert: 'Establishing secure connection...',
  get: `Waiting for ${SITE}...`, edge: `Waiting for ${SITE}...`, response: `Waiting for ${SITE}...`, unnat: `Waiting for ${SITE}...`,
}
const SCREEN_STEPS = { enter: 6.4, stub: 7.2, render: 6.8 }

export async function boot(loader = { progress() {}, done: async () => {} }) {
  // canvas textures (signs, the laptop's browser) use the web fonts: give them a moment to arrive
  const fontsReady = (async () => {
    if (document.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }))
    await Promise.all(['600 40px "Inter Tight"', '500 20px "JetBrains Mono"'].map((f) => document.fonts?.load(f)))
  })().catch(() => {})
  await Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2200))])
  loader.progress(0.72)

  // ================================================================================================
  // World
  // ================================================================================================
  const world = createWorld($('stage'), { reduced })
  const { scene, camera } = world
  const nodes = {}
  for (const n of NODES) {
    const m = buildNode(n, NODE_ACCENT[n.id] ?? '#e4c4aa')
    scene.add(m.root)
    nodes[n.id] = m
  }
  scene.add(dnsStairs(nodes))
  const caption = (text, sub, x, z, w) => { const c = groundCaption(text, sub, w); c.position.x = x; c.position.z = z; scene.add(c) }
  caption('HOME LAN', '192.168.1.0/24', -33, 13.2, 10)
  caption('ISP NETWORK', nodeDef('isp').sub, -12.5, 3.8, 9)
  caption('INTERNET EXCHANGE', nodeDef('ixp').sub, -4, 6.8, 10)
  caption(ADDR.resolver.asn + ' · ANYCAST', ADDR.resolver.ip, 12, -3.6, 9)
  caption('DNS HIERARCHY', `root → .site → ${SITE}`, 6, -15.5, 11)
  caption('CDN EDGE · YYZ', ADDR.edge.ip, 10, 17, 9)

  const links = createLinks(scene, LINKS, nodes)

  // node labels (clickable: jump to the first step that visits the machine)
  const LABEL_OFF = { laptop: [0, 1.8, 0], router: [0, 1.4, 0], isp: [0, 1.3, 0.3], ixp: [0, 2.7, 0], resolver: [0, 4.9, -0.7], dns: [0, 3.05, -0.85], server: [0, 3.3, -2.0] }
  for (const n of NODES) {
    const m = nodes[n.id]
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'nlabel'
    el.style.setProperty('--a', m.accent)
    const pl = NODE_PLAIN[n.id] ?? n
    el.innerHTML = `<span class="pip"></span><span class="txt tech"><b>${esc(n.label)}</b><span class="mono">${esc(n.sub)}</span></span><span class="txt plain"><b>${esc(pl.label)}</b><span>${esc(pl.sub)}</span></span>`
    el.setAttribute('aria-label', `${n.label}, ${n.sub}. What is this?`)
    el.addEventListener('click', () => openMachine(n.id))
    const o = new CSS2DObject(el)
    o.position.copy(m.anchorW).add(new THREE.Vector3(...(LABEL_OFF[n.kind] ?? [0, 1.5, 0])))
    scene.add(o)
    m.label = el
  }

  const packet = createPacket(scene, { reduced })
  let dodge = null // labels that step aside for the packet's tag (filled on first use)

  // ================================================================================================
  // Routes: each step's path stitched from the fibre curves themselves
  // ================================================================================================
  const tierOf = (id) => nodeDef(id).tier
  const ROUTES = STEPS.map((s) => {
    const ids = s.path
    if (ids.length === 1) return { single: true, id: ids[0], ids, segs: [] }
    const segs = []
    let total = 0
    for (let i = 0; i < ids.length - 1; i++) {
      let L = links.find(ids[i], ids[i + 1])
      if (!L) {
        const a = nodes[ids[i]].anchorW, b = nodes[ids[i + 1]].anchorW
        const curve = new THREE.LineCurve3(a.clone(), b.clone())
        L = { a: ids[i], b: ids[i + 1], curve, length: curve.getLength(), head: -1 }
      }
      const w = Math.pow(L.length, 0.6)
      segs.push({ a: ids[i], b: ids[i + 1], L, rev: L.a !== ids[i], w, c0: total, out: tierOf(ids[i + 1]) >= tierOf(ids[i]) })
      total += w
    }
    for (const g of segs) { g.c1 = (g.c0 + g.w) / total; g.c0 /= total }
    const uniq = new Set(ids)
    const frame = uniq.size <= 4 && ids.length > 3
    return { single: false, ids, segs, frame, points: [...uniq].map((id) => nodes[id].anchorW) }
  })
  const P = new THREE.Vector3(), D = new THREE.Vector3(1, 0, 0), tmp = new THREE.Vector3()
  function sampleRoute(route, u) {
    const segs = route.segs
    let k = segs.findIndex((g) => u <= g.c1)
    if (k < 0) k = segs.length - 1
    const g = segs[k]
    const local = (u - g.c0) / Math.max(1e-6, g.c1 - g.c0)
    const e = local * local * (3 - 2 * local) * 0.65 + local * 0.35
    const t = Math.min(1, Math.max(0, g.rev ? 1 - e : e))
    g.L.curve.getPointAt(t, P)
    g.L.curve.getTangentAt(t, D)
    if (g.rev) D.negate()
    return { seg: g, k, t, local }
  }

  // ================================================================================================
  // State
  // ================================================================================================
  const S = {
    pos: 0, idx: -1, playing: false, ended: false, started: false, scrubbing: false, resume: false, speed: 1,
    level: (() => { try { return localStorage.getItem('fap-level') || (localStorage.getItem('fap-engineer') === '1' ? 'engineer' : 'standard') } catch { return 'standard' } })(), hold: false, hoverLayer: null, view: 'wire', peel: 0,
    machine: null, ret: null, ovHint: false,
  }
  let posTween = null
  const killTween = () => { posTween?.kill(); posTween = null }

  // ================================================================================================
  // UI
  // ================================================================================================
  const director = createDirector(world, {
    reduced,
    onManual(on) { $('btn-auto').hidden = !on; document.body.classList.toggle('manual', on) },
  })
  const inspector = createInspector($('p-insp'), {
    onLayerHover(l) { S.hoverLayer = l },
    onViewChange(v) { S.view = v; applyShells(STEPS[S.idx]) },
    onHoldChange(h) { S.hold = h },
  })
  const speeds = [0.5, 1, 2]
  const slowText = () => {
    const factor = (DUR_TOTAL / S.speed) / (TOTAL_MS / 1000)
    return `≈${(Math.round(factor / 10) * 10).toLocaleString('en')}× slower`
  }
  const timeline = createTimeline($('dock'), {
    onSeek(pos) { leaveMachine(); killTween(); S.pos = pos; markUnended() },
    onStep(i) { leaveMachine(); jumpTo(i) },
    onPrev() { leaveMachine(); prev() }, onNext() { leaveMachine(); next() }, onPlay() { leaveMachine(); togglePlay() },
    onSpeed() { S.speed = speeds[(speeds.indexOf(S.speed) + 1) % speeds.length]; timeline.setSpeed(S.speed, slowText()) },
    onScrub(on) {
      if (on) { S.resume = S.playing; S.playing = false; S.scrubbing = true }
      else { S.scrubbing = false; S.playing = S.resume; timeline.setPlaying(S.playing ? 'playing' : 'paused') }
    },
  })
  timeline.setSpeed(1, slowText())

  // detail level: Basic (everyday words) · Standard · Engineer (every byte)
  const groups = [...document.querySelectorAll('[data-level-group]')]
  const setLevel = (level) => {
    if (!LEVELS.some((l) => l.id === level)) level = 'standard'
    const was = S.level
    S.level = level
    try { localStorage.setItem('fap-level', level) } catch {}
    for (const g of groups) for (const b of g.querySelectorAll('[data-level]')) {
      const on = b.dataset.level === level
      b.setAttribute('aria-checked', String(on))
      b.tabIndex = on ? 0 : -1
    }
    document.body.classList.toggle('basic', level === 'basic')
    document.body.classList.toggle('engineer', level === 'engineer')
    for (const h of document.querySelectorAll('[data-level-hint]')) h.textContent = LEVELS.find((l) => l.id === level).hint
    if (S.machine) {
      drawMachine()
      if (!reduced && was !== level) gsap.fromTo('#m-body > *', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.04, ease: 'power2.out' })
    }
    if (S.idx >= 0) {
      const step = STEPS[S.idx]
      renderPanel(step, S.idx, { level })
      inspector.render(step, { engineer: level === 'engineer' })
      applyShells(step)
      if (level === 'engineer' && was !== 'engineer' && !reduced) gsap.fromTo($('p-deep').querySelectorAll('li'), { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.04, ease: 'power2.out' })
      if (level === 'basic' && was !== 'basic' && !reduced) gsap.fromTo('#p-basic > *', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.05, ease: 'power2.out' })
    }
  }
  for (const g of groups) {
    g.addEventListener('click', (e) => { const b = e.target.closest('[data-level]'); if (b) setLevel(b.dataset.level) })
    g.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault(); e.stopPropagation()
      const ids = LEVELS.map((l) => l.id)
      const next = ids[(ids.indexOf(S.level) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + ids.length) % ids.length]
      setLevel(next)
      g.querySelector(`[data-level="${next}"]`).focus()
    })
  }
  setLevel(S.level)

  $('btn-overview').addEventListener('click', () => {
    if (S.machine) { closeMachine({ resume: false }); director.setMode('overview'); $('btn-overview').setAttribute('aria-pressed', 'true'); return }
    const on = director.mode !== 'overview'
    director.setMode(on ? 'overview' : 'auto')
    $('btn-overview').setAttribute('aria-pressed', String(on))
  })
  $('btn-auto').addEventListener('click', () => {
    if (S.machine) { director.setMode('inspect'); return }
    director.setMode('auto'); $('btn-overview').setAttribute('aria-pressed', 'false')
  })

  // bottom sheet on narrow screens
  $('sheet-handle').addEventListener('click', () => {
    const open = !$('panel').classList.contains('open')
    $('panel').classList.toggle('open', open)
    $('sheet-handle').setAttribute('aria-expanded', String(open))
    $('sheet-handle').querySelector('span').textContent = open ? 'Show less' : 'Show details'
    setTimeout(updateInsets, 380)
  })

  // ---- insets: keep the action centred in the area the overlay leaves free ----
  const ins = { right: 0, bottom: 0, top: 0 }
  function targetInsets() {
    if (!S.started) return { right: 0, bottom: 0, top: 0 }
    const wide = innerWidth >= 900
    const dock = $('dock').getBoundingClientRect()
    if (wide) return { right: $('panel').getBoundingClientRect().width + 32, bottom: innerHeight - dock.top + 8, top: 64 }
    return { right: 0, bottom: innerHeight - Math.min(dock.top, $('panel').getBoundingClientRect().top) + 8, top: 56 }
  }
  function updateInsets(animate = true) {
    const t = targetInsets()
    if (!animate || reduced) { Object.assign(ins, t); world.setInsets(ins); return }
    gsap.to(ins, { ...t, duration: 1.1, ease: 'power3.inOut', overwrite: true, onUpdate: () => world.setInsets(ins) })
  }
  new ResizeObserver(() => updateInsets(false)).observe($('panel'))
  addEventListener('resize', () => updateInsets(false))

  // ================================================================================================
  // Steps
  // ================================================================================================
  function applyShells(step) {
    const wire = packetFor(step, 'wire')
    if (!wire) { packet.setLayers([]); packet.setColor(chapterColor(step.chapter)); return }
    let list = layers(wire).map((l) => ({ layer: l.layer, len: l.len }))
    if ((S.view === 'inner' || S.level === 'basic') && step.inner) list = [...list, ...layers(packetFor(step, 'inner')).map((l) => ({ layer: l.layer, len: l.len }))]
    if (S.level === 'basic') list = list.map((l) => ({ ...l, name: plainLayer(step.id, l.layer).name, sub: '' }))
    packet.setLayers(list)
    packet.setColor(LAYER_COLORS[list[list.length - 1].layer] ?? '#e4c4aa')
  }

  function enterStep(i) {
    const prevIdx = S.idx
    S.idx = i
    const step = STEPS[i]
    S.view = 'wire'
    renderPanel(step, i, { level: S.level })
    inspector.render(step, { engineer: S.level === 'engineer' })
    applyShells(step)
    $('panel-scroll').scrollTop = 0
    if (S.started) $('sr-status').textContent = `Step ${i + 1} of ${N}: ${step.title}. ${step.chapter}, layer ${step.layer}.`
    $('crumb').innerHTML = `<span class="dot" data-css="--c:${chapterColor(step.chapter)}"></span>${esc(step.chapter)}<span class="n mono">${String(i + 1).padStart(2, '0')}/${N}</span>`
    applyInlineStyles($('crumb'))
    if (!reduced && prevIdx !== -1) {
      gsap.fromTo('#panel-scroll > *:not([hidden])', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.05, ease: 'power3.out', overwrite: true, clearProps: 'transform' })
    }
    if (director.mode === 'manual') director.setMode('auto')
    if (director.mode === 'auto' && prevIdx !== i) director.punch()
    for (const n of NODES) {
      const el = nodes[n.id].label
      el.classList.toggle('is-focus', step.focus === n.id)
      el.classList.toggle('is-path', step.path.includes(n.id))
    }
    if (!S.machine) links.setHot(new Set(ROUTES[i].segs.map((g) => g.L)))
    else $('panel').style.setProperty('--chap', nodes[S.machine].accent)
  }

  function markUnended() { if (S.ended) { S.ended = false; $('finale').classList.remove('on'); timeline.setPlaying(S.playing ? 'playing' : 'paused') } }

  function animateTo(target, secs) {
    killTween()
    if (reduced || secs <= 0) { S.pos = target; return }
    posTween = gsap.to(S, { pos: target, duration: secs, ease: 'power1.inOut', onComplete: () => { posTween = null } })
  }
  function jumpTo(i) {
    markUnended()
    i = Math.max(0, Math.min(N - 1, i))
    if (S.playing) { killTween(); S.pos = i; return }
    // paused: fly this one step and land with the packet opened
    S.pos = i
    animateTo(i + LAND, Math.min(6, Math.max(2.2, DUR[i] * 0.55)))
  }
  function next() {
    if (!S.started) return start({ play: true })
    const i = Math.min(N - 1, Math.floor(S.pos))
    if (posTween && S.pos < i + LAND - 0.01) { killTween(); S.pos = i + LAND; return }
    if (i >= N - 1) { if (!S.playing) { killTween(); S.pos = N - 0.0001; finish() } return }
    jumpTo(i + 1)
  }
  function prev() {
    if (!S.started) return
    markUnended()
    killTween()
    const i = Math.min(N - 1, Math.floor(S.pos)), ph = S.pos - i
    if (S.playing) { S.pos = ph > 0.15 || i === 0 ? i : i - 1; return }
    S.pos = Math.max(0, i - 1) + (i === 0 ? 0 : LAND)
  }
  function togglePlay() {
    if (!S.started) return start({ play: true })
    killTween()
    if (S.ended) {
      markUnended()
      S.pos = 0
      director.setMode('auto')
      $('btn-overview').setAttribute('aria-pressed', 'false')
    }
    S.playing = !S.playing
    timeline.setPlaying(S.playing ? 'playing' : 'paused')
    if (S.playing && director.mode === 'manual') director.setMode('auto')
  }
  function finish() {
    S.playing = false
    S.ended = true
    timeline.setPlaying('ended')
    $('finale').classList.add('on')
    gsap.delayedCall(reduced ? 0 : 2.4, () => {
      if (S.ended && director.mode === 'auto') { director.setMode('overview'); $('btn-overview').setAttribute('aria-pressed', 'true') }
    })
  }

  function start({ play }) {
    if (S.started) return
    S.started = true
    document.body.classList.remove('pre')
    const intro = $('intro')
    const hide = () => { intro.hidden = true }
    if (reduced) hide()
    else gsap.to(intro, { opacity: 0, y: -12, duration: 0.6, ease: 'power2.in', onComplete: hide })
    S.pos = 0
    S.playing = play
    timeline.setPlaying(play ? 'playing' : 'paused')
    director.setMode(play ? 'auto' : 'overview')
    $('btn-overview').setAttribute('aria-pressed', String(!play))
    $('sr-status').textContent = `Step 1 of ${N}: ${STEPS[0].title}.`
    requestAnimationFrame(() => updateInsets(true))
    if (!reduced) gsap.fromTo(['#panel', '#dock', '.topbar .center', '.topbar .actions'], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out', delay: 0.2, clearProps: 'transform' })
    setTimeout(() => $('t-play').focus({ preventScroll: true }), 50)
  }
  $('go').addEventListener('click', () => start({ play: true }))
  $('explore').addEventListener('click', () => start({ play: false }))
  $('replay').addEventListener('click', () => {
    markUnended()
    S.pos = 0
    S.playing = true
    timeline.setPlaying('playing')
    director.setMode('auto')
    $('btn-overview').setAttribute('aria-pressed', 'false')
  })
  $('finale-close').addEventListener('click', () => $('finale').classList.remove('on'))

  // keyboard
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target
    const native = t.closest?.('button, a, input, select, textarea, [role="switch"]')
    if (S.machine && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); stepMachine(e.key === 'ArrowRight' ? 1 : -1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next() }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev() }
    else if ((e.key === ' ' || e.code === 'Space') && !native) { e.preventDefault(); leaveMachine(); togglePlay() }
    else if ((e.key === 'e' || e.key === 'E') && !native?.matches('input, textarea')) setLevel(S.level === 'engineer' ? 'standard' : 'engineer')
    else if ((e.key === 'b' || e.key === 'B') && !native?.matches('input, textarea')) setLevel(S.level === 'basic' ? 'standard' : 'basic')
    else if (e.key === 'o' || e.key === 'O') { if (S.started) $('btn-overview').click() }
    else if (e.key === 'Escape') {
      if (S.machine) closeMachine()
      else if (director.mode === 'manual') director.setMode('auto')
      $('finale').classList.remove('on')
    }
  })

  // ================================================================================================
  // Machine card: what a machine IS, outside the journey. Opening it pauses the flow; closing puts
  // everything (camera mode, playback) back the way it was.
  // ================================================================================================
  const INSPECT_DIST = { laptop: 1.05, root: 0.95, tld: 0.95, auth: 0.95, resolver: 1.35, ixp: 1.05, edge: 1.05 }
  const ORDER = NODES.map((n) => n.id)
  function drawMachine() {
    const back = S.ret?.mode === 'overview' ? 'Back to the map' : S.idx >= 0 ? `Back to step ${S.idx + 1}` : 'Back to the journey'
    renderMachine(S.machine, { level: S.level, accent: nodes[S.machine].accent, back })
  }
  function openMachine(id) {
    if (!S.started) start({ play: false })
    if (!S.machine) {
      S.ret = { mode: director.mode === 'manual' || director.mode === 'intro' ? 'overview' : director.mode, playing: S.playing }
      if (S.playing) { S.playing = false; timeline.setPlaying('paused') }
      killTween()
      $('panel-scroll').hidden = true
      $('machine').hidden = false
    }
    const same = S.machine === id
    S.machine = id
    drawMachine()
    $('machine').scrollTop = 0
    document.body.classList.add('inspecting')
    for (const n of NODES) nodes[n.id].label.classList.toggle('is-inspect', n.id === id)
    links.setHot(new Set(links.list.filter((l) => l.a === id || l.b === id)))
    director.setMode('inspect')
    $('btn-overview').setAttribute('aria-pressed', 'false')
    if (!same) {
      director.punch()
      if (!reduced) gsap.fromTo('#machine > *', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.05, ease: 'power3.out', overwrite: true, clearProps: 'transform' })
    }
    const n = nodeDef(id)
    $('sr-status').textContent = `${n.label}: ${MACHINE_ROLE(id)}. Press Escape to go back.`
    requestAnimationFrame(() => $('m-title')?.focus({ preventScroll: true }))
  }
  const MACHINE_ROLE = (id) => document.querySelector('#m-head .chap')?.textContent ?? id
  function closeMachine({ resume = true } = {}) {
    if (!S.machine) return
    const id = S.machine
    S.machine = null
    document.body.classList.remove('inspecting')
    for (const n of NODES) nodes[n.id].label.classList.remove('is-inspect')
    $('machine').hidden = true
    $('panel-scroll').hidden = false
    if (S.idx >= 0) {
      const step = STEPS[S.idx]
      $('panel').style.setProperty('--chap', chapterColor(step.chapter))
      links.setHot(new Set(ROUTES[S.idx].segs.map((g) => g.L)))
    }
    const ret = S.ret ?? { mode: 'overview', playing: false }
    S.ret = null
    director.setMode(ret.mode)
    $('btn-overview').setAttribute('aria-pressed', String(ret.mode === 'overview'))
    if (resume && ret.playing) { S.playing = true; timeline.setPlaying('playing') }
    if (!reduced) gsap.fromTo('#panel-scroll > *:not([hidden])', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.04, ease: 'power3.out', overwrite: true, clearProps: 'transform' })
    if (resume) nodes[id].label.focus({ preventScroll: true })
  }
  // any timeline control means "back to the journey"
  function leaveMachine() { if (S.machine) { closeMachine({ resume: false }); if (director.mode === 'overview' || director.mode === 'inspect') { director.setMode('auto'); $('btn-overview').setAttribute('aria-pressed', 'false') } } }
  function stepMachine(d) { openMachine(ORDER[(ORDER.indexOf(S.machine) + d + ORDER.length) % ORDER.length]) }
  $('m-back').addEventListener('click', () => closeMachine())
  $('m-prev').addEventListener('click', () => stepMachine(-1))
  $('m-next').addEventListener('click', () => stepMachine(1))
  $('m-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]')
    if (!b) return
    closeMachine({ resume: false })
    director.setMode('auto')
    $('btn-overview').setAttribute('aria-pressed', 'false')
    jumpTo(Number(b.dataset.step))
  })

  // ================================================================================================
  // Frame
  // ================================================================================================
  const laptop = nodes.laptop
  const screenPos = new THREE.Vector3()
  laptop.screen.getWorldPosition(screenPos)
  const exTag = (step, r) => {
    const ex = step.exchange
    if (!ex) return null
    const out = r.seg.out
    const items = ex.filter((m) => (m.dir === '→') === out)
    if (!items.length) return null
    const group = ROUTES[S.idx].segs.filter((g) => g.out === out)
    const tot = group.reduce((a, g) => a + g.w, 0)
    let before = 0
    for (const g of group) { if (g === r.seg) break; before += g.w }
    const f = (before + r.local * r.seg.w) / tot
    return items[Math.min(items.length - 1, Math.floor(f * items.length))]
  }
  const poolNodes = NODES.map((n) => nodes[n.id])
  const poolCol = new THREE.Color()

  world.onFrame((dt, t) => {
    tickLeds(t)
    links.update(dt, t)
    if (S.playing && !S.scrubbing) {
      const i = Math.min(N - 1, Math.floor(S.pos))
      S.pos += (dt * S.speed) / DUR[i]
      if (S.pos >= N) { S.pos = N - 0.0001; finish() }
    }
    const idx = Math.min(N - 1, Math.max(0, Math.floor(S.pos)))
    const phase = Math.min(1, S.pos - idx)
    if (idx !== S.idx) enterStep(idx)
    const step = STEPS[idx], route = ROUTES[idx]
    const ms = step.t + smooth(A, B, phase) * step.dur

    // ---- packet position ----
    const show = step.id !== 'enter'
    let scale = 1, r = null
    if (route.single) {
      const n = nodes[route.id]
      const a = t * 0.9
      P.copy(n.anchorW).add(tmp.set(Math.cos(a) * 0.45, 0.25 + Math.sin(t * 1.7) * 0.08, Math.sin(a) * 0.45))
      // looking at the laptop's display: hover over the keyboard, not in front of the text
      if (step.id in SCREEN_STEPS) { tmp.copy(camera.position).sub(P); tmp.y = 0; tmp.setLength(0.9); P.add(tmp); P.y -= 0.8 }
      D.set(-Math.sin(a), 0, Math.cos(a))
      if (step.id === 'render') {
        const k = smooth(0.12, 0.55, phase)
        P.lerp(screenPos, k)
        scale = 1 - smooth(0.4, 0.6, phase)
      }
    } else {
      r = sampleRoute(route, Math.min(1, Math.max(0, (phase - A) / (B - A))))
    }
    // ---- encapsulation / peel ----
    const wrap = route.single ? 1 : smooth(0.0, A * 0.92, phase)
    const autoPeel = route.single ? 0 : smooth(B + 0.02, B + 0.1, phase)
    const peelTarget = Math.max(autoPeel, S.hold ? 1 : 0, S.hoverLayer ? 1 : 0)
    S.peel += (peelTarget - S.peel) * (1 - Math.exp(-dt * (reduced ? 30 : 7)))
    packet.update({ pos: P, dir: D, wrap, peel: S.peel, hiLayer: S.hoverLayer, camera, dt, t, show, scale, cols: innerWidth < innerHeight ? 3 : 99 })

    // ---- tag ----
    if (r || route.single) {
      let html = ''
      const ex = r ? exTag(step, r) : null
      if (ex) html = `<b>${esc(ex.label)}</b><span>${ex.dir === '→' ? 'to server' : 'to you'}</span>`
      else if (step.packet) {
        const L = layers(packetFor(step, 'wire'))
        if (S.level === 'basic') {
          const core = step.inner ? layers(packetFor(step, 'inner')) : L
          html = `<b>${esc(plainLayer(step.id, core[core.length - 1].layer).name)}</b><span>${step.inner ? 'in a locked box' : `${L.length} envelopes`}</span>`
        } else html = `<b>${L.map((l) => LAYER_SHORT[l.layer]).join('<i>›</i>')}</b><span>${packetFor(step, 'wire').bytes.length} B</span>`
      } else html = S.level === 'basic' ? `<b>${esc(step.chapter)}</b><span>step ${S.idx + 1} of ${N}</span>` : `<b>${esc(step.layer)}</b><span>${esc(step.chapter)}</span>`
      packet.setTag(html, show && S.peel < 0.3 && scale > 0.5 && !S.onScreen)
    }
    // keep the tag readable: a machine or cable label it flies across steps aside until it has passed
    const tagRect = packet.tagEl.classList.contains('on') ? packet.tagEl.getBoundingClientRect() : null
    if (tagRect || S.underTag) {
      S.underTag = false
      dodge ??= [...NODES.map((n) => nodes[n.id].label), ...document.querySelectorAll('.link-label')]
      for (const el of dodge) {
        let hit = false
        if (tagRect) {
          const b = el.getBoundingClientRect()
          hit = b.width > 0 && b.left < tagRect.right + 8 && b.right > tagRect.left - 8 && b.top < tagRect.bottom + 6 && b.bottom > tagRect.top - 6
        }
        el.classList.toggle('under-tag', hit)
        S.underTag ||= hit
      }
    }

    // ---- links: bright head where the packet is ----
    for (const l of links.list) l.head = -1
    if (r && phase > A && phase < B + 0.05) {
      r.seg.L.head = r.t
      for (const m of r.seg.L.mats ?? []) m.uniforms.uDir.value = r.seg.rev ? -1 : 1
    }

    // ---- node activity and ground light pools ----
    poolNodes.forEach((m, i) => {
      const d2 = m.anchorW.distanceToSquared(P)
      const target = Math.min(1.2, (step.focus === m.id ? 0.55 : 0) + Math.exp(-d2 / 7) * (show ? 1 : 0))
      m.act += (target - m.act) * (1 - Math.exp(-dt * 4))
      m.update(t, m.act)
      if (m.ringMat) m.ringMat.opacity = 0.22 + m.act * 0.6
      world.pools[i].set(m.world.x, 0, m.world.z, (m.layout.dais || 2.6) * 1.25)
      world.poolCols[i].copy(poolCol.set(m.accent)).multiplyScalar(0.035 + m.act * 0.16)
    })
    const pi = poolNodes.length
    if (pi < world.pools.length) {
      world.pools[pi].set(P.x, 0, P.z, 2.4)
      world.poolCols[pi].copy(packet.color).multiplyScalar(show ? 0.28 * Math.exp(-P.y / 5) * scale : 0)
    }

    // ---- camera ----
    const portrait = innerWidth < innerHeight
    if (director.mode === 'auto') {
      if (!S.started) director.setShot({ kind: 'overview', t })
      else if (route.single) {
        if (step.id in SCREEN_STEPS) director.setShot({ kind: 'screen', screen: laptop.screen, dist: SCREEN_STEPS[step.id], t })
        else director.setShot({ kind: 'node', node: nodes[route.id], distK: 0.85, t })
      } else if (phase < A) director.setShot({ kind: 'node', node: nodes[route.ids[0]], look: P, lookMix: 0.55, distK: 0.78, t })
      else if (phase < B) {
        if (route.frame) director.setShot({ kind: 'frame', points: route.points, packet: P, t })
        else {
          const f = nodes[step.focus]
          const prox = Math.exp(-f.anchorW.distanceToSquared(P) / 30)
          director.setShot({ kind: 'chase', packet: P, dir: D, focusProx: prox, t })
        }
      } else director.setShot({ kind: 'node', node: nodes[route.ids[route.ids.length - 1]], look: P, lookMix: portrait && step.packet ? 0.92 : 0.65, distK: 0.72, dist: portrait && step.packet ? Math.max(8, nodes[route.ids[route.ids.length - 1]].layout.shot.dist * 0.68) : null, tight: portrait && !!step.packet, el: portrait && step.packet ? (route.ids[route.ids.length - 1] === 'edge' ? 0.08 : 0.3) : 0, t })
    } else if (director.mode === 'overview') director.setShot({ kind: 'overview', t })
    else if (director.mode === 'inspect' && S.machine) director.setShot({ kind: 'node', node: nodes[S.machine], distK: INSPECT_DIST[S.machine] ?? 1.05, t })
    director.update(dt)
    const peeled = S.peel > 0.45 && !S.machine
    if (peeled !== S.peeled) { S.peeled = peeled; document.body.classList.toggle('peeled', peeled) }
    const onScreen = S.started && director.mode === 'auto' && route.single && step.id in SCREEN_STEPS
    if (onScreen !== S.onScreen) { S.onScreen = onScreen; document.body.classList.toggle('on-screen', onScreen) }
    const ov = S.started && !S.machine && director.mode === 'overview'
    if (ov !== S.ovHint) {
      S.ovHint = ov
      $('map-hint').classList.toggle('on', ov)
      document.body.classList.toggle('overview', ov)
      clearTimeout(S.hintTimer)
      if (ov) S.hintTimer = setTimeout(() => $('map-hint').classList.remove('on'), 6000)
    }

    // ---- the browser on the laptop ----
    const near = camera.position.distanceTo(laptop.anchorW) < 30
    const spin = near ? q((t * 1.1) % 1, 8) : 0
    let st
    if (!S.started) st = { mode: 'idle' }
    else if (step.id === 'enter') st = phase < 0.6 ? { mode: 'typing', typed: q(smooth(0.05, 0.5, phase), 14) } : { mode: 'loading', progress: 0, spin }
    else if (step.id === 'render') { const paint = q(smooth(0.45, 0.95, phase), 16); st = { mode: 'paint', paint, progress: paint > 0 ? 1 : 57 / TOTAL_MS, spin } }
    else st = { mode: 'loading', progress: q(ms / TOTAL_MS, 40), spin, status: STATUS[step.id] }
    laptop.setScreen(st)

    // ---- overlay ----
    timeline.update(S.pos, ms, idx, phase)
    $('addr-bar').style.transform = `scaleX(${S.started ? ms / TOTAL_MS : 0})`
  })

  // ================================================================================================
  // Go
  // ================================================================================================
  if (matchMedia('(pointer: coarse)').matches) $('map-hint').lastChild.textContent = 'Tap any machine to see what it does'
  // wait for the first frames (shader compiles happen there) before the lights come on
  loader.progress(0.86)
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  await loader.done()
  if (import.meta.env.DEV) window.__lab = { S, jumpTo, start, LAND, director }
  document.body.classList.add('ready')
  director.intro()
  if (reduced) $('intro').classList.add('static')
  else gsap.from('#intro > *', { opacity: 0, y: 18, duration: 1.1, stagger: 0.09, ease: 'power3.out', delay: 0.5 })
}

