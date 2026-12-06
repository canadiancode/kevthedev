/* Lesson: Will it fit? Pure JavaScript, nothing to download.
   The local lesson read the owner's Mac (sysctl) and LM Studio's model list. A web page can't do that,
   so the visitor picks their computer and memory, and sees which popular open models fit at which
   quantization. The last stage shows what this browser itself reports (capabilities.js), and which
   lesson tier it would get.
   Ported from Abliterated/webui (education_more2.py fit_info + static/education-more2.js "will-it-fit"). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, slider, examples, notice } from '../ui.js'
import { detect } from '../ai/capabilities.js'
import { TIERS, TIER_ORDER, resolveChatModel, formatMB } from '../ai/models.config.js'
import { seg, verdict, fmtGB } from './running-ai.js'

const { main } = mountLesson({
  slug: 'will-it-fit',
  idea: "To run a model, its whole file has to fit in your computer's memory, plus some room for the conversation. On a Mac with Apple silicon the graphics chip shares the main memory, but macOS only lets it use <b>part</b> of it. On a PC, the fast memory is the graphics card's own (VRAM). That's the real limit.",
})

// ---------------------------------------------------------------- the maths (all estimates)

/** Weights: billions × bits ÷ 8, plus ~10% for the scale numbers and parts kept at higher precision. */
const weights = (p, bits) => ((p * bits) / 8) * (bits < 16 ? 1.1 : 1)
/** Conversation room (the KV cache), rough: grows with the context and, more slowly, with model size. */
const kvCache = (p, ctxK) => ctxK * 0.125 * Math.sqrt(p / 8)
const EXTRAS = 1 // the program running the model, working space
const OS_PC = 6 // what Windows and everyday apps keep for themselves, roughly

const st = { kind: 'mac', ram: 16, vram: 8, p: 8, act: null, bits: 4, ctx: 8, bw: null }

/** How much memory the model can use. fast: where it runs well. slow: extra room it can spill into (PC only). */
function budget() {
  if (st.kind === 'mac') return { fast: st.ram * (st.ram > 36 ? 0.75 : 0.67), slow: 0 }
  const ramFree = Math.max(0, st.ram - OS_PC)
  if (st.kind === 'pc-gpu') return { fast: Math.max(0, st.vram - 0.5), slow: ramFree }
  return { fast: ramFree, slow: 0 } // CPU only: main memory is all there is
}

function need(p, bits, ctx = st.ctx) {
  const w = weights(p, bits), kv = kvCache(p, ctx)
  return { w, kv, ov: EXTRAS, tot: w + kv + EXTRAS }
}

/** 'good' | 'warn' | 'slow' | 'bad' with words. */
function judge(tot) {
  const b = budget()
  if (tot <= b.fast * 0.85) return { kind: 'good', short: 'fits', text: 'Fits comfortably.' }
  if (tot <= b.fast) return { kind: 'warn', short: 'tight', text: 'Fits, but tight. Close other big apps.' }
  if (st.kind === 'pc-gpu' && tot <= b.fast + b.slow)
    return { kind: 'slow', short: 'slow', text: "Too big for the graphics card. It can still run with part of it in main memory, but much slower." }
  if (st.kind === 'mac' && tot <= st.ram)
    return { kind: 'bad', short: 'no', text: 'Too big for the graphics memory limit. It may not load, or will be very slow.' }
  return { kind: 'bad', short: 'no', text: "Won't fit: bigger than the memory you have." }
}

// ---------------------------------------------------------------- 1 · Your computer

