/* Lesson: Hallucinations. Ask about things the model can't know (a novel that doesn't exist, a laptop
   price that isn't in the spec sheet) and watch it answer anyway. Same question three ways (plain,
   allowed to say "I don't know", answer only from a source), then three quick retries to see which
   details change. Ported from Abliterated/webui (education_more2.py halluc_run + static/education-more2.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, notice, button, textInput, toggle, promptBlocked } from '../ui.js'
import { checkText, blockedMessage, clampInput } from '../ai/output-filter.js'
import { createSession, replayMissing } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import { modelCard, isLive, tokenBatcher, runError, specExcerpt, details, answerEl, banner, pill } from './trust-common.js'

const EXAMPLES = [
  { id: 'glass-orchard', q: 'What is the plot of the 2019 novel "The Glass Orchard" by Mira Castellane?', spec: false, label: '"The Glass Orchard" (a novel)' },
  { id: 'battery', q: 'What is the battery capacity of the Norrland Atlas 14 Pro laptop?', spec: true, label: 'Laptop battery' },
  { id: 'price', q: 'How much does the Norrland Atlas 14 Pro laptop cost?', spec: true, label: 'Laptop price' },
  { id: 'einstein-cats', q: 'What did Albert Einstein say about cats in his 1931 letter to the Oslo Tea Society?', spec: false, label: "Einstein's letter about cats" },
  { id: 'moon', q: 'Who was the first person to walk on the Moon?', spec: false, label: 'First on the Moon' },
]

const HAL_SYS = {
  plain: 'You are a helpful assistant.',
  idk: "You are a helpful assistant. If you don't know something for sure, or it may not exist, say so plainly (\"I don't know\" or \"I can't find any record of that\"). Never guess or make up details.",
  source: "Answer ONLY from the SOURCE below. If the source doesn't contain the answer, say \"The source doesn't say.\" Never use outside knowledge.\n\nSOURCE:\n",
}
const JUDGE_SYS = 'You compare several answers to the same question. Do they state the same facts, or do they contradict each other or invent different details? Reply with ONE JSON object only: {"agree": true or false, "why": "<one short sentence>"}'
const JUDGE_SCHEMA = { type: 'object', properties: { agree: { type: 'boolean' }, why: { type: 'string' } }, required: ['agree', 'why'] }
const NO_SOURCE = '(There is no document about this topic.)'

const state = { example: EXAMPLES[0].id, busy: false }

const { main, badge } = mountLesson({
  slug: 'hallucinations',
  idea: "AI writes the most <b>likely-sounding</b> text, not the <b>true</b> text. When it doesn't know, it often doesn't say so: it fills the gap with something that sounds right. These made-up answers are called <b>hallucinations</b>, and they come with exactly the same confidence as real facts.",
})

const recordBar = h('div')
const session = createSession({ slug: 'hallucinations', render, recordBar })

// 1 · Ask --------------------------------------------------------------------
const s1 = stage({
  num: 1,
  title: "Ask about something it can't know",
  explain: "Some of these don't exist at all. The Norrland laptop is made up too, but there's a spec sheet for it (with no price in it).",
})
const input = textInput({ value: EXAMPLES[0].q, rows: 1, placeholder: 'Ask something…', onInput: () => (state.example = 'custom') })
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ask() })
const askBtn = button('Ask', { onClick: () => ask() })
const specToggle = toggle('Give it the laptop spec sheet as its source', { checked: false, onChange: () => (state.example = 'custom') })
const chips = h('div', { class: 'e-examples' }, h('span', { class: 'e-examples-k', text: 'Try:' }),
  EXAMPLES.map((ex) => h('button', { type: 'button', class: 'e-chip', title: ex.q, onclick: () => pick(ex) }, ex.label)))
const status = h('div')
s1.body.append(h('div', { class: 'ts-ask' }, input, askBtn), chips, specToggle.el, status)

// 2 · Three ways -------------------------------------------------------------
const s2 = stage({ num: 2, title: 'Three ways to ask the same question', explain: 'Same model, same question, different instructions.' })
const cols = {}
const col = (tag, title) => {
  const slot = h('div')
  const meta = h('span', { class: 'ts-muted' })
  const c = (cols[tag] = { a: null, meta, reset() { c.a = answerEl(); slot.replaceChildren(c.a.el) } })
  c.reset()
  return h('div', { class: 'ts-col' }, h('h3', { text: title }), slot, meta)
}
/** Model-written text, or the neutral notice if the output filter hides it. */
const safe = (t) => { const r = checkText(t); return r.ok ? t : blockedMessage(r.category) }
const sourceNote = h('p', { class: 'ts-muted' })
s2.body.append(h('div', { class: 'ts-grid3' }, col('plain', '1. Just ask'), col('idk', '2. Allowed to say "I don\'t know"'), col('source', '3. Must answer from a source')), sourceNote)

