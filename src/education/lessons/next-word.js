/* Lesson: Next word. The chat model is asked for ONE next token at a time, with its odds
   (logprobs + top_logprobs from the runtime). The visitor picks the next piece, or lets the model pick.
   Ported from Abliterated/webui (education_more.py next_sample() + static/education-more.js).
   The local version had to count many samples because LM Studio gives no odds; here we get the real ones. */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, slider, textInput, button, notice, barChart, codeView, details, sleep, aiLabel, blockedNotice, promptBlocked } from '../ui.js'
import { checkText, checkPartial, clampInput } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import { createSession, replayMissing, RECORD_MODE } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import './next-word.css'

const EXAMPLES = [
  { id: 'breakfast', text: 'My favorite thing to eat for breakfast is' },
  { id: 'france', text: 'The capital of France is' },
  { id: 'once-upon', text: 'Once upon a time, there was a' },
  { id: 'pet', text: 'The best pet is a' },
  { id: 'two-plus-two', text: '2 + 2 =' },
  { id: 'to-be', text: 'To be or not to' },
]
const AUTO_STEPS = 12
// The models here are chat models, so we ask for a continuation and show it how with three examples.
// (The examples are part of the prompt, written by Kevin, not model output.)
const PROMPT = [
  { role: 'system', content: 'You are an autocomplete. The user sends the start of a text. Reply with only the words that come next, continuing it exactly where it stops. Never repeat the text and never answer it.' },
  { role: 'user', content: 'The sky is' }, { role: 'assistant', content: ' blue and clear today, so we packed a picnic and walked down to the lake.' },
  { role: 'user', content: 'Once upon a' }, { role: 'assistant', content: ' time, in a small village by the sea, there lived an old baker who got up before the sun every morning.' },
  { role: 'user', content: 'After lunch we went' }, { role: 'assistant', content: ' for a long walk by the river, and on the way back we stopped for ice cream.' },
]

const state = { base: EXAMPLES[0].text, added: [], temp: 0.8, last: null, busy: false, stop: false, mode: 'idle', example: EXAMPLES[0].id }

const { main, badge } = mountLesson({
  slug: 'next-word',
  idea: "A language model does one simple thing: it looks at the text so far and <b>guesses the next token</b>. To write a whole answer it does that again and again, adding one piece at a time. That's all writing is for an AI.",
})

// 1 · Start a sentence ---------------------------------------------------------
const s1 = stage({ num: 1, title: 'Start a sentence', explain: 'Type the beginning of a sentence. The model will show what it thinks comes next.' })
const input = textInput({ value: state.base, rows: 1, onInput: (v) => { state.base = v; state.added = []; state.example = exampleId(v); drawSentence() } })
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') freshStart() })
const goBtn = button('Show the choices', { onClick: () => freshStart() })
s1.body.append(
  h('div', { class: 'nw-ask' }, input, goBtn),
  examples(EXAMPLES.map((e) => e.text), (text) => {
    const ex = EXAMPLES.find((e) => e.text === text)
    input.value = state.base = ex.text
    state.example = ex.id
    state.added = []
    if (state.mode === 'replay') playExample(ex.id)
    else freshStart()
  }),
)

