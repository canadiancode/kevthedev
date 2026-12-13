// Prototype chapter: "Where do the numbers come from?"
// Everything on this page is computed from the library text in the browser: counting → PPMI → SVD → stars.
import '../shared/css-attr.js'
import { LIBRARY, SHOWN, GROUPS, STOP, sentences, words, learn, cosine, company } from '../shared/learn.js'
import { bindLevelButtons, esc, $ } from '../shared/ui.js'
import { createScene } from './scene.js'

const WINDOW = 3
const PAIRS = [['dog', 'cat'], ['dog', 'animal'], ['dog', 'pizza'], ['hot', 'cold']]
const TABLE_ROWS = ['dog', 'cat', 'animal', 'pizza', 'car']
const PICKS = ['dog', 'cat', 'animal', 'pizza', 'car', 'hot']
const R = 2.3

const state = {
  step: 0,
  dims: 8,
  scrambled: false,
  extra: [],          // [{ text, n }]
  readUpTo: Infinity, // sentences read so far
  focus: 'dog',
  watch: 'pizza',     // the word step 4 tracks in dog's ranking
  model: null,
  prev: new Map(),    // word -> previous coords, to keep the picture from flipping
}

const fullText = () => [LIBRARY, ...state.extra.flatMap((e) => Array(e.n).fill(e.text))].join('\n')
const allSents = () => sentences(fullText())

// ---------- maths helpers ----------
let rs = 99
const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647) - 0.5
const scrambleVecs = new Map()
function vecOf(w) {
  if (!state.model || !state.model.vocab.has(w)) return null
  if (state.scrambled) {
    const key = w + ':' + state.dims
    if (!scrambleVecs.has(key)) scrambleVecs.set(key, Float64Array.from({ length: state.dims }, rnd))
    return scrambleVecs.get(key)
  }
  return state.model.vecOf(w)
}
const score = (a, b) => { const x = vecOf(a), y = vecOf(b); return x && y ? cosine(x, y) : null }
const presentWords = () => SHOWN.filter((s) => vecOf(s.word)).map((s) => s.word)
function neighbours(w, k = 4) {
  if (!vecOf(w)) return []
  return presentWords().filter((x) => x !== w).map((x) => ({ word: x, score: score(w, x) })).sort((a, b) => b.score - a.score).slice(0, k)
}

// PCA to 3D of unit-length vectors (so distance on screen ≈ angle between vectors)
function pca3(vecs) {
  const n = vecs.length
  if (!n) return []
  const d = Math.max(3, vecs[0].length)
  const X = vecs.map((v) => { const nn = Math.hypot(...v) || 1; const o = new Float64Array(d); for (let i = 0; i < v.length; i++) o[i] = v[i] / nn; return o })
  const mean = new Float64Array(d)
  for (const x of X) for (let i = 0; i < d; i++) mean[i] += x[i] / n
  for (const x of X) for (let i = 0; i < d; i++) x[i] -= mean[i]
  const C = Array.from({ length: d }, () => new Float64Array(d))
  for (const x of X) for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) C[i][j] += x[i] * x[j]
  const comps = []
  let s = 5
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5
  for (let c = 0; c < 3; c++) {
    let v = Float64Array.from({ length: d }, r)
    for (let it = 0; it < 120; it++) {
      const w = new Float64Array(d)
      for (let i = 0; i < d; i++) { let a = 0; for (let j = 0; j < d; j++) a += C[i][j] * v[j]; w[i] = a }
      for (const p of comps) { let dd = 0; for (let i = 0; i < d; i++) dd += w[i] * p[i]; for (let i = 0; i < d; i++) w[i] -= dd * p[i] }
      const nn = Math.hypot(...w)
      if (nn < 1e-12) { v = new Float64Array(d); break }
      v = w.map((x) => x / nn)
    }
    comps.push(v)
  }
  return X.map((x) => comps.map((p) => { let a = 0; for (let i = 0; i < d; i++) a += p[i] * x[i]; return a }))
}

