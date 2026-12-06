/* Lesson: Team of agents. One small model plays every role, one at a time: a Planner turns the job into a
   checklist, a Writer drafts, a Checker grades the draft against the checklist (with facts counted by code)
   and sends it back until it passes. Optionally one AI tries alone, graded the same way, to compare.
   Ported from Abliterated/webui (education_more.py team_run/measure/check + static/education-more.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, textInput, button, toggle, slider, details, notice, codeView, modelText, aiLabel, blockedNotice, promptBlocked } from '../ui.js'
import { checkText, clampInput } from '../ai/output-filter.js'
import { createSession } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import { modelControl, runOrReplay, exampleState, runLine, secs } from './agents-kit.js'

const SYS = {
  planner:
    "You are the PLANNER on a team of AIs. You don't write the content. Turn the user's request into a short " +
    'checklist of 3 to 6 concrete requirements that someone could check, one by one, by reading the result. ' +
    'Each requirement is one short sentence, like "Under 50 words." or "Mentions the price." ' +
    'Reply with ONE JSON object only: {"checklist": ["<requirement>", ...]}',
  writer:
    'You are the WRITER on a team of AIs. Write exactly what the request asks for and meet EVERY item on the ' +
    'checklist. If a checker sent feedback, fix every problem it found and keep what was already right. ' +
    'Reply with ONE JSON object only: {"draft": "<the text>"}',
  checker:
    "You are the CHECKER on a team of AIs. You didn't write this draft and you only see the checklist and the " +
    'draft. Check the draft against each checklist item, strictly. The app measured some facts with code; trust ' +
    'those numbers over your own counting. Reply with ONE JSON object only:\n' +
    '{"results": [{"item": "<checklist item>", "ok": true or false, "why": "<short reason>"}], ' +
    '"verdict": "pass" if every item is ok, otherwise "revise"}',
  solo: 'Do what the user asks. Reply with ONE JSON object only: {"draft": "<the text>"}',
}

const SCHEMA = {
  planner: { type: 'object', properties: { checklist: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 6 } }, required: ['checklist'], additionalProperties: false },
  draft: { type: 'object', properties: { draft: { type: 'string' } }, required: ['draft'], additionalProperties: false },
  // The Checker may only grade the Planner's real checklist items (small models otherwise invent their own).
  checker: (checklist) => ({
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: { type: 'object', properties: { item: { type: 'string', enum: checklist }, ok: { type: 'boolean' }, why: { type: 'string' } }, required: ['item', 'ok', 'why'], additionalProperties: false },
        minItems: checklist.length,
        maxItems: checklist.length,
      },
      verdict: { type: 'string', enum: ['pass', 'revise'] },
    },
    required: ['results', 'verdict'],
    additionalProperties: false,
  }),
}

const ROLES = {
  planner: ['🗺️', 'Planner', 'Breaks the job into a checklist'],
  writer: ['✍️', 'Writer', 'Does the work'],
  checker: ['🔍', 'Checker', 'Reviews it and sends it back'],
  solo: ['🙋', 'Solo AI', 'Does it all alone, in one go'],
}

const EXAMPLES = [
  { id: 'oat-latte', label: 'A café post with strict rules', value: "Write a post announcing the café's new oat latte for $4.50: under 150 characters, exactly one emoji, no hashtags." },
  { id: 'party-invite', label: 'A party invitation under 50 words', value: 'Write a party invitation for Saturday at 3 pm. Under 50 words, ask people to RSVP by Thursday, mention vegetarian and gluten-free food, and end with a question.' },
  { id: 'token-lego', label: 'Explain tokens to a 10-year-old', value: 'Explain what a token is to a 10-year-old in exactly 3 sentences, comparing it to LEGO bricks, without using the word "word".' },
]

/** Things code counts exactly and AI counts badly. */
function measure(text) {
  return {
    words: text.split(/\s+/).filter(Boolean).length,
    characters: [...text].length,
    sentences: text.split(/[.!?]+(?:\s|$)/).filter((s) => /\w/.test(s)).length,
    emoji: (text.match(/\p{Extended_Pictographic}/gu) || []).length,
    hashtags: (text.match(/#\w+/g) || []).length,
    exclamation_marks: (text.match(/!/g) || []).length,
  }
}

const state = { solo: true, rounds: 3, busy: false, ctrl: null, task: '', team: null, soloRun: null }

const { main, badge } = mountLesson({
  slug: 'team-of-agents',
  idea: "Instead of one AI doing everything at once, you can give <b>several AIs different jobs</b>, like a small team. Each one gets its own instructions and only sees what's handed to it. A common team: a <b>Planner</b> turns the job into a checklist, a <b>Writer</b> does it, and a <b>Checker</b> reviews it and sends it back until it's right. Here one small model plays every role, one at a time; only the instructions change.",
})

const ctl = modelControl({ badge, onChange: drawButtons })

// The team diagram -------------------------------------------------------------
const team = h('div', { class: 'ag-team', 'aria-label': 'The team' })
;['planner', 'writer', 'checker'].forEach((k, i) => {
  if (i) team.append(h('i', { 'aria-hidden': 'true', text: '→' }))
  team.append(h('div', { class: 'ag-role', dataset: { role: k } }, h('span', { class: 'ag-emo', 'aria-hidden': 'true', text: ROLES[k][0] }), h('b', { text: ROLES[k][1] }), h('span', { text: ROLES[k][2] })))
})
team.append(h('i', { class: 'ag-back', 'aria-hidden': 'true', text: '↺' }))
const lit = (who) => team.querySelectorAll('.ag-role').forEach((r) => r.classList.toggle('is-now', r.dataset.role === who))
const instructions = details("Each team member's instructions", Object.entries(SYS).map(([k, v]) => `── ${ROLES[k][1]} ──\n${v}`).join('\n\n'))

// 1 · The job ------------------------------------------------------------------
const s1 = stage({
  num: 1,
  title: 'Give the team a job with some rules',
  explain: 'Jobs with clear rules (a word limit, things to include or avoid) show the Checker at work best.',
})
const input = textInput({ rows: 3, placeholder: 'Describe a short writing job, with rules…' })
const ex = exampleState(input)
const startBtn = button('Start the team', { onClick: () => start() })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => state.ctrl?.abort() })
const soloToggle = toggle('Also let one AI try alone, to compare', { checked: true, onChange: (on) => (state.solo = on) })
const rounds = slider({ label: 'Max rewrite rounds', min: 1, max: 4, value: 3, onInput: (v) => (state.rounds = v) })
s1.body.append(
  input,
  examples(EXAMPLES, (v) => ex.pick(EXAMPLES.find((e) => e.value === v))),
  h('div', { class: 'ag-controls' }, startBtn, stopBtn, soloToggle.el, rounds.el),
)