const s1 = stage({
  num: 1,
  title: 'Your computer',
  explain: "A web page can't see how much memory your computer has (more on that in step 5), so pick it here. On a Mac: Apple menu → About This Mac. On Windows: Settings → System → About, and Task Manager → Performance → GPU for the graphics card's memory.",
})
const RAM = [8, 16, 18, 24, 32, 36, 48, 64, 96, 128, 192]
const VRAM = [4, 6, 8, 10, 12, 16, 20, 24, 32, 48]
const kindSeg = seg('Type', [
  { value: 'mac', label: 'Mac with Apple silicon' },
  { value: 'pc-gpu', label: 'PC with a graphics card' },
  { value: 'pc-cpu', label: 'PC without one' },
], st.kind, (v) => { st.kind = v; st.bw = null; drawAll() })
const ramSeg = seg('Memory (RAM)', RAM.map((g) => ({ value: g, label: `${g} GB` })), st.ram, (v) => { st.ram = v; drawAll() })
const vramSeg = seg("Graphics card memory (VRAM)", VRAM.map((g) => ({ value: g, label: `${g} GB` })), st.vram, (v) => { st.vram = v; drawAll() })
const usableOut = h('div', { class: 'e-cols' })
s1.body.append(kindSeg.el, ramSeg.el, vramSeg.el, usableOut)

function drawComputer() {
  vramSeg.el.hidden = st.kind !== 'pc-gpu'
  const b = budget()
  const cards = []
  if (st.kind === 'mac') {
    cards.push(h('div', { class: 'e-card', html: `<b>Usable for AI: about ${Math.round(b.fast)} GB</b> of your ${st.ram} GB. The graphics chip shares the main memory, but macOS only lets it use roughly ${st.ram > 36 ? 'three-quarters' : 'two-thirds'} by default. The rest is for macOS and your apps.` }))
  } else if (st.kind === 'pc-gpu') {
    cards.push(h('div', { class: 'e-card', html: `<b>Fast: about ${fmtGB(b.fast)}</b> on the graphics card (a little goes to your screen). This is where a model runs well.` }))
    cards.push(h('div', { class: 'e-card', html: `<b>Slow overflow: about ${fmtGB(b.slow)}</b> of main memory (your ${st.ram} GB minus about ${OS_PC} GB for Windows and apps). A model that spills into it still runs, much slower.` }))
  } else {
    cards.push(h('div', { class: 'e-card', html: `<b>Usable for AI: about ${fmtGB(b.fast)}</b> (your ${st.ram} GB minus about ${OS_PC} GB for Windows and apps). Without a graphics card the processor does the work: it runs, but small models are the comfortable choice.` }))
  }
  cards.push(h('div', { class: 'e-card', html: '<b>These are estimates.</b> The exact limits depend on your computer, the app you use and what else is open.' }))
  usableOut.replaceChildren(...cards)
}

// ---------------------------------------------------------------- 2 · Try a model size

const s2 = stage({ num: 2, title: 'Try a model size', explain: 'Pick a size, or slide. The bar shows what the model needs; the red line is what your computer can give it.' })
const PRESETS = [
  { label: 'Small (3B)', value: 3 }, { label: 'Medium (8B)', value: 8 }, { label: 'Large (14B)', value: 14 },
  { label: 'Very large (27B)', value: 27 }, { label: 'MoE (35B-A3B)', value: 35 }, { label: 'Huge (70B)', value: 70 },
]
const pSlider = slider({ label: 'Parameters', min: 0.5, max: 120, step: 0.5, value: st.p, format: (v) => `${v}B`, onInput: (v) => { st.p = v; st.act = null; drawAll() } })
const bSlider = slider({ label: 'Bits (quantization)', min: 2, max: 16, value: st.bits, format: (v) => `${v}-bit`, onInput: (v) => { st.bits = v; drawAll() } })
const cSlider = slider({ label: 'Conversation room (context)', min: 2, max: 128, step: 2, value: st.ctx, format: (v) => `${v}k tokens`, onInput: (v) => { st.ctx = v; drawAll() } })
const fitOut = h('div')
s2.body.append(
  examples(PRESETS, (p) => { setModel(p, p === 35 ? 3 : null) }, { label: 'Sizes:' }),
  h('div', { class: 'ra-controls' }, pSlider.el, bSlider.el, cSlider.el),
  fitOut)

function setModel(p, act = null, bits = null) {
  st.p = p
  st.act = act
  pSlider.set(p)
  if (bits) { st.bits = bits; bSlider.set(bits) }
  drawAll()
}

