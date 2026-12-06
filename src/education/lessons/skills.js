/* Lesson: Skills. A small library of skill files lives in the page (editable). The model first answers with no
   skills, then sees only each skill's name + description and picks one (or none), and finally answers again
   with the chosen skill's full instructions loaded into its system prompt. Shows the prompt before and after.
   Ported from Abliterated/webui (education_more2.py skills_run + static/education-more2.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, textInput, button, codeView, notice, chatBubble, modelText, aiLabel, promptBlocked } from '../ui.js'
import { clampInput } from '../ai/output-filter.js'
import { createSession } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import { modelControl, runOrReplay, exampleState, runLine, secs, estTokens, tokenBatcher } from './agents-kit.js'

const SKILLS = [
  {
    name: 'cafe-social-post',
    description: 'Use when writing a social media post for the Corner Café.',
    body: 'House style for Corner Café posts:\n- Start with ☕\n- At most 2 sentences.\n- Always say "Corner Café".\n- No hashtags.\n- End with: See you soon! – The Corner Café team',
  },
  {
    name: 'bug-report',
    description: 'Use when the user describes a software problem and wants it written up as a bug report.',
    body: 'Write the bug report with exactly these headings:\nTitle\nSteps to reproduce (numbered)\nExpected result\nActual result\nSeverity (Low, Medium or High, with one reason)',
  },
  {
    name: 'meeting-summary',
    description: 'Use when summarizing meeting notes.',
    body: 'Summarize under these headings only:\nDecisions\nAction items (format: Owner – task – due date)\nOpen questions\nMaximum 100 words. No introduction.',
  },
]

const PICK_SYS = (listing) =>
  'You are an assistant with a library of SKILLS: instruction files you can load when a task needs one. You only ' +
  `see each skill's name and description below. Decide which ONE skill fits the user's task, or none.\n\n${listing}\n\n` +
  'Reply with ONE JSON object only: {"skill": "<skill name>" or "none", "why": "<one short sentence>"}'

const EXAMPLES = [
  { id: 'pumpkin-muffins', label: 'A post about pumpkin muffins', value: 'Write a post about our new pumpkin muffins' },
  { id: 'crash-on-save', label: 'Write up an app crash', value: 'The app crashes when I tap Save on an empty note. Write this up.' },
  { id: 'launch-meeting', label: 'Summarize a meeting', value: 'Summarize: we agreed to move the launch to May. Priya updates the website by Friday. Still unsure about pricing.' },
  { id: 'capital-japan', label: "What's the capital of Japan?", value: "What's the capital of Japan?" },
]

const state = { skills: SKILLS.map((s) => ({ ...s })), busy: false, ctrl: null, edited: false }

const { main, badge } = mountLesson({
  slug: 'skills',
  idea: 'A <b>skill</b> is a small file of instructions for one kind of job, like "how we write café posts". The AI doesn\'t read every skill all the time: it only sees each skill\'s <b>name and one-line description</b>, picks the one that fits the task, and only then <b>loads the full instructions</b>. That keeps the AI focused and saves tokens.',
})

const ctl = modelControl({ badge, onChange: drawButtons })

// 1 · The library ------------------------------------------------------------------
const s1 = stage({
  num: 1,
  title: 'The skill library',
  explain: 'Three skill files. Edit any of them and run again to see the output follow your changes. The top line (the description) is all the AI sees when it picks; the box below is loaded only if the skill is picked.',
})
const lib = h('div', { class: 'ag-skills' })
const resetBtn = button('Reset the skills', { variant: 'quiet', small: true, onClick: () => { state.skills = SKILLS.map((s) => ({ ...s })); state.edited = false; drawLib() } })
s1.body.append(lib, resetBtn)
function drawLib() {
  lib.replaceChildren(...state.skills.map((s) => {
    const desc = textInput({ rows: 1, value: s.description, onInput: (v) => { s.description = v; state.edited = true } })
    desc.title = 'The description: the only part the AI sees when choosing'
    const body = textInput({ rows: 6, value: s.body, mono: true, onInput: (v) => { s.body = v; state.edited = true } })
    return h('div', { class: 'ag-skill' },
      h('p', { class: 'ag-skill-name' }, h('span', { 'aria-hidden': 'true', text: '📄 ' }), `${s.name}/SKILL.md`),
      h('label', { class: 'ag-k', text: 'Description (always visible to the AI)' }), desc,
      h('label', { class: 'ag-k', text: 'Instructions (loaded only when picked)' }), body)
  }))
}

// 2 · Task ----------------------------------------------------------------------------
const s2 = stage({ num: 2, title: 'Give it a task' })
const input = textInput({ rows: 2, placeholder: 'Ask for something…' })
const ex = exampleState(input)
const runBtn = button('Run', { onClick: () => start() })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => state.ctrl?.abort() })
s2.body.append(input, examples(EXAMPLES, (v) => ex.pick(EXAMPLES.find((e) => e.value === v))), h('div', { class: 'ag-controls' }, runBtn, stopBtn))

// 3 · Picking -------------------------------------------------------------------------
const s3 = stage({
  num: 3,
  title: 'Which skill does it pick?',
  explain: 'Before: the prompt the AI reads to choose holds only the names and descriptions. After: the chosen skill\'s full instructions are added to its system prompt.',
})
const line = runLine(badge)
const pickBox = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
const promptCols = h('div', { class: 'ag-cmp' })
s3.body.append(line.el, pickBox, promptCols)

// 4 · Compare -------------------------------------------------------------------------
const s4 = stage({ num: 4, title: 'Without a skill vs. with one' })
const plainCol = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
const skillCol = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s4.body.append(h('div', { class: 'ag-cmp' },
  h('div', { class: 'ag-col' }, h('p', { class: 'ag-k', text: 'Without skills' }), plainCol),
  h('div', { class: 'ag-col' }, h('p', { class: 'ag-k', text: 'With the skill library' }), skillCol)))

const recordBar = h('div')
const session = createSession({ slug: 'skills', render: draw, recordBar })

main.append(
  ctl.el,
  recordBar,
  s1.el,
  s2.el,
  s3.el,
  s4.el,
  h('div', { class: 'e-card ag-small' }, h('b', { text: 'About the small model. ' }),
    "The model here is tiny, so it sometimes picks the wrong skill, or picks the right one and then ignores half the rules. Bigger models follow skills much more closely. The idea is the same at any size: a clear description gets the skill picked, and clear instructions get it followed."),
  remember([
    'A skill = written know-how for one kind of task, loaded only when needed.',
    'The <b>description</b> decides when a skill gets used. Write it clearly.',
    'Skills make results consistent: same format, same house style, every time.',
    'Skills from other people are instructions to your AI. Read them before you install them.',
  ]),
)
drawLib()
drawButtons()
;[s3, s4].forEach((s) => s.setIdle(true))

function drawButtons() {
  runBtn.disabled = state.busy
  stopBtn.hidden = !state.busy || !ctl.live
  runBtn.textContent = ctl.live ? 'Run' : 'Watch the recorded run'
}

// Drawing ---------------------------------------------------------------------------
const waiting = () => h('p', { class: 'ag-working', text: 'Working…' })
let plainBubble = null
let skillBubble = null

function draw(ev, { mode, meta }) {
  if (ev.type === 'start') {
    s3.setIdle(false)
    s4.setIdle(false)
    pickBox.replaceChildren(waiting())
    promptCols.replaceChildren()
    plainCol.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
    skillCol.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
    if (mode === 'replay') {
      line.replay(meta)
      if (ev.edited) pickBox.prepend(notice('info', 'This recorded run used edited skills; they are shown in the prompts below.'))
    } else line.live(ctl.info)
  } else if (ev.type === 'plain-start') {
    plainBubble = chatBubble('assistant', '')
    plainCol.replaceChildren(plainBubble.el)
  } else if (ev.type === 'plain-token') {
    plainBubble?.append(ev.text)
  } else if (ev.type === 'plain') {
    plainBubble?.set(ev.answer || '(empty)')
    plainBubble?.setMeta(secs(ev.ms))
  } else if (ev.type === 'pick') {
    // The reason and the raw reply were written by the model: text only, through the output filter.
    const why = h('p', { class: 'ag-why' })
    if (ev.why) modelText(why, `Its reason: ${ev.why}`)
    const rawView = codeView('')
    modelText(rawView.pre, ev.raw || '(empty)')
    pickBox.replaceChildren(
      h('div', { class: `e-notice is-${ev.skill ? 'ok' : 'warn'}`, role: 'status' },
        h('b', { text: ev.skill ? `The AI picked the skill "${ev.skill}"` : 'The AI picked no skill' })),
      why,
      ev.why ? aiLabel() : null,
      h('p', { class: 'ag-dim', text: `To choose, it read only the names and descriptions (about ${ev.listing_tokens} tokens) instead of every skill in full (about ${ev.all_tokens} tokens). ${secs(ev.ms)}` }),
    )
    promptCols.replaceChildren(
      h('div', { class: 'ag-col' }, h('p', { class: 'ag-k', text: 'Before: what it saw when choosing' }), codeView(ev.listing, { collapsible: ev.listing.length > 600 }).el),
      h('div', { class: 'ag-col' }, h('p', { class: 'ag-k', text: 'Raw reply' }), rawView.el),
    )
  } else if (ev.type === 'skill-start') {
    skillBubble = chatBubble('assistant', '')
    skillCol.replaceChildren(skillBubble.el)
    promptCols.append(h('div', { class: 'ag-col ag-wide' },
      h('p', { class: 'ag-k', text: `After: its system prompt for the answer (about ${estTokens(ev.system)} tokens)` }),
      codeView(ev.system).el))
  } else if (ev.type === 'skill-token') {
    skillBubble?.append(ev.text)
  } else if (ev.type === 'skilled') {
    skillBubble?.set(ev.answer || '(empty)')
    skillBubble?.setMeta(secs(ev.ms))
  } else if (ev.type === 'stopped') {
    pickBox.querySelector('.ag-working')?.remove()
    pickBox.append(notice('info', 'Stopped.'))
  }
}

// Live run --------------------------------------------------------------------------
async function start() {
  const task = clampInput(input.value.replace(/\s+/g, ' ').trim(), 600)
  if (!task && ctl.live) return input.focus()
  if (state.busy) return
  // The task and any edited skills go into the prompt: check them before generating.
  const bad = ctl.live ? promptBlocked([task, ...state.skills.flatMap((s) => [s.description, s.body])].join('\n')) : null
  if (bad) return ctl.note(bad)
  state.busy = true
  drawButtons()
  try {
    const ran = await runOrReplay({ ctl, session, badge, example: ex.id, runLive: () => runLive(task) })
    if (ran === 'replay' && state.edited) ctl.note(notice('info', 'Recorded runs use the original skills. Load the model to try your edited ones.'))
  } finally {
    state.busy = false
    state.ctrl = null
    drawButtons()
  }
}

/** A controller for one call: aborted by Stop (the run's controller) or by the output filter (only this call). */
function callCtrl(ctrl) {
  const c = new AbortController()
  if (ctrl.signal.aborted) c.abort()
  else ctrl.signal.addEventListener('abort', () => c.abort(), { once: true })
  return c
}

