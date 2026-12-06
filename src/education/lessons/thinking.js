/* Lesson: Thinking models. The same tricky question with thinking off, then on (thinking streams live).
   Needs a Qwen3 model. Every tier is Qwen3 now; THINKING_LIGHT_MODEL stays as a guard in case the
   Light tier ever gets a model that can't think.
   Ported from Abliterated/webui (education_more2.py thinking_run() / think_stream() + static/education-more2.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, textInput, button, notice, esc, aiLabel, blockedNotice, promptBlocked } from '../ui.js'
import { checkText, checkPartial, clampInput } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import { createSession, replayMissing } from '../ai/replay.js'
import { detect } from '../ai/capabilities.js'
import { TIERS, CHAT_MODELS, THINKING_LIGHT_MODEL } from '../ai/models.config.js'
import * as llm from '../ai/llm.js'
import './thinking.css'

const EXAMPLES = [
  { id: 'bat-and-ball', text: 'A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much does the ball cost?' },
  { id: 'widgets', text: 'If 5 machines take 5 minutes to make 5 widgets, how long do 100 machines take to make 100 widgets?' },
  { id: 'nine-eleven', text: 'Which is bigger: 9.11 or 9.9?' },
  { id: 'strawberry', text: 'How many times does the letter r appear in "strawberry"?' },
  { id: 'sister', text: "I'm 4 and my sister is 3 times my age. When I'm 12, how old will she be?" },
]
const SUFFIX = '\n\nGive the final answer in one short sentence.'
const OFF_TOKENS = 300
const THINK_TOKENS = 2500 // thinking budget; small models can go round in circles

const st = { q: EXAMPLES[0].text, mode: 'idle', busy: false }

const { main, badge } = mountLesson({
  slug: 'thinking',
  idea: 'Some models can <b>think before they answer</b>: they first write out their reasoning (often hidden from you), then give the final answer. It\'s slower and uses more tokens, but it helps on tricky questions. The model here can do both, so let\'s race them.',
})

// 1 · Ask --------------------------------------------------------------------------
const s1 = stage({ num: 1, title: 'Ask a tricky question', explain: 'These puzzles trip up quick answers. The model answers twice: first straight away, then after thinking. Watch the thinking appear live.' })
const input = textInput({ value: st.q, rows: 2, onInput: (v) => { st.q = v } })
const askBtn = button('Ask both ways', { onClick: () => ask() })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => ctrl?.abort() })
stopBtn.hidden = true
const askNote = h('p', { class: 'th-small' })
s1.body.append(
  input,
  examples(EXAMPLES.map((e) => e.text), (text) => {
    input.value = st.q = text
    if (st.mode === 'replay') play()
    else ask()
  }),
  h('div', { class: 'e-row th-askrow' }, askBtn, stopBtn, askNote),
)

// 2 · Off vs on ----------------------------------------------------------------------
const s2 = stage({ num: 2, title: 'Thinking off vs. thinking on' })
function column(title) {
  const think = h('details', { class: 'th-think' }, h('summary', { text: 'Its thinking' }), h('div', { class: 'th-think-text' }))
  think.hidden = true
  const answer = h('div', { class: 'th-answer' }, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
  const meta = h('p', { class: 'th-meta' })
  const el = h('div', { class: 'th-col' }, h('p', { class: 'th-k', text: title }), think, answer, meta)
  return { el, think, thinkText: think.lastChild, answer, meta, raw: '' }
}
const cols = { off: column('Thinking off: answers straight away'), on: column('Thinking on: reasons first') }
const recordBar = h('div')
s2.body.append(h('div', { class: 'th-grid' }, cols.off.el, cols.on.el), recordBar)

// 3 · Things to know ---------------------------------------------------------------------
const s3 = stage({ num: 3, title: 'Things to know' })
s3.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: '<b>It costs time and tokens.</b> Compare the two "tokens written" counts. Thinking often writes many times more.' }),
  h('div', { class: 'e-card', html: '<b>It helps most on maths, logic and tricky wording.</b> On a simple question it\'s wasted effort.' }),
  h('div', { class: 'e-card', html: '<b>Small models think badly too.</b> The tiny model here can reason itself into a wrong answer, or go round in circles. Big thinking models are much better at it.' }),
  h('div', { class: 'e-card', html: '<b>Judge the answer, not the reasoning.</b> Thinking text can sound careful and still be wrong.' }),
))

const session = createSession({ slug: 'thinking', render, recordBar })
const cardSlot = h('div')

main.append(
  cardSlot,
  s1.el,
  s2.el,
  s3.el,
  remember([
    'Thinking = the model writes out its reasoning before answering.',
    'It helps with maths, logic, planning and tricky wording, and is wasted on simple questions.',
    'It costs time and tokens: often many times more.',
    'Thinking text can be wrong too. Judge the final answer, not how confident the reasoning sounds.',
  ]),
)

// If the tier's model can't think, use the small Qwen3 instead.
detect().then((caps) => {
  const tierModel = TIERS[caps.tier]?.model
  const target = !tierModel || !CHAT_MODELS[tierModel]?.thinking ? THINKING_LIGHT_MODEL : 'auto'
  const card = consentCard({
    kind: 'model',
    target,
    replay: true,
    title: 'Run it live in your browser',
    onReady: (info) => {
      if (!info.thinking) {
        st.mode = 'idle'
        askNote.textContent = `${info.label} can't think. Delete it and pick the Standard or Full size, or reload the page to get Qwen3 0.6B.`
        return update()
      }
      st.mode = 'live'
      badge.set('live', info.label || info.name)
      s2.meta.textContent = info.label || info.name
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
  cardSlot.replaceWith(card.el)
})

function update() {
  s1.setIdle(st.mode === 'idle')
  s2.setIdle(st.mode === 'idle')
  input.readOnly = st.mode === 'replay' || st.busy
  askBtn.hidden = st.mode === 'replay'
  askBtn.disabled = st.mode !== 'live' || st.busy
  stopBtn.hidden = !st.busy
  if (st.mode === 'replay') askNote.textContent = 'Recorded runs: pick an example above to watch it.'
  else if (st.mode === 'idle' && !askNote.textContent.includes("can't think")) askNote.textContent = 'Load the model above to ask it.'
  else if (st.mode === 'live') askNote.textContent = st.busy ? 'Working… thinking can take a minute on a small device.' : ''
}

// ------------------------------------------------------------------- render (live and replay)

const words = (t) => t.trim().split(/\s+/).filter(Boolean).length

function render(ev, { mode, meta }) {
  if (mode === 'replay') badge.set('replay', `${meta.modelLabel} · ${meta.device}`)
  if (ev.type === 'question') {
    input.value = st.q = ev.text
  } else if (ev.type === 'start') {
    const c = cols[ev.tag]
    c.raw = ''
    c.blocked = null
    c.think.hidden = true
    c.thinkText.textContent = ''
    c.answer.replaceChildren(h('p', { class: 'e-empty', text: ev.tag === 'on' ? 'Thinking…' : 'Writing…' }))
    c.meta.textContent = ''
  } else if (ev.type === 'delta') {
    const c = cols[ev.tag]
    c.raw += ev.text
    if (c.blocked) return
    // Thinking and answer are both model text: hide everything once either trips the output filter.
    const chk = checkPartial(c.raw)
    if (!chk.ok) return hideCol(c, chk.category)
    const { thinking, answer } = llm.splitThinking(c.raw)
    if (ev.tag === 'on' && (thinking || c.raw.includes('<think>'))) {
      c.think.hidden = false
      c.think.open = true
      c.think.firstChild.textContent = answer ? 'Its thinking' : 'Thinking (live)…'
      c.thinkText.textContent = thinking
      c.thinkText.scrollTop = c.thinkText.scrollHeight
    }
    if (answer) c.answer.replaceChildren(h('div', { class: 'th-bubble', text: answer }), aiLabel())
  } else if (ev.type === 'result') {
    const c = cols[ev.tag]
    const chk = checkText(`${ev.thinking || ''}\n${ev.answer || ''}`)
    if (c.blocked || !chk.ok) return hideCol(c, c.blocked || chk.category)
    if (ev.thinking) {
      c.think.hidden = false
      c.think.open = false
      c.think.firstChild.textContent = `Its thinking (${words(ev.thinking).toLocaleString()} words)`
      c.thinkText.textContent = ev.thinking
    }
    c.answer.replaceChildren(...ev.answer.trim()
      ? [h('div', { class: 'th-bubble', text: ev.answer.trim() }), aiLabel()]
      : [notice('warn', ev.cut ? `It used up its ${THINK_TOKENS.toLocaleString()}-token budget while still thinking, so it never answered. Small models often go round in circles.` : 'No answer.')])
    c.meta.replaceChildren(
      h('b', { text: ev.ms != null ? `${(ev.ms / 1000).toFixed(1)} s` : '' }),
      ` · ${ev.tokens ?? '?'} tokens written`)
  } else if (ev.type === 'error') {
    cols[ev.tag || 'off'].answer.replaceChildren(notice('error', esc(ev.text)))
  }
}

/** A column whose text tripped the output filter: no thinking, just the notice. */
function hideCol(c, category) {
  c.blocked = category
  c.think.hidden = true
  c.thinkText.textContent = ''
  c.answer.replaceChildren(blockedNotice(category))
}

