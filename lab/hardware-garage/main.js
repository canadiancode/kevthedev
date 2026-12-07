// Option C — Tuning Bay. Game garage: rig on a turntable, upgrade slots with stage levels,
// a radar of stats with ghost-of-last-build, and a live benchmark run.
import * as THREE from 'three'
import gsap from 'gsap'
import { createStage } from './shared/stage.js'
import { Rig, LAYERS } from './shared/rig.js'
import { createStore } from './shared/store.js'
import { CATEGORIES, MODELS, CATALOG, part } from './shared/catalog.js'
import { fmt } from './shared/engine.js'
import { CURRENCIES, currency, setCurrency } from './shared/currency.js'
import { specs } from './shared/specs.js'
import { h, toast, ICONS, signed } from './shared/ui.js'

const $ = (id) => document.getElementById(id)
window.hgLoader?.set(0.7, 'Bolting in 160 parts')
// A build can come in through the URL (#b=case.board.cpu.cooler.ram.gpu+gpu.storage.psu&w=model)
function buildFromHash() {
  const q = new URLSearchParams(location.hash.slice(1))
  const b = q.get('b')
  if (!b) return {}
  const [cs, board, cpu, cooler, ram, gpu, storage, psu] = b.split('.')
  const build = { case: cs, board, cpu, cooler, ram, gpu: gpu && gpu !== 'none' ? gpu.split(/[+ ]/).filter(Boolean) : [], storage, psu }
  const ok = ['case', 'board', 'cpu', 'cooler', 'ram', 'storage', 'psu'].every((k) => part(k, build[k])) && build.gpu.every((g) => part('gpu', g)) && build.gpu.length <= 4
  const w = q.get('w')
  return { build: ok ? build : undefined, workload: MODELS.some((m) => m.id === w) ? w : undefined }
}
const fromHash = buildFromHash()
const store = createStore(fromHash)
const buildHash = (b, w) => `#b=${[b.case, b.board, b.cpu, b.cooler, b.ram, b.gpu.length ? b.gpu.join('+') : 'none', b.storage, b.psu].join('.')}&w=${w}`
const stage = createStage($('viewport'), {
  floor: 'garage', background: 0x0f0c0a, exposure: 1.0, envIntensity: 0.45,
  bloom: { strength: 0.7, radius: 0.6, threshold: 0.9 }, outline: 0xff8a3d, fov: 34,
  camera: [11, 5.5, 15], target: [0, 2.6, 0],
})
stage.lights.key.color.set(0xffe0bf)
stage.lights.key.intensity = 1.8
stage.lights.rim.color.set(0xff8a3d)
stage.lights.rim.intensity = 60

// ---- garage set dressing ----
const S = stage.scene
const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.92 })
const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), wallMat)
wall.position.set(0, 8, -9)
wall.receiveShadow = true
S.add(wall)
const stripMat = new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(0xfff0dc), emissiveIntensity: 2.2, toneMapped: false })
for (const x of [-3.2, 3.2]) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 9), stripMat)
  strip.position.set(x, 11, 0)
  S.add(strip)
}
const top = new THREE.SpotLight(0xfff0dc, 70, 20, 0.62, 0.7, 1.4)
top.position.set(0, 11, 1)
top.target.position.set(0, 0, 0)
top.castShadow = true
top.shadow.mapSize.set(1024, 1024)
S.add(top, top.target)

// ---- turntable ----
const turn = new THREE.Group()
S.add(turn)
const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.75, 0.16, 96), new THREE.MeshStandardMaterial({ color: 0x18171a, metalness: 0.85, roughness: 0.32 }))
disc.position.y = 0.08
disc.receiveShadow = true
turn.add(disc)
const ringMat = new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(0xd8dde4), emissiveIntensity: 0.5, toneMapped: false })
const ring = new THREE.Mesh(new THREE.TorusGeometry(4.68, 0.02, 8, 160), ringMat)
ring.rotation.x = Math.PI / 2
ring.position.y = 0.12
turn.add(ring)
const plate = new THREE.Mesh(new THREE.RingGeometry(3.9, 3.95, 96), new THREE.MeshBasicMaterial({ color: 0x2a2a2c }))
plate.rotation.x = -Math.PI / 2
plate.position.y = 0.162
turn.add(plate)
const rig = new Rig({ accent: 0xff8a3d })
rig.root.position.y = 0.16
turn.add(rig.root)
stage.onFrame((dt) => {
  rig.update(dt)
  if (spinOn) turn.rotation.y += dt * spinSpeed
  ringMat.emissiveIntensity = 0.35 + rig.load * 0.9
})
let sheetOpen = false, inspecting = null, exploded = false
let userSpin = true // the overview turntable; the pause button controls this
let spinOn = true
let spinSpeed = 0.12

// ---- slots ----
let active = null
CATEGORIES.forEach((c) => {
  $('slots').append(h('button', { class: 'slot', type: 'button', 'data-cat': c.id, onclick: () => (active === c.id ? closeShop() : openShop(c.id)) },
    h('span', { class: 'ic', html: ICONS[c.id] }),
    h('span', {}, h('span', { class: 'c' }, c.label), h('span', { class: 'p' }), h('span', { class: 'pips' })),
    h('span', { class: 'arrow' }, '›')))
})

