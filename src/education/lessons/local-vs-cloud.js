/* Lesson: Local vs cloud. Privacy, cost and speed compared, plus a live speed test of the lesson
   model on the visitor's own device (wllama, after a click in the consent card; Light tier by default).
   Every speed shown is measured here, on this device. Cloud speeds are not measured (that would mean
   sending text to a company) and are only described in words.
   Ported from Abliterated/webui (static/education-more2.js "local-vs-cloud" + education_more2.py speed_test,
   which measured the owner's LM Studio model; here it measures the browser model). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, notice, button, stats, barChart, aiText } from '../ui.js'
import { consentCard } from '../ai/consent.js'
import { detect } from '../ai/capabilities.js'
import * as llm from '../ai/llm.js'
import { TIERS, TIER_ORDER, resolveChatModel, formatMB } from '../ai/models.config.js'
import { seg, verdict, numberField } from './running-ai.js'

const { main, badge } = mountLesson({
  slug: 'local-vs-cloud',
  idea: "You can use AI in the <b>cloud</b> (ChatGPT, Claude, Gemini: the model runs on the company's computers) or <b>locally</b> (the model runs on your own machine, like the small one in these lessons). Neither is simply better. It's a trade between <b>privacy</b>, <b>quality</b>, <b>speed</b> and <b>cost</b>.",
})

// 1 · Where does your message go? ------------------------------------------------------
const s1 = stage({ num: 1, title: 'Where does your message go?' })
let where = 'local'
const diag = h('div', { class: 'ra-flow', 'aria-live': 'polite' })
const nd = (text, cls = '') => h('span', { class: `ra-nd${cls ? ` ${cls}` : ''}`, text })
const arrow = () => h('i', { 'aria-hidden': 'true', text: '→' })
function drawDiag() {
  diag.replaceChildren(...(where === 'local'
    ? [nd('You'), arrow(), nd('Your computer or phone (the model runs here)', 'is-hl'), arrow(), nd('Answer'), nd('Internet: not used', 'is-ghost')]
    : [nd('You'), arrow(), nd('Your computer'), arrow(), nd('Internet', 'is-hl'), arrow(), nd("Company's servers (the model runs here, and your message may be stored)", 'is-hl'), arrow(), nd('Answer')]))
}
s1.body.append(
  seg('', [{ value: 'local', label: 'Local' }, { value: 'cloud', label: 'Cloud' }], where, (v) => { where = v; drawDiag() }).el,
  diag,
  h('p', { class: 'ra-small', text: 'The lessons on this site are local: the model file is downloaded once, then it runs in your browser and nothing you type is sent anywhere.' }))

// 2 · Side by side -------------------------------------------------------------------------
const s2 = stage({ num: 2, title: 'Side by side' })
const ROWS = [
  ['Privacy', ['Your words never leave your computer', true], ['Sent to the company; check their data policy']],
  ['Quality', ['Good, a step behind the best'], ['The most capable models', true]],
  ['Speed', ['Depends on your hardware'], ['Usually fast', true]],
  ['Cost', ['Hardware you already have, plus electricity'], ['Subscription or pay per token']],
  ['Works offline', ['Yes', true], ['No']],
  ['Setup', ['Download models, manage memory'], ['Just sign in', true]],
  ['Safety filters', ['Up to you (some downloadable models have none)'], ['Built in by the company']],
]
const cell = ([text, good]) => h('td', { class: good ? 'is-good' : null, text })
s2.body.append(h('div', { class: 'ra-table-wrap' }, h('table', { class: 'ra-table' },
  h('thead', {}, h('tr', {}, h('th', { text: '' }), h('th', { text: 'Local' }), h('th', { text: 'Cloud' }))),
  h('tbody', {}, ROWS.map(([k, a, b]) => h('tr', {}, h('td', {}, h('b', { text: k })), cell(a), cell(b)))))))

// 3 · Speed test --------------------------------------------------------------------------
const PROMPT = 'Write about 120 words about why the sky is blue.'
const s3 = stage({
  num: 3,
  title: 'Speed test on your device',
  explain: `The model writes a short answer to <i>"${PROMPT}"</i> and the page times it. Two numbers matter: <b>time to first token</b> (how long before it starts) and <b>tokens per second</b> (how fast it writes). Above about 10 tokens per second feels like reading speed; above 30 feels instant.`,
})
const picker = h('div')
const cardSlot = h('div')
const runRow = h('div', { class: 'e-row ra-run' })
// The model's reply: filtered by the output filter as it streams, and labelled as AI-written.
const outAnswer = aiText('', { class: 'ra-speed-text' })
outAnswer.body.setAttribute('aria-live', 'polite')
const outText = outAnswer.el
const liveStats = stats([])
const resultOut = h('div')
const runsChart = barChart([], { format: (v) => `${v.toFixed(1)} tok/s`, showWhitespace: false })
const runsBox = h('div', {}, h('p', { class: 'ra-small', text: 'Your runs this visit (measured on this device):' }), runsChart.el)
runsBox.hidden = true
s3.body.append(picker, cardSlot, runRow, liveStats.el, outText, resultOut, runsBox)
outText.hidden = true

const test = { tier: 'light', ready: false, running: false, ctrl: null, runs: [], caps: null, card: null }
const runBtn = button('Run the speed test', { onClick: runTest, disabled: true })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => test.ctrl?.abort() })
stopBtn.hidden = true
runRow.append(runBtn, stopBtn)

async function setupTest() {
  test.caps = await detect()
  if (test.caps.webgpu) {
    picker.append(seg('Which model to test', TIER_ORDER.map((t) => {
      const m = resolveChatModel(t, { f16: test.caps.f16 })
      return { value: t, label: `${TIERS[t].label}: ${m.label}, ${formatMB(m.downloadMB)}${t === 'light' ? ' (default)' : t === test.caps.autoTier ? ' (this device can handle it)' : ''}` }
    }), test.tier, (t) => { test.tier = t; mountCard() }).el,
    h('p', { class: 'ra-small', text: 'Light downloads fastest. Try a bigger one afterwards to see how size changes speed.' }))
  }
  mountCard()
}

function mountCard() {
  test.ready = !!llm.current() && llm.current().tier === test.tier
  runBtn.disabled = !test.ready || test.running
  test.card?.stop() // switching size mid-download cancels the old download
  const card = (test.card = consentCard({
    kind: 'model',
    target: test.tier,
    title: 'Load a model for the speed test',
    onReady: (info) => {
      test.ready = true
      runBtn.disabled = test.running
      badge.set('live', info.label)
      s3.meta.textContent = info.label
    },
    onError: () => { test.ready = false; runBtn.disabled = true },
    onDeleted: () => { test.ready = false; runBtn.disabled = true; badge.set('idle'); s3.meta.textContent = '' },
  }))
  cardSlot.replaceChildren(card.el)
}

const secs = (s) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(1)} s`)

async function runTest() {
  const m = llm.current()
  if (!m || test.running) return
  test.running = true
  test.ctrl = new AbortController()
  runBtn.disabled = true
  stopBtn.hidden = false
  outText.hidden = false
  outAnswer.blocked = null
  outAnswer.set('')
  resultOut.replaceChildren()
  liveStats.set([{ label: 'Waiting for the first token…', muted: true }])
  const t0 = performance.now()
  let tFirst = null
  let chunks = 0
  try {
    const r = await llm.chat([{ role: 'user', content: PROMPT }], {
      max_tokens: 300,
      temperature: 0.7,
      signal: test.ctrl.signal,
      onToken: (delta) => {
        const now = performance.now()
        if (tFirst == null) tFirst = now
        chunks++
        outAnswer.append(delta)
        if (outAnswer.blocked) test.ctrl.abort() // stop writing once the text trips the filter
        const el = (now - tFirst) / 1000
        liveStats.set([
          { value: secs((tFirst - t0) / 1000), label: 'to first token' },
          { value: chunks, label: 'tokens so far' },
          el > 0.3 ? { value: ((chunks - 1) / el).toFixed(1), label: 'tokens per second', big: true } : null,
        ].filter(Boolean))
      },
    })
    const tEnd = performance.now()
    outAnswer.set(outAnswer.value)
    if (tFirst == null) throw Object.assign(new Error('The model returned no text.'), { kind: 'other' })
    const tokens = r.usage?.completion_tokens || chunks
    const ex = r.usage?.extra || {}
    const writeSecs = (tEnd - tFirst) / 1000
    const tps = ex.decode_tokens_per_s || (writeSecs > 0 ? (tokens - 1) / writeSecs : 0)
    const ttft = (tFirst - t0) / 1000
    liveStats.set([
      { value: secs(ttft), label: 'to first token' },
      { value: tokens, label: 'tokens written' },
      { value: secs((tEnd - t0) / 1000), label: 'in total' },
      { value: tps.toFixed(1), label: 'tokens per second', big: true },
    ])
    const feel = tps > 30 ? ['good', 'Faster than you can read.'] : tps > 10 ? ['warn', 'About reading speed.'] : ['bad', 'Slower than reading speed.']
    const first = !test.runs.some((x) => x.model === m.label)
    resultOut.replaceChildren(
      verdict(feel[0], `${tps.toFixed(1)} tokens per second. ${feel[1]}`,
        `${m.label} on this device${r.aborted ? ' (stopped early)' : ''}. ${first ? 'The first run is often slower while the graphics chip warms up; run it again for a steadier number.' : ''}`),
    )
    test.runs.push({ model: m.label, tps, ttft })
    measured = { tps, model: m.label }
    drawCostHint()
    runsBox.hidden = false
    runsChart.set(test.runs.map((x, i) => ({ label: `${i + 1}. ${x.model}`, value: x.tps, note: `first token after ${secs(x.ttft)}`, highlight: i === test.runs.length - 1 })))
  } catch (err) {
    const kind = err.kind || 'other'
    const text = (llm.ERROR_TEXT[kind] || llm.ERROR_TEXT.other).replace(/,? so here is a recorded run instead\.?/, '.')
    resultOut.replaceChildren(notice('error', text))
    liveStats.set([])
    if (['oom', 'device-lost', 'crashed'].includes(kind)) { badge.set('idle'); mountCard() }
  } finally {
    test.running = false
    stopBtn.hidden = true
    runBtn.disabled = !llm.current()
    runBtn.textContent = 'Run it again'
  }
}

// 4 · And the cloud? -----------------------------------------------------------------------
const s4 = stage({ num: 4, title: 'And the cloud?' })
s4.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: "<b>We can't measure it from here.</b> Timing a cloud AI means sending it text, and this site never sends what you type anywhere. So there's no cloud number on this page." }),
  h('div', { class: 'e-card', html: '<b>What decides cloud speed.</b> Cloud models are far bigger than this one and run on data-centre chips. How fast they feel depends on the service, the model you pick, how busy it is and your connection.' }),
  h('div', { class: 'e-card', html: '<b>What decides local speed.</b> Your hardware and the model size. A bigger model on the same device is slower: try the Standard or Full model above. On a laptop, an app like LM Studio is usually faster than a browser tab.' }),
))

// 5 · Rough cost calculator ----------------------------------------------------------------
const cost = { msgs: 50, inTok: 1500, outTok: 400, pin: 3, pout: 15, watts: 60, kwh: 0.3, write: 25, read: 400 }
let measured = null
const s5 = stage({
  num: 5,
  title: 'Rough cost calculator',
  explain: "Type in your own numbers. Cloud prices change often and differ a lot between models, so the defaults are only examples. Check the provider's current price page.",
})
const F = (key, label) => numberField(label, cost[key], { onInput: (v) => { cost[key] = v; drawCost() } }).el
const costOut = h('div')
const costHint = h('p', { class: 'ra-small' })
s5.body.append(
  h('div', { class: 'ra-controls is-tight' },
    F('msgs', 'Messages per day'), F('inTok', 'Tokens in per message'), F('outTok', 'Tokens out per message'),
    F('pin', 'Cloud $ per million tokens in'), F('pout', 'Cloud $ per million tokens out'),
    F('watts', "Your computer's extra watts while busy"), F('kwh', 'Electricity $ per kWh'),
    F('write', 'Local writing speed (tokens/s)'), F('read', 'Local reading speed (tokens/s)')),
  costHint,
  costOut)

function drawCostHint() {
  costHint.textContent = measured
    ? `Your speed test measured ${measured.tps.toFixed(1)} tokens/s writing with ${measured.model}, a small model in a browser tab. A bigger model in an app on your computer will be different, so the fields keep your own numbers.`
    : 'The local speeds are assumptions for a mid-sized model in an app on a laptop. Run the speed test above to see a real number for this device.'
}

function drawCost() {
  const m = cost.msgs * 30
  const cloud = (m * cost.inTok * cost.pin + m * cost.outTok * cost.pout) / 1e6
  const hours = cost.write > 0 && cost.read > 0 ? (m * (cost.outTok / cost.write + cost.inTok / cost.read)) / 3600 : 0
  const local = ((hours * cost.watts) / 1000) * cost.kwh
  const money = (v) => `$${v.toFixed(2)}`
  costOut.replaceChildren(h('div', { class: 'ra-cmp' },
    h('div', { class: 'e-card' }, h('b', { text: 'Cloud, per month' }), h('p', { class: 'ra-big', text: money(cloud) }), h('p', { class: 'ra-small', text: `${m.toLocaleString()} messages · from your prices` })),
    h('div', { class: 'e-card' }, h('b', { text: 'Local electricity, per month' }), h('p', { class: 'ra-big', text: money(local) }), h('p', { class: 'ra-small', text: `~${hours.toFixed(1)} hours of model work · not counting the computer itself` }))))
}

main.append(
  s1.el, s2.el, s3.el, s4.el, s5.el,
  remember([
    'Local = private and offline, but limited by your hardware.',
    'Cloud = the strongest models and no setup, but your data goes to a company.',
    'Many people use both: local for private things, cloud for the hardest tasks.',
    "Never paste secrets (passwords, keys, health or money details) into a cloud AI you don't trust.",
    'Want a bigger local model than a browser can hold? <a href="/instructions/local-models/">Run one on your computer</a>.',
  ]),
)

drawDiag()
drawCostHint()
drawCost()
setupTest()