function layout() {
  const ws = presentWords()
  const coords = pca3(ws.map(vecOf))
  // keep orientation stable: flip any axis that points the other way from last time
  for (let a = 0; a < 3; a++) {
    let dot = 0
    ws.forEach((w, i) => { const p = state.prev.get(w); if (p) dot += p[a] * coords[i][a] })
    if (dot < 0) for (const c of coords) c[a] = -c[a]
  }
  // centre the cloud on its bounding box so no cluster hides at the edge
  for (let a = 0; a < 3; a++) { const v = coords.map((c) => c[a]); const mid = (Math.min(...v) + Math.max(...v)) / 2; for (const c of coords) c[a] -= mid }
  const rad = coords.map((c) => Math.hypot(...c)).sort((a, b) => a - b)
  const r90 = rad[Math.floor(rad.length * 0.9)] || 1
  const byWord = new Map()
  ws.forEach((w, i) => { const c = coords[i].map((x) => (x / r90) * R); byWord.set(w, c); state.prev.set(w, c) })
  return byWord
}

// ---------- scene ----------
const sky = createScene({
  container: $('canvas'), labels: $('labels'), items: SHOWN,
  onPick: (w) => { state.focus = w; renderFocus(); if (state.step === 0) renderResults(); if (state.step === 3) renderDrift() },
})

function recompute({ snap = false } = {}) {
  const sents = allSents()
  const text = sents.slice(0, Math.min(state.readUpTo, sents.length)).join('\n')
  state.model = text.trim() ? learn(text, { window: WINDOW, dims: state.dims }) : null
  if (!state.model) { sky.setTargets([], [], { snap }); renderMeter(); return }
  $('lib-n').textContent = allSents().length
  const pos = layout()
  sky.setTargets(SHOWN.map((s) => pos.get(s.word)), SHOWN.map((s) => pos.has(s.word)), { snap })
  renderFocus()
  renderMeter()
  renderStepData()
}

function renderFocus() {
  const i = SHOWN.findIndex((s) => s.word === state.focus)
  if (i < 0 || !vecOf(state.focus)) { sky.setFocus(-1, []); return }
  const nb = neighbours(state.focus, 4).map((x) => SHOWN.findIndex((s) => s.word === x.word))
  sky.setFocus(i, nb)
}

function renderMeter() {
  $('meter').innerHTML = PAIRS.map(([a, b]) => {
    const s = score(a, b)
    const v = s == null ? null : Math.max(0, s)
    return `<div class="pair"><span class="pw">${a} · ${b}</span><span class="bar"><i data-css="width:${v == null ? 0 : (v * 100).toFixed(1)}%"></i></span><b class="mono">${s == null ? '—' : s.toFixed(2)}</b></div>`
  }).join('') + `<p class="meter-cap mono">${state.scrambled ? 'Scrambled numbers' : 'Closeness, learned by counting'}</p>`
  $('meter').classList.toggle('scr', state.scrambled)
}

$('legend').innerHTML = GROUPS.map((g) => `<span><i data-css="background:${g.color}"></i>${g.label.replace(' (our label)', '')}</span>`).join('') +
  '<p>Colours are our labels, added afterwards to check the result. The counting never sees them.</p>'

// ---------- steps ----------
function go(step) {
  if (state.step === 1 && step !== 1) stopReading(true)
  state.step = step
  for (const b of document.querySelectorAll('.steps button')) b.toggleAttribute('aria-current', +b.dataset.step === step)
  for (const s of document.querySelectorAll('section.step')) s.hidden = +s.dataset.step !== step
  if (step !== 0 && state.scrambled) { state.scrambled = false; syncScramble() }
  if (step === 2 || step === 3) state.focus = 'dog'
  if (step !== 1 && state.readUpTo !== Infinity) state.readUpTo = Infinity
  recompute()
  document.querySelector('.lesson').scrollTop = 0
}
for (const b of document.querySelectorAll('.steps button')) b.addEventListener('click', () => go(+b.dataset.step))
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => go(+b.dataset.go))

