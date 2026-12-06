/* Lesson: The local AI stack. The three layers every AI setup has (model, runtime, interface),
   shown for this website, for the Ollama setup in /instructions/local-models/, and for a cloud
   chatbot. Then one message followed through inference, with real numbers from this device when
   the visitor loads the Light model (optional), and a live readout of what is running right now.
   No recorded runs: every number on this page is measured here or not shown. */

import './local-stack.css'
import { mountLesson } from '../shell.js'
import { h, stage, remember, notice, button, stats, textInput, aiText, promptBlocked } from '../ui.js'
import { consentCard } from '../ai/consent.js'
import { detect } from '../ai/capabilities.js'
import * as llm from '../ai/llm.js'
import { CHAT_MODELS, TIERS, formatMB } from '../ai/models.config.js'
import { seg } from './running-ai.js'

const { main, badge } = mountLesson({
  slug: 'local-stack',
  idea: 'Running AI takes three layers, every time. The <b>model</b> is a file of numbers that holds what the AI learned. The <b>runtime</b> is the program that does the maths with those numbers to produce an answer (that work is called <b>inference</b>). The <b>interface</b> is what you type into. Swap any layer and the other two keep working.',
})

// 1 · Three layers, three setups -------------------------------------------------------------
const light = CHAT_MODELS[TIERS.light.model]

const SETUPS = {
  site: {
    label: 'This website',
    blurb: 'Everything below runs inside this browser tab. Nothing you type leaves your device.',
    layers: {
      interface: {
        name: 'This lesson page',
        what: 'HTML and JavaScript: the text boxes, buttons and the answer you watch appear.',
        facts: [['Runs on', 'Your browser'], ['Talks to the runtime by', 'Calling it from JavaScript with your messages']],
      },
      runtime: {
        name: 'wllama (llama.cpp)',
        what: 'Open-source runtime: llama.cpp, the same engine many desktop apps use, compiled to WebAssembly. It runs in a background worker so the page stays smooth, and does the maths on your graphics chip through WebGPU.',
        facts: [['Runs on', 'Your graphics chip (GPU), through WebGPU'], ['Other runtime used here', 'ONNX Runtime Web, for the small search model in the RAG lessons (runs on the processor)']],
      },
      model: {
        name: `${light.label}, ${light.source.what.split(', ')[1]}`,
        what: `Made by ${light.source.creator}, downloaded once as-is from their own Hugging Face repository (about ${formatMB(light.downloadMB)}) and kept in your browser's storage.`,
        facts: [['Format', 'GGUF: one file with the weights, the tokenizer and the settings'], ['Size on disk', formatMB(light.downloadMB)]],
      },
      hardware: 'Your graphics chip and its memory',
    },
  },
  computer: {
    label: 'Your computer',
    blurb: 'The setup from the local models guide. Bigger models, faster answers, and it still works with the internet off.',
    layers: {
      interface: {
        name: "Ollama's chat window",
        what: 'A normal-looking chat app. Other apps can use the same model too, because Ollama also answers on a local address only your computer can reach (127.0.0.1, port 11434).',
        facts: [['Runs on', 'Your computer'], ['Talks to the runtime by', "Ollama's local API (it also speaks the same format as OpenAI's API)"]],
      },
      runtime: {
        name: 'Ollama',
        what: 'Downloads models, loads them into memory and runs them. Under the hood it is built on GGML, the maths library from the llama.cpp project.',
        facts: [['Runs on', 'Apple Silicon (Metal), NVIDIA (CUDA), AMD, or the processor if there is no GPU'], ['Starts', 'In the background, with a llama icon by the clock']],
      },
      model: {
        name: 'A GGUF model file, 4-bit',
        what: 'GGUF packs everything into one file: the weights, the tokenizer and the chat format. The guide picks one that fits your memory, usually several GB.',
        facts: [['Format', 'GGUF, for example quantized as Q4_K_M (about 4.8 bits per weight)'], ['Comes from', 'Hugging Face, pulled by Ollama']],
      },
      hardware: 'Your GPU or Apple Silicon memory (or plain RAM)',
    },
  },
  cloud: {
    label: 'A cloud chatbot',
    blurb: 'ChatGPT, Claude or Gemini, for comparison. Same three layers, but two of them are on the company\'s computers.',
    layers: {
      interface: {
        name: 'Their website or app',
        what: 'The only layer on your device. Your message goes over the internet to the company.',
        facts: [['Runs on', 'Your device'], ['Talks to the runtime by', 'Sending your text over the internet']],
      },
      runtime: {
        name: 'Their inference servers',
        what: 'A private runtime in a data centre, built to answer thousands of people at once. You never see it.',
        facts: [['Runs on', 'Data-centre GPUs'], ['Who controls it', 'The company']],
      },
      model: {
        name: 'Their own model',
        what: 'Far bigger than anything a laptop can hold. The weights never leave their servers, so you can\'t download or inspect them.',
        facts: [['Format', 'Private'], ['Size', 'Not published (much bigger than local models)']],
      },
      hardware: "The company's data centre",
      remote: ['runtime', 'model', 'hardware'],
    },
  },
}