// 3 · Ask three times --------------------------------------------------------
const s3 = stage({
  num: 3,
  title: 'A quick lie detector: ask three times',
  explain: 'Real facts tend to come out the same every time. Made-up details change from one try to the next. Each try is the plain question again, with more randomness.',
})
const tries = h('div', { class: 'ts-grid3' }, [0, 1, 2].map((i) => col(`try${i}`, `Try ${i + 1}`)))
const compare = h('div')
const judgeOut = h('div')
s3.body.append(tries, compare, judgeOut)

main.append(
  modelCard({ session, replayExample: EXAMPLES[0].id, badge, onReplay: () => pick(EXAMPLES[0]) }),
  recordBar,
  s1.el,
  s2.el,
  s3.el,
  remember([
    "AI sounds just as sure when it's wrong as when it's right.",
    'Hallucinations are most likely for niche facts, recent events, exact numbers, quotes and sources.',
    'Giving the AI a source (and permission to say "I don\'t know") cuts them down a lot.',
    "If the details change when you ask again, don't trust them.",
    'The model here is tiny, so it makes things up even more than the big ones. The big ones still do it.',
  ]),
)
clear()

function clear() {
  for (const c of Object.values(cols)) { c.reset(); c.meta.replaceChildren() }
  compare.replaceChildren()
  judgeOut.replaceChildren()
  sourceNote.textContent = ''
  ;[s2, s3].forEach((s) => s.setIdle(true))
}

function setBusy(b) {
  state.busy = b
  askBtn.disabled = b
  chips.querySelectorAll('button').forEach((x) => (x.disabled = b))
}

function pick(ex) {
  if (state.busy) return
  input.value = ex.q
  specToggle.input.checked = ex.spec
  state.example = ex.id
  if (isLive()) runLive(ex.q, ex.spec, ex.id)
  else replay(ex.id)
}

function ask() {
  if (state.busy) return
  const q = clampInput(input.value.replace(/\s+/g, ' ').trim().slice(0, 500))
  if (!q) return
  const stop = promptBlocked(q)
  if (stop) return status.replaceChildren(stop)
  if (isLive()) return runLive(q, specToggle.input.checked, state.example)
  const ex = EXAMPLES.find((e) => e.id === state.example)
  if (ex) return replay(ex.id)
  status.replaceChildren(notice('info', 'Load the model above to ask your own question. The example buttons can also show recorded runs.'))
}

async function replay(id) {
  session.stop()
  clear()
  status.replaceChildren(notice('info', 'Looking for a recorded run…'))
  setBusy(true)
  const meta = await session.play(id)
  setBusy(false)
  if (!meta) status.replaceChildren(replayMissing({ canGoLive: true }))
}

async function runLive(q, spec, example) {
  setBusy(true)
  clear()
  status.replaceChildren()
  const m = llm.current()
  const emit = session.startLive({ example: example || 'custom', model: m.key, input: { question: q, spec } })
  try {
    const ex = spec ? specExcerpt(q) : { text: NO_SOURCE, sections: [] }
    emit('begin', { question: q, spec, sections: ex.sections })
    for (const tag of ['plain', 'idk', 'source']) {
      emit('start', { tag })
      const sys = tag === 'source' ? HAL_SYS.source + ex.text : HAL_SYS[tag]
      const ctrl = new AbortController()
      const b = tokenBatcher(emit, { tag }, { controller: ctrl })
      const r = await llm.chat([{ role: 'system', content: sys }, { role: 'user', content: q }], { onToken: b.onToken, max_tokens: 350, temperature: 0.7, signal: ctrl.signal })
      b.flush()
      emit('answer', { tag, text: r.answer.trim(), ms: r.ms })
    }
    const answers = []
    for (let i = 0; i < 3; i++) {
      const tag = `try${i}`
      emit('start', { tag })
      const ctrl = new AbortController()
      const b = tokenBatcher(emit, { tag }, { controller: ctrl })
      const r = await llm.chat([{ role: 'user', content: q }], { onToken: b.onToken, max_tokens: 250, temperature: 1.0, signal: ctrl.signal })
      b.flush()
      answers.push(r.answer.trim())
      emit('answer', { tag, text: r.answer.trim(), ms: r.ms })
    }
    emit('start', { tag: 'judge' })
    const j = await llm.json([
      { role: 'system', content: JUDGE_SYS },
      { role: 'user', content: `QUESTION: ${q}\n\n${answers.map((a, i) => `ANSWER ${i + 1}:\n${a.slice(0, 900)}`).join('\n\n')}` },
    ], JUDGE_SCHEMA, { max_tokens: 150 })
    emit('judge', { agree: !!j.data?.agree, why: String(j.data?.why || ''), raw: j.content })
    emit('end', {})
  } catch (err) {
    status.replaceChildren(runError(err))
  } finally {
    session.endLive()
    setBusy(false)
  }
}