// ------------------------------------------------------------------- live

let ctrl = null

async function runOne(emit, tag, thinking) {
  emit('start', { tag })
  ctrl = new AbortController()
  let buf = ''
  let last = 0
  let soFar = ''
  let blocked = false
  const r = await llm.chat([{ role: 'user', content: clampInput(st.q.trim()) + SUFFIX }], {
    max_tokens: thinking ? THINK_TOKENS : OFF_TOKENS,
    temperature: 0.6,
    enable_thinking: thinking,
    signal: ctrl.signal,
    onToken: (d) => {
      if (blocked) return
      soFar += d
      // Stop the model as soon as its text trips the output filter; the page shows the notice instead.
      if (!checkPartial(soFar).ok) { blocked = true; emit('delta', { tag, text: buf + d }); buf = ''; ctrl.abort(); return }
      buf += d
      if (performance.now() - last > 150) { emit('delta', { tag, text: buf }); buf = ''; last = performance.now() }
    },
  })
  if (buf) emit('delta', { tag, text: buf })
  emit('result', { tag, answer: r.answer, thinking: r.thinking, ms: r.ms, tokens: r.usage?.completion_tokens ?? null, cut: r.finish_reason === 'length' })
  return r
}

async function ask() {
  if (st.busy || st.mode !== 'live' || !st.q.trim()) return
  st.q = clampInput(st.q)
  const stop = promptBlocked(st.q)
  if (stop) { cols.off.answer.replaceChildren(stop); return }
  st.busy = true
  update()
  const cur = llm.current()
  const example = EXAMPLES.find((e) => e.text === st.q.trim())?.id || 'custom'
  const emit = session.startLive({ example, model: cur.key, modelLabel: cur.label, input: { question: st.q.trim() } })
  emit('question', { text: st.q.trim() })
  let tag = 'off'
  try {
    const r = await runOne(emit, 'off', false)
    if (!r.aborted) { tag = 'on'; await runOne(emit, 'on', true) }
  } catch (err) {
    emit('error', { tag, text: llm.ERROR_TEXT[err.kind] || err.message })
  } finally {
    session.endLive()
    ctrl = null
    st.busy = false
    update()
  }
}

// ------------------------------------------------------------------- replay

async function play() {
  const ex = EXAMPLES.find((e) => e.text === st.q.trim()) || EXAMPLES[0]
  input.value = st.q = ex.text
  for (const c of Object.values(cols)) {
    c.raw = ''
    c.think.hidden = true
    c.answer.replaceChildren(h('p', { class: 'e-empty', text: 'Loading the recorded run…' }))
    c.meta.textContent = ''
  }
  const meta = await session.play(ex.id)
  if (!meta) {
    cols.off.answer.replaceChildren(replayMissing({ canGoLive: true }))
    cols.on.answer.replaceChildren(h('p', { class: 'e-empty', text: 'Nothing yet.' }))
  }
}

update()
