/* Lesson: The agent loop. A small model in a loop over a pretend folder of party files:
   think -> act (one tool) -> look at the result -> repeat, with a step limit. Each step is one JSON
   object forced by a schema. The folder and the tools live in this page; nothing is sent anywhere.
   Ported from Abliterated/webui (education_more.py agent_run/agent_tool + static/education-more.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, textInput, button, toggle, slider, codeView, details, chatBubble, notice } from '../ui.js'
import { createSession } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import { modelControl, runOrReplay, exampleState, runLine, secs, estTokens } from './agents-kit.js'

const FILES = {
  'guests.txt':
    'Party guests (Saturday, 3 pm)\n\n' +
    'Anna - coming - vegetarian\nBilal - coming\nCarla - coming - gluten-free\nDev - maybe\n' +
    'Elif - coming - vegetarian\nFinn - not coming\nGabi - coming\nHassan - no answer yet\n' +
    'Iris - coming - vegetarian\nJonas - no answer yet\nKemi - coming\nLiam - maybe\n',
  'prices.csv':
    'item,price_per_pack,serves,notes\n' +
    'Crisps (big bag),3.50,6,vegetarian\nVeggie samosas (12),8.00,6,vegetarian\n' +
    'Mini sausage rolls (20),9.50,8,\nCheese & crackers platter,12.00,10,vegetarian\n' +
    'Gluten-free brownies (8),7.50,8,vegetarian; gluten-free\nFruit platter,11.00,10,vegetarian; gluten-free\n' +
    'Lemonade (2 litres),3.00,8,\nSparkling water (6 bottles),4.50,6,\nChocolate cake,15.00,12,vegetarian\n',
  'budget.txt': "Food and drink budget: $60 in total. Plan for everyone marked 'coming' plus the 'maybe's.\n",
}

const SYSTEM =
  'You are an agent that gets a task done by using tools, one step at a time, in a small folder of files.\n' +
  'Tools:\n' +
  '  list_files()                      → names of the files in the folder\n' +
  "  read_file(name)                   → a file's text\n" +
  '  write_file(name, content)         → create or replace a file\n' +
  '  calculate(expression)             → exact arithmetic, e.g. 3.5*2 + 8\n' +
  'Each turn, reply with ONE JSON object and nothing else:\n' +
  '  {"thought": "<one short sentence: what you\'ll do next and why>", "action": "<tool name>", "args": {...}}\n' +
  'When the task is done: {"thought": "...", "action": "finish", "args": {}, "summary": "<what you did, for the user>"}\n' +
  "Look before you assume: read files instead of guessing what's in them. Check your sums with calculate."

// The model can only answer in this shape (WebLLM turns the schema into a grammar).
const STEP_SCHEMA = {
  type: 'object',
  properties: {
    thought: { type: 'string' },
    action: { type: 'string', enum: ['list_files', 'read_file', 'write_file', 'calculate', 'finish'] },
    args: {
      type: 'object',
      properties: { name: { type: 'string' }, content: { type: 'string' }, expression: { type: 'string' } },
      additionalProperties: false,
    },
    summary: { type: 'string' },
  },
  required: ['thought', 'action', 'args'],
  additionalProperties: false,
}

const EXAMPLES = [
  { id: 'vegetarians', label: 'How many vegetarians might come?', value: 'How many vegetarians might come, counting the maybes?' },
  { id: 'reminder', label: 'Write a reminder to guests who haven’t answered', value: "Write a friendly reminder to the guests who haven't answered yet and save it as reminder.txt" },
  { id: 'shopping-list', label: 'Make a shopping list within budget', value: 'Make a shopping list for the party that stays within budget and save it as shopping-list.txt' },
]

const CONTEXT_BUDGET = 3300 // tokens; the model's window is 4096 and each reply needs room too
const STEP_TOKENS = 450

const state = { files: { ...FILES }, changed: new Set(), stepMode: true, queue: [], busy: false, ctrl: null, goal: '', maxSteps: 10, view: null }

const { main, badge } = mountLesson({
  slug: 'agent-loop',
  idea: 'An <b>agent</b> is a model in a loop. It <b>thinks</b> about what to do next, <b>acts</b> by using one tool, <b>looks</b> at what happened, and repeats until the job is done. Nobody tells it the steps; it works them out as it goes.',
})

const ctl = modelControl({ badge, onChange: drawButtons })

// The loop diagram -----------------------------------------------------------
const PHASES = [['think', 'Think'], ['act', 'Act'], ['look', 'Look at the result'], ['done', 'Done']]
const cycle = h('div', { class: 'ag-cycle', 'aria-label': 'The agent loop' })
PHASES.forEach(([k, label], i) => {
  if (i) cycle.append(h('i', { 'aria-hidden': 'true', text: i === 3 ? '↺' : '→' }))
  cycle.append(h('span', { dataset: { phase: k }, text: label }))
})
const turnCount = h('span', { class: 'ag-cycle-turn' })
cycle.append(turnCount)
function phase(p) {
  cycle.querySelectorAll('[data-phase]').forEach((s) => s.classList.toggle('is-now', s.dataset.phase === p))
}

// 1 · The folder -------------------------------------------------------------
const s1 = stage({
  num: 1,
  title: "The agent's folder",
  explain: 'The agent works inside this pretend folder of files for a party. It can list files, read them, write new ones and do sums. Click a file to read it. Every run starts from these same files.',
})
const fileRow = h('div', { class: 'ag-files' })
const fileView = codeView('')
fileView.el.hidden = true
s1.body.append(fileRow, fileView.el, details("The agent's instructions (its system prompt)", SYSTEM))

function drawFiles() {
  fileRow.replaceChildren(...Object.keys(state.files).map((n) => {
    const isNew = state.changed.has(n)
    return h('button', {
      type: 'button',
      class: `ag-file${isNew ? ' is-new' : ''}${state.view === n ? ' is-open' : ''}`,
      onclick: () => {
        state.view = state.view === n ? null : n
        drawFiles()
      },
    }, h('span', { 'aria-hidden': 'true', text: '📄 ' }), n, isNew ? h('b', { text: ' new' }) : null)
  }))
  fileView.el.hidden = !state.view || !(state.view in state.files)
  if (!fileView.el.hidden) fileView.set(state.files[state.view])
}

// 2 · Task -------------------------------------------------------------------
const s2 = stage({ num: 2, title: 'Give it a task' })
const input = textInput({ rows: 2, placeholder: 'Give the agent a job…' })
const ex = exampleState(input)
const startBtn = button('Start', { onClick: () => start() })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => state.ctrl?.abort() })
const stepToggle = toggle('Step by step (press "Next step" to move on)', {
  checked: true,
  onChange: (on) => {
    state.stepMode = on
    if (!on) flush()
    drawButtons()
  },
})
const steps = slider({ label: 'Step limit', min: 3, max: 12, value: 10, onInput: (v) => (state.maxSteps = v) })
s2.body.append(
  input,
  examples(EXAMPLES, (v) => ex.pick(EXAMPLES.find((e) => e.value === v))),
  h('div', { class: 'ag-controls' }, startBtn, stopBtn, stepToggle.el, steps.el),
)

// 3 · The loop ---------------------------------------------------------------
const s3 = stage({
  num: 3,
  title: 'The loop, one turn at a time',
  explain: "Watch the <b>memory</b> line: each turn, the model re-reads the whole history so far (the task, every thought and every result). That's an agent's only memory, and it grows every step.",
})
const line = runLine(badge)
const log = h('div', { class: 'ag-log' }, h('p', { class: 'e-empty', text: 'Give it a task to start.' }))
const nextBtn = button('Next step →', { onClick: () => next() })
s3.body.append(line.el, log, h('div', { class: 'ag-controls' }, nextBtn))

// 4 · Result -----------------------------------------------------------------
const s4 = stage({ num: 4, title: 'The result' })
const result = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s4.body.append(result)

const recordBar = h('div')
const session = createSession({ slug: 'agent-loop', render: onEvent, recordBar })

main.append(
  ctl.el,
  recordBar,
  cycle,
  s1.el,
  s2.el,
  s3.el,
  s4.el,
  h('div', { class: 'e-card ag-small' }, h('b', { text: 'About the small model. ' }),
    'The model running here is tiny next to the ones in big AI apps. It often skips a step, guesses instead of reading, or gets a sum wrong. That makes this a good place to see why agents need step limits and why you should read the steps, not just the final message.'),
  remember([
    'An agent = a model + tools + a loop.',
    'It decides its own steps, so it can take a wrong turn. Read the steps, not just the final message.',
    'Its memory is the conversation so far; long tasks get slower and costlier as it grows.',
    'Give agents a step limit and only the tools the job needs.',
  ]),
)
drawFiles()
drawButtons()
s3.setIdle(true)
s4.setIdle(true)

// Step-by-step: turn events wait in a queue until "Next step" ------------------
const GATED = ['think', 'decide', 'observe', 'done', 'full']
function onEvent(ev, ctx) {
  if (state.stepMode && GATED.includes(ev.type)) {
    state.queue.push([ev, ctx])
    drawButtons()
  } else draw(ev, ctx)
}
function next() {
  // a "think" event only opens the turn's card, so show it together with the step after it
  let item
  while ((item = state.queue.shift())) {
    draw(...item)
    if (item[0].type !== 'think') break
  }
  drawButtons()
}
function flush() {
  while (state.queue.length) next()
}

function drawButtons() {
  startBtn.disabled = state.busy
  stopBtn.hidden = !state.busy || !ctl.live
  nextBtn.hidden = !state.stepMode
  nextBtn.disabled = !state.queue.length
  nextBtn.textContent = state.queue.length ? 'Next step →' : state.busy ? 'Waiting for the model…' : 'Next step →'
  startBtn.textContent = ctl.live ? 'Start' : 'Watch the recorded run'
}

// Drawing ---------------------------------------------------------------------
function draw(ev, { mode, meta }) {
  if (ev.type === 'start') {
    state.files = { ...FILES }
    state.changed = new Set()
    state.goal = ev.goal
    state.view = null
    drawFiles()
    s3.setIdle(false)
    s4.setIdle(true)
    s3.meta.textContent = ''
    log.replaceChildren()
    result.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
    if (mode === 'replay') line.replay(meta)
    else line.live(ctl.info)
    turnCount.textContent = ''
    state.lastCall = null
    state.repeats = 0
    phase('think')
  } else if (ev.type === 'think') {
    phase('think')
    turnCount.textContent = `Turn ${ev.step}`
    if (!log.querySelector(`[data-step="${ev.step}"]`)) {
      log.append(h('div', { class: 'ag-turn', dataset: { step: ev.step } },
        h('div', { class: 'ag-turn-h' }, h('b', { text: `Turn ${ev.step}` }), h('span', { class: 'ag-pill is-now', text: 'thinking…' })),
        h('div', { class: 'ag-turn-b' })))
    }
  } else if (ev.type === 'decide') {
    const fin = ev.action === 'finish'
    phase(fin ? 'done' : 'act')
    const card = log.querySelector(`[data-step="${ev.step}"]`)
    if (!card) return
    const pill = card.querySelector('.ag-pill')
    pill.textContent = fin ? 'FINISH' : 'ACT'
    pill.className = `ag-pill ${fin ? 'is-ok' : 'is-now'}`
    const argText = Object.entries(ev.args || {}).map(([k, v]) => {
      const s = String(v)
      return `${k}: ${JSON.stringify(s.length > 60 ? `${s.slice(0, 60)}…` : s)}`
    }).join(', ')
    card.querySelector('.ag-turn-b').append(
      h('div', { class: 'ag-lp' }, h('span', { class: 'ag-lp-k is-think', text: 'Think' }), h('p', { text: ev.thought || '(no thought given)' })),
      fin ? null : h('div', { class: 'ag-lp' }, h('span', { class: 'ag-lp-k is-act', text: 'Act' }), h('p', { class: 'ag-mono', text: `${ev.action}(${argText})` })),
      h('p', { class: 'ag-mem', text: `Memory: the model re-read ${ev.messages} messages (about ${ev.tokens.toLocaleString()} tokens) to make this decision · ${secs(ev.ms)}` }),
      details('Raw reply (JSON)', ev.raw || '(empty)'),
    )
    // Same tool call three times in a row: point it out (worked out from the steps shown, nothing made up).
    const key = `${ev.action}(${JSON.stringify(ev.args || {})})`
    state.repeats = key === state.lastCall ? state.repeats + 1 : 1
    state.lastCall = key
    if (!fin && state.repeats === 3) {
      log.append(notice('warn', "It's stuck: that's the same step three times in a row. Small models do this a lot. It's why agents get a step limit."))
    }
  } else if (ev.type === 'observe') {
    phase('look')
    if (ev.files) {
      state.files = ev.files
      if (ev.changed) state.changed.add(ev.changed)
      drawFiles()
    }
    const card = log.querySelector(`[data-step="${ev.step}"] .ag-turn-b`)
    const text = ev.result.length > 700 ? `${ev.result.slice(0, 700)}\n…` : ev.result
    const pre = h('pre', { class: `ag-look${ev.error ? ' is-error' : ''}` })
    pre.textContent = text
    card?.append(h('div', { class: 'ag-lp' }, h('span', { class: 'ag-lp-k is-look', text: 'Look' }), pre))
  } else if (ev.type === 'full') {
    log.append(notice('warn', `The conversation has grown to about ${ev.tokens.toLocaleString()} tokens. That no longer leaves room in the model's 4,096-token window, so the app stops the agent here.`))
  } else if (ev.type === 'stopped') {
    phase(null)
    log.append(notice('info', 'Stopped.'))
  } else if (ev.type === 'done') {
    phase('done')
    if (ev.files) {
      state.files = ev.files
      drawFiles()
    }
    s3.meta.textContent = `${ev.steps} turn${ev.steps === 1 ? '' : 's'} · ${secs(ev.ms)}`
    s4.setIdle(false)
    const made = [...state.changed]
    result.replaceChildren(
      h('div', { class: 'e-chat' }, chatBubble('user', state.goal).el, chatBubble('assistant', ev.summary || '(no summary)', { name: 'Agent' }).el),
      ...made.map((n) => codeView(state.files[n] || '', { title: `${n} (written by the agent)` }).el),
      made.length ? null : h('p', { class: 'e-empty ag-gap', text: 'The agent didn’t write any files this run.' }),
    )
  }
}

// Live run --------------------------------------------------------------------
async function start() {
  const goal = input.value.replace(/\s+/g, ' ').trim().slice(0, 500)
  if (!goal && ctl.live) return input.focus()
  if (state.busy) return
  state.busy = true
  state.queue = []
  drawButtons()
  try {
    await runOrReplay({
      ctl,
      session,
      badge,
      example: ex.id,
      runLive: () => runLive(goal),
    })
  } finally {
    state.busy = false
    state.ctrl = null
    drawButtons()
  }
}

async function runLive(goal) {
  const ctrl = (state.ctrl = new AbortController())
  const model = llm.current()
  const emit = session.startLive({ example: ex.id || 'custom', model: model.key, input: { goal, maxSteps: state.maxSteps } })
  const t0 = performance.now()
  const files = { ...FILES }
  const msgs = [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Task: ${goal}` }]
  const max = state.maxSteps
  emit('start', { goal, maxSteps: max })
  for (let step = 1; step <= max + 1; step++) {
    if (step > max) msgs.push({ role: 'user', content: "You're out of steps. Finish now with a summary." })
    const used = msgs.reduce((n, m) => n + estTokens(m.content) + 4, 0)
    if (used > CONTEXT_BUDGET) {
      emit('full', { tokens: used })
      emit('done', { summary: '(The agent ran out of memory before it finished.)', steps: step - 1, files, ms: performance.now() - t0 })
      return
    }
    emit('think', { step, tokens: used })
    const r = await llm.json(msgs, STEP_SCHEMA, { max_tokens: STEP_TOKENS, signal: ctrl.signal })
    if (r.aborted) {
      emit('stopped', { step })
      return
    }
    const d = r.data || { thought: "(reply wasn't valid JSON)", action: 'finish', summary: r.content }
    const args = d.args && typeof d.args === 'object' ? d.args : {}
    let action = String(d.action || 'finish')
    if (step > max) action = 'finish'
    emit('decide', { step, thought: d.thought || '', action, args, raw: r.content, ms: Math.round(r.ms || 0), tokens: used, messages: msgs.length })
    msgs.push({ role: 'assistant', content: r.content })
    if (action === 'finish') {
      emit('done', { summary: String(d.summary || d.thought || '').trim(), steps: step, files, ms: Math.round(performance.now() - t0) })
      return
    }
    let out
    let changed = false
    let error = false
    try {
      ;[out, changed] = runTool(files, action, args)
    } catch (e) {
      out = `Error: ${e.message}`
      error = true
    }
    emit('observe', { step, result: out, error, files: changed ? { ...files } : null, changed: changed ? cleanName(args.name) : null })
    msgs.push({ role: 'user', content: `RESULT of ${action}:\n${out.slice(0, 1500)}` })
  }
}

// The tools: plain JS over the in-page folder ------------------------------------
const cleanName = (n) => String(n || '').replace(/[^\w.\- ]/g, '').slice(0, 60)

function runTool(files, action, args) {
  if (action === 'list_files') return [Object.keys(files).sort().join('\n'), false]
  if (action === 'read_file') {
    const name = String(args.name || '')
    if (!(name in files)) throw new Error(`No file called '${name}'. Files: ${Object.keys(files).sort().join(', ')}`)
    return [files[name], false]
  }
  if (action === 'write_file') {
    const name = cleanName(args.name)
    if (!name) throw new Error('write_file needs a name')
    files[name] = String(args.content || '').slice(0, 4000)
    return [`Saved ${name} (${files[name].length} characters).`, true]
  }
  if (action === 'calculate') return [`${args.expression} = ${calc(String(args.expression || ''))}`, false]
  throw new Error(`Unknown tool '${action}'. Use list_files, read_file, write_file, calculate or finish.`)
}

/** Exact arithmetic without eval(): numbers and + - * / % ** ( ). */
function calc(expr) {
  const src = expr.replace(/[,$\s]/g, '')
  let i = 0
  const fail = () => { throw new Error('only numbers and + - * / % ** ( ) are allowed') }
  const num = () => {
    const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(src.slice(i))
    if (!m) fail()
    i += m[0].length
    return parseFloat(m[0])
  }
  const atom = () => {
    if (src[i] === '(') {
      i++
      const v = sum()
      if (src[i] !== ')') fail()
      i++
      return v
    }
    if (src[i] === '-') { i++; return -power() }
    if (src[i] === '+') { i++; return power() }
    return num()
  }
  const power = () => {
    const base = atom()
    if (src.startsWith('**', i)) {
      i += 2
      const e = power()
      if (Math.abs(e) > 100) throw new Error('exponent too large')
      return base ** e
    }
    return base
  }
  const product = () => {
    let v = power()
    while (src[i] === '*' || src[i] === '/' || src[i] === '%') {
      if (src.startsWith('**', i)) break
      const op = src[i++]
      const r = power()
      v = op === '*' ? v * r : op === '/' ? v / r : v % r
    }
    return v
  }
  const sum = () => {
    let v = product()
    while (src[i] === '+' || src[i] === '-') {
      const op = src[i++]
      const r = product()
      v = op === '+' ? v + r : v - r
    }
    return v
  }
  if (!src) fail()
  const v = sum()
  if (i !== src.length || !Number.isFinite(v)) fail()
  return Math.round(v * 1e6) / 1e6
}
