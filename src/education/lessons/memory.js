/* Lesson: Memory. A chat where the page decides what gets re-sent to the model each turn: nothing, the whole
   chat, a small token window, or the whole chat plus a long-term notebook of facts (a second model call writes
   the facts; they're kept in this browser's localStorage until "Forget everything").
   Ported from Abliterated/webui (education_more.py memory_chat/ntok + static/education-more.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, button, slider, textInput, chatBubble, notice, sleep, modelText, aiLabel, promptBlocked } from '../ui.js'
import { checkText, clampInput } from '../ai/output-filter.js'
import { createSession, replayMissing } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import { modelControl, runLine, secs, estTokens, tokenBatcher } from './agents-kit.js'

const SYS = 'You are a friendly assistant in a short chat. Keep replies to one to three sentences.'
const FACTS_SYS =
  "You keep a notebook of lasting facts about the user, for future chats. Read the user's latest message and the " +
  'facts already saved. Write down only NEW facts worth remembering later (name, likes, plans, people, pets...), ' +
  "each as one short sentence starting with 'The user'. Skip small talk and anything already saved. " +
  'Reply with ONE JSON object only: {"new_facts": ["...", ...]} (an empty list is fine).'
const FACTS_SCHEMA = { type: 'object', properties: { new_facts: { type: 'array', items: { type: 'string' }, maxItems: 5 } }, required: ['new_facts'], additionalProperties: false }

const MODES = {
  none: ['No memory', 'Only your newest message is sent. The AI starts fresh every time.'],
  full: ['The whole chat', 'Every message so far is sent again, each turn. This is what most chat apps do.'],
  window: ['Short memory', 'Only the newest messages that fit in a small space are sent. Older ones fall out.'],
  facts: ['Long-term notebook', 'The whole chat, plus a notebook of facts about you that survives a new chat.'],
}

// Scripted demo chats. The visitor's messages are fixed; the replies are whatever the model said.
const DEMOS = [
  {
    id: 'short-memory',
    label: 'Demo: short memory forgets your name',
    mode: 'window',
    window: 60,
    messages: ["Hi, I'm Sam and I love spicy noodles.", "What's a good board game for four friends?", 'Any tips for winning it?', "What's my name and what food do I like?"],
  },
  {
    id: 'whole-chat',
    label: 'Demo: the whole chat remembers',
    mode: 'full',
    window: 60,
    messages: ["Hi, I'm Sam and I love spicy noodles.", "What's a good board game for four friends?", 'Any tips for winning it?', "What's my name and what food do I like?"],
  },
]

const FACTS_KEY = 'edu.memory.facts'
const loadFacts = () => {
  try {
    const f = JSON.parse(localStorage.getItem(FACTS_KEY))
    return Array.isArray(f) ? f.map(String).slice(0, 40) : []
  } catch {
    return []
  }
}

const state = { mode: 'full', window: 100, msgs: [], last: null, busy: false, facts: loadFacts(), demo: false, ctrl: null }

const { main, badge } = mountLesson({
  slug: 'memory',
  idea: 'An AI model <b>doesn\'t remember anything</b> between messages. Every time you send one, the app sends the model the conversation again, from the top. So what the AI "remembers" is simply <b>whatever the app chooses to send</b>. Change that choice below and watch it forget.',
})

const ctl = modelControl({ badge, onChange: drawButtons })

// 1 · Mode -----------------------------------------------------------------------
const s1 = stage({ num: 1, title: 'Pick how the app handles memory' })
const modeBox = h('div', { class: 'ag-modes', role: 'radiogroup', 'aria-label': 'Memory mode' })
const win = slider({ label: 'Memory size', min: 40, max: 600, step: 10, value: state.window, format: (v) => `${v} tokens`, onInput: (v) => (state.window = v) })
const winWrap = h('div', { class: 'ag-controls' }, win.el)
s1.body.append(
  modeBox,
  winWrap,
  h('div', { class: 'e-card ag-try ag-gap', html: '<b>Try this:</b> 1) Say "Hi, I\'m Sam and I love spicy noodles." 2) Chat about something else for a few messages. 3) Ask "What\'s my name and what food do I like?" Then switch modes and try again, or press <b>New chat</b>.<br><b>Still remembers in Short memory?</b> Look at the right-hand panel: your first message may be gone, but the AI\'s reply ("Nice to meet you, Sam!") can still be in the window. A fact survives as long as <i>any</i> message that mentions it is still sent.' }),
)
function drawModes() {
  modeBox.replaceChildren(...Object.entries(MODES).map(([k, [label, desc]]) => {
    const radio = h('input', { type: 'radio', name: 'mmode', value: k, checked: state.mode === k })
    radio.addEventListener('change', () => {
      state.mode = k
      drawModes()
    })
    return h('label', { class: `ag-mode${state.mode === k ? ' is-on' : ''}` }, radio, h('b', { text: label }), h('span', { text: desc }))
  }))
  winWrap.hidden = state.mode !== 'window'
  s3.setIdle(state.mode !== 'facts')
}

// 2 · Chat -----------------------------------------------------------------------
const s2 = stage({ num: 2, title: "Chat, and see what's really sent" })
const line = runLine(badge)
const chatBox = h('div', { class: 'e-chat ag-mchat' })
const msgIn = textInput({ rows: 1, placeholder: 'Type a message…' })
msgIn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') send()
})
const sendBtn = button('Send', { onClick: () => send() })
const newBtn = button('New chat', { variant: 'ghost', small: true, onClick: () => newChat() })
const stopBtn = button('Stop', { variant: 'ghost', small: true, onClick: () => state.ctrl?.abort() })
const demoRow = h('div', { class: 'e-examples' }, h('span', { class: 'e-examples-k', text: 'Or play a demo:' }),
  ...DEMOS.map((d) => h('button', { type: 'button', class: 'e-chip', onclick: () => playDemo(d) }, d.label)))
const sentBox = h('div', {}, h('p', { class: 'e-empty', text: 'Send a message to see it.' }))
s2.body.append(line.el, h('div', { class: 'ag-memgrid' },
  h('div', {}, h('p', { class: 'ag-k', text: 'The chat you see' }), chatBox,
    h('div', { class: 'ag-ask' }, msgIn, sendBtn),
    h('div', { class: 'ag-controls' }, newBtn, stopBtn),
    demoRow),
  h('div', {}, h('p', { class: 'ag-k', text: 'What the model was sent last turn' }), sentBox)))

// 3 · Notebook -------------------------------------------------------------------
const s3 = stage({
  num: 3,
  title: 'The long-term notebook',
  explain: 'In "Long-term notebook" mode, after each message a second AI call writes down lasting facts about you. They\'re saved in this browser (its local storage, never sent anywhere) and added to the instructions of every new chat, which is how "memory" features in AI apps work. You can delete any of them.',
})
const notebook = h('div')
s3.body.append(notebook)

const recordBar = h('div')
const session = createSession({ slug: 'memory', render: draw, recordBar })

main.append(
  ctl.el,
  recordBar,
  s1.el,
  s2.el,
  s3.el,
  h('div', { class: 'e-card ag-small' }, h('b', { text: 'About the small model. ' }),
    "The model here is tiny, so it sometimes forgets things that were sent, or the notebook writer saves odd 'facts'. The panel on the right is the truth: if a message isn't there, the model never saw it."),
  remember([
    'The model itself forgets everything after each reply. Memory is something the <b>app</b> builds.',
    'Chat memory = re-sending the conversation. Long chats cost more and eventually don\'t fit.',
    'When a chat is too long, the oldest messages are usually the first to be forgotten.',
    'Long-term memory is a saved list of notes added to the prompt. Check what an app saved about you, and delete what you don\'t want kept.',
  ]),
)
drawModes()
drawChat()
drawNotebook()
drawButtons()

function drawButtons() {
  sendBtn.disabled = state.busy
  msgIn.disabled = state.busy
  newBtn.disabled = state.busy
  stopBtn.hidden = !state.busy || !ctl.live
  demoRow.querySelectorAll('button').forEach((b) => (b.disabled = state.busy))
}

// What gets sent: the same rules as the local lesson --------------------------------
function buildSent(hist, { mode, window, facts }) {
  let system = SYS
  if (mode === 'facts' && facts.length) system += `\n\nSAVED MEMORY (facts from earlier chats):\n${facts.map((f) => `- ${f}`).join('\n')}`
  // A reply hidden by the output filter is left out of what gets sent back to the model.
  const rows = hist.filter((m) => !m.blocked).map((m) => ({ role: m.role, content: m.content, tokens: estTokens(m.content), kept: true }))
  if (mode === 'none') rows.slice(0, -1).forEach((r) => (r.kept = false))
  else if (mode === 'window') {
    // keep the newest messages that fit in the window; the latest one always goes
    let used = 0
    for (let i = rows.length - 1; i >= 0; i--) {
      if (used + rows[i].tokens > window && i !== rows.length - 1) rows[i].kept = false
      if (rows[i].kept) used += rows[i].tokens
    }
    // once something falls out, everything older falls out too
    const firstGone = rows.map((r) => r.kept).lastIndexOf(false)
    rows.slice(0, Math.max(0, firstGone)).forEach((r) => (r.kept = false))
  }
  return [{ role: 'system', content: system, tokens: estTokens(system), kept: true }, ...rows]
}

// Drawing -------------------------------------------------------------------------
function drawChat(pending) {
  const kids = state.msgs.map((m) => chatBubble(m.role === 'user' ? 'user' : 'assistant', m.content).el)
  if (pending) {
    const b = chatBubble('assistant', '…')
    b.el.classList.add('is-pending')
    kids.push(b.el)
    state.pending = b
  }
  chatBox.replaceChildren(...(kids.length ? kids : [h('p', { class: 'e-empty', text: 'A new chat. Say hello.' })]))
  chatBox.scrollTop = chatBox.scrollHeight
}

function drawSent() {
  const d = state.last
  if (!d) {
    sentBox.replaceChildren(h('p', { class: 'e-empty', text: 'Send a message to see it.' }))
    s2.meta.textContent = ''
    return
  }
  const names = { system: 'instructions', user: 'you', assistant: 'AI' }
  const kept = d.sent.filter((m) => m.kept)
  sentBox.replaceChildren(
    h('div', { class: 'ag-sentlist' }, d.sent.map((m) => h('div', { class: `ag-sm is-${m.role}${m.kept ? '' : ' is-gone'}` },
      h('div', { class: 'ag-sm-h' }, h('b', { text: names[m.role] }), h('span', { text: `about ${m.tokens} tokens` }), m.kept ? null : h('span', { class: 'ag-forgot', text: 'not sent: forgotten' })),
      sentText(m)))),
    h('div', { class: 'ag-membar' },
      h('span', {}, 'Sent this turn: ', h('b', { text: `about ${kept.reduce((n, m) => n + m.tokens, 0)} tokens` })),
      d.mode === 'window' ? h('span', { class: 'ag-dim', text: `(memory size ${d.window} tokens, plus the instructions)` }) : null),
  )
  s2.meta.textContent = `${kept.length} of ${d.sent.length} messages sent${d.ms ? ` · ${secs(d.ms)}` : ''}`
}

/** One message in the "what was sent" panel. The model's own replies go through the output filter. */
function sentText(m) {
  const el = h('div', { class: 'ag-sm-t' })
  const t = m.content.length > 260 ? `${m.content.slice(0, 260)}…` : m.content
  if (m.role === 'assistant') modelText(el, t)
  else el.textContent = t
  return el
}