// 2 · The choices ---------------------------------------------------------------
const s2 = stage({
  num: 2,
  title: "The model's choices for the next piece",
  explain: 'These are the odds for the model\'s next token, straight from the model (at temperature 1 they\'re its raw odds; the slider reshapes them). Only its top 5 guesses are shown; the rest of the tokens it knows (about 150,000 for these Qwen models) share the remainder. A <span class="e-ws">·</span> is a space that belongs to the token. <b>Click a choice</b> to add it to the sentence, or let the model pick.',
})
const temp = slider({
  label: 'Temperature (randomness)',
  min: 0, max: 2, step: 0.1, value: state.temp,
  format: (v) => (v === 0 ? '0 (always the top pick)' : v === 1 ? '1 (the model\'s own odds)' : String(v)),
  onInput: (v) => { state.temp = v; scheduleRefresh() },
})
const sentence = h('p', { class: 'nw-sent', 'aria-live': 'polite' })
const sentenceLabel = aiLabel('The highlighted pieces were picked from a small AI model\'s guesses on your device, not written by Kevin.')
sentenceLabel.hidden = true
const bars = barChart([], { onPick: (row) => pickRow(row) })
const barsWrap = h('div', { class: 'nw-bars' })
const pickNote = h('p', { class: 'nw-note' })
const pickBtn = button('Let the model pick', { variant: 'ghost', onClick: () => modelPick() })
const autoBtn = button(`Let it write ${AUTO_STEPS} more pieces`, { onClick: () => autoWrite(AUTO_STEPS) })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => { state.stop = true } })
const resetBtn = button('Start over', { variant: 'quiet', onClick: () => { state.added = []; freshStart() } })
stopBtn.hidden = true
const recordBar = h('div')
const promptView = codeView('', { title: 'Exactly what the model is sent each time' })
s2.body.append(temp.el, sentence, sentenceLabel, barsWrap, pickNote, h('div', { class: 'e-row nw-actions' }, pickBtn, autoBtn, stopBtn, resetBtn), recordBar,
  details('What the model is sent', h('div', {},
    h('p', { class: 'nw-small', text: "These lesson models are chat models, so we tell them to continue your text and show them how with three short examples (written by Kevin, not by the model). Then your text goes in as the last message." }),
    promptView.el)))

// 3 · Things to try -----------------------------------------------------------
const s3 = stage({ num: 3, title: 'Things to try' })
s3.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: '<b>Temperature 0.</b> The top guess gets 100%, so the model writes the same sentence every time. Good for facts.' }),
  h('div', { class: 'e-card', html: '<b>Temperature 1.5 or more.</b> The odds flatten out and unlikely pieces get picked more often. More creative, and more likely to go off the rails.' }),
  h('div', { class: 'e-card', html: '<b>"The capital of France is".</b> When the model is sure, one bar takes almost everything. When it isn\'t, the odds spread out.' }),
  h('div', { class: 'e-card', html: '<b>Let it write, twice.</b> Above temperature 0, the same start leads to different endings. That\'s why the same question can get different answers.' }),
))

const session = createSession({ slug: 'next-word', render, recordBar })

const consent = consentCard({
  kind: 'model',
  replay: true,
  onReady: (info) => {
    state.mode = 'live'
    badge.set('live', info.label || info.name)
    s2.meta.textContent = info.label || info.name
    updateControls()
    freshStart()
  },
  onReplay: () => {
    state.mode = 'replay'
    updateControls()
    playExample(state.example)
  },
  onError: (err) => {
    state.mode = 'idle'
    badge.set('idle')
    updateControls()
    if (['oom', 'device-lost', 'crashed'].includes(err.kind)) {
      state.mode = 'replay'
      updateControls()
      playExample(state.example)
    }
  },
  onDeleted: () => { state.mode = 'idle'; badge.set('idle'); updateControls() },
})

main.append(
  consent.el,
  s1.el,
  s2.el,
  s3.el,
  remember([
    'The model writes one token at a time, each time guessing what comes next.',
    'Every guess has odds; the model doesn\'t "know" the sentence in advance.',
    'Temperature controls how adventurous the picks are: 0 is predictable, higher is more random.',
    'A confident-sounding answer is just likely-looking text, which is why AI can sound sure and still be wrong.',
  ]),
)

// ------------------------------------------------------------------- helpers

function exampleId(text) {
  return EXAMPLES.find((e) => e.text === text.trim())?.id || 'custom'
}

