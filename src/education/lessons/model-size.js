/* Lesson: Model size & quantization. Pure JavaScript, nothing to download.
   Round a set of weights to fewer bits, work out parameters × bits → bytes, and compare with the
   real file sizes of the lesson models (from models.config.js).
   Ported from Abliterated/webui (static/education-more2.js "model-size"). The local lesson's
   "measure speed" step needs the loaded model, so here it points to the Local vs cloud speed test. */

import { mountLesson } from '../shell.js'
import { h, stage, remember, slider, stats, barChart } from '../ui.js'
import { CHAT_MODELS, TIERS, TIER_ORDER, formatMB } from '../ai/models.config.js'
import { seg, fmtGB, paramsOf, weightsGB } from './running-ai.js'

const { main } = mountLesson({
  slug: 'model-size',
  idea: 'A model is a giant list of numbers called <b>parameters</b> (or weights). "27B" means 27 <b>billion</b> of them. Each number normally takes 16 bits of memory. <b>Quantization</b> stores each number with fewer bits, like rounding prices to the nearest dollar: the file gets much smaller and faster, and the answers get only a little worse, up to a point.',
})

// 1 · Round the numbers yourself ------------------------------------------------
// A few made-up but realistic-looking weights (smooth waves between -1 and 1).
const WEIGHTS = Array.from({ length: 40 }, (_, i) => Math.sin(i * 0.47) * 0.8 + Math.sin(i * 1.9) * 0.18)
const q = { bits: 4 }

const s1 = stage({
  num: 1,
  title: 'Round the numbers yourself',
  explain: "The dots are a few of a model's weights. Fewer bits means fewer allowed values, so each weight gets rounded to the nearest one (the steps).",
})
const bitsSlider = slider({ label: 'Bits per number', min: 2, max: 8, value: q.bits, format: (v) => `${v}-bit`, onInput: (v) => { q.bits = v; drawQuant() } })
const chart = h('div')
const qStats = stats([])
s1.body.append(bitsSlider.el, chart, qStats.el)

const SVG = 'http://www.w3.org/2000/svg'
const svg = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  return el
}

function drawQuant() {
  const levels = 2 ** q.bits
  const lo = -1, hi = 1, step = (hi - lo) / (levels - 1)
  const rounded = WEIGHTS.map((w) => lo + Math.round((w - lo) / step) * step)
  const W = 640, H = 220
  const x = (i) => 20 + i * ((W - 40) / (WEIGHTS.length - 1))
  const y = (v) => H / 2 - v * (H / 2 - 14)
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ra-qsvg', role: 'img', 'aria-label': `Weights rounded to ${levels} allowed values` })
  if (levels <= 32) for (let i = 0; i < levels; i++) root.append(svg('line', { x1: 10, x2: W - 10, y1: y(lo + i * step), y2: y(lo + i * step), class: 'ra-qgrid' }))
  root.append(svg('polyline', { points: rounded.map((v, i) => `${x(i)},${y(v)}`).join(' '), class: 'ra-qline' }))
  WEIGHTS.forEach((w, i) => {
    root.append(svg('line', { x1: x(i), x2: x(i), y1: y(w), y2: y(rounded[i]), class: 'ra-qerr' }))
    root.append(svg('circle', { cx: x(i), cy: y(w), r: 3.5, class: 'ra-qorig' }))
  })
  chart.replaceChildren(root, h('div', { class: 'ra-legend' },
    h('span', {}, h('i', { class: 'is-orig' }), 'original weight'),
    h('span', {}, h('i', { class: 'is-q' }), `after rounding to ${levels.toLocaleString()} allowed values`),
    h('span', {}, h('i', { class: 'is-err' }), 'rounding error')))
  const err = WEIGHTS.reduce((s, w, i) => s + Math.abs(w - rounded[i]), 0) / WEIGHTS.length
  qStats.set([
    { value: levels.toLocaleString(), label: 'allowed values' },
    { value: err.toFixed(3), label: 'average rounding error' },
    { value: `~${fmtGB(weightsGB(27, q.bits))}`, label: `for a 27B model at ${q.bits}-bit (16-bit: 54 GB)`, big: true },
  ])
}

// 2 · Parameters × bits → bytes ------------------------------------------------------
const calc = { p: 27, bits: 4 }
const s2 = stage({
  num: 2,
  title: 'Work out the size of any model',
  explain: '8 bits make 1 byte. So each parameter takes <b>bits ÷ 8</b> bytes, and a billion bytes is a gigabyte. That gives a handy shortcut: <b>billions of parameters × bits ÷ 8 = gigabytes</b>.',
})
const PSIZES = [0.5, 1.7, 4, 8, 14, 27, 70]
const BITS = [16, 8, 6, 5, 4, 3, 2]
const pSeg = seg('Parameters', PSIZES.map((p) => ({ value: p, label: `${p}B` })), calc.p, (v) => { calc.p = v; pSlider.set(v); drawCalc() })
const pSlider = slider({ label: 'Or slide', min: 0.5, max: 120, step: 0.5, value: calc.p, format: (v) => `${v}B`, onInput: (v) => { calc.p = v; pSeg.set(v); drawCalc() } })
const bSeg = seg('Bits per parameter', BITS.map((b) => ({ value: b, label: b === 16 ? '16-bit (original)' : `${b}-bit` })), calc.bits, (v) => { calc.bits = v; drawCalc() })
const formula = h('div', { class: 'ra-formula', 'aria-live': 'polite' })
const allBits = barChart([], { format: (v) => fmtGB(v), showWhitespace: false })
s2.body.append(pSeg.el, pSlider.el, bSeg.el, formula, h('p', { class: 'ra-small', text: 'The same model at every bit width:' }), allBits.el,
  h('p', { class: 'ra-small', text: 'This is just the weights. Real files are a little bigger (see step 4), and running the model needs extra room for the conversation.' }))

