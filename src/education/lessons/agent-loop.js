/* Lesson: The agent loop. A small model in a loop over a pretend folder of party files:
   think -> act (one tool) -> look at the result -> repeat, with a step limit. Each step is one JSON
   object forced by a schema. The folder and the tools live in this page; nothing is sent anywhere.
   Ported from Abliterated/webui (education_more.py agent_run/agent_tool + static/education-more.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, textInput, button, toggle, slider, codeView, details, chatBubble, notice, modelText, aiLabel, blockedNotice, promptBlocked } from '../ui.js'
import { clampInput } from '../ai/output-filter.js'
import { createSession } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import { modelControl, runOrReplay, exampleState, runLine, secs } from './agents-kit.js'

import { FILES, EXAMPLES, SYSTEM, runAgent } from './agent-loop-core.js'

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
  explain: 'The agent works inside this pretend folder of files for a party. It can list files, read them, search them for lines, write new ones and do sums. Click a file to read it. Every run starts from these same files.',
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
  // Files the agent wrote are model output: shown as text, through the output filter.
  if (!fileView.el.hidden) modelText(fileView.pre, state.files[state.view])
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
  h('div', { class: 'e-card ag-small' }, h('b', { text: 'The app helps the model, like real agent tools do. ' }),
    "It only lets the model pick tools that exist, with the fields each one needs. It only offers files it hasn't read yet. If the model repeats a step, the app says so and leaves that tool out of the next turn. And each result ends with a short note: steps left and files read. Big agent apps do the same kind of thing. A good harness around the model matters almost as much as the model."),
  h('div', { class: 'e-card ag-small' }, h('b', { text: 'About the small model. ' }),
    'The model running here is tiny next to the ones in big AI apps. It can still skip a step, search for the wrong word or get a sum wrong. The Standard model (Qwen3 1.7B) gets these three tasks right; the smallest ones often don’t. That makes this a good place to see why agents need step limits and why you should read the steps, not just the final message.'),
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
const GATED = ['think', 'decide', 'observe', 'done', 'full', 'blocked']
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
    // Everything in a decision was written by the model: text only, through the output filter.
    const thoughtEl = h('p')
    modelText(thoughtEl, ev.thought || '(no thought given)')
    const actEl = h('p', { class: 'ag-mono' })
    modelText(actEl, `${ev.action}(${argText})`)
    const rawView = codeView('')
    modelText(rawView.pre, ev.raw || '(empty)')
    card.querySelector('.ag-turn-b').append(
      h('div', { class: 'ag-lp' }, h('span', { class: 'ag-lp-k is-think', text: 'Think' }), thoughtEl),
      fin ? null : h('div', { class: 'ag-lp' }, h('span', { class: 'ag-lp-k is-act', text: 'Act' }), actEl),
      h('p', { class: 'ag-mem', text: `Memory: the model re-read ${ev.messages} messages (about ${ev.tokens.toLocaleString()} tokens) to make this decision · ${secs(ev.ms)}` }),
      details('Raw reply (JSON)', rawView.el),
      aiLabel(),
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
    modelText(pre, text) // results echo what the model asked for (file names, text it wrote)
    card?.append(h('div', { class: 'ag-lp' }, h('span', { class: 'ag-lp-k is-look', text: 'Look' }), pre))
  } else if (ev.type === 'full') {
    log.append(notice('warn', `The conversation has grown to about ${ev.tokens.toLocaleString()} tokens. That no longer leaves room in the model's 4,096-token window, so the app stops the agent here.`))
  } else if (ev.type === 'blocked') {
    phase(null)
    log.querySelector(`[data-step="${ev.step}"] .ag-pill`)?.replaceWith(h('span', { class: 'ag-pill', text: 'HIDDEN' }))
    log.append(blockedNotice(ev.category))
    s4.setIdle(false)
    result.replaceChildren(blockedNotice(ev.category))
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
    result.replaceChildren(...[
      h('div', { class: 'e-chat' }, chatBubble('user', state.goal).el, chatBubble('assistant', ev.summary || '(no summary)', { name: 'Agent' }).el),
      ...made.map((n) => {
        const v = codeView('', { title: `${n} (written by the agent)` })
        modelText(v.pre, state.files[n] || '')
        v.el.append(aiLabel())
        return v.el
      }),
      made.length ? null : h('p', { class: 'e-empty ag-gap', text: 'The agent didn’t write any files this run.' }),
    ].filter(Boolean))
  }
}

// Live run --------------------------------------------------------------------
async function start() {
  const goal = clampInput(input.value.replace(/\s+/g, ' ').trim(), 500)
  if (!goal && ctl.live) return input.focus()
  if (state.busy) return
  // Check the visitor's task before it goes to the model.
  const bad = ctl.live ? promptBlocked(goal) : null
  if (bad) return ctl.note(bad)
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
  await runAgent({ goal, maxSteps: state.maxSteps, signal: ctrl.signal, emit })
}