function renderStepData() {
  if (state.step === 0) renderResults()
  if (state.step === 2) renderSquash()
  if (state.step === 3) renderDrift()
}

// STEP 1
$('pick').innerHTML = PICKS.map((w) => `<button type="button" class="chip" data-w="${w}">${w}</button>`).join('')
for (const b of $('pick').children) b.addEventListener('click', () => { state.focus = b.dataset.w; renderFocus(); renderResults() })
function listHTML(w, k = 4, watch = null) {
  const color = (x) => SHOWN.find((s) => s.word === x)?.color || '#fff'
  const row = (x, i, cls = '') => `<li class="${cls}"><span class="rk mono">${i + 1}</span><span class="dot" data-css="background:${color(x.word)}"></span><span class="rw">${esc(x.word)}</span><span class="bar"><i data-css="width:${(Math.max(0, x.score) * 100).toFixed(1)}%"></i></span><b class="mono">${x.score.toFixed(2)}</b></li>`
  const all = neighbours(w, 99)
  let html = all.slice(0, k).map((x, i) => row(x, i, x.word === watch ? 'watch' : '')).join('')
  const wi = watch ? all.findIndex((x) => x.word === watch) : -1
  if (wi >= k) html += `<li class="gap" aria-hidden="true">⋮</li>` + row(all[wi], wi, 'watch')
  return html
}
function renderResults() {
  for (const b of $('pick').children) b.setAttribute('aria-pressed', String(b.dataset.w === state.focus))
  $('results').innerHTML = listHTML(state.focus)
}
function syncScramble() {
  $('scramble').textContent = state.scrambled ? 'Use the learned numbers' : 'Scramble the numbers'
  $('scramble-note').innerHTML = state.scrambled
    ? 'Same database, random numbers. It still answers, just as confidently, and it\'s nonsense.'
    : 'Using numbers learned by counting.'
  document.body.classList.toggle('scrambled', state.scrambled)
}
$('scramble').addEventListener('click', () => { state.scrambled = !state.scrambled; syncScramble(); recompute() })