function drawNotebook(facts = state.facts, { readOnly = false } = {}) {
  s3.meta.textContent = `${facts.length} fact${facts.length === 1 ? '' : 's'}`
  if (!facts.length) return notebook.replaceChildren(h('p', { class: 'e-empty', text: 'Nothing saved yet.' }))
  notebook.replaceChildren(
    // The facts were written by the model: text only, through the output filter, with the AI label.
    h('ul', { class: 'ag-notebook' }, facts.map((f, i) => h('li', {}, notebookText(f), readOnly ? null : h('button', {
      type: 'button',
      title: 'Delete this fact',
      'aria-label': `Delete: ${f}`,
      onclick: () => {
        state.facts.splice(i, 1)
        saveFacts()
        drawNotebook()
      },
    }, '×')))),
    aiLabel(),
    readOnly ? null : button('Forget everything', { variant: 'ghost', small: true, onClick: () => { state.facts = []; saveFacts(); drawNotebook() } }),
  )
}

function notebookText(f) {
  const el = h('span')
  modelText(el, f)
  return el
}

function saveFacts() {
  try {
    if (state.facts.length) localStorage.setItem(FACTS_KEY, JSON.stringify(state.facts))
    else localStorage.removeItem(FACTS_KEY)
  } catch {}
}

function newChat() {
  state.msgs = []
  state.last = null
  session.stop()
  line.clear()
  drawChat()
  drawSent()
}