function drawFit() {
  const n = need(st.p, st.bits)
  const b = budget()
  const limit = b.fast
  const scale = Math.max(limit * 1.4, n.tot, 1)
  const pct = (x) => `${Math.min(100, (x / scale) * 100)}%`
  const seg = (cls, gb, label = '') => { const s = h('span', { class: cls, text: label }); s.style.width = pct(gb); return s }
  const line = h('i', { class: 'ra-fitline' }, h('em', { text: `${st.kind === 'pc-gpu' ? 'graphics card' : 'usable'} ~${fmtGB(limit)}` }))
  line.style.left = pct(limit)
  const v = judge(n.tot)
  fitOut.replaceChildren(
    h('div', { class: 'ra-fitbar', role: 'img', 'aria-label': `Needs about ${fmtGB(n.tot)}, usable about ${fmtGB(limit)}` },
      seg('is-w', n.w, `model ${fmtGB(n.w)}`), seg('is-kv', n.kv), seg('is-ov', n.ov), line),
    h('div', { class: 'ra-legend' },
      h('span', {}, h('i', { class: 'is-w' }), `model file ~${fmtGB(n.w)}`),
      h('span', {}, h('i', { class: 'is-kv' }), `conversation room ~${fmtGB(n.kv)}`),
      h('span', {}, h('i', { class: 'is-ov' }), `extras ~${fmtGB(n.ov)}`)),
    verdict(v.kind === 'slow' ? 'warn' : v.kind, `~${fmtGB(n.tot)} needed. ${v.text}`,
      'Rough estimate: the model file is parameters × bits ÷ 8 plus about 10%. Real numbers vary by model design.'))
}

// ---------------------------------------------------------------- 3 · Popular open models

/* Parameter counts from each model's page on Hugging Face (rounded). active = parameters used per token
   (mixture-of-experts models). */
const MODELS = [
  { name: 'Llama 3.2 3B', by: 'Meta', p: 3.2, url: 'https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct' },
  { name: 'Qwen3 4B', by: 'Alibaba', p: 4, url: 'https://huggingface.co/Qwen/Qwen3-4B', note: 'The Full tier model in these lessons' },
  { name: 'Llama 3.1 8B', by: 'Meta', p: 8, url: 'https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct' },
  { name: 'Qwen3 8B', by: 'Alibaba', p: 8.2, url: 'https://huggingface.co/Qwen/Qwen3-8B' },
  { name: 'Gemma 3 12B', by: 'Google', p: 12, url: 'https://huggingface.co/google/gemma-3-12b-it' },
  { name: 'Qwen3 14B', by: 'Alibaba', p: 14.8, url: 'https://huggingface.co/Qwen/Qwen3-14B' },
  { name: 'Mistral Small 3.1 24B', by: 'Mistral AI', p: 24, url: 'https://huggingface.co/mistralai/Mistral-Small-3.1-24B-Instruct-2503' },
  { name: 'Gemma 3 27B', by: 'Google', p: 27, url: 'https://huggingface.co/google/gemma-3-27b-it' },
  { name: 'Qwen3 30B-A3B', by: 'Alibaba', p: 30.5, active: 3.3, url: 'https://huggingface.co/Qwen/Qwen3-30B-A3B' },
  { name: 'Qwen3 32B', by: 'Alibaba', p: 32.8, url: 'https://huggingface.co/Qwen/Qwen3-32B' },
  { name: 'Llama 3.3 70B', by: 'Meta', p: 70, url: 'https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct' },
  { name: 'Qwen3 235B-A22B', by: 'Alibaba', p: 235, active: 22, url: 'https://huggingface.co/Qwen/Qwen3-235B-A22B' },
]
const QUANTS = [16, 8, 6, 4, 3]