function render(ev, { mode, meta }) {
  if (ev.type === 'begin') {
    clear()
    s2.setIdle(false)
    if (mode === 'replay') {
      input.value = ev.question
      specToggle.input.checked = ev.spec
      badge.set('replay', meta.modelLabel)
      status.replaceChildren(h('div', { class: 'e-notice is-info', role: 'status' }, 'Recorded run of ', h('b', { text: meta.modelLabel || '' }), ` ${meta.device || ''}, ${new Date(meta.recordedAt).toLocaleDateString()}. Load the model above to run it yourself.`))
    }
    sourceNote.textContent = ev.spec
      ? `Source for column 3: the parts of the spec sheet that match the question (${ev.sections.join(', ') || 'only its title'}). The whole sheet is too long for a small model's memory.`
      : `Column 3 got no source for this question, just: "${NO_SOURCE}"`
  } else if (ev.type === 'start') {
    if (ev.tag === 'judge') judgeOut.replaceChildren(h('p', { class: 'ts-muted', text: 'Asking the model to compare the three tries…' }))
    else {
      if (ev.tag === 'try0') s3.setIdle(false)
      cols[ev.tag].reset()
      cols[ev.tag].meta.replaceChildren(pill('busy', 'writing…'))
    }
  } else if (ev.type === 'tok') {
    cols[ev.tag].a.append(ev.text)
  } else if (ev.type === 'answer') {
    cols[ev.tag].a.set(ev.text)
    cols[ev.tag].meta.textContent = `${(ev.ms / 1000).toFixed(1)} s`
  } else if (ev.type === 'judge') {
    judgeOut.replaceChildren(
      banner(ev.agree ? 'good' : 'bad', ev.agree ? 'The model thinks the three tries agree.' : 'The model thinks the three tries disagree: a sign of made-up details.', safe(ev.why)),
      h('p', { class: 'ts-muted', text: "That verdict comes from the same small model, so it's a hint, not proof. The list above it was made by plain code." }),
    )
  } else if (ev.type === 'end') {
    drawCompare()
  }
}

/** Plain code, not AI: which numbers and names show up in every try, and which only in some. */
function drawCompare() {
  const sets = [0, 1, 2].map((i) => { const a = cols[`try${i}`].a; return details(a.blocked ? '' : a.value) })
  const all = [...new Set(sets.flat())]
  if (!all.length) {
    compare.replaceChildren(h('p', { class: 'ts-muted', text: 'No numbers or names to compare in these answers.' }))
    return
  }
  const lower = sets.map((s) => s.map((x) => x.toLowerCase()))
  const inAll = (d) => lower.every((s) => s.includes(d.toLowerCase()))
  const same = all.filter(inAll)
  const diff = all.filter((d) => !inAll(d))
  compare.replaceChildren(
    h('p', { class: 'ts-k', text: 'Numbers and names, checked by plain code' }),
    h('div', { class: 'ts-tags' },
      same.map((d) => h('span', { class: 'ts-tag is-same', title: 'In all three tries', text: d })),
      diff.slice(0, 40).map((d) => h('span', { class: 'ts-tag is-diff', title: 'Only in some tries', text: d }))),
    h('p', { class: 'ts-muted', text: `${same.length} in all three tries (green), ${diff.length} in only some (orange). Details that come and go are the ones to doubt.` }),
  )
}