function faceFront() {
  const tgt = Math.round(turn.rotation.y / (Math.PI * 2)) * Math.PI * 2
  spinOn = false
  return gsap.to(turn.rotation, { y: tgt, duration: 0.9, ease: 'power3.inOut' })
}
function openShop(cat) {
  if (inspecting) stopInspect(false)
  active = cat
  document.body.classList.add('shopping')
  faceFront().then(() => {
    if (active !== cat) return
    const f = rig.focus(cat)
    const p = f.position.clone().sub(f.target).multiplyScalar(1.45 * Math.max(1, 0.9 / stage.camera.aspect)).add(f.target)
    p.y += 1.2
    const t = f.target.clone()
    t.y -= 0.75 // keep the part above the shop tray
    stage.flyTo({ position: p, target: t }, { duration: 1.3 })
  })
  stage.outlinePass.selectedObjects = cat === 'case' ? [rig.containers.case] : [rig.containers[cat]]
  renderShop()
  $('shop').classList.add('open')
  $('shop').setAttribute('aria-hidden', 'false')
  markSlots()
}
// The category tabs ride on top of the parts tray, so CSS needs the tray's height
new ResizeObserver(() => document.documentElement.style.setProperty('--shop-h', $('shop').offsetHeight + 'px')).observe($('shop'))
function closeShop() {
  active = null
  document.body.classList.remove('shopping')
  $('shop').classList.remove('open')
  $('shop').setAttribute('aria-hidden', 'true')
  stage.outlinePass.selectedObjects = []
  if (!inspecting) stage.flyTo(homePose(), { duration: 1.4 })
  spinOn = userSpin && !inspecting
  markSlots()
}
// Pull the camera back on tall, narrow screens so the whole case fits across
const homePose = () => {
  const target = new THREE.Vector3(0, 2.5, 0)
  const k = Math.max(1, 0.95 / stage.camera.aspect)
  return { position: new THREE.Vector3(11, 5.5, 15).sub(target).multiplyScalar(k).add(target), target }
}
function markSlots() {
  document.querySelectorAll('.slot').forEach((b) => b.classList.toggle('on', b.dataset.cat === active))
  // keep the open category's tab in view when the tab row scrolls (narrow windows)
  const on = active && document.querySelector('.slot.on')
  if (on) requestAnimationFrame(() => { const row = $('slots'); if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' }) })
}
$('shop-close').addEventListener('click', closeShop)
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (sheetOpen) closeSheet()
  else if (document.body.classList.contains('stats-open')) toggleStats(false)
  else if (!$('pop-layers').hidden || !$('pop-light').hidden) closePops()
  else if (running) stopRun()
  else if ($('result').classList.contains('open')) hideResult()
  else if (inspecting) stopInspect()
  else if (active) closeShop()
})

// click parts
let down = null
$('viewport').addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]))
$('viewport').addEventListener('pointerup', (e) => {
  if (running || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
  const objs = Object.entries(rig.containers).filter(([k, c]) => k !== 'glass' && c.visible && (c.userData.mode || 'solid') === 'solid').map(([, c]) => c)
  const hit = stage.raycast(e, objs)[0]
  const cat = hit && rig.categoryOf(hit.object)
  if (cat && !inspecting) openShop(cat)
})

// ---- shop filters ----
const filt = {}
const BRAND_ALIAS = { WD_BLACK: 'WD', 'be': 'be quiet!', G: 'G.Skill', 'G.SKILL': 'G.Skill' }
const brandOf = (p) => p.id === 'none' ? '' : p.maker || BRAND_ALIAS[p.name.split(' ')[0]] || p.name.split(' ')[0]
const SORTS = [['rec', 'Featured'], ['price', 'Price ↑'], ['-price', 'Price ↓'], ['speed', 'Fastest'], ['value', 'Tok/s per $'], ['name', 'A–Z']]
function renderFilters(cat, all, f) {
  const box = $('filters'), F = () => filt[cat] || (filt[cat] = { q: '', brand: '', sort: 'rec', fit: false })
  const brands = [...new Set(all.map(({ p }) => brandOf(p)).filter(Boolean))].sort()
  const key = cat + '|' + brands.join(',') + '|' + all.length
  if (box.dataset.key !== key) {
    box.dataset.key = key
    box.innerHTML = ''
    const search = h('label', { class: 'f-search' }, h('span', { 'aria-hidden': 'true' }, '⌕'),
      h('input', { id: 'f-q', type: 'search', placeholder: `Search ${all.length} parts`, 'aria-label': 'Search parts', autocomplete: 'off', spellcheck: 'false', oninput: (e) => { F().q = e.target.value; renderShop() }, onkeydown: (e) => { if (e.key === 'Escape' && e.target.value) { e.stopPropagation(); e.target.value = ''; F().q = ''; renderShop() } } }))
    const chips = h('div', { class: 'f-brands', role: 'group', 'aria-label': 'Maker' },
      ...['', ...brands].map((b) => h('button', { type: 'button', 'data-b': b, onclick: () => { F().brand = F().brand === b ? '' : b; renderShop() } }, b || 'All')))
    const sort = h('select', { id: 'f-sort', 'aria-label': 'Sort', onchange: (e) => { F().sort = e.target.value; renderShop() } }, ...SORTS.map(([v, l]) => h('option', { value: v }, l)))
    const fit = h('label', { class: 'f-fit' }, h('input', { id: 'f-fit', type: 'checkbox', onchange: (e) => { F().fit = e.target.checked; renderShop() } }), h('span', {}, 'Fits build'))
    box.append(search, chips, h('div', { class: 'f-right' }, fit, h('label', { class: 'f-sort' }, h('span', {}, 'Sort'), sort), h('i', { id: 'f-count' })))
  }
  const qi = $('f-q')
  if (qi.value !== f.q) qi.value = f.q
  $('f-sort').value = f.sort
  $('f-fit').checked = f.fit
  box.querySelectorAll('.f-brands button').forEach((b) => b.classList.toggle('on', b.dataset.b === f.brand))
}

// ---- shop cards ----
const STAGE_NAMES = ['STOCK', 'STAGE 1', 'STAGE 2', 'STAGE 3', 'STAGE 4', 'STAGE 5']
function renderShop() {
  if (!active) return
  const cat = active, st = store.state, s = st.stats
  const meta = CATEGORIES.find((c) => c.id === cat)
  $('shop-cat').textContent = `Slot ${String(CATEGORIES.indexOf(meta) + 1).padStart(2, '0')} · Upgrades`
  $('shop-title').textContent = meta.label
  const cnt = $('count')
  cnt.innerHTML = ''
  if (cat === 'gpu' && st.build.gpu.length) {
    cnt.append(h('span', {}, 'CARDS'))
    const max = s.r.board.pcie.length
    for (let n = 1; n <= 4; n++) cnt.append(h('button', { type: 'button', class: n === st.build.gpu.length ? 'on' : '', disabled: n > max ? '' : false, onclick: () => store.setGpuCount(n) }, n))
  }
  const curId = cat === 'gpu' ? st.build.gpu[0] || 'none' : st.build[cat]
  const base = s.work.fits ? s.work.tps : 0
  const f = filt[cat] || (filt[cat] = { q: '', brand: '', sort: 'rec', fit: false })
  const all = store.options(cat).map((p) => {
    const on = p.id === curId
    const pv = on ? { stats: s, notes: [] } : store.preview(cat, p.id)
    return { p, on, pv, t: pv.stats.work.fits ? pv.stats.work.tps : 0 }
  })
  renderFilters(cat, all, f)
  const q = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  let list = all.filter(({ p, on, pv }) => on || (
    (!f.brand || brandOf(p) === f.brand) &&
    (!f.fit || !pv.stats.errors) &&
    q.every((w) => (p.name + ' ' + specs(cat, p).join(' ') + ' ' + (p.blurb || '')).toLowerCase().includes(w))))
  const by = { price: (a, b) => a.p.price - b.p.price, '-price': (a, b) => b.p.price - a.p.price, speed: (a, b) => b.t - a.t || a.p.price - b.p.price, value: (a, b) => (b.t / Math.max(1, b.pv.stats.price)) - (a.t / Math.max(1, a.pv.stats.price)), name: (a, b) => a.p.name.localeCompare(b.p.name) }[f.sort]
  if (by) list = [...list].sort(by)
  $('f-count').textContent = `${list.length} of ${all.length}`
  $('cards').innerHTML = ''
  if (!list.length) $('cards').append(h('p', { class: 'empty' }, 'Nothing matches. ', h('button', { type: 'button', class: 'x', onclick: () => { filt[cat] = null; renderShop() } }, 'Clear filters')))
  list.forEach(({ p, on, pv, t }, i) => {
    const dt = t - base, dp = pv.stats.price - s.price
    const bigNow = s.biggest?.model.params || 0, bigThen = pv.stats.biggest?.model.params || 0
    $('cards').append(h('div', { role: 'button', tabindex: 0, 'aria-pressed': on ? 'true' : 'false', class: 'card' + (on ? ' on' : '') + (pv.stats.errors ? ' bad' : ''), style: `--i:${Math.min(i, 10)}`, onclick: () => install(cat, p.id), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); install(cat, p.id) } } },
      h('span', { class: `stage t${p.tier}` }, STAGE_NAMES[p.tier] || 'STOCK'),
      makerLink(p, 'mk'),
      h('h3', {}, p.name),
      h('p', { class: 'sp' }, specs(cat, p).slice(0, 3).join('  ·  ')),
      h('div', { class: 'deltas' },
        h('div', {}, h('i', {}, 'Tok/s'), h('b', { class: on ? '' : dt > 0.05 ? 'up' : dt < -0.05 ? 'down' : '' }, on ? fmt.tps(t) : Math.abs(dt) < 0.05 ? '±0' : signed(dt, fmt.tps))),
        h('div', {}, h('i', {}, 'Max model'), h('b', { class: on ? '' : bigThen > bigNow ? 'up' : bigThen < bigNow ? 'down' : '' }, pv.stats.biggest?.model.short || '—'))),
      h('div', { class: 'cost' }, on ? fmt.money(cat === 'gpu' ? s.r.gpus.reduce((a, g) => a + g.price, 0) : p.price) : signed(dp, fmt.money), h('small', {}, pv.notes.length ? `+${pv.notes.length} SWAP${pv.notes.length > 1 ? 'S' : ''}` : pv.stats.errors ? 'CONFLICT' : ''))))
  })
  const cur = part(cat, curId)
  const inst = $('installed')
  inst.innerHTML = ''
  inst.append(h('span', {}, h('i', {}, 'Installed'), h('b', {}, (cat === 'gpu' && st.build.gpu.length > 1 ? st.build.gpu.length + '× ' : '') + cur.name)))
  if (cat !== 'gpu' || st.build.gpu.length) inst.append(h('button', { type: 'button', class: 'x', onclick: () => startInspect(cat) }, 'Take out'))
  const ml = makerLink(cur, 'x')
  if (ml) inst.append(ml)
  const sel = $('cards').querySelector('.card.on')
  if (sel) $('cards').scrollTo({ left: sel.offsetLeft - 40, behavior: 'smooth' })
}
function install(cat, id) {
  const cur = cat === 'gpu' ? store.state.build.gpu[0] || 'none' : store.state.build[cat]
  if (cur === id) return
  store.set(cat, id)
  const fb = h('div', { class: 'flashbang go' })
  document.body.append(fb)
  setTimeout(() => fb.remove(), 1000)
}

