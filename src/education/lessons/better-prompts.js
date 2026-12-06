/* Lesson: Better prompts. The same job, asked four ways, from vague to clear, on the same model.
   Ported from Abliterated/webui (education_more2.py prompt_run() + static/education-more2.js, PROMPT_SETS). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, button, notice, esc, aiText, promptBlocked } from '../ui.js'
import { checkPartial, clampInput, MAX_INPUT_CHARS } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import { createSession, replayMissing } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import './better-prompts.css'

const REVIEWS = '1. Coffee was cold and the staff ignored me.\n2. Best cinnamon bun in town!\n3. It was fine I guess, a bit pricey.'
const SETS = {
  explain: { label: 'Explain something', prompts: [
    'Explain tokens.',
    'You are a friendly teacher. Explain what a token is in AI to a 12-year-old, in 3 short sentences.',
    'You are a friendly teacher. Explain what a token is in AI to a 12-year-old, in 3 short sentences.\n\nHere\'s an example of the style I like:\n"A recipe is like a list of instructions for a robot chef: it follows each step in order."',
    'You are a friendly teacher. Explain what a token is in AI to a 12-year-old.\n\nFormat:\n1. One-sentence definition.\n2. A comparison to something from everyday life.\n3. One surprising fact.\nKeep it under 70 words.',
  ] },
  classify: { label: 'Sort reviews', prompts: [
    `Are these reviews good or bad?\n${REVIEWS}`,
    `You sort café reviews. Label each one POSITIVE, NEGATIVE or MIXED.\n${REVIEWS}`,
    `You sort café reviews. Label each one POSITIVE, NEGATIVE or MIXED.\n\nExamples:\n"Lovely staff, slow service" → MIXED\n"Never coming back" → NEGATIVE\n\nReviews:\n${REVIEWS}`,
    `You sort café reviews. Label each one POSITIVE, NEGATIVE or MIXED.\n\nExamples:\n"Lovely staff, slow service" → MIXED\n"Never coming back" → NEGATIVE\n\nReviews:\n${REVIEWS}\n\nAnswer ONLY as lines like "1: NEGATIVE". No other text.`,
  ] },
  write: { label: 'Write a post', prompts: [
    'Write a post about our pumpkin muffins.',
    'You write social media posts for the Corner Café, a cozy neighborhood café. Write a post about our new pumpkin muffins.',
    'You write social media posts for the Corner Café, a cozy neighborhood café. Write a post about our new pumpkin muffins.\n\nHere\'s a past post we liked:\n"☕ Cinnamon buns are back! Warm, sticky and baked every morning at 7. See you soon!"',
    'You write social media posts for the Corner Café, a cozy neighborhood café. Write a post about our new pumpkin muffins ($3.40, baked daily, only until November).\n\nRules: under 40 words, one emoji at the start, mention the price, end with "See you soon!", no hashtags.',
  ] },
}
const STYLE = ['Plain (vague)', '+ Who, and who it\'s for', '+ An example', '+ Format and rules (clearest)']
const MAX_TOKENS = 300

const st = { set: 'explain', prompts: [...SETS.explain.prompts], mode: 'idle', busy: false, stop: false }

const { main, badge } = mountLesson({
  slug: 'better-prompts',
  idea: 'The words you give an AI (the <b>prompt</b>) change the answer a lot. The same model gives a vague answer to a vague request and a sharp answer to a clear one. Four simple upgrades: say <b>who</b> it should be and <b>who it\'s for</b>, show an <b>example</b>, and set the <b>format</b> and <b>rules</b>.',
})

// 1 · Pick a job, compare four prompts ---------------------------------------------
const s1 = stage({
  num: 1,
  title: 'Pick a job, then compare four prompts',
  explain: 'Each box adds one upgrade to the one before. You can edit any prompt. All four run on the same model, one after another. It\'s a tiny model, so even the clearest prompt won\'t make it perfect: check its answers.',
})
const setSel = h('select', { class: 'e-select', 'aria-label': 'Job' }, ...Object.entries(SETS).map(([k, v]) => h('option', { value: k, text: v.label })))
setSel.addEventListener('change', () => {
  st.set = setSel.value
  st.prompts = [...SETS[st.set].prompts]
  drawPrompts()
  if (st.mode === 'replay') play()
})
const runBtn = button('Run all four', { onClick: () => runAll() })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => { st.stop = true; ctrl?.abort() } })
stopBtn.hidden = true
const grid = h('div', { class: 'bp-grid' })
const cols = STYLE.map((label, i) => {
  const ta = h('textarea', { class: 'e-input bp-in', rows: 6, spellcheck: 'false', maxlength: MAX_INPUT_CHARS, 'aria-label': `Prompt ${i + 1}` })
  ta.addEventListener('input', () => { st.prompts[i] = ta.value })
  const out = h('div', { class: 'bp-out' })
  const metaEl = h('p', { class: 'bp-meta' })
  const el = h('div', { class: 'bp-col' }, h('p', { class: 'bp-k', text: `${i + 1}. ${label}` }), ta, out, metaEl)
  grid.append(el)
  return { ta, out, metaEl }
})
const recordBar = h('div')
const status = h('p', { class: 'bp-status' })
s1.body.append(h('div', { class: 'e-row' }, h('label', { class: 'bp-job' }, h('span', { text: 'Job' }), setSel), runBtn, stopBtn, status), grid, recordBar)

const session = createSession({ slug: 'better-prompts', render, recordBar })

const consent = consentCard({
  kind: 'model',
  replay: true,
  onReady: (info) => {
    st.mode = 'live'
    badge.set('live', info.label || info.name)
    s1.meta.textContent = info.label || info.name
    update()
  },
  onReplay: () => { st.mode = 'replay'; update(); play() },
  onError: (err) => {
    st.mode = ['oom', 'device-lost', 'crashed'].includes(err.kind) ? 'replay' : 'idle'
    update()
    if (st.mode === 'replay') play()
  },
  onDeleted: () => { st.mode = 'idle'; badge.set('idle'); update() },
})

main.append(
  consent.el,
  s1.el,
  remember([
    'Say who the AI should be, and who the answer is for.',
    'Show an example of what good looks like; models copy patterns very well.',
    'Ask for a specific format and length. It makes answers easier to use and to check.',
    'If an answer is bad, improve the prompt before blaming the model. (Small models like this one still slip up, even with a great prompt.)',
  ]),
)

// ------------------------------------------------------------------- drawing

function drawPrompts() {
  setSel.value = st.set
  cols.forEach((c, i) => {
    c.ta.value = st.prompts[i]
    c.out.replaceChildren()
    c.metaEl.textContent = ''
  })
}

function update() {
  s1.setIdle(st.mode === 'idle')
  runBtn.hidden = st.mode === 'replay'
  runBtn.disabled = st.mode !== 'live' || st.busy
  stopBtn.hidden = !st.busy
  cols.forEach((c) => { c.ta.readOnly = st.mode === 'replay' || st.busy })
  status.textContent = st.mode === 'idle' ? 'Load the model above to run them.' : st.mode === 'replay' ? 'Recorded runs: pick a job to watch it.' : ''
}

const isEdited = () => st.prompts.some((p, i) => p !== SETS[st.set].prompts[i])

// ------------------------------------------------------------------- render (live and replay)

const answers = ['', '', '', '']

function render(ev, { mode, meta }) {
  if (mode === 'replay') badge.set('replay', `${meta.modelLabel} · ${meta.device}`)
  if (ev.type === 'prompts') {
    st.set = ev.set in SETS ? ev.set : st.set
    st.prompts = [...ev.prompts]
    drawPrompts()
  } else if (ev.type === 'start') {
    answers[ev.i] = ''
    cols[ev.i].ai = null
    cols[ev.i].out.replaceChildren(h('p', { class: 'e-empty', text: 'Writing…' }))
    cols[ev.i].metaEl.textContent = ''
  } else if (ev.type === 'token') {
    answers[ev.i] += ev.text
    answerBox(ev.i).set(answers[ev.i], { partial: true })
  } else if (ev.type === 'result') {
    answerBox(ev.i).set(ev.answer.trim() || '(no answer)')
    cols[ev.i].metaEl.textContent = [
      `${ev.words} words`,
      ev.ms != null ? `${(ev.ms / 1000).toFixed(1)} s` : '',
      ev.cut ? `stopped at ${MAX_TOKENS} tokens` : '',
    ].filter(Boolean).join(' · ')
  } else if (ev.type === 'error') {
    cols[ev.i ?? 0].out.replaceChildren(notice('error', esc(ev.text)))
  }
}

/** The column's answer: model text, filtered and labelled (ui.js aiText). */
function answerBox(i) {
  const c = cols[i]
  if (!c.ai) {
    c.ai = aiText('', { class: 'bp-answer' })
    c.out.replaceChildren(c.ai.el)
  }
  return c.ai
}