function drawCalc() {
  const gb = weightsGB(calc.p, calc.bits)
  formula.replaceChildren(
    h('b', { text: `${calc.p} billion` }), ' × ', h('b', { text: `${calc.bits} bits` }), ' ÷ 8 =', h('span', { class: 'is-result', text: fmtGB(gb) }))
  allBits.set(BITS.map((b) => ({ label: `${b}-bit`, value: weightsGB(calc.p, b), highlight: b === calc.bits })))
}

// 3 · What the names mean ---------------------------------------------------------------
const s3 = stage({ num: 3, title: 'What the names mean' })
s3.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: '<b>27B</b> = 27 billion parameters. More usually means smarter, slower and bigger.' }),
  h('div', { class: 'e-card', html: '<b>4-bit / Q4 / 4bit</b> = each parameter stored in 4 bits. A 27B model is about 54 GB at 16-bit, but about 14 to 16 GB at 4-bit.' }),
  h('div', { class: 'e-card', html: '<b>Q4_K_M, Q8_0, Q6_K</b> = names used by GGUF files (llama.cpp, LM Studio, Ollama). The number is the bits. "K" quants keep a few important parts at higher precision, so a Q4_K_M averages a bit more than 4 bits per parameter.' }),
  h('div', { class: 'e-card', html: '<b>35B-A3B</b> = "mixture of experts": 35B parameters in total, but only about 3B are used for each token. It\'s about as fast as a small model but needs the memory of a big one.' }),
  h('div', { class: 'e-card', html: '<b>Rule of thumb:</b> 4-bit is the sweet spot for home use. Below about 3 bits, quality drops quickly.' }),
  h('div', { class: 'e-card', html: '<b>Bigger and squeezed often wins.</b> A 4-bit version of a bigger model usually beats a 16-bit version of a smaller one that takes the same memory.' }),
))

// 4 · The models in these lessons ---------------------------------------------------------
const s4 = stage({
  num: 4,
  title: 'Why the models in these lessons are so small',
  explain: 'These are the real models the lessons download, from this site\'s model list. They are the files the Qwen team publishes itself: 8-bit for the two small ones (the only version Qwen offers), 4-bit for the 4B. The <b>16-bit</b> and <b>4-bit</b> columns use the shortcut; <b>Real file</b> is the actual download, and <b>To run it</b> is roughly the memory it needs while working.',
})
const tierOf = Object.fromEntries(TIER_ORDER.map((t) => [TIERS[t].model, TIERS[t].label]))
const rows = Object.entries(CHAT_MODELS).map(([key, m]) => {
  const p = paramsOf(m.params)
  return h('tr', {},
    h('td', {}, h('b', { text: m.label }), h('small', { text: tierOf[key] ? `${tierOf[key]} tier` : 'for the thinking lesson' })),
    h('td', { class: 'is-num', text: `${fmtGB(weightsGB(p, 16))}` }),
    h('td', { class: 'is-num', text: `${fmtGB(weightsGB(p, 4))}` }),
    h('td', { class: 'is-num' }, h('b', { text: formatMB(m.downloadMB) })),
    h('td', { class: 'is-num', text: `~${formatMB(m.vramMB)}` }))
})
s4.body.append(
  h('div', { class: 'ra-table-wrap' }, h('table', { class: 'ra-table' },
    h('thead', {}, h('tr', {}, h('th', { text: 'Model' }), h('th', { text: '16-bit' }), h('th', { text: '4-bit' }), h('th', { text: 'Real file' }), h('th', { text: 'To run it' }))),
    h('tbody', {}, rows))),
  h('div', { class: 'e-cols' },
    h('div', { class: 'e-card', html: '<b>Why the real file can be bigger than the 4-bit shortcut.</b> The two small models are 8-bit files, about twice the 4-bit size. And every quantized file stores a scale number for each small group of weights so it can be un-rounded, which adds a little more.' }),
    h('div', { class: 'e-card', html: '<b>Why running it takes more.</b> "To run it" is an estimate of what the model needs on the graphics chip: the weights plus room for a 4,096-token conversation and working space.' }),
    h('div', { class: 'e-card', html: '<b>Why not a 27B?</b> At 4-bit it\'s 14 GB or more, and a browser tab (on a phone especially) can\'t hold that. So the lessons use models with 0.6 to 4 billion parameters, which is also why they get things wrong more often.' }),
  ),
)

// 5 · Where to next ------------------------------------------------------------------------
const s5 = stage({ num: 5, title: 'Fit and speed' })
s5.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: '<b>Will it fit?</b> The size you worked out has to fit in your computer\'s memory, with room to spare. <a href="/education/will-it-fit/">Pick your memory and check →</a>' }),
  h('div', { class: 'e-card', html: '<b>How fast is it?</b> Smaller files are faster to read, so fewer bits also means faster answers. <a href="/education/local-vs-cloud/">Measure a model on your device →</a>' }),
  h('div', { class: 'e-card', html: '<b>Want a bigger one?</b> On a laptop or desktop you can run a 4-bit model of several GB. <a href="/instructions/local-models/">Run a bigger one on your computer →</a>' }),
))

main.append(
  s1.el,
  s2.el,
  s3.el,
  s4.el,
  s5.el,
  remember([
    'Parameters = the numbers the model learned. B = billions.',
    'Quantization = storing those numbers with fewer bits. Smaller and faster, slightly less accurate.',
    'Memory needed ≈ parameters × bits ÷ 8, plus some room for the conversation.',
    '4-bit versions of bigger models usually beat 16-bit versions of smaller ones.',
  ]),
)

drawQuant()
drawCalc()