const s3 = stage({
  num: 3,
  title: 'Popular open models on your computer',
  explain: 'Each cell is the estimated memory needed (model, conversation room from step 2, extras). Click a size to load it into step 2.',
})
const table = h('div', { class: 'ra-table-wrap' })
const tableKey = h('p', { class: 'ra-small' })
s3.body.append(table, tableKey)

function drawTable() {
  const head = h('tr', {}, h('th', { text: 'Model' }), ...QUANTS.map((b) => h('th', { class: 'ra-cell', text: b === 16 ? '16-bit' : `${b}-bit` })))
  const rows = MODELS.map((m) => h('tr', {},
    h('td', {},
      h('a', { href: m.url, target: '_blank', rel: 'noopener noreferrer' }, h('b', { text: m.name })),
      h('small', { text: `${m.by} · ${m.p}B${m.active ? `, ${m.active}B used per token` : ''}${m.note ? ` · ${m.note}` : ''}` })),
    ...QUANTS.map((bits) => {
      const n = need(m.p, bits)
      const v = judge(n.tot)
      const cell = h('td', { class: `ra-cell is-${v.kind}` },
        h('button', { type: 'button', class: 'ra-cellbtn', title: `${m.name} at ${bits}-bit: ~${fmtGB(n.tot)}. ${v.text}`, onclick: () => { setModel(m.p, m.active || null, bits); s2.el.scrollIntoView({ behavior: 'smooth', block: 'start' }) } },
          fmtGB(n.tot)))
      return cell
    })))
  table.replaceChildren(h('table', { class: 'ra-table ra-fit-table' }, h('thead', {}, head), h('tbody', {}, rows)))
  tableKey.replaceChildren(
    h('span', { class: 'ra-cell is-good', text: ' fits ' }), ' ',
    h('span', { class: 'ra-cell is-warn', text: ' tight ' }), ' ',
    st.kind === 'pc-gpu' ? h('span', { class: 'ra-cell is-slow', text: ' runs slowly (spills out of the graphics card) ' }) : null, st.kind === 'pc-gpu' ? ' ' : null,
    h('span', { class: 'ra-cell is-bad', text: " won't fit " }),
    ` · With ${st.ctx}k tokens of conversation room. Sizes are estimates from the parameter counts on each model's page; real files differ a little.`)
}

// ---------------------------------------------------------------- 4 · How fast will it write?

/* Memory bandwidth in GB/s: manufacturers' published specs (top configuration of each chip).
   Writing each token means reading the active weights once, so top speed ≈ bandwidth ÷ active model size. */
const BW = [
  ['Apple M1', 68], ['Apple M1 Pro', 200], ['Apple M1 Max', 400], ['Apple M1 Ultra', 800],
  ['Apple M2', 100], ['Apple M2 Pro', 200], ['Apple M2 Max', 400], ['Apple M2 Ultra', 800],
  ['Apple M3', 100], ['Apple M3 Pro', 150], ['Apple M3 Max', 400], ['Apple M3 Ultra', 819],
  ['Apple M4', 120], ['Apple M4 Pro', 273], ['Apple M4 Max', 546],
  ['Typical PC memory (DDR5, two sticks)', 80], ['NVIDIA RTX 4060 (8 GB)', 272], ['NVIDIA RTX 3060 (12 GB)', 360],
  ['NVIDIA RTX 3090 (24 GB)', 936], ['NVIDIA RTX 4090 (24 GB)', 1008], ['NVIDIA RTX 5090 (32 GB)', 1792],
]
const BW_DEFAULT = { mac: 'Apple M2', 'pc-gpu': 'NVIDIA RTX 3060 (12 GB)', 'pc-cpu': 'Typical PC memory (DDR5, two sticks)' }