const LAYER_INFO = {
  interface: { title: 'Interface', role: 'What you type into and read from.' },
  runtime: { title: 'Runtime', role: 'The program that does the maths (inference).' },
  model: { title: 'Model', role: 'The file of numbers the AI learned.' },
}
const BETWEEN = {
  interface: 'your messages, as text ↓   ↑ the answer, a few letters at a time',
  runtime: 'reads the numbers in the model ↓',
}

let setup = 'site'
const s1 = stage({
  num: 1,
  title: 'Three layers, every time',
  explain: 'Pick a setup. The layers stay the same; only what fills them changes.',
})
const stackEl = h('div', { class: 'ls-stack', 'aria-live': 'polite' })
const blurbEl = h('p', { class: 'ls-blurb' })
s1.body.append(
  seg('', Object.entries(SETUPS).map(([value, s]) => ({ value, label: s.label })), setup, (v) => { setup = v; drawStack() }).el,
  blurbEl,
  stackEl,
)

function drawStack() {
  const s = SETUPS[setup]
  const remote = new Set(s.layers.remote || [])
  blurbEl.textContent = s.blurb
  const parts = []
  for (const key of ['interface', 'runtime', 'model']) {
    const L = s.layers[key]
    const info = LAYER_INFO[key]
    parts.push(h('article', { class: `ls-layer is-${key}${remote.has(key) ? ' is-remote' : ''}` },
      h('header', {},
        h('span', { class: 'ls-layer-k', text: info.title }),
        h('span', { class: 'ls-layer-role', text: info.role }),
        h('span', { class: `ls-where${remote.has(key) ? ' is-remote' : ''}`, text: remote.has(key) ? "On the company's computers" : 'On your device' })),
      h('h3', { text: L.name }),
      h('p', { text: L.what }),
      h('dl', {}, L.facts.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))))
    if (BETWEEN[key]) parts.push(h('p', { class: `ls-between${setup === 'cloud' && key === 'interface' ? ' is-internet' : ''}`, text: setup === 'cloud' && key === 'interface' ? 'over the internet ↓   ↑ the answer' : BETWEEN[key] }))
  }
  parts.push(h('p', { class: 'ls-between', text: 'does the maths on ↓' }),
    h('div', { class: `ls-hw${remote.has('hardware') ? ' is-remote' : ''}` }, h('span', { class: 'ls-layer-k', text: 'Hardware' }), h('b', { text: s.layers.hardware })))
  stackEl.replaceChildren(...parts)
}

// 2 · Follow one message (inference) ------------------------------------------------------------
const s2 = stage({
  num: 2,
  title: 'Follow one message through',
  explain: 'This is what happens between pressing Send and reading the answer, in every setup above. Load the small model to fill in each step with real data from this device. It\'s optional: the steps make sense without it.',
})
const cardSlot = h('div')
const promptBox = textInput({ value: 'Why is the sky blue? Answer in two sentences.', rows: 2 })
const runBtn = button('Send it through the stack', { onClick: runTrace, disabled: true })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => trace.ctrl?.abort() })
stopBtn.hidden = true
const traceNote = h('div')
const steps = h('ol', { class: 'ls-steps' })
s2.body.append(cardSlot, h('label', { class: 'ls-label', text: 'Your message' }), promptBox, h('div', { class: 'e-row' }, runBtn, stopBtn), traceNote, steps)

const trace = { ctrl: null, running: false }