async function runLive(task) {
  const ctrl = (state.ctrl = new AbortController())
  const skills = state.skills.map((s) => ({ name: s.name, description: s.description.slice(0, 300), body: s.body.slice(0, 3000) }))
  const emit = session.startLive({ example: state.edited ? 'custom' : ex.id || 'custom', model: llm.current().key, input: { task, skills } })
  emit('start', { task, edited: state.edited })

  // 1) No skills at all
  emit('plain-start', {})
  let call = callCtrl(ctrl)
  const plainTok = tokenBatcher(emit, 'plain-token', 150, { controller: call })
  let r = await llm.chat([{ role: 'user', content: task }], { max_tokens: 250, temperature: 0.7, signal: call.signal, onToken: plainTok.onToken })
  plainTok.flush()
  emit('plain', { answer: r.answer.trim(), ms: Math.round(r.ms || 0) })
  if (ctrl.signal.aborted) return emit('stopped', {})

  // 2) Pick a skill from names + descriptions only
  const listing = skills.map((s) => `- ${s.name}: ${s.description}`).join('\n') || '(no skills installed)'
  const system = PICK_SYS(listing)
  const schema = {
    type: 'object',
    properties: { skill: { type: 'string', enum: [...skills.map((s) => s.name), 'none'] }, why: { type: 'string' } },
    required: ['skill', 'why'],
    additionalProperties: false,
  }
  r = await llm.json([{ role: 'system', content: system }, { role: 'user', content: task }], schema, { max_tokens: 150, signal: ctrl.signal })
  if (r.aborted) return emit('stopped', {})
  const chosen = skills.find((s) => s.name === r.data?.skill) || null
  emit('pick', {
    skill: chosen?.name || null,
    why: String(r.data?.why || ''),
    raw: r.content,
    ms: Math.round(r.ms || 0),
    listing: system,
    listing_tokens: estTokens(listing),
    all_tokens: skills.reduce((n, s) => n + estTokens(s.body), 0),
  })

  // 3) Answer again with the chosen skill loaded
  let sysmsg = 'You are a helpful assistant.'
  if (chosen) sysmsg += `\n\nLOADED SKILL "${chosen.name}". Follow these instructions exactly:\n${chosen.body}`
  emit('skill-start', { system: sysmsg })
  call = callCtrl(ctrl)
  const skillTok = tokenBatcher(emit, 'skill-token', 150, { controller: call })
  r = await llm.chat([{ role: 'system', content: sysmsg }, { role: 'user', content: task }], { max_tokens: 300, temperature: 0.7, signal: call.signal, onToken: skillTok.onToken })
  skillTok.flush()
  emit('skilled', { answer: r.answer.trim(), ms: Math.round(r.ms || 0), system: sysmsg })
  if (ctrl.signal.aborted) emit('stopped', {})
}