// 2 · Handoffs -----------------------------------------------------------------
const s2 = stage({
  num: 2,
  title: 'The handoffs',
  explain: "Each box is one team member's turn. Notice what each one is <b>given</b>: the Checker never sees the Writer's instructions, just the checklist, the draft and the facts the app counted.",
})
const line = runLine(badge)
const log = h('div', { class: 'ag-log' }, h('p', { class: 'e-empty', text: 'Start the team to see them work.' }))
s2.body.append(line.el, log)

// 3 · Compare ------------------------------------------------------------------
const s3 = stage({ num: 3, title: 'Team vs. one AI alone' })
const cmp = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s3.body.append(cmp)

const recordBar = h('div')
const session = createSession({ slug: 'team-of-agents', render: draw, recordBar })

main.append(
  ctl.el,
  recordBar,
  team,
  instructions,
  s1.el,
  s2.el,
  s3.el,
  h('div', { class: 'e-card ag-small' }, h('b', { text: 'About the small model. ' }),
    "The model here is tiny, so every role makes mistakes: the Planner may write a vague checklist, and the Checker may pass a draft that breaks a rule (or fail one that's fine). Compare its ticks with the counts the code measured. The team process helps, but it can't make a small model smart."),
  remember([
    'A team of agents is usually one model with <b>different instructions</b> for each job.',
    'A separate checker catches mistakes the writer misses, because it looks with fresh eyes.',
    'Let code measure what code can measure (word counts, character counts). AI is bad at counting.',
    'More agents means more model calls: better results cost more time.',
  ]),
)
drawButtons()
s2.setIdle(true)
s3.setIdle(true)