const STEP_TEXT = [
  ['The interface packs your message', 'The chat window turns what you typed into a short list of messages, each with a role (system, user, assistant), and hands it to the runtime.'],
  ['The runtime adds the chat format', 'Each model was trained on one exact text layout with special markers around each message. The runtime wraps your messages in it, so the model knows who said what and that it\'s its turn.'],
  ['The tokenizer turns text into numbers', 'The model only reads numbers. The tokenizer cuts the text into tokens (word pieces) and swaps each for its ID number.'],
  ['Prefill: the model reads everything at once', 'The runtime sends all the prompt tokens through every layer of the model together. The GPU is good at this, so it\'s fast. It ends when the first new token is picked.'],
  ['Decode: one token at a time', 'Now the model writes. Each new token needs a full pass through the model, and depends on the one before, so this part runs one step at a time. This is the speed you feel.'],
  ['Back to the interface', 'Each new token is turned back into text and streamed to the window as it arrives, until the model writes its "done" marker or hits the length limit.'],
]
const stepEls = STEP_TEXT.map(([title, text], i) => {
  const data = h('div', { class: 'ls-step-data' })
  const el = h('li', { class: 'ls-step' }, h('span', { class: 'ls-step-n', text: String(i + 1) }), h('div', {}, h('h3', { text: title }), h('p', { text }), data))
  steps.append(el)
  return { el, data }
})

function resetTrace() {
  stepEls.forEach((s) => { s.data.replaceChildren(); s.el.classList.remove('is-on', 'is-done') })
}
function mark(i, state) {
  stepEls.forEach((s, j) => { if (j < i) { s.el.classList.remove('is-on'); s.el.classList.add('is-done') } })
  stepEls[i].el.classList.toggle('is-on', state === 'on')
  stepEls[i].el.classList.toggle('is-done', state === 'done')
}
const pre = (text) => h('pre', { class: 'ls-pre', text })
const secs = (s) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(2)} s`)

/** The chat layout the loaded model was trained on (from its chat template). */
function chatLayout(m, messages) {
  if (/^gemma/i.test(m.key)) {
    return {
      text: '<bos>' + messages.map((x) => `<start_of_turn>${x.role === 'assistant' ? 'model' : 'user'}\n${x.content}<end_of_turn>\n`).join('') + '<start_of_turn>model\n',
      note: "This is Gemma's layout. <bos> marks the start of the text, and Gemma calls its own turn \"model\".",
    }
  }
  return {
    text: messages.map((x) => `<|im_start|>${x.role}\n${x.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n',
    note: "This is Qwen's layout, called ChatML. The runtime builds it for you and may add a default system message at the top.",
  }
}