// Events (live and recorded demos use the same renderer) --------------------------
function draw(ev, { mode, meta }) {
  if (ev.type === 'demo') {
    state.msgs = []
    state.last = null
    state.mode = ev.mode
    state.window = ev.window
    win.set(ev.window)
    drawModes()
    drawChat()
    drawSent()
    if (mode === 'replay') line.replay(meta)
    else line.live(ctl.info)
  } else if (ev.type === 'user') {
    state.msgs.push({ role: 'user', content: ev.text })
    drawChat(true)
  } else if (ev.type === 'sent') {
    state.last = { sent: ev.sent, mode: ev.mode, window: ev.window }
    drawSent()
  } else if (ev.type === 'token') {
    if (state.pending) {
      if (state.pending.text.textContent === '…') state.pending.set('')
      state.pending.append(ev.text)
      chatBox.scrollTop = chatBox.scrollHeight
    }
  } else if (ev.type === 'reply') {
    state.pending = null
    state.msgs.push({ role: 'assistant', content: ev.text, blocked: !checkText(ev.text).ok })
    if (state.last) state.last.ms = ev.ms
    drawChat()
    drawSent()
  } else if (ev.type === 'facts') {
    // Facts that trip the output filter are never saved or shown.
    const fresh = ev.new_facts.filter((f) => checkText(f).ok)
    if (mode === 'live') {
      state.facts.push(...fresh)
      saveFacts()
      drawNotebook()
    } else drawNotebook((ev.all || []).filter((f) => checkText(f).ok), { readOnly: true })
    if (fresh.length) chatBox.append(h('p', { class: 'ag-saved', text: `Saved to the notebook: ${fresh.join(' ')}` }))
  }
}