function drawButtons() {
  startBtn.disabled = state.busy
  stopBtn.hidden = !state.busy || !ctl.live
  startBtn.textContent = ctl.live ? 'Start the team' : 'Watch the recorded run'
}

// Drawing ------------------------------------------------------------------------
const score = (c) => `${c.results.filter((r) => r.ok === true).length} of ${c.results.length} checks passed`

function checkList(c) {
  return h('div', { class: 'ag-check' },
    c.results.length
      ? h('ul', { class: 'ag-checks' }, c.results.map((r) => h('li', { class: r.ok === true ? 'is-ok' : 'is-no' },
        h('span', { 'aria-hidden': 'true', text: r.ok === true ? '✓' : '✗' }),
        h('div', {}, mt('b', r.item || '(no item)'), mt('span', r.why || '')))))
      : h('p', { class: 'e-empty', text: "The Checker's reply couldn't be read, so it counts as not passed." }),
    h('div', { class: 'ag-facts' },
      ...Object.entries(c.facts).map(([k, v]) => h('span', {}, `${k.replace(/_/g, ' ')}: `, h('b', { text: String(v) }))),
      h('span', { class: 'ag-dim', text: 'counted by code, not AI' })))
}

function box(who, title, meta, ...inner) {
  return h('div', { class: `ag-hand is-${who}` },
    h('div', { class: 'ag-hand-h' }, h('span', { class: 'ag-emo', 'aria-hidden': 'true', text: ROLES[who][0] }), h('b', { text: title }), meta ? h('span', { class: 'ag-dim', text: meta }) : null),
    ...inner)
}

// Everything the roles write is model output: text only, through the output filter (live and replay).
function mt(tag, text, cls) {
  const el = h(tag, { class: cls })
  modelText(el, text)
  return el
}
/** A draft, with the AI label. */
const quote = (t) => h('div', {}, mt('blockquote', t || '(empty)', 'ag-quote'), aiLabel())
/** Collapsible text that holds model output (raw replies, prompts with earlier drafts in them). */
function mdetails(label, text) {
  const v = codeView('')
  modelText(v.pre, text)
  return details(label, v.el)
}