// ---- radar ----
const N = 6, R = 92
const ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / N
const pt = (i, v) => [Math.cos(ang(i)) * R * v, Math.sin(ang(i)) * R * v]
const poly = (vals) => vals.map((v, i) => pt(i, Math.max(0.04, v)).join(',')).join(' ')
const labels = store.state.stats.radar.map((r) => r.label)
$('radar').innerHTML = `
  ${[0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${poly(Array(N).fill(k))}" fill="none" stroke="rgba(255,255,255,${k === 1 ? 0.18 : 0.07})"/>`).join('')}
  ${Array.from({ length: N }, (_, i) => { const [x, y] = pt(i, 1); return `<line x1="0" y1="0" x2="${x}" y2="${y}" stroke="rgba(255,255,255,.07)"/>` }).join('')}
  <polygon id="rg" fill="none" stroke="rgba(255,255,255,.5)" stroke-dasharray="3 3"/>
  <polygon id="rc" fill="rgba(255,138,61,.22)" stroke="#ff8a3d" stroke-width="1.6" stroke-linejoin="round"/>
  ${labels.map((l, i) => { const [x, y] = pt(i, 1.2); return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${l}</text>` }).join('')}
`
const rv = { cur: Array(N).fill(0), ghost: Array(N).fill(0) }
function drawRadar(vals, prev) {
  const from = [...rv.cur]
  const o = { t: 0 }
  gsap.to(o, { t: 1, duration: 1.1, ease: 'power3.out', onUpdate: () => {
    rv.cur = from.map((f, i) => f + (vals[i] - f) * o.t)
    $('rc').setAttribute('points', poly(rv.cur))
  } })
  $('rg').setAttribute('points', poly(prev))
}

// ---- bars ----
const BARS = [
  ['speed', 'Speed', (s) => (s.work.fits ? s.work.tps : 0), (v) => `${fmt.tps(v)}<small>tok/s</small>`, (v) => Math.log10(1 + v) / Math.log10(251)],
  ['cap', 'Capacity', (s) => s.vram + s.ramGB * 0.85, (v, s) => `${s.biggest?.model.short || '—'}<small>max</small>`, (v) => Math.log10(1 + v) / Math.log10(1000)],
  ['eff', 'Efficiency', (s) => (s.work.fits ? (s.work.tps * 1000) / s.inferenceW : 0), (v) => `${v.toFixed(0)}<small>tok/kJ</small>`, (v) => Math.log10(1 + v) / Math.log10(400)],
]
BARS.forEach(([k, label]) => $('bars').append(h('div', { class: 'bar' }, h('i', {}, label, h('b', { id: 'bv-' + k })), h('div', { class: 'track' }, h('span', { class: 'ghost', id: 'bg-' + k }), h('span', { class: 'gain', id: 'bn-' + k }), h('span', { class: 'fill', id: 'bf-' + k })))))
MODELS.forEach((m) => $('wl').append(h('button', { type: 'button', 'data-m': m.id, onclick: () => store.setWorkload(m.id) }, h('span', {}, m.short))))

// ---- store reactions ----
let first = true
store.on((st) => {
  const s = st.stats, p = st.prev
  rig.setBuild(st.build, { animate: true })
  if (!first && st.changed[0] !== 'workload') { rig.setLoad(0.9); setTimeout(() => !running && rig.setLoad(0.1), 1500) }
  // HUD
  $('letter').textContent = s.tier.letter
  $('letter').className = 'letter ' + s.tier.letter
  $('tiername').textContent = s.tier.name
  if (p && p.tier.letter !== s.tier.letter) gsap.fromTo('#rating', { scale: 1.12 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, .5)' })
  if (!first && st.changed[0] === 'undo') toast($('toasts'), 'UNDO  Back to the previous build')
  const o = { v: p ? p.price : 0 }
  gsap.to(o, { v: s.price, duration: first ? 1.6 : 0.9, ease: 'power3.out', onUpdate: () => ($('price').textContent = fmt.money(o.v)) })
  $('pwr').textContent = `${s.inferenceW} W load · ${s.noise} dBA`
  $('go-sub').textContent = s.work.fits ? `${s.work.model.name} · est. ${fmt.tps(s.work.tps)} tok/s` : `${s.work.model.name} · won't fit`
  document.querySelectorAll('#wl button').forEach((b) => b.classList.toggle('on', b.dataset.m === st.workload))
  $('mp-name').textContent = s.work.model.short
  $('p-letter').textContent = s.tier.letter
  $('p-letter').className = 'letter ' + s.tier.letter
  $('p-tier').textContent = s.tier.name
  // slots
  const errCats = new Set(s.issues.filter((i) => i.level === 'error').map((i) => i.cat))
  document.querySelectorAll('.slot').forEach((b) => {
    const cat = b.dataset.cat
    const curId = cat === 'gpu' ? st.build.gpu[0] || 'none' : st.build[cat]
    const cur = part(cat, curId)
    b.querySelector('.p').textContent = (cat === 'gpu' && st.build.gpu.length > 1 ? st.build.gpu.length + '× ' : '') + cur.name.replace(/\s*\(used\)/, '')
    b.querySelector('.pips').innerHTML = Array.from({ length: 5 }, (_, k) => `<b class="${k < cur.tier ? 'f' : ''}"></b>`).join('')
    b.classList.toggle('err', errCats.has(cat))
  })
  // radar + bars
  drawRadar(s.radar.map((r) => r.v), (p || s).radar.map((r) => r.v))
  BARS.forEach(([k, , get, f, scale]) => {
    const v = get(s), pv = p ? get(p) : v
    const cl = (x) => Math.max(0, Math.min(1, scale(x))) * 100
    $('bv-' + k).innerHTML = f(v, s)
    $('bf-' + k).style.width = cl(Math.min(v, pv)) + '%'
    $('bn-' + k).style.width = cl(v) + '%'
    $('bg-' + k).style.width = cl(pv) + '%'
    // settle: after the gain flash, fill catches up
    setTimeout(() => ($('bf-' + k).style.width = cl(v) + '%'), 1300)
  })
  if (active) renderShop()
  if (sheetOpen) renderSheet()
  try { history.replaceState(null, '', buildHash(st.build, st.workload)) } catch {}
  $('t-undo') && ($('t-undo').disabled = !store.canUndo())
  st.notes.forEach((n, i) => setTimeout(() => toast($('toasts'), 'AUTO-MATCH  ' + n.msg), i * 220))
  first = false
})

// ---- benchmark ----
const TEXT = `Running a model locally means every token is computed on your own hardware. Each new word needs the model to read all of its active weights from memory once, so memory bandwidth, not raw compute, sets the pace. A 32-billion-parameter model at four-bit quantization weighs about twenty gigabytes. On a card with 1.8 terabytes per second of bandwidth that is roughly sixty passes a second, which is why fast VRAM matters more than core count. When the model is bigger than your VRAM, layers spill into system memory, which is ten to twenty times slower, and speed drops off a cliff. Mixture-of-experts models only read the experts they route to, so a 120B MoE can run faster than a dense 32B. That is the whole game: fit the model in the fastest memory you can afford. `
let running = false, runTl = null
$('go').addEventListener('click', startRun)
$('run-stop').addEventListener('click', stopRun)
function startRun() {
  const s = store.state.stats
  if (active) closeShop()
  if (!s.work.fits) { showResult(s, null); return }
  running = true
  document.body.classList.add('running')
  $('run').classList.add('open')
  $('run').setAttribute('aria-hidden', 'false')
  $('run-model').textContent = `${s.work.model.name} · Q4 · ${s.work.mode === 'gpu' ? 'all on GPU' : Math.round(s.work.gpuShare * 100) + '% on GPU'}`
  rig.setLoad(1)
  spinOn = true
  gsap.to({ v: spinSpeed }, { v: 0.5, duration: 2, onUpdate() { spinSpeed = this.targets()[0].v } })
  stage.flyTo({ position: new THREE.Vector3(7.5, 3.4, 10), target: new THREE.Vector3(0, 2.6, 0) }, { duration: 2.4, ease: 'power2.inOut' })
  gsap.to(stage.bloomPass, { strength: 1.0, duration: 2 })

  const words = TEXT.split(/(\s+)/)
  const total = 1024
  const tpsTrue = s.work.tps
  const ttft = 2048 / s.work.prefill // a 2k-token prompt
  const genSec = Math.min(9, total / tpsTrue)
  const shownTokens = Math.round(genSec * tpsTrue)
  const st = { tok: 0, w: 120, t: 38 }
  let wi = 0, acc = ''
  $('stream').innerHTML = `<span style="color:var(--dim)">&gt; reading prompt (2,048 tokens)…</span>`
  const startAt = performance.now() + ttft * 1000 + 600
  const tick = () => {
    if (!running) return
    const now = performance.now()
    const el = (now - startAt) / 1000
    if (el < 0) { requestAnimationFrame(tick); return }
    const target = Math.min(shownTokens, Math.floor(el * tpsTrue))
    while (st.tok < target) {
      st.tok++
      // ~1.3 tokens per word
      if (Math.random() < 0.77) { acc += words[wi % words.length] + (words[wi + 1] || ''); wi += 2 }
    }
    $('stream').innerHTML = acc.slice(-640).replace(/</g, '&lt;') + '<span class="cur"></span>'
    $('r-tok').textContent = st.tok.toLocaleString()
    $('r-tps').textContent = fmt.tps(tpsTrue * (0.97 + Math.random() * 0.06))
    st.w += (s.inferenceW - st.w) * 0.06
    st.t += (Math.min(84, 52 + s.inferenceW / 60) - st.t) * 0.012
    $('r-w').textContent = Math.round(st.w * (0.98 + Math.random() * 0.04))
    $('r-t').textContent = Math.round(st.t) + '°'
    if (st.tok >= shownTokens) { finish(s, { tokens: shownTokens, sec: genSec, ttft, peakT: st.t }); return }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
function settle() {
  running = false
  document.body.classList.remove('running')
  $('run').classList.remove('open')
  $('run').setAttribute('aria-hidden', 'true')
  rig.setLoad(0.1)
  gsap.to({ v: spinSpeed }, { v: 0.12, duration: 1.5, onUpdate() { spinSpeed = this.targets()[0].v } })
  gsap.to(stage.bloomPass, { strength: 0.7, duration: 1.5 })
}
function stopRun() { settle(); stage.flyTo(homePose(), { duration: 1.4 }) }
function finish(s, r) { settle(); setTimeout(() => showResult(s, r), 400) }
function showResult(s, r) {
  const el = $('result')
  el.innerHTML = ''
  if (!r) {
    el.append(h('p', { class: 'k' }, 'Benchmark failed'),
      h('h2', {}, "Won't load"),
      h('p', { class: 'sub' }, `${s.work.model.name} needs about ${Math.round(s.work.need)} GB. This rig has ${s.vram} GB of VRAM and ${s.ramGB} GB of RAM. Add VRAM or memory, or pick a smaller model.`))
  } else {
    el.append(h('p', { class: 'k' }, `Benchmark · ${s.work.model.name}`),
      h('h2', {}, fmt.tps(s.work.tps), h('small', {}, 'tok/s')),
      h('p', { class: 'sub' }, `${r.tokens.toLocaleString()} tokens in ${r.sec.toFixed(1)} s · ${s.work.mode === 'gpu' ? 'fully on GPU' : Math.round(s.work.gpuShare * 100) + '% on GPU, rest in RAM'}`),
      h('dl', {},
        h('div', {}, h('dt', {}, 'First token'), h('dd', {}, (r.ttft < 1 ? Math.round(r.ttft * 1000) + ' ms' : r.ttft.toFixed(1) + ' s'))),
        h('div', {}, h('dt', {}, 'Power draw'), h('dd', {}, s.inferenceW + ' W')),
        h('div', {}, h('dt', {}, 'Tokens per kWh'), h('dd', {}, s.tokensPerKwh.toLocaleString())),
        h('div', {}, h('dt', {}, 'Rig class'), h('dd', {}, `${s.tier.letter} · ${s.tier.name}`))))
  }
  el.append(h('div', { class: 'acts' }, h('button', { type: 'button', onclick: () => { hideResult(); openShop('gpu') } }, 'Upgrade'), h('button', { type: 'button', onclick: () => { hideResult(); if (r) startRun() } }, r ? 'Run again' : 'Close')))
  el.classList.add('open')
  document.body.classList.add('resulting')
  el.setAttribute('aria-hidden', 'false')
}
function hideResult() {
  $('result').classList.remove('open')
  document.body.classList.remove('resulting')
  $('result').setAttribute('aria-hidden', 'true')
  if (!running && !active) stage.flyTo(homePose(), { duration: 1.2 })
}


// ---- maker links ----
function makerLink(p, cls) {
  if (!p?.url) return null
  let host = ''
  try { host = new URL(p.url).hostname.replace(/^www\./, '') } catch { return null }
  return h('a', { class: cls + ' maker', href: p.url, target: '_blank', rel: 'noopener noreferrer', title: `${p.name} on ${host}`, onclick: (e) => {
      e.stopPropagation()
      // always a new tab, even in browsers or embeds that ignore target="_blank"
      if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        const w = window.open(p.url, '_blank')
        if (w) { w.opener = null; e.preventDefault() } // else fall back to the link's own target="_blank"

      }
    }, onkeydown: (e) => e.stopPropagation() },
    cls === 'mk' ? 'Maker ↗' : `${host} ↗`)
}

// ---- currency ----
const curSel = $('cur')
CURRENCIES.forEach((c) => curSel.append(h('option', { value: c.code, title: c.label }, c.code)))
curSel.value = currency().code
curSel.title = 'US prices, converted at approximate exchange rates'
curSel.addEventListener('change', () => {
  setCurrency(curSel.value)
  $('price').textContent = fmt.money(store.state.stats.price)
  if (active) renderShop()
  if (sheetOpen) renderSheet()
  if (inspecting) renderInspect()
  if (curSel.value !== 'USD') toast($('toasts'), `PRICES IN ${curSel.value}  Converted from US prices at approximate rates`)
})

// ---- tool dock ----
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
const IC = {
  pause: svg('<rect x="7" y="5" width="3.2" height="14" rx="1"/><rect x="13.8" y="5" width="3.2" height="14" rx="1"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z"/>'),
  xray: svg('<rect x="5" y="3.5" width="14" height="17" rx="1.5" stroke-dasharray="2.2 2"/><rect x="8.5" y="7" width="7" height="5.5" rx=".6"/><path d="M8.5 15.5h7"/>'),
  explode: svg('<rect x="9" y="9" width="6" height="6" rx=".8"/><path d="M4 4l3 3M20 4l-3 3M4 20l3-3M20 20l-3-3M4 4h3M4 4v3M20 4h-3M20 4v3M4 20h3M4 20v-3M20 20h-3M20 20v-3"/>'),
  layers: svg('<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.2L12 16.7l8.5-4.5M3.5 15.9L12 20.4l8.5-4.5"/>'),
  light: svg('<circle cx="12" cy="11" r="5.5"/><path d="M9.5 17.5h5M10 20.5h4M12 2v1.5M4 11H2.5M21.5 11H20M5.6 4.6l1 1M18.4 4.6l-1 1"/>'),
  sheet: svg('<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4.5"/>'),
  stats: svg('<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6" rx=".5"/><rect x="11" y="7" width="3" height="10" rx=".5"/><rect x="16" y="4" width="3" height="13" rx=".5"/>'),
  home: svg('<path d="M4.5 11L12 4.5 19.5 11M6.5 9.5V19.5h4v-5h3v5h4v-10"/>'),
  undo: svg('<path d="M9 4.5L4.5 9 9 13.5"/><path d="M4.5 9h10a5 5 0 010 10H9"/>'),
}
const tools = $('tools')
const tool = (id, label, key, icon, onclick) => {
  const b = h('button', { type: 'button', class: 'tool', id: 't-' + id, 'aria-label': label, onclick, html: icon + `<span class="tip">${label}${key ? `<kbd>${key}</kbd>` : ''}</span>` })
  tools.append(b)
  return b
}
// Touch screens have no hover: flash the label briefly on tap
tools.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return
  const b = e.target.closest('.tool')
  if (!b) return
  tools.querySelectorAll('.peek').forEach((x) => x.classList.remove('peek'))
  b.classList.add('peek')
  clearTimeout(b._peek)
  b._peek = setTimeout(() => b.classList.remove('peek'), 1400)
})
const pressed = (id, v) => { const b = $('t-' + id); b.classList.toggle('on', !!v); b.setAttribute('aria-pressed', v ? 'true' : 'false') }

tool('spin', 'Pause turntable', 'P', IC.pause, () => setSpin(!userSpin))
function setSpin(v) {
  userSpin = v
  if (!active && !inspecting && !running) spinOn = v
  const b = $('t-spin')
  b.innerHTML = (v ? IC.pause : IC.play) + `<span class="tip">${v ? 'Pause turntable' : 'Spin turntable'}<kbd>P</kbd></span>`
  b.setAttribute('aria-label', v ? 'Pause turntable' : 'Spin turntable')
  pressed('spin', !v)
}
tool('xray', 'X-ray case', 'X', IC.xray, () => setLayer('case', (rig.modes.case || 'solid') === 'solid' ? 'ghost' : 'solid'))
tool('explode', 'Exploded view', 'E', IC.explode, () => explodeTo(!exploded))
tool('layers', 'Parts & layers', 'L', IC.layers, () => togglePop('layers'))
tool('light', 'Lighting & cables', 'C', IC.light, () => togglePop('light'))
tool('stats', 'Performance & model', 'S', IC.stats, () => toggleStats())
tool('sheet', 'Build sheet', 'B', IC.sheet, () => (sheetOpen ? closeSheet() : openSheet()))
tool('undo', 'Undo last swap', '⌘Z', IC.undo, () => store.undo())
tool('home', 'Reset view', 'H', IC.home, resetView)
$('t-undo').disabled = true
pressed('spin', false); pressed('xray', false); pressed('explode', false)

// ---- performance panel: a sidebar on desktop, a slide-up sheet on small screens ----
const small = matchMedia('(max-width: 980px)')
function toggleStats(force) {
  closePops()
  const cls = small.matches ? 'stats-open' : 'stats-hidden'
  const on = force ?? !document.body.classList.contains(cls)
  document.body.classList.toggle(cls, on)
  pressed('stats', small.matches ? on : !on)
  syncModelPick()
}
// The Model button beside Run benchmark shows/hides the performance panel (open by default on desktop)
function syncModelPick() {
  const open = small.matches ? document.body.classList.contains('stats-open') : !document.body.classList.contains('stats-hidden')
  $('model-pick').setAttribute('aria-expanded', open ? 'true' : 'false')
}
small.addEventListener('change', () => { document.body.classList.remove('stats-open', 'stats-hidden'); pressed('stats', small.matches ? false : true); syncModelPick() })
pressed('stats', !small.matches)
syncModelPick()
$('perf-close').addEventListener('click', () => toggleStats(false))
$('model-pick').addEventListener('click', () => (small.matches ? toggleStats(true) : toggleStats()))

// ---- layers ----
const LAYER_NAMES = { case: 'Chassis', board: 'Motherboard', cpu: 'Processor', cooler: 'Cooling', ram: 'Memory', gpu: 'Graphics', storage: 'Storage', psu: 'Power supply', cables: 'Cables' }
function setLayer(layer, mode) {
  rig.setLayer(layer, mode)
  pressed('xray', (rig.modes.case || 'solid') !== 'solid')
  if (!$('pop-layers').hidden) renderLayers()
}
function renderLayers() {
  const el = $('pop-layers')
  el.innerHTML = ''
  el.append(h('div', { class: 'pop-head' }, h('b', {}, 'Parts & layers'), h('button', { type: 'button', class: 'x', onclick: () => { Object.keys(LAYERS).forEach((k) => rig.setLayer(k, 'solid')); setLayer('case', 'solid') } }, 'Show all')))
  Object.keys(LAYERS).forEach((k) => {
    const mode = rig.modes[k] || 'solid'
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': LAYER_NAMES[k] })
    ;[['solid', 'Show'], ['ghost', 'Ghost'], ['hidden', 'Hide']].forEach(([m, l]) => seg.append(h('button', { type: 'button', role: 'radio', 'aria-checked': mode === m ? 'true' : 'false', class: mode === m ? 'on' : '', onclick: () => setLayer(k, m) }, l)))
    const canLift = k !== 'cables' && !(k === 'gpu' && !store.state.build.gpu.length)
    el.append(h('div', { class: 'lrow' }, h('span', {}, LAYER_NAMES[k]), seg,
      h('button', { type: 'button', class: 'lift', disabled: canLift ? false : '', title: `Take out the ${LAYER_NAMES[k].toLowerCase()}`, 'aria-label': `Take out the ${LAYER_NAMES[k].toLowerCase()}`, onclick: () => { closePops(); startInspect(k) } }, '⤴')))
  })
  el.append(h('p', { class: 'pop-foot' }, 'Ghost keeps a part visible as an outline. Take out lifts it clear of the case.'))
}

// ---- lighting & cables ----
const ACCENTS = [['Amber', '#ff8a3d'], ['Ice', '#dfe8ff'], ['Cyan', '#37d4ff'], ['Violet', '#9b6bff'], ['Magenta', '#ff4fb8'], ['Lime', '#9cff57'], ['Red', '#ff3b30'], ['Off', '#000000']]
const SLEEVES = [['Black', '#1a1a1c'], ['White', '#d9d9d6'], ['Grey', '#5c5f66'], ['Red', '#b3261e'], ['Blue', '#1f4fa8'], ['Match', 'accent']]
const prefs = (() => { try { return JSON.parse(localStorage.getItem('hg.prefs') || '{}') } catch { return {} } })()
const savePrefs = () => { try { localStorage.setItem('hg.prefs', JSON.stringify(prefs)) } catch {} }
function applyLook() {
  const acc = prefs.accent || '#ff8a3d'
  rig.setAccent(acc === '#000000' ? 0x050505 : acc)
  const sl = prefs.sleeve || '#1a1a1c'
  rig.M.sleeve.color.set(sl === 'accent' ? (acc === '#000000' ? '#1a1a1c' : acc) : sl)
  rig.M.sleeve.roughness = sl === '#d9d9d6' ? 0.7 : 0.55
}
function renderLight() {
  const el = $('pop-light')
  el.innerHTML = ''
  const sw = (list, key, def) => h('div', { class: 'swatches', role: 'radiogroup' }, list.map(([name, c]) => h('button', {
    type: 'button', role: 'radio', 'aria-label': name, title: name, 'aria-checked': (prefs[key] || def) === c ? 'true' : 'false', class: (prefs[key] || def) === c ? 'on' : '',
    style: c === 'accent' ? `background: conic-gradient(#ff8a3d, #37d4ff, #ff4fb8, #9cff57, #ff8a3d)` : `background:${c}`,
    onclick: () => { prefs[key] = c; savePrefs(); applyLook(); renderLight() },
  })))
  el.append(h('div', { class: 'pop-head' }, h('b', {}, 'Lighting & cables')),
    h('i', { class: 'pop-k' }, 'RGB accent'), sw(ACCENTS, 'accent', '#ff8a3d'),
    h('i', { class: 'pop-k' }, 'Cable sleeving'), sw(SLEEVES, 'sleeve', '#1a1a1c'))
}
function togglePop(which) {
  const el = $('pop-' + which)
  const open = el.hidden
  closePops()
  if (!open) return
  ;(which === 'layers' ? renderLayers : renderLight)()
  el.hidden = false
  pressed(which, true)
}
function closePops() { ['layers', 'light'].forEach((k) => { $('pop-' + k).hidden = true; pressed(k, false) }) }
addEventListener('pointerdown', (e) => { if (!e.target.closest('.pop, .tools')) closePops() })
applyLook()

// ---- explode ----
function explodeTo(on) {
  exploded = on
  if (on && inspecting) stopInspect(false)
  gsap.to(rig, { explode: on ? 1 : 0, duration: 1.3, ease: 'expo.inOut', onUpdate: () => rig.applyExplode() })
  pressed('explode', on)
  if (!active) stage.flyTo(on ? { position: new THREE.Vector3(13, 7.5, 20), target: new THREE.Vector3(0, 2.4, 1.6) } : homePose(), { duration: 1.4 })
}

// ---- take a part out ----
const ORDER = ['case', 'board', 'cpu', 'cooler', 'ram', 'gpu', 'storage', 'psu']
function startInspect(layer) {
  if (layer === 'gpu' && !store.state.build.gpu.length) return
  inspecting = layer
  if (active) closeShop()
  if (exploded) { exploded = false; gsap.to(rig, { explode: 0, duration: 0.8, onUpdate: () => rig.applyExplode() }); pressed('explode', false) }
  document.body.classList.add('inspecting')
  spinOn = false
  faceFront().then(() => {
    if (inspecting !== layer) return
    rig.inspect(layer)
    const f = rig.inspectFocus(layer)
    // narrow screens need more distance to fit the part's width
    const k = Math.max(1, 1.5 / stage.camera.aspect)
    const pos = f.position.clone().sub(f.target).multiplyScalar(k).add(f.target)
    stage.flyTo({ position: pos, target: f.target }, { duration: 1.4 })
  })
  renderInspect()
  $('inspect').classList.add('open')
}
function stopInspect(fly = true) {
  if (!inspecting) return
  inspecting = null
  rig.inspect(null)
  document.body.classList.remove('inspecting')
  $('inspect').classList.remove('open')
  if (fly) { stage.flyTo(homePose(), { duration: 1.3 }); spinOn = userSpin }
}
function renderInspect() {
  const k = inspecting
  if (!k) return
  const st = store.state
  const id = k === 'gpu' ? st.build.gpu[0] : st.build[k]
  const p = part(k, id)
  const el = $('inspect')
  el.innerHTML = ''
  const step = (d) => {
    let i = ORDER.indexOf(k)
    do { i = (i + d + ORDER.length) % ORDER.length } while (ORDER[i] === 'gpu' && !st.build.gpu.length)
    startInspect(ORDER[i])
  }
  el.append(
    h('button', { type: 'button', class: 'nav', 'aria-label': 'Previous part', onclick: () => step(-1) }, '‹'),
    h('div', { class: 'who' }, h('i', {}, `Taken out · ${LAYER_NAMES[k]}`), h('b', {}, (k === 'gpu' && st.build.gpu.length > 1 ? st.build.gpu.length + '× ' : '') + p.name),
      h('span', {}, specs(k, p).slice(0, 3).join('  ·  ') + '  ·  ' + fmt.money(k === 'gpu' ? p.price * st.build.gpu.length : p.price))),
    makerLink(p, 'x') || '',
    h('button', { type: 'button', class: 'x', onclick: () => { const c = k; stopInspect(false); openShop(c) } }, 'Swap'),
    h('button', { type: 'button', class: 'x put', onclick: () => stopInspect() }, 'Put back'),
    h('button', { type: 'button', class: 'nav', 'aria-label': 'Next part', onclick: () => step(1) }, '›'))
}
store.on(() => { if (inspecting) renderInspect() })

function resetView() {
  closePops()
  if (sheetOpen) closeSheet()
  if (inspecting) stopInspect(false)
  if (active) closeShop()
  if (exploded) explodeTo(false)
  Object.keys(LAYERS).forEach((k) => rig.setLayer(k, 'solid'))
  pressed('xray', false)
  spinOn = userSpin
  stage.flyTo(homePose(), { duration: 1.3 })
}

// ---- build sheet ----
function partPower(cat, s) {
  const r = s.r
  switch (cat) {
    case 'cpu': return r.cpu.tdp
    case 'gpu': return r.gpus.reduce((a, g) => a + g.tdp, 0)
    case 'ram': return r.ram.sticks * 5
    case 'cooler': return r.cooler.kind === 'aio' ? 20 : 8
    case 'case': return r.case.fans * 3
    case 'board': return 45
    case 'storage': return 10
    default: return null
  }
}
function renderSheet() {
  const st = store.state, s = st.stats
  const el = $('sheet')
  el.innerHTML = ''
  const rows = CATEGORIES.map((c) => {
    const n = c.id === 'gpu' ? st.build.gpu.length : 1
    const p = c.id === 'gpu' ? part('gpu', st.build.gpu[0] || 'none') : part(c.id, st.build[c.id])
    const w = partPower(c.id, s)
    return h('tr', {},
      h('th', { scope: 'row' }, h('span', { class: 'ic', html: ICONS[c.id] }), c.label),
      h('td', { class: 'nm' }, h('b', {}, (n > 1 ? n + '× ' : '') + p.name), h('small', {}, specs(c.id, p).slice(0, 3).join(' · ')), makerLink(p, 'mk')),
      h('td', { class: 'num' }, w == null ? '—' : w ? `${w} W` : '—'),
      h('td', { class: 'num' }, fmt.money(p.price * Math.max(1, n))))
  })
  const issues = s.issues.filter((i) => i.level !== 'ok')
  el.append(
    h('div', { class: 'sheet-head' }, h('p', {}, h('i', {}, `Build sheet · ${s.tier.letter} class`), h('b', {}, s.tier.name)), h('button', { type: 'button', class: 'x', onclick: closeSheet }, 'ESC')),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Part'), h('th', { scope: 'col' }, 'Product'), h('th', { scope: 'col', class: 'num' }, 'Power'), h('th', { scope: 'col', class: 'num' }, 'Price'))),
      h('tbody', {}, rows),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colspan: 2 }, 'Total'), h('td', { class: 'num' }, `${s.peakW} W`), h('td', { class: 'num tot' }, fmt.money(s.price))))),
    h('div', { class: 'facts' },
      h('div', {}, h('i', {}, 'PSU load at peak'), h('b', {}, `${Math.round(s.psuLoad * 100)}%`), h('small', {}, `${s.peakW} W of ${s.r.psu.watts} W`)),
      h('div', {}, h('i', {}, 'Wall draw'), h('b', {}, `${s.wallW} W`), h('small', {}, `${s.inferenceW} W while generating`)),
      h('div', {}, h('i', {}, 'Memory for models'), h('b', {}, `${s.vram} GB`), h('small', {}, `VRAM, plus ${s.ramGB} GB system RAM`)),
      h('div', {}, h('i', {}, s.work.model.short), h('b', {}, s.work.fits ? `${fmt.tps(s.work.tps)} tok/s` : "Won't fit"), h('small', {}, `${fmt.money(s.costPerHour)} of power per hour`))),
    h('ul', { class: 'checks' }, (issues.length ? issues : [{ level: 'ok', msg: 'Every part fits and is compatible.' }]).map((i) => h('li', { class: i.level }, i.msg))),
    h('div', { class: 'sheet-acts' },
      h('button', { type: 'button', onclick: copyList }, 'Copy parts list'),
      h('button', { type: 'button', onclick: copyLink }, 'Copy share link')),
    h('p', { class: 'fine' }, currency().code === 'USD' ? 'Approximate US street prices. Check the maker or a retailer before you buy.' : `Converted from US prices at an approximate rate (1 USD ≈ ${currency().rate} ${currency().code}). Local prices include tax and vary.`))
}
function openSheet() { closePops(); sheetOpen = true; renderSheet(); $('sheet').classList.add('open'); $('sheet').setAttribute('aria-hidden', 'false'); document.body.classList.add('sheeting'); pressed('sheet', true) }
function closeSheet() { sheetOpen = false; $('sheet').classList.remove('open'); $('sheet').setAttribute('aria-hidden', 'true'); document.body.classList.remove('sheeting'); pressed('sheet', false) }
async function copyText(t, msg) {
  try { await navigator.clipboard.writeText(t); toast($('toasts'), msg) } catch { prompt('Copy this:', t) }
}
function copyList() {
  const st = store.state, s = st.stats
  const lines = CATEGORIES.map((c) => {
    const n = c.id === 'gpu' ? st.build.gpu.length : 1
    const p = c.id === 'gpu' ? part('gpu', st.build.gpu[0] || 'none') : part(c.id, st.build[c.id])
    return `${c.label}: ${n > 1 ? n + '× ' : ''}${p.name} — ${fmt.money(p.price * Math.max(1, n))}${p.url ? '  ' + p.url : ''}`
  })
  copyText([`Hardware Garage build (${s.tier.letter} class · ${s.tier.name})`, ...lines, `Total: ${fmt.money(s.price)}  ·  peak ${s.peakW} W`, `${s.work.model.name}: ${s.work.fits ? fmt.tps(s.work.tps) + ' tok/s (est.)' : "won't fit"}`, location.href].join('\n'), 'COPIED  Parts list on your clipboard')
}
function copyLink() { copyText(location.href, 'COPIED  Share link on your clipboard') }

// ---- keyboard ----
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); store.undo(); return }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key.toLowerCase()
  if (running && k !== 'escape') return
  if (k === '/' && active) { e.preventDefault(); $('f-q')?.focus() }
  else if (k === 'p') setSpin(!userSpin)
  else if (k === 'x') $('t-xray').click()
  else if (k === 'e') explodeTo(!exploded)
  else if (k === 'l') togglePop('layers')
  else if (k === 'c') togglePop('light')
  else if (k === 's') toggleStats()
  else if (k === 'b') (sheetOpen ? closeSheet() : openSheet())
  else if (k === 'h') resetView()
})

// intro: the loader's lamp comes on once the first frames have rendered (shaders compiled), then the camera flies in
stage.camera.position.set(4, 2.2, 8)
let warm = 0
stage.onFrame(() => { if (++warm === 3) window.hgLoader?.set(1, 'Lights on') })
;(window.hgLoader?.revealed || Promise.resolve()).then(() => stage.flyTo(homePose(), { duration: 3, ease: 'power2.inOut' }))
window.__garage = { stage, rig, store, turn, openShop, startRun, startInspect, stopInspect, explodeTo, setSpin }