const PUNCT_START = new Set([...".,!?;:)]}'\"%…-"])
/** Chat replies start without a space, so put one back between words (same rule as the local version). */
function joinPiece(text, piece) {
  if (!piece || !text || /\s$/.test(text) || PUNCT_START.has(piece[0]) || /[([{"'\-/]$/.test(text) || /^\s/.test(piece)) return piece
  return ' ' + piece
}

// End-of-message tokens: Qwen writes them as <|im_end|> / <|endoftext|>, Gemma as <end_of_turn> / <eos>.
const isEnd = (token) => !token || /^<\|[^|]*\|>$/.test(token) || /^<(end_of_turn|start_of_turn|eos|bos)>$/.test(token)
const full = () => state.base + state.added.join('')

function drawSentence() {
  // The sentence mixes the visitor's start with model-picked pieces: run it through the output filter.
  const chk = state.added.length ? checkPartial(full()) : { ok: true }
  state.blocked = chk.ok ? null : chk.category
  sentenceLabel.hidden = !state.added.length || !!state.blocked
  if (state.blocked) {
    state.stop = true
    promptView.set('(hidden)')
    sentence.replaceChildren(blockedNotice(state.blocked))
    return
  }
  promptView.set([...PROMPT, { role: 'user', content: full() }].map((m) => `[${m.role}]\n${m.content}`).join('\n\n'))
  sentence.replaceChildren(
    h('span', { text: state.base }),
    ...state.added.map((a, i) => h('span', { class: 'nw-add', title: `piece ${i + 1}`, text: a })),
    h('span', { class: 'nw-caret', 'aria-hidden': 'true' }),
  )
}

function updateControls() {
  const live = state.mode === 'live'
  s1.setIdle(state.mode === 'idle')
  s2.setIdle(state.mode === 'idle')
  input.disabled = state.mode === 'replay'
  goBtn.disabled = !live || state.busy
  temp.input.disabled = !live
  pickBtn.disabled = autoBtn.disabled = resetBtn.disabled = !live || state.busy
  stopBtn.hidden = !(live && state.busy)
  pickBtn.hidden = autoBtn.hidden = resetBtn.hidden = goBtn.hidden = state.mode === 'replay'
  if (state.mode === 'idle') {
    barsWrap.replaceChildren(notice('info', 'Load the model above to see its choices. It runs on your device.'))
    pickNote.textContent = ''
  }
}

// ------------------------------------------------------------------- render (live and replay)

function render(ev, { mode, meta }) {
  if (mode === 'replay') badge.set('replay', `${meta.modelLabel} · ${meta.device}`)
  if (ev.type === 'start') {
    state.base = ev.text
    state.added = []
    input.value = ev.text
    drawSentence()
    barsWrap.replaceChildren(h('p', { class: 'e-empty', text: 'Asking the model…' }))
    pickNote.textContent = ''
  } else if (ev.type === 'odds') {
    drawOdds(ev)
  } else if (ev.type === 'add') {
    state.added.push(ev.piece)
    drawSentence()
  } else if (ev.type === 'end') {
    pickNote.textContent = ev.reason === 'end'
      ? 'The model picked its "end of message" token, so the text is finished.'
      : `Wrote ${ev.steps} pieces.`
  }
}

/** A guessed piece is model output too: hide one that trips the filter (on its own or added to the text). */
const pieceOk = (text, token) => checkText(token).ok && checkText(text + token).ok

function drawOdds(ev) {
  state.last = ev
  if (state.blocked) return
  const top = ev.options.map((o) => ({
    label: isEnd(o.token) ? '(end of message)' : !pieceOk(ev.text, o.token) ? '(hidden)' : ev.first ? joinPiece(ev.text, o.token) : o.token,
    hidden: !isEnd(o.token) && !pieceOk(ev.text, o.token),
    value: o.p || 0,
    token: o.token,
    highlight: ev.picked != null && o.token === ev.picked,
  }))
  const picked = ev.picked != null && !ev.options.some((o) => o.token === ev.picked)
  const rows = [...top, { label: 'everything\u00a0else', value: Math.max(0, ev.rest), token: null }]
  bars.set(rows)
  bars.el.querySelectorAll('.e-bar').forEach((b, i) => {
    if (rows[i].token == null || isEnd(rows[i].token) || rows[i].hidden) { b.disabled = true; b.classList.add('nw-rest') }
    if (state.mode !== 'live') b.disabled = true
  })
  barsWrap.replaceChildren(bars.el)
  pickNote.textContent = [
    `Temperature ${ev.temperature}.`,
    ev.picked != null ? `The model picked "${isEnd(ev.picked) ? '(end of message)' : pieceOk(ev.text, ev.picked) ? ev.picked : '(hidden)'}"${picked ? ', which is outside its top 5' : ''}.` : '',
    ev.ms != null ? `${ev.ms} ms` : '',
  ].filter(Boolean).join(' ')
}

// ------------------------------------------------------------------- live

let emit = null

/**
 * Let the model write up to n tokens after the text so far, in ONE call, with its top 5 odds at every step.
 * One call keeps the model on track: every step's odds come from the text it actually wrote before it.
 * @returns {{steps:{token:string, options:{token:string,p:number}[], rest:number}[], ms:number}}
 */
async function generate(n) {
  const r = await llm.chat([...PROMPT, { role: 'user', content: full() }], {
    max_tokens: n, temperature: state.temp, logprobs: true, top_logprobs: 5,
  })
  if (!r.logprobs?.length) throw new Error('The model gave no odds.')
  const steps = r.logprobs.map((lp) => {
    const options = (lp.top_logprobs || []).map((t) => ({ token: t.token, p: Number.isFinite(t.logprob) ? Math.exp(t.logprob) : 0 }))
    return { token: lp.token, options, rest: Math.max(0, 1 - options.reduce((a, o) => a + o.p, 0)) }
  })
  return { steps, ms: r.ms }
}

/** Show one step's odds. first: it's the first token of a reply, so it may need a space put back in front. */
function showStep(step, { first, picked, ms }) {
  return emit('odds', { text: full(), first, temperature: state.temp, options: step.options, rest: step.rest, picked: picked ? step.token : null, ms })
}

function addPiece(token, first, by) {
  emit('add', { piece: first ? joinPiece(full(), token) : token, by })
}

/** The odds for the next token, nobody picks yet. */
async function askOdds() {
  if (state.blocked) return
  const { steps, ms } = await generate(1)
  showStep(steps[0], { first: true, picked: false, ms })
}

async function guarded(fn) {
  if (state.busy || state.mode !== 'live') return
  state.busy = true
  updateControls()
  try {
    await fn()
  } catch (err) {
    barsWrap.replaceChildren(notice('error', esc(llm.ERROR_TEXT[err.kind] || err.message)))
  } finally {
    state.busy = false
    state.stop = false
    updateControls()
  }
}

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])

function freshStart() {
  if (state.mode === 'replay') return
  if (!input.value.trim()) return
  state.base = clampInput(input.value)
  const stop = promptBlocked(state.base)
  if (stop) { barsWrap.replaceChildren(stop); return }
  state.example = exampleId(state.base)
  guarded(async () => {
    const cur = llm.current()
    emit = session.startLive({ example: state.example, model: cur.key, modelLabel: cur.label, input: { text: state.base } })
    emit('start', { text: state.base })
    await askOdds()
    if (RECORD_MODE) session.endLive() // offers the recording; later events still go into it
  })
}

function pickRow(row) {
  if (row.token == null || isEnd(row.token) || row.hidden || state.blocked) return
  guarded(async () => {
    addPiece(row.token, state.last?.first, 'you')
    await askOdds()
  })
}

/** Let the model write `count` pieces (1 for "Let the model pick"), then show the odds for the piece after. */
function write(count) {
  guarded(async () => {
    const { steps, ms } = await generate(count + 1)
    let i = 0
    for (; i < steps.length && i < count && !state.stop; i++) {
      showStep(steps[i], { first: i === 0, picked: true, ms: i === 0 ? ms : null })
      if (isEnd(steps[i].token)) return emit('end', { reason: 'end' })
      await sleep(count > 1 ? 450 : 600)
      addPiece(steps[i].token, i === 0, 'model')
    }
    if (steps[i] && !state.stop) showStep(steps[i], { first: false, picked: false, ms: null })
    else await askOdds()
    if (count > 1) emit('end', { reason: 'steps', steps: i })
  })
}
const modelPick = () => write(1)
const autoWrite = (n) => write(n)

let refreshTimer = null
function scheduleRefresh() {
  if (state.mode !== 'live' || !emit) return
  clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => guarded(() => askOdds()), 250)
}

// ------------------------------------------------------------------- replay

async function playExample(id) {
  const ex = EXAMPLES.find((e) => e.id === id) || EXAMPLES[0]
  input.value = state.base = ex.text
  state.added = []
  drawSentence()
  barsWrap.replaceChildren(h('p', { class: 'e-empty', text: 'Loading the recorded run…' }))
  const meta = await session.play(ex.id)
  if (!meta) {
    badge.set('idle')
    barsWrap.replaceChildren(replayMissing({ canGoLive: true }))
  }
}

drawSentence()
updateControls()
