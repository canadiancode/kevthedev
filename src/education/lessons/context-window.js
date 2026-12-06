/* Lesson: Context window. A long chat (a note in one message, then the pages of a spec sheet pasted in
   one by one) is measured with the real tokenizer. The app keeps only the newest messages that fit in
   the window, like a chat app does when a conversation gets too long. Then, optionally, the chat model
   is asked about the note.
   Ported from Abliterated/webui (education_more2.py context_run() + static/education-more2.js).
   The tokenizer part needs only the tokenizer (about 7 MB); the model step is optional. */

import { mountLesson } from '../shell.js'
import { h, stage, remember, slider, button, notice, stats, codeView, details, esc, modelText, aiLabel, blockedNotice } from '../ui.js'
import { checkText } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import { createSession, replayMissing, RECORD_MODE } from '../ai/replay.js'
import * as tok from '../ai/tokenizer.js'
import * as llm from '../ai/llm.js'
import { TOKENIZERS, DEFAULT_TOKENIZER, formatMB } from '../ai/models.config.js'
import SPEC from './data/laptop-specs.md?raw'
import './context-window.css'

const NOTE = 'Note for later: the Wi-Fi password at the lake cabin is SPRUCE-7734.'
const QUESTION = 'What is the Wi-Fi password at the lake cabin?'
// The "can't find it" escape lives in the system message on purpose: put in the question as
// "answer exactly: I can't find it", the small model copied that phrase even with the note right there.
const SYSTEM = "Answer from the chat above. Be brief. If the chat does not mention it, say that you can't find it."
const WRAP = 5 // tokens the chat format adds around every message: <|im_start|>user\n … <|im_end|>\n
const RESERVE = 100 // room kept free for the question and the answer
const MODEL_MAX = 32768 // what the Qwen3 models were trained to handle

/** Ready-made settings. These are also the names of the recorded runs. */
const PRESETS = [
  { id: 'note-at-start', label: 'Note at the start, small window', window: 1500, length: 3000, where: 'start' },
  { id: 'note-at-end', label: 'Note near the end', window: 1500, length: 3000, where: 'end' },
  { id: 'big-window', label: 'Note at the start, big window', window: 3000, length: 2500, where: 'start' },
]

const st = { window: 1500, length: 3000, where: 'start', tokReady: false, chat: null, modelMode: 'idle', busy: false, last: null }

const { main, badge } = mountLesson({
  slug: 'context-window',
  idea: 'A model can only look at a limited amount of text at one time: its <b>context window</b>, measured in tokens. Your message, the chat so far, any documents and the reply all have to fit. When there\'s too much, something gets cut, usually the <b>oldest</b> part, and the AI simply never sees it.',
})

// 1 · The chat and the window ----------------------------------------------------
const s1 = stage({
  num: 1,
  title: 'Hide a note, then fill the window',
  explain: 'Here\'s a long chat. One message has a note with a Wi-Fi password. The rest are the pages of a laptop spec sheet, pasted in one after another. Like a chat app, we keep only the <b>newest</b> messages that fit in the window, and leave room for a question and the answer.',
})
const fmtTok = (v) => `${(+v).toLocaleString()} tokens`
const winSlider = slider({ label: 'Context window', min: 300, max: 3000, step: 100, value: st.window, format: fmtTok, onInput: (v) => { st.window = v; draw() } })
const lenSlider = slider({ label: 'Length of the chat', min: 500, max: 8000, step: 250, value: st.length, format: fmtTok, onInput: (v) => { st.length = v; rebuild() } })
const whereSel = h('select', { class: 'e-select', 'aria-label': 'Where the note is' },
  ...[['start', 'At the start (oldest)'], ['middle', 'In the middle'], ['end', 'Near the end (newest)']].map(([v, t]) => h('option', { value: v, text: t })))
whereSel.addEventListener('change', () => { st.where = whereSel.value; rebuild() })
const presetRow = h('div', { class: 'e-examples' }, h('span', { class: 'e-examples-k', text: 'Try:' }),
  ...PRESETS.map((p) => h('button', { type: 'button', class: 'e-chip', onclick: () => usePreset(p), text: p.label })))
const track = h('div', { class: 'cw-trackwrap' })
const counts = stats([])
const msgList = h('ol', { class: 'cw-msgs' })
s1.body.append(
  h('div', { class: 'cw-controls' }, winSlider.el, lenSlider.el, h('label', { class: 'e-slider' }, h('span', { text: 'Where the note is' }), whereSel)),
  presetRow,
  track,
  counts.el,
  h('p', { class: 'cw-k', text: 'The messages, oldest first' }),
  msgList,
)