function draw(ev, { mode, meta }) {
  log.querySelector('.ag-working')?.remove()
  if (ev.type === 'start') {
    state.task = ev.task
    state.team = null
    state.soloRun = null
    log.replaceChildren()
    cmp.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
    s2.setIdle(false)
    s3.setIdle(true)
    s2.meta.textContent = ''
    if (mode === 'replay') line.replay(meta)
    else line.live(ctl.info)
  } else if (ev.type === 'working') {
    lit(ev.who)
    log.append(h('p', { class: 'ag-working', text: `${ROLES[ev.who][0]} ${ROLES[ev.who][1]} is working…` }))
  } else if (ev.type === 'plan') {
    log.append(box('planner', "Planner: here's the checklist", secs(ev.ms),
      h('ol', { class: 'ag-clist' }, ev.checklist.map((c) => mt('li', c))),
      aiLabel(),
      details('What the Planner was given', ev.sent),
      mdetails('Raw reply', ev.raw || '(empty)')))
  } else if (ev.type === 'solo') {
    state.soloRun = ev
    log.append(box('solo', 'For comparison, one AI alone: one try, no checker', score(ev.check),
      quote(ev.draft),
      h('details', { class: 'e-details' }, h('summary', { text: 'How the Checker grades it' }), checkList(ev.check)),
      mdetails('What the solo AI was given', ev.sent)))
    log.lastChild.classList.add('is-aside')
  } else if (ev.type === 'draft') {
    log.append(box('writer', `Writer: draft ${ev.round}${ev.round > 1 ? " (fixing the Checker's feedback)" : ''}`, secs(ev.ms),
      quote(ev.draft),
      mdetails('What the Writer was given', ev.sent),
      mdetails('Raw reply', ev.raw || '(empty)')))
  } else if (ev.type === 'check') {
    state.team = ev
    const b = box('checker', `Checker: ${ev.pass ? '✓ approved' : '✗ sent back for changes'}`, `${score(ev)} · ${secs(ev.ms)}`,
      checkList(ev),
      mdetails('What the Checker was given', ev.sent),
      mdetails('Raw reply', ev.raw || '(empty)'))
    b.classList.add(ev.pass ? 'is-pass' : 'is-fail')
    log.append(b)
    if (!ev.pass && !ev.last) log.append(h('p', { class: 'ag-backarrow', text: '↺ The failed items go back to the Writer as feedback' }))
  } else if (ev.type === 'blocked') {
    lit(null)
    log.append(blockedNotice(ev.category))
    s3.setIdle(false)
    cmp.replaceChildren(blockedNotice(ev.category))
  } else if (ev.type === 'stopped') {
    lit(null)
    log.append(notice('info', 'Stopped.'))
  } else if (ev.type === 'done') {
    lit(null)
    s2.meta.textContent = `${ev.rounds} round${ev.rounds === 1 ? '' : 's'} · ${ev.calls} model calls · ${secs(ev.ms)}`
    s3.setIdle(false)
    const t = state.team
    const s = state.soloRun
    cmp.replaceChildren(
      h('div', { class: 'ag-cmp' },
        s
          ? h('div', {}, h('p', { class: 'ag-k', text: '🙋 One AI alone (1 call)' }), quote(s.draft), h('p', { class: s.check.pass ? 'ag-good' : 'ag-warn', text: score(s.check) }))
          : h('div', {}, h('p', { class: 'e-empty', text: 'Solo comparison was off.' })),
        h('div', {}, h('p', { class: 'ag-k', text: `🗺️✍️🔍 The team (${ev.calls - (s ? 2 : 0)} calls)` }), quote(ev.draft),
          h('p', { class: t?.pass ? 'ag-good' : 'ag-warn', text: `${t ? score(t) : ''}${ev.passed ? '' : ' (ran out of rounds)'}` }))),
      h('p', { class: 'ag-dim ag-gap', text: `The same model wrote both. The difference is the process: a plan, then a check, then a fix.${s && s.check.pass && t?.pass ? ' This time both passed. Check the counts and the original rules yourself: a vague checklist or an easygoing Checker lets broken rules through, and a small model is often both.' : " The ticks are the Checker's opinion: compare them with the counts the code measured."}` }))
  }
}

// Live run ------------------------------------------------------------------------
async function start() {
  const task = clampInput(input.value.replace(/\s+/g, ' ').trim(), 600)
  if (!task && ctl.live) return input.focus()
  if (state.busy) return
  const bad = ctl.live ? promptBlocked(task) : null
  if (bad) return ctl.note(bad)
  state.busy = true
  drawButtons()
  try {
    await runOrReplay({ ctl, session, badge, example: ex.id, runLive: () => runLive(task) })
  } finally {
    state.busy = false
    state.ctrl = null
    lit(null)
    drawButtons()
  }
}

class Stopped extends Error {}
/** A reply tripped the output filter: the run stops and the page shows a notice instead. */
class Blocked extends Error {
  constructor(category) { super('blocked'); this.category = category }
}