// STEP 2: reading
const reader = { timer: 0, s: 0, i: -1, playing: false, table: null, cols: [] }
function tableColumns() {
  const full = learn(fullText(), { window: WINDOW, dims: state.dims })
  const cols = []
  // round-robin so every row gets some of its own company in the slice
  const lists = TABLE_ROWS.map((r) => company(full, r, 8).map((c) => c.word).filter((w) => !TABLE_ROWS.includes(w)))
  for (let k = 0; k < 8 && cols.length < 12; k++) for (const l of lists) if (l[k] && !cols.includes(l[k]) && cols.length < 12) cols.push(l[k])
  $('table-size').textContent = `${full.V} × ${full.V}`
  return cols
}
function resetTable() {
  reader.cols = tableColumns()
  reader.table = Object.fromEntries(TABLE_ROWS.map((r) => [r, Object.fromEntries(reader.cols.map((c) => [c, 0]))]))
  drawTable()
}
function drawTable(flash = []) {
  let max = 1
  for (const r of TABLE_ROWS) for (const c of reader.cols) max = Math.max(max, reader.table[r][c])
  const color = (w) => SHOWN.find((s) => s.word === w)?.color || '#fff'
  $('counts').innerHTML = `<thead><tr><th></th>${reader.cols.map((c) => `<th scope="col"><span>${c}</span></th>`).join('')}</tr></thead><tbody>${TABLE_ROWS.map((r) => `<tr><th scope="row" data-css="color:${color(r)}">${r}</th>${reader.cols.map((c) => {
    const v = reader.table[r][c]
    const f = flash.includes(r + '|' + c)
    return `<td class="${f ? 'flash' : ''}" data-css="--a:${(v / max).toFixed(3)}">${v || ''}</td>`
  }).join('')}</tr>`).join('')}</tbody>`
}
const contentIdx = (toks) => toks.map((w, i) => (STOP.has(w) ? -1 : i)).filter((i) => i >= 0)
function showSentence(s, focusPos) {
  const sents = allSents()
  if (s >= sents.length) return
  const toks = words(sents[s])
  const ci = contentIdx(toks)
  const fi = ci[focusPos]
  const win = new Set(ci.slice(Math.max(0, focusPos - WINDOW), focusPos + WINDOW + 1).filter((x) => x !== fi))
  $('sentence').innerHTML = toks.map((w, i) => `<span class="${STOP.has(w) ? 'stop' : ''} ${i === fi ? 'focus' : ''} ${win.has(i) ? 'win' : ''}">${esc(w)}</span>`).join(' ')
}
function stepReader() {
  const sents = allSents()
  if (reader.s >= sents.length) { stopReading(); return }
  const toks = words(sents[reader.s])
  const ci = contentIdx(toks)
  reader.i++
  if (reader.i >= ci.length) {
    reader.s++; reader.i = -1
    state.readUpTo = reader.s
    $('read-n').textContent = reader.s
    if (reader.s % 3 === 0 || reader.s >= sents.length) recompute()
    if (reader.s >= sents.length) { stopReading(); return }
    return
  }
  const cw = ci.map((i) => toks[i])
  const fw = cw[reader.i]
  const flash = []
  if (reader.table[fw]) for (let j = Math.max(0, reader.i - WINDOW); j <= Math.min(cw.length - 1, reader.i + WINDOW); j++) {
    if (j !== reader.i && fw in reader.table && cw[j] in reader.table[fw]) { reader.table[fw][cw[j]]++; flash.push(fw + '|' + cw[j]) }
  }
  showSentence(reader.s, reader.i)
  drawTable(flash)
}
function play() {
  if (reader.playing) { stopReading(); return }
  const sents = allSents()
  if (reader.s >= sents.length || state.readUpTo === Infinity) startOver()
  reader.playing = true
  $('play').textContent = 'Pause'
  sky.pause(false)
  const tick = () => { stepReader(); if (reader.playing) reader.timer = setTimeout(tick, reader.s < 12 ? (reader.i === -1 ? 160 : 120) : (reader.i === -1 ? 60 : 40)) }
  tick()
}
function stopReading(finish = false) {
  clearTimeout(reader.timer)
  reader.playing = false
  $('play').textContent = reader.s >= allSents().length ? 'Play again' : reader.s > 0 ? 'Resume' : 'Play'
  if (finish) state.readUpTo = Infinity
}
function startOver() {
  stopReading()
  reader.s = 0; reader.i = -1
  state.readUpTo = 0
  state.prev.clear()
  $('read-n').textContent = '0'
  $('sentence').innerHTML = '<span class="placeholder">Press play to start reading.</span>'
  resetTable()
  recompute({ snap: true })
}
function readAll() {
  stopReading()
  const sents = allSents()
  reader.s = sents.length; reader.i = -1
  state.readUpTo = sents.length
  $('read-n').textContent = sents.length
  // fill the table with the full counts
  const m = learn(fullText(), { window: WINDOW, dims: state.dims })
  for (const r of TABLE_ROWS) for (const c of reader.cols) reader.table[r][c] = m.C[m.vocab.get(r) * m.V + m.vocab.get(c)] || 0
  drawTable()
  showSentence(sents.length - 1, 0)
  $('play').textContent = 'Play again'
  recompute()
}
$('play').addEventListener('click', play)
$('fast').addEventListener('click', readAll)
$('restart').addEventListener('click', startOver)