// 2 · Ask the AI (optional) ----------------------------------------------------------
const s2 = stage({
  num: 2,
  title: 'Ask the AI about the note',
  explain: `Optional: send the messages that fit to a small model and ask: <i>"${QUESTION.split('?')[0]}?"</i> It only gets what's inside the window.`,
})
const askBtn = button('Ask the AI', { onClick: () => ask() })
const askOut = h('div', { class: 'cw-out' })
const sentView = codeView('', { title: 'Exactly what the model was sent', collapsible: true })
const sentDetails = details('What the model was sent', sentView.el)
sentDetails.hidden = true
const recordBar = h('div')
const modelCard = consentCard({
  kind: 'model',
  replay: true,
  title: 'Optional: run a small model to ask it',
  onReady: (info) => {
    st.modelMode = 'live'
    badge.set('live', info.label || info.name)
    s2.meta.textContent = info.label || info.name
    drawLimits()
    updateAsk()
  },
  onReplay: () => {
    st.modelMode = 'replay'
    updateAsk()
    playPreset()
  },
  onError: (err) => {
    st.modelMode = ['oom', 'device-lost', 'crashed'].includes(err.kind) ? 'replay' : 'idle'
    updateAsk()
    if (st.modelMode === 'replay') playPreset()
  },
  onDeleted: () => { st.modelMode = 'idle'; badge.set(st.tokReady ? 'live' : 'idle', st.tokReady ? TOKENIZERS[DEFAULT_TOKENIZER].label : ''); updateAsk() },
})
const askNote = h('p', { class: 'cw-small' })
s2.body.append(modelCard.el, h('div', { class: 'e-row cw-askrow' }, askBtn, askNote), askOut, sentDetails, recordBar)

// 3 · The real limits ---------------------------------------------------------------
const s3 = stage({ num: 3, title: 'The real limits' })
const limits = h('div', { class: 'e-cols' })
s3.body.append(limits)

const session = createSession({ slug: 'context-window', render, recordBar })

const tokCard = consentCard({
  kind: 'tokenizer',
  title: 'Download the tokenizer',
  onReady: (info) => {
    st.tokReady = true
    if (st.modelMode !== 'live') badge.set('live', info.label)
    s1.meta.textContent = info.label
    rebuild()
  },
  onDeleted: () => { st.tokReady = false; rebuild() },
})

main.append(
  tokCard.el,
  s1.el,
  s2.el,
  s3.el,
  remember([
    'Everything (instructions, chat history, documents and the answer) shares one context window.',
    'When it overflows, apps cut text, usually the oldest. The AI doesn\'t know what it lost.',
    'That\'s why long chats "forget" the beginning, and why tools like RAG send only the relevant parts.',
    'If something important was said long ago, say it again.',
  ]),
)

// ------------------------------------------------------------------- building the chat