async function runLive(task) {
  const ctrl = (state.ctrl = new AbortController())
  const model = llm.current()
  const emit = session.startLive({ example: ex.id || 'custom', model: model.key, input: { task, solo: state.solo, rounds: state.rounds } })
  const t0 = performance.now()
  let calls = 0

  const ask = async (role, schema, user, maxTokens) => {
    const r = await llm.json([{ role: 'system', content: SYS[role] }, { role: 'user', content: user }], schema, { max_tokens: maxTokens, signal: ctrl.signal })
    if (r.aborted) throw new Stopped()
    calls++
    const ok = checkText(r.content)
    if (!ok.ok) throw new Blocked(ok.category)
    return r
  }
  const check = async (checklist, draft) => {
    const facts = measure(draft)
    const user = `CHECKLIST:\n${checklist.map((c) => `- ${c}`).join('\n')}\n\nDRAFT:\n${draft}\n\n` +
      `FACTS MEASURED BY CODE: ${Object.entries(facts).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(', ')}`
    const r = await ask('checker', SCHEMA.checker(checklist), user, 700)
    const results = (r.data?.results || []).filter((x) => x && typeof x === 'object').map((x) => ({ item: String(x.item || ''), ok: x.ok === true, why: String(x.why || '') }))
    return { results, pass: results.length > 0 && results.every((x) => x.ok), facts, raw: r.content, ms: Math.round(r.ms || 0), sent: user }
  }

  emit('start', { task })
  try {
    // 1) Planner
    emit('working', { who: 'planner' })
    const plannerUser = `Request: ${task}`
    let r = await ask('planner', SCHEMA.planner, plannerUser, 300)
    const checklist = (r.data?.checklist || []).map((c) => String(c).slice(0, 200)).filter((c) => c.trim()).slice(0, 6)
    if (!checklist.length) checklist.push(task)
    emit('plan', { checklist, raw: r.content, ms: Math.round(r.ms || 0), sent: plannerUser })

    // 2) For comparison: one AI on its own, graded by the same checker
    if (state.solo) {
      emit('working', { who: 'solo' })
      r = await ask('solo', SCHEMA.draft, task, 400)
      const draft = String(r.data?.draft || r.content).trim()
      emit('working', { who: 'checker' })
      const c = await check(checklist, draft)
      emit('solo', { draft, check: c, ms: Math.round(r.ms || 0), sent: task })
    }

    // 3) Writer <-> Checker until the checker passes it
    let feedback = null
    let draft = ''
    let c = null
    let rnd = 0
    for (rnd = 1; rnd <= state.rounds; rnd++) {
      emit('working', { who: 'writer', round: rnd })
      let user = `Request: ${task}\n\nCHECKLIST:\n${checklist.map((x) => `- ${x}`).join('\n')}`
      if (feedback) user += `\n\nYOUR LAST DRAFT:\n${draft}\n\nCHECKER'S FEEDBACK (fix these):\n${feedback}`
      r = await ask('writer', SCHEMA.draft, user, 400)
      draft = String(r.data?.draft || r.content).trim()
      emit('draft', { round: rnd, draft, sent: user, raw: r.content, ms: Math.round(r.ms || 0) })
      emit('working', { who: 'checker', round: rnd })
      c = await check(checklist, draft)
      emit('check', { round: rnd, last: rnd === state.rounds, ...c })
      if (c.pass) break
      feedback = c.results.filter((x) => !x.ok).map((x) => `- ${x.item}: ${x.why}`).join('\n') || '- The checker could not grade the draft. Follow the checklist exactly.'
    }
    emit('done', { draft, passed: !!c?.pass, rounds: Math.min(rnd, state.rounds), calls, ms: Math.round(performance.now() - t0) })
  } catch (err) {
    if (err instanceof Stopped) return emit('stopped', {})
    if (err instanceof Blocked) return emit('blocked', { category: err.category })
    throw err
  }
}