async function runTrace() {
  const m = llm.current()
  const text = promptBox.value.trim()
  if (!m || trace.running || !text) return
  const stop = promptBlocked(text.slice(0, 600))
  if (stop) { traceNote.replaceChildren(stop); return }
  trace.running = true
  trace.ctrl = new AbortController()
  runBtn.disabled = true
  stopBtn.hidden = false
  traceNote.replaceChildren()
  resetTrace()
  const messages = [{ role: 'user', content: text.slice(0, 600) }]

  mark(0, 'done')
  stepEls[0].data.append(pre(JSON.stringify(messages, null, 2)))
  mark(1, 'done')
  const layout = chatLayout(m, messages)
  stepEls[1].data.append(pre(layout.text), h('p', { class: 'ra-small', text: layout.note }))
  mark(2, 'on')
  mark(3, 'on')
  // The model's reply: filtered by the output filter as it streams, and labelled as AI-written.
  const answer = aiText('', { class: 'ls-answer' })
  const live = stats([{ label: 'Reading your message…', muted: true }])
  stepEls[4].data.append(live.el)
  stepEls[5].data.append(answer.el)

  const t0 = performance.now()
  let tFirst = null
  let n = 0
  try {
    const r = await llm.chat(messages, {
      max_tokens: 160,
      temperature: 0.7,
      signal: trace.ctrl.signal,
      onToken: (delta) => {
        const now = performance.now()
        if (tFirst == null) {
          tFirst = now
          mark(3, 'done')
          mark(4, 'on')
          mark(5, 'on')
        }
        n++
        answer.append(delta)
        if (answer.blocked) trace.ctrl.abort() // stop writing once the text trips the filter
        const el = (now - tFirst) / 1000
        live.set([{ value: n, label: 'tokens written' }, el > 0.3 ? { value: ((n - 1) / el).toFixed(1), label: 'tokens per second' } : null].filter(Boolean))
      },
    })
    answer.set(answer.value)
    const u = r.usage || {}
    const ex = u.extra || {}
    const ttft = ex.time_to_first_token_s ?? (tFirst != null ? (tFirst - t0) / 1000 : null)
    stepEls[2].data.append(stats([{ value: u.prompt_tokens ?? '?', label: 'tokens in the formatted prompt (including any system message)', big: true }]).el)
    stepEls[3].data.append(stats([
      ttft != null ? { value: secs(ttft), label: 'until the first new token' } : null,
      ex.prefill_tokens_per_s ? { value: Math.round(ex.prefill_tokens_per_s), label: 'tokens read per second' } : null,
    ].filter(Boolean)).el)
    live.set([
      { value: u.completion_tokens ?? n, label: 'tokens written' },
      ex.decode_tokens_per_s ? { value: ex.decode_tokens_per_s.toFixed(1), label: 'tokens written per second', big: true } : null,
    ].filter(Boolean))
    stepEls.forEach((s) => { s.el.classList.remove('is-on'); s.el.classList.add('is-done') })
    const why = answer.blocked ? 'The page stopped it: the reply tripped this site\'s word filter.' : r.aborted ? 'You stopped it.' : r.finish_reason === 'length' ? 'It hit the length limit this page set (160 tokens).' : 'The model wrote its "done" marker.'
    stepEls[5].data.append(h('p', { class: 'ra-small', text: `${why} Measured just now on this device with ${m.label}.` }))
    if (ex.prefill_tokens_per_s && ex.decode_tokens_per_s) {
      const ratio = ex.prefill_tokens_per_s / ex.decode_tokens_per_s
      traceNote.replaceChildren(ratio >= 1.5
        ? notice('info', `Reading ran at about <b>${Math.round(ratio)}×</b> the speed of writing. That gap is why long documents start answering quickly but long answers take a while.`)
        : notice('info', 'Reading wasn\'t much faster than writing this time. The first run is slower while the graphics chip warms up, and a short message gives prefill little to do. Send it again, or paste in a longer message.'))
    }
  } catch (err) {
    const kind = err.kind || 'other'
    traceNote.replaceChildren(notice('error', (llm.ERROR_TEXT[kind] || llm.ERROR_TEXT.other).replace(/,? so here is a recorded run instead\.?/, '.')))
    if (['oom', 'device-lost', 'crashed'].includes(kind)) badge.set('idle')
  } finally {
    trace.running = false
    stopBtn.hidden = true
    runBtn.disabled = !llm.current()
    drawDevice()
  }
}

const card = consentCard({
  kind: 'model',
  target: 'light',
  title: 'Load the small model (optional)',
  onReady: (info) => {
    runBtn.disabled = trace.running
    badge.set('live', info.label)
    drawDevice()
  },
  onError: () => { runBtn.disabled = true; drawDevice() },
  onDeleted: () => { runBtn.disabled = true; badge.set('idle'); drawDevice() },
})
cardSlot.append(card.el)

// 3 · What's running on this device right now ------------------------------------------------------
const s3 = stage({
  num: 3,
  title: "What's running on this device right now",
  explain: 'The same three layers, read live from this browser. Load the model above and this changes.',
})
const devEl = h('div', { class: 'ls-dev' })
s3.body.append(devEl)