/** The spec sheet, cut into "pages" (its sections), as token ids. Cached after the first build. */
let pages = null
function specPages() {
  if (pages) return pages
  pages = SPEC.split(/\n(?=## )/).map((s) => s.trim()).filter(Boolean).map((text) => ({ text, ids: tok.encode(text) }))
  return pages
}

/** A chat of about st.length tokens: spec sheet pages, with the note as its own message at st.where. */
function buildChat() {
  const out = []
  let total = 0
  let i = 0
  const ps = specPages()
  while (total < st.length) {
    const p = ps[i % ps.length]
    const room = st.length - total - WRAP
    if (room < 30) break
    const ids = p.ids.length > room ? p.ids.slice(0, room) : p.ids
    const text = ids === p.ids ? p.text : tok.decode(ids)
    out.push({ text, tokens: ids.length + WRAP, note: false, page: (i % ps.length) + 1 })
    total += ids.length + WRAP
    i++
  }
  const note = { text: NOTE, tokens: tok.countTokens(NOTE) + WRAP, note: true }
  const at = st.where === 'start' ? 0 : st.where === 'middle' ? Math.floor(out.length / 2) : Math.max(0, out.length - 1)
  out.splice(at, 0, note)
  return out
}

/** Keep the newest messages that fit in the window (minus room for the question and answer). */
function fit(chat, window) {
  const budget = window - RESERVE
  let used = 0
  let keptFrom = chat.length
  for (let i = chat.length - 1; i >= 0; i--) {
    if (used + chat[i].tokens > budget) break
    used += chat[i].tokens
    keptFrom = i
  }
  const total = chat.reduce((a, m) => a + m.tokens, 0)
  let before = 0
  for (let i = 0; i < keptFrom; i++) before += chat[i].tokens
  const noteIdx = chat.findIndex((m) => m.note)
  let noteAt = 0
  for (let i = 0; i < noteIdx; i++) noteAt += chat[i].tokens
  return { total, used, keptFrom, cutTokens: before, noteIdx, noteAt, noteIn: noteIdx >= keptFrom, dropped: keptFrom }
}

function rebuild() {
  st.chat = st.tokReady ? buildChat() : null
  draw()
}

function usePreset(p) {
  st.window = p.window
  st.length = p.length
  st.where = p.where
  winSlider.set(p.window)
  lenSlider.set(p.length)
  whereSel.value = p.where
  rebuild()
  if (st.modelMode === 'replay') playPreset()
}

const presetNow = () => PRESETS.find((p) => p.window === st.window && p.length === st.length && p.where === st.where)

// ------------------------------------------------------------------- drawing

/** The bar: grey part fell off, copper part is the window, the key is the note. */
function drawTrack({ total, cutTokens, used, noteAt, noteIn, window }) {
  const pct = (x) => `${Math.max(0, Math.min(100, (x / total) * 100))}%`
  const cut = h('div', { class: 'cw-cut' }, h('span', { text: cutTokens ? 'fell off: the AI never sees this' : '' }))
  cut.style.width = pct(cutTokens)
  const win = h('div', { class: 'cw-win' }, h('span', { text: 'inside the window' }))
  win.style.left = pct(cutTokens)
  win.style.width = pct(total - cutTokens)
  const key = h('div', { class: `cw-key${noteIn ? ' is-in' : ''}`, title: 'The note with the password', text: '🔑' })
  key.style.left = `max(14px, min(calc(100% - 14px), ${pct(noteAt)}))`
  track.replaceChildren(
    h('div', { class: 'cw-track' }, cut, win, key),
    h('div', { class: 'cw-legend' }, h('span', { text: '← oldest message' }), h('span', { text: `window: ${window.toLocaleString()} tokens` }), h('span', { text: 'newest →' })),
  )
}

function draw() {
  s1.setIdle(!st.tokReady)
  if (!st.tokReady) {
    counts.set([])
    track.replaceChildren(notice('info', `Download the tokenizer above (about ${formatMB(TOKENIZERS[DEFAULT_TOKENIZER].downloadMB)}, once) to measure the chat in real tokens.`))
    msgList.replaceChildren()
    drawLimits()
    updateAsk()
    return
  }
  const chat = st.chat
  const f = fit(chat, st.window)
  st.fit = f
  drawTrack({ ...f, window: st.window })
  counts.set([
    { value: f.total.toLocaleString(), label: 'tokens in the chat' },
    { value: f.used.toLocaleString(), label: 'fit in the window', big: true },
    { value: f.dropped, label: f.dropped === 1 ? 'old message fell off' : 'old messages fell off' },
    { label: f.noteIn ? 'The note is inside the window.' : 'The note fell off.', muted: true },
  ])
  msgList.replaceChildren(...chat.map((m, i) => {
    const off = i < f.keptFrom
    return h('li', { class: `cw-msg${off ? ' is-off' : ''}${m.note ? ' is-note' : ''}` },
      h('span', { class: 'cw-msg-n', text: `#${i + 1}` }),
      h('span', { class: 'cw-msg-text', text: m.note ? m.text : `Spec sheet: ${m.text.replace(/^#+\s*/, '').replace(/\s+/g, ' ').slice(0, 90)}…` }),
      h('span', { class: 'cw-msg-tok', text: off ? `${m.tokens} · fell off` : `${m.tokens}` }))
  }))
  updateAsk()
}

function drawLimits() {
  const cur = llm.current()
  limits.replaceChildren(
    h('div', { class: 'e-card', html: `<b>What these models can handle:</b> the small models in these lessons were trained for up to ${MODEL_MAX.toLocaleString()} tokens. Big cloud models handle hundreds of thousands, some a million.` }),
    h('div', { class: 'e-card', html: `<b>What your browser loaded:</b> ${cur ? `${cur.label} with a ${cur.contextWindow.toLocaleString()}-token window.` : 'the lesson models load with a 4,096-token window.'} Bigger windows need more memory, so apps often load a smaller one than the model could take.` }),
    h('div', { class: 'e-card', html: '<b>In everyday terms:</b> 1,000 tokens is about 750 English words, or 2 to 3 pages of a book.' }),
    h('div', { class: 'e-card', html: '<b>Even inside the window,</b> models can miss details buried in the middle of very long text. Shorter, focused input works better.' }),
  )
}

function updateAsk() {
  s2.setIdle(!st.tokReady && st.modelMode !== 'replay')
  const live = st.modelMode === 'live'
  askBtn.hidden = st.modelMode === 'replay'
  askBtn.disabled = !live || !st.tokReady || st.busy
  askNote.textContent = st.modelMode === 'replay'
    ? 'Recorded runs exist for the "Try:" settings above. Pick one to watch it.'
    : !st.tokReady ? 'Download the tokenizer first.' : !live ? 'Load the model above to ask it.' : st.busy ? 'The model is reading…' : ''
}

// ------------------------------------------------------------------- render (live and replay)

function render(ev, { mode, meta }) {
  if (mode === 'replay') badge.set('replay', `${meta.modelLabel} · ${meta.device}`)
  if (ev.type === 'setup') {
    st.last = ev
    if (mode === 'replay') {
      // A recorded run carries its own numbers, so it draws without the tokenizer.
      winSlider.set(ev.window); lenSlider.set(ev.length); whereSel.value = ev.where
      Object.assign(st, { window: ev.window, length: ev.length, where: ev.where })
      if (st.tokReady) rebuild()
      else drawTrack(ev)
    }
    sentView.set(ev.sent)
    sentDetails.hidden = false
    askOut.replaceChildren(notice('info', `Sending ${ev.used.toLocaleString()} tokens of chat to the model. ${ev.noteIn ? 'The note is in there.' : 'The note is not in there.'}`))
  } else if (ev.type === 'answer') {
    // The answer is model text: run it through the output filter before showing it.
    const chk = checkText(ev.text)
    if (!chk.ok) { askOut.replaceChildren(blockedNotice(chk.category)); return }
    const found = /7734/.test(ev.text)
    const s = st.last
    const kind = found ? 'ok' : s?.noteIn ? 'warn' : 'error'
    const head = found ? 'Found it.' : s?.noteIn ? 'The note was in the window, but the AI missed it.' : "The note fell off, so the AI couldn't know."
    const box = h('div', { class: `e-notice is-${kind} cw-result` },
      h('b', { text: head }),
      h('p', {}, 'The AI said: ', h('q', { text: ev.text.trim() })),
      aiLabel(),
      h('p', { class: 'cw-small', text: [ev.promptTokens ? `The model read ${ev.promptTokens.toLocaleString()} tokens in total (chat, instructions and question).` : '', ev.ms ? `${(ev.ms / 1000).toFixed(1)} s` : ''].filter(Boolean).join(' ') }))
    if (!found && s?.noteIn) box.append(h('p', { class: 'cw-small', text: 'Small models miss things even when they\'re right there. Bigger models are better at it, but not perfect.' }))
    askOut.replaceChildren(box)
  } else if (ev.type === 'error') {
    askOut.replaceChildren(notice('error', esc(ev.text)))
  }
}

// ------------------------------------------------------------------- live

/** What the model gets: the kept messages as real chat messages, then the question. */
function messagesFor(kept) {
  return [{ role: 'system', content: SYSTEM }, ...kept.map((m) => ({ role: 'user', content: m.text })), { role: 'user', content: QUESTION }]
}

async function ask() {
  if (st.busy || st.modelMode !== 'live' || !st.tokReady) return
  st.busy = true
  updateAsk()
  const f = st.fit
  const kept = st.chat.slice(f.keptFrom)
  const msgs = messagesFor(kept)
  const cur = llm.current()
  const preset = presetNow()
  const emit = session.startLive({ example: preset?.id || 'custom', model: cur.key, modelLabel: cur.label, input: { window: st.window, length: st.length, where: st.where } })
  try {
    emit('setup', {
      window: st.window, length: st.length, where: st.where,
      total: f.total, used: f.used, cutTokens: f.cutTokens, noteAt: f.noteAt, noteIn: f.noteIn,
      sent: msgs.map((m) => `[${m.role}]\n${m.content}`).join('\n\n'),
    })
    const r = await llm.chat(msgs, { max_tokens: 60, temperature: 0 })
    emit('answer', { text: r.answer || r.content, ms: r.ms, promptTokens: r.usage?.prompt_tokens || null })
  } catch (err) {
    emit('error', { text: llm.ERROR_TEXT[err.kind] || err.message })
  } finally {
    session.endLive()
    st.busy = false
    updateAsk()
  }
}

// ------------------------------------------------------------------- replay

async function playPreset() {
  const p = presetNow() || PRESETS[0]
  if (!presetNow()) usePresetQuiet(p)
  askOut.replaceChildren(h('p', { class: 'e-empty', text: 'Loading the recorded run…' }))
  const meta = await session.play(p.id)
  if (!meta) askOut.replaceChildren(replayMissing({ canGoLive: true }))
}

function usePresetQuiet(p) {
  Object.assign(st, { window: p.window, length: p.length, where: p.where })
  winSlider.set(p.window); lenSlider.set(p.length); whereSel.value = p.where
  rebuild()
}

if (RECORD_MODE) recordBar.classList.add('e-recordbar')
rebuild()
drawLimits()