const s4 = stage({
  num: 4,
  title: 'How fast will it write?',
  explain: "To write each token, the computer reads the model's weights from memory once. So the speed of the memory, its <b>bandwidth</b>, sets the top speed: <b>tokens per second ≈ bandwidth ÷ model size</b>. This uses the model from step 2.",
})
const bwSel = h('select', { class: 'e-select', 'aria-label': 'Memory bandwidth' })
for (const [name, gbs] of BW) bwSel.append(h('option', { value: name, text: `${name} · ${gbs} GB/s` }))
bwSel.addEventListener('change', () => { st.bw = bwSel.value; drawSpeed() })
const aSlider = slider({ label: 'Parameters used per token', min: 0.5, max: 120, step: 0.5, value: st.p, format: (v) => `${v}B`, onInput: (v) => { st.act = Math.min(v, st.p); drawSpeed() } })
const speedOut = h('div')
s4.body.append(
  h('div', { class: 'ra-controls' }, h('label', { class: 'e-slider' }, h('span', { text: 'Memory' }), bwSel), aSlider.el),
  h('p', { class: 'ra-small', text: "Used per token is the same as the size, except for mixture-of-experts models: a 35B-A3B uses only about 3B per token, which is why it's so fast. Bandwidth figures are the makers' published specs." }),
  speedOut)

function drawSpeed() {
  const name = st.bw || BW_DEFAULT[st.kind]
  bwSel.value = name
  const gbs = BW.find(([n]) => n === name)[1]
  const a = Math.min(st.act ?? st.p, st.p)
  aSlider.set(a)
  aSlider.el.querySelector('b').textContent = a < st.p ? `${a}B of ${st.p}B` : `${a}B`
  const gb = (a * st.bits) / 8
  const top = gbs / gb
  const feel = top >= 30 ? ['good', 'Faster than you can read.'] : top >= 10 ? ['warn', 'About reading speed.'] : ['bad', "Slower than reading: you'll wait."]
  speedOut.replaceChildren(verdict(feel[0], `Top speed ~${Math.round(top)} tokens per second. ${feel[1]}`,
    `${gbs} GB/s ÷ ${fmtGB(gb)} read per token. That's a ceiling, not a measurement: real speed is lower, and it drops as the chat gets longer. It only holds if the model fits; a model spilling out of fast memory is far slower.`),
  h('p', { class: 'ra-small', html: 'Want a real number? <a href="/education/local-vs-cloud/">Local vs cloud</a> measures a small model on this device.' }))
}

// ---------------------------------------------------------------- 5 · This browser right now

const s5 = stage({
  num: 5,
  title: 'What this browser can handle right now',
  explain: 'The lessons on this site run the model inside the browser, on the graphics chip, through <b>WebGPU</b>. Here is what this browser reports. Nothing is downloaded and nothing leaves your device.',
})
const browserOut = h('div', {}, h('p', { class: 'e-empty', text: 'Checking…' }))
s5.body.append(browserOut)