async function drawDevice() {
  const caps = await detect()
  const loaded = llm.current()
  const stored = caps.webgpu ? await llm.downloadState('light').catch(() => 'none') : 'none'
  const cached = stored !== 'none'
  const row = (k, v, note, on) => h('div', { class: `ls-dev-row${on ? ' is-on' : ''}` }, h('span', { class: 'ls-layer-k', text: k }), h('b', { text: v }), note ? h('span', { class: 'ra-small', text: note }) : null)
  devEl.replaceChildren(
    row('Interface', 'This lesson page', 'Running in this browser tab.', true),
    row('Runtime', loaded ? 'wllama (llama.cpp), running' : 'wllama (llama.cpp), not started',
      loaded ? 'Working in a background worker in this tab.' : 'Its code only downloads when you load a model.', !!loaded),
    row('Model', loaded ? `${loaded.label} (${loaded.fromCache ? 'loaded from browser storage' : 'just downloaded'})` : cached ? `${light.label}, stored but not loaded` : 'None downloaded',
      loaded ? `Context window: ${loaded.contextWindow.toLocaleString()} tokens.` : cached ? (stored === 'checked' ? 'It loads in a few seconds from storage.' : 'Its fingerprint is checked on first load (no new download).') : 'Load it in step 2 to see it here.', !!loaded),
    row('Hardware', caps.webgpu ? (caps.adapter || 'A WebGPU graphics chip') : 'No WebGPU in this browser',
      caps.webgpu ? `WebGPU is on${caps.f16 ? ', with 16-bit maths (shader-f16)' : ', without 16-bit maths'}.` : caps.reason, caps.webgpu),
  )
}

// 4 · Mix and match --------------------------------------------------------------------------------
const s4 = stage({
  num: 4,
  title: 'Mix and match',
  explain: 'Real examples of each layer. Models come in formats, and each runtime reads certain formats. Most local runtimes also offer a local API, so almost any interface can sit on top.',
})
const MIX = [
  ['Model formats', [
    ['GGUF', 'One file with everything. Used by llama.cpp, Ollama, LM Studio and wllama. What this website downloads, straight from the model makers.'],
    ['MLX', "Apple's format for Apple Silicon Macs. Used by MLX and LM Studio on a Mac."],
    ['Safetensors', 'How most models are first released, at full size. Used by big server runtimes, and converted into the formats above.'],
    ['MLC', 'Compiled for WebLLM, another browser runtime. Usually converted by the MLC team, not the model makers.'],
    ['ONNX', 'Used by ONNX Runtime and Transformers.js. The search model in the RAG lessons uses it.'],
  ]],
  ['Runtimes', [
    ['Ollama', 'Simple, runs in the background, local API on port 11434. What the guide uses.'],
    ['LM Studio', 'A desktop app with its own chat window. Runs GGUF with llama.cpp, or MLX on a Mac.'],
    ['llama.cpp', 'The open-source engine many local apps are built on. Command line.'],
    ['vLLM', 'For servers that answer many people at once. Usually on Linux with big NVIDIA GPUs.'],
    ['wllama', 'llama.cpp in a browser tab, with WebGPU. What this website uses.'],
    ['WebLLM', 'Another browser runtime with WebGPU. Needs models converted to its own MLC format.'],
  ]],
  ['Interfaces', [
    ["The runtime's own chat window", "Ollama's and LM Studio's built-in chat. Easiest to start with."],
    ['Open WebUI', 'A ChatGPT-style page in your browser that talks to Ollama.'],
    ['Code editors and agents', 'Coding tools that can point at a local model instead of a cloud one.'],
    ['Your own code', 'A few lines that call the local API. Most local runtimes accept the same request format as OpenAI\'s API.'],
    ['A web page', 'Like this one, with the runtime inside the page.'],
  ]],
]
s4.body.append(h('div', { class: 'ls-mix' }, MIX.map(([title, items]) =>
  h('div', { class: 'e-card ls-mix-col' }, h('h3', { text: title }), h('dl', {}, items.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))))),
h('div', { class: 'e-card ls-guide', html: '<b>Want the "Your computer" setup?</b> The step-by-step guide sets up Ollama, picks a GGUF model that fits your memory and checks it, with Claude or ChatGPT doing the typing. <a href="/instructions/local-models/">Open the local models guide →</a>' }))

main.append(
  s1.el,
  s2.el,
  s3.el,
  s4.el,
  remember([
    '<b>Model</b> = the file of learned numbers. <b>Runtime</b> = the program that runs it (inference). <b>Interface</b> = what you type into.',
    'Inference has two parts: <b>prefill</b> reads your whole message at once (fast), <b>decode</b> writes the answer one token at a time (the speed you feel).',
    'A model only works with runtimes that read its format: GGUF for Ollama, LM Studio and this site, MLX for Apple\'s MLX.',
    'Local runtimes usually offer a local API, so you can swap the interface without touching the model.',
  ]),
)

drawStack()
drawDevice()
llm.events.addEventListener('unloaded', () => { runBtn.disabled = true; badge.set('idle'); drawDevice() })