// STEP 3: squash
function renderSquash() {
  const m = state.model
  if (!m) return
  $('dims-v').textContent = state.dims
  const row = m.rowOf('dog')
  const zeros = [...row].filter((x) => !x).length
  $('raw-len').textContent = `(${row.length} numbers, ${zeros} of them zero)`
  const cv = $('raw-row'), dpr = Math.min(devicePixelRatio, 2)
  const w = cv.clientWidth || 360, h = 54
  cv.width = w * dpr; cv.height = h * dpr
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, w, h)
  const max = Math.max(...row) || 1, bw = w / row.length
  for (let j = 0; j < row.length; j++) {
    const v = row[j] / max
    g.fillStyle = v ? '#7fb4ff' : 'rgba(255,240,225,0.12)'
    const bh = v ? 6 + v * (h - 10) : 2
    g.fillRect(j * bw, h - bh, Math.max(1, bw - 0.6), bh)
  }
  const v = m.vecOf('dog'), vm = Math.max(...v.map(Math.abs)) || 1
  $('vec').innerHTML = [...v].map((x) => `<span class="${x < 0 ? 'neg' : ''}"><i data-css="height:${(Math.abs(x) / vm * 100).toFixed(0)}%"></i><em>${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}</em></span>`).join('')
  const P = (w) => m.P.subarray(m.vocab.get(w) * m.V, (m.vocab.get(w) + 1) * m.V)
  $('raw-da').textContent = cosine(P('dog'), P('animal')).toFixed(2)
  const s8 = learn(fullText(), { window: WINDOW, dims: 8 })
  $('sq-da').textContent = cosine(s8.vecOf('dog'), s8.vecOf('animal')).toFixed(2)
  const dp = score('dog', 'pizza'), da = score('dog', 'animal')
  $('dims-note').innerHTML = state.dims <= 3
    ? `<b>Too squashed.</b> With only ${state.dims} numbers, unrelated words get crammed together: dog·pizza is ${dp.toFixed(2)}.`
    : state.dims >= 14
      ? `<b>Too literal.</b> With ${state.dims} numbers, it remembers exact sentences instead of patterns: dog·animal falls to ${da.toFixed(2)}.`
      : `<b>About right.</b> Similar company merges (dog·animal ${da.toFixed(2)}), different company stays apart (dog·pizza ${dp.toFixed(2)}).`
}
$('dims').addEventListener('input', (e) => { state.dims = +e.target.value; recompute() })

// STEP 4: drift
function addSentence(text) {
  const t = text.trim().replace(/\s+/g, ' ')
  if (words(t).filter((w) => !STOP.has(w)).length < 2) return false
  const ex = state.extra.find((e) => e.text === t)
  if (ex) ex.n += 5; else state.extra.push({ text: t, n: 5 })
  const known = words(t).filter((w) => SHOWN.some((s) => s.word === w))
  state.focus = known[0] || 'dog'
  state.watch = known.find((w) => w !== state.focus) || null
  recompute()
  return true
}
for (const b of document.querySelectorAll('[data-add]')) b.addEventListener('click', () => addSentence(b.dataset.add))
$('own').addEventListener('submit', (e) => {
  e.preventDefault()
  if (addSentence($('own-in').value)) $('own-in').value = ''
})
$('reset-lib').addEventListener('click', () => { state.extra = []; recompute() })
function renderDrift() {
  $('added').innerHTML = state.extra.map((e) => `<li><b>×${e.n}</b> ${esc(e.text)}</li>`).join('')
  $('reset-lib').hidden = !state.extra.length
  $('drift-w').textContent = state.focus
  $('drift-results').innerHTML = listHTML(state.focus, 4, state.watch)
  const hc = score('hot', 'cold')
  $('hc').textContent = hc == null ? '–' : hc.toFixed(2)
}

// ---------- boot ----------
$('lib-n').textContent = allSents().length
$('read-n').textContent = 'all'
bindLevelButtons()
resetTable()
recompute({ snap: true })
renderResults()