// Live -------------------------------------------------------------------------------
async function turn(emit, text) {
  emit('user', { text })
  const hist = [...state.msgs]
  const sent = buildSent(hist, { mode: state.mode, window: state.window, facts: state.facts })
  emit('sent', { sent, mode: state.mode, window: state.window })
  const tok = tokenBatcher(emit, 'token', 150, { controller: state.ctrl })
  const r = await llm.chat(sent.filter((m) => m.kept).map(({ role, content }) => ({ role, content })), {
    max_tokens: 200,
    temperature: 0.7,
    signal: state.ctrl.signal,
    onToken: tok.onToken,
  })
  tok.flush()
  emit('reply', { text: r.answer.trim() || '(the model returned an empty reply; try sending again)', ms: Math.round(r.ms || 0) })
  if (r.aborted || tok.blocked || !checkText(r.answer).ok) return false
  if (state.mode === 'facts') {
    const f = await llm.json([{ role: 'system', content: FACTS_SYS }, {
      role: 'user',
      content: `ALREADY SAVED:\n${state.facts.map((x) => `- ${x}`).join('\n') || '(nothing yet)'}\n\nUSER'S LATEST MESSAGE:\n${text}`,
    }], FACTS_SCHEMA, { max_tokens: 250, signal: state.ctrl.signal })
    if (f.aborted) return false
    const fresh = (f.data?.new_facts || []).map((x) => String(x).trim().slice(0, 200)).filter((x) => x && !state.facts.includes(x)).slice(0, 5)
    emit('facts', { new_facts: fresh, all: [...state.facts, ...fresh] })
  }
  return true
}

async function send() {
  const text = clampInput(msgIn.value.replace(/\s+/g, ' ').trim())
  if (!text || state.busy) return
  if (!ctl.live) {
    ctl.note(notice('info', 'Load the model above to chat. Without it, you can play the recorded demos below the chat.'))
    return
  }
  const bad = promptBlocked(text)
  if (bad) return ctl.note(bad)
  ctl.note(null)
  msgIn.value = ''
  state.busy = true
  state.ctrl = new AbortController()
  drawButtons()
  line.live(ctl.info)
  // A free chat isn't recorded; only the demos are (see playDemo).
  const emit = (type, data) => draw({ type, ...data }, { mode: 'live', meta: {} })
  try {
    await turn(emit, text)
  } catch (err) {
    ctl.fail(err)
    if (state.pending) {
      state.msgs.pop()
      state.pending = null
      drawChat()
    }
  } finally {
    state.busy = false
    drawButtons()
    msgIn.focus()
  }
}

async function playDemo(demo) {
  if (state.busy) return
  ctl.note(null)
  state.busy = true
  drawButtons()
  try {
    if (!ctl.live) {
      const meta = await session.play(demo.id)
      if (!meta) ctl.note(replayMissing({ canGoLive: await ctl.canGoLive() }))
      else if (!meta.aborted) badge.set('replay', meta.modelLabel)
      return
    }
    state.ctrl = new AbortController()
    const emit = session.startLive({ example: demo.id, model: llm.current().key, input: { mode: demo.mode, window: demo.window, messages: demo.messages } })
    try {
      emit('demo', { mode: demo.mode, window: demo.window })
      for (const m of demo.messages) {
        await sleep(400)
        if (!(await turn(emit, m))) break
      }
    } catch (err) {
      ctl.fail(err)
    } finally {
      session.endLive()
    }
  } finally {
    state.busy = false
    drawButtons()
  }
}