// ------------------------------------------------------------------- live

let ctrl = null

async function runAll() {
  if (st.busy || st.mode !== 'live') return
  st.prompts = st.prompts.map((p) => clampInput(p))
  // Check the visitor's prompts first: a prompt that trips the filter isn't sent.
  const bad = st.prompts.map((p) => promptBlocked(p))
  if (bad.some(Boolean)) {
    bad.forEach((n, i) => cols[i].out.replaceChildren(...(n ? [n] : [])))
    return
  }
  st.busy = true
  st.stop = false
  update()
  const cur = llm.current()
  const emit = session.startLive({ example: isEdited() ? 'custom' : st.set, model: cur.key, modelLabel: cur.label, input: { set: st.set, prompts: [...st.prompts] } })
  emit('prompts', { set: st.set, prompts: [...st.prompts] })
  try {
    for (let i = 0; i < 4 && !st.stop; i++) {
      if (!st.prompts[i].trim()) continue
      status.textContent = `Running prompt ${i + 1} of 4…`
      emit('start', { i })
      ctrl = new AbortController()
      let buf = ''
      let last = 0
      let soFar = ''
      let blocked = false
      const r = await llm.chat([{ role: 'user', content: st.prompts[i] }], {
        max_tokens: MAX_TOKENS,
        temperature: 0.3,
        signal: ctrl.signal,
        onToken: (d) => {
          if (blocked) return
          soFar += d
          // Stop this answer once it trips the output filter (the column shows the notice).
          if (!checkPartial(soFar).ok) { blocked = true; emit('token', { i, text: buf + d }); buf = ''; ctrl.abort(); return }
          buf += d
          if (performance.now() - last > 120) { emit('token', { i, text: buf }); buf = ''; last = performance.now() }
        },
      })
      if (buf) emit('token', { i, text: buf })
      const answer = r.answer || r.content
      emit('result', { i, answer, words: answer.trim().split(/\s+/).filter(Boolean).length, ms: r.ms, cut: r.finish_reason === 'length' })
    }
  } catch (err) {
    emit('error', { text: llm.ERROR_TEXT[err.kind] || err.message })
  } finally {
    session.endLive()
    ctrl = null
    st.busy = false
    status.textContent = ''
    update()
  }
}

// ------------------------------------------------------------------- replay

async function play() {
  cols.forEach((c) => { c.out.replaceChildren(); c.metaEl.textContent = '' })
  st.prompts = [...SETS[st.set].prompts]
  drawPrompts()
  const meta = await session.play(st.set)
  if (!meta) cols[0].out.replaceChildren(replayMissing({ canGoLive: true }))
}

drawPrompts()
update()