async function drawBrowser() {
  const caps = await detect()
  let quota = null
  try { quota = (await navigator.storage.estimate()).quota || null } catch {}
  const cores = navigator.hardwareConcurrency || null
  const row = (k, v, small) => [h('dt', { text: k }), h('dd', {}, v, small ? h('small', { text: small }) : null)]
  const kv = h('dl', { class: 'ra-kv' },
    ...row('WebGPU', caps.webgpu ? 'Yes' : 'No', caps.webgpu ? 'The graphics chip can run the lesson models.' : caps.reason),
    ...(caps.webgpu ? [
      ...row('Graphics chip', caps.adapter || 'Not shared by this browser', 'Browsers often give only a vague name, on purpose.'),
      ...row('16-bit math (shader-f16)', caps.f16 ? 'Yes' : 'No', caps.f16 ? 'Lets the graphics chip do some of the maths in 16-bit, which is faster.' : 'The maths runs in 32-bit instead: the same answers, a bit slower.'),
      ...row('Biggest single GPU block', caps.maxBufferMB ? formatMB(caps.maxBufferMB) : 'Unknown', 'The largest piece of graphics memory one part of a model may use. Not your total memory.'),
    ] : []),
    ...row('Memory it reports', caps.deviceMemory != null ? `${caps.deviceMemory} GB` : 'Not reported',
      'Browsers report memory coarsely on purpose: Chrome and Edge round it to a rough step and cap it at a maximum (so a big computer can show less than it has), and Safari and Firefox don\'t share it at all. Exact numbers would help websites recognise ("fingerprint") your device.'),
    ...row('Processor threads', cores ? String(cores) : 'Not reported', 'Some browsers cap or round this too.'),
    ...row('Storage this site may use', quota ? formatMB(quota / 1e6) : 'Not reported', 'Where downloaded models are kept. Browsers set this from your disk size (Firefox uses free space).'),
    ...row('Phone or tablet', caps.mobile ? 'Yes' : 'No', ''),
  )
  const parts = [kv]
  if (caps.webgpu) {
    const auto = caps.autoTier
    const m = resolveChatModel(auto, { f16: caps.f16 })
    parts.push(verdict('good', `This device can handle the ${TIERS[auto].label} tier: ${m.label}, a ${formatMB(m.downloadMB)} download.`,
      `It needs about ${formatMB(m.vramMB)} of graphics memory to run. ${caps.reason || ''}`.trim()))
    parts.push(notice('info', caps.tier === 'light' && auto !== 'light'
      ? `Lessons start with the <b>Light</b> model so the first download is small. You can pick ${TIERS[auto].label} on any lesson's download card.`
      : `Lessons on this device load the <b>${TIERS[caps.tier].label}</b> model. You can change it on any lesson's download card.`))
    parts.push(h('div', { class: 'ra-table-wrap' }, h('table', { class: 'ra-table' },
      h('thead', {}, h('tr', {}, h('th', { text: 'Tier' }), h('th', { text: 'Model' }), h('th', { text: 'Download' }), h('th', { text: 'Graphics memory' }))),
      h('tbody', {}, TIER_ORDER.map((t) => {
        const tm = resolveChatModel(t, { f16: caps.f16 })
        return h('tr', {},
          h('td', {}, h('b', { text: TIERS[t].label }), h('small', { text: TIERS[t].who })),
          h('td', { text: tm.label + (t === auto ? ' (this device)' : '') }),
          h('td', { class: 'is-num', text: formatMB(tm.downloadMB) }),
          h('td', { class: 'is-num', text: formatMB(tm.vramMB) }))
      })))))
  } else {
    parts.push(verdict('warn', 'This browser can\'t run the lesson models live.', 'The lessons show recorded runs instead. Recent Chrome, Edge, Safari or Firefox on a laptop or desktop can usually run them.'))
  }
  parts.push(h('p', { class: 'ra-small', text: 'A browser tab gets far less memory than a real app, which is why these lessons use small models. To run the bigger ones from step 3, use an app on your computer (next step).' }))
  browserOut.replaceChildren(...parts)
}

// ---------------------------------------------------------------- 6 · Bigger

const s6 = stage({ num: 6, title: 'Run a bigger one on your computer' })
s6.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: '<b>Apps like LM Studio or Ollama</b> run the models from step 3 directly on your computer, with all the memory it has. Offline, private, free. <a href="/instructions/local-models/">The step-by-step guide →</a>' }),
  h('div', { class: 'e-card', html: '<b>Not sure what the numbers mean?</b> <a href="/education/model-size/">Model size &amp; quantization</a> explains parameters, bits and file sizes.' }),
))

main.append(
  s1.el, s2.el, s3.el, s4.el, s5.el, s6.el,
  remember([
    'Model memory ≈ parameters (billions) × bits ÷ 8 = gigabytes. 27B at 4-bit ≈ 13.5 GB, plus extras.',
    'Speed ≈ memory bandwidth ÷ model size. Fitting decides <i>if</i> it runs; bandwidth decides <i>how fast</i>.',
    'Leave room for the conversation (context) and for your other apps.',
    "Too big doesn't crash cleanly: it gets extremely slow or fails to load.",
    'Pick the biggest model that fits comfortably at about 4-bit.',
  ]),
)

function drawAll() {
  drawComputer()
  drawFit()
  drawTable()
  drawSpeed()
}

drawAll()
drawBrowser()
