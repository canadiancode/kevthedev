/* Lesson: Tool calling. The model is told which tools exist; when one would help it writes a tool call
   (JSON inside <tool_call> tags, the format Qwen models were trained on) instead of an answer. The page
   spots it, runs the fake tool in JavaScript, sends the result back, and the model answers.
   Ported from Abliterated/webui (education_more.py tools_ask/fake_weather/run_tc_tool/safe_calc,
   static/education-more.js). The local version used LM Studio's built-in "tools" field; WebLLM doesn't
   offer that for these models, so the page writes the tool list into the system prompt in Qwen's own
   format, which is what the built-in feature does under the hood. */

import { mountLesson } from '../shell.js'
import { h, stage, remember, notice, chatBubble, modelText, blockedNotice } from '../ui.js'
import { createRunner, flow, raw, modelRaw, liveGuard, rawDetails, pretty, secs, safeCalc } from './outside-info.js'
import { checkText } from '../ai/output-filter.js'
import { validationMessage } from '../ai/validate-args.js'
import * as llm from '../ai/llm.js'

// ---------------------------------------------------------------- The tools (same as the local lesson)

const TOOLS = {
  get_weather: {
    description: 'Get the current weather for a city.',
    parameters: { type: 'object', properties: { city: { type: 'string', description: 'City name' } }, required: ['city'] },
  },
  calculate: {
    description: 'Work out an arithmetic expression exactly, like (12.5 * 3) + 4.',
    parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] },
  },
  add_to_shopping_list: {
    description: "Add an item to the user's shopping list.",
    parameters: { type: 'object', properties: { item: { type: 'string' }, quantity: { type: 'integer' } }, required: ['item'] },
  },
}
const SYSTEM = 'You are a helpful assistant. Use the tools when they help. Keep answers short and friendly.'
// Small models like to announce a tool ("Let me check the weather…") and then stop without calling it.
const CALL_NOW = 'When a tool is needed, call it in this same reply. Never say you will look something up: just make the call. If you need several results (for example two cities), make several calls at once.'
const NUDGE = 'You said you would use a tool, but you did not call it. Call it now, using <tool_call></tool_call> tags.'
/** A reply that promises a tool call instead of making one ("Let me get the weather…", "I'll check:"). */
const ANNOUNCES = /\b(let me|let's|i'll|i will|i'm going to|i am going to|i need to|one moment)\b[^.!?\n]{0,80}\b(check|look|get|fetch|find|search|call|use|add|calculate|see)\b/i
const CONDITIONS = ['sunny', 'partly cloudy', 'cloudy', 'light rain', 'heavy rain', 'windy', 'foggy', 'snowing']
const MAX_ROUNDS = 6

const EXAMPLES = [
  { key: 'weather-tokyo', label: "What's the weather in Tokyo?" },
  { key: 'rome-or-oslo', label: 'Is it warmer in Rome or Oslo right now?' },
  { key: 'shopping', label: 'Add 3 croissants and a bottle of milk to my shopping list' },
  { key: 'percent', label: 'What is 17.5% of 2,340?' },
  { key: 'joke', label: 'Tell me a joke about cats' },
]

const toolSpec = (name) => ({ type: 'function', function: { name, ...TOOLS[name] } })

/** The system prompt with the tool list, in the exact format of Qwen's chat template. */
function systemPrompt(enabled) {
  if (!enabled.length) return SYSTEM
  return `${SYSTEM} ${CALL_NOW}

# Tools

You may call one or more functions to assist with the user query.

You are provided with function signatures within <tools></tools> XML tags:
<tools>
${enabled.map((n) => JSON.stringify(toolSpec(n))).join('\n')}
</tools>

For each function call, return a json object with function name and arguments within <tool_call></tool_call> XML tags:
<tool_call>
{"name": <function-name>, "arguments": <args-json-object>}
</tool_call>`
}

// ---------------------------------------------------------------- Fake tools (run by the page)

const titleCase = (s) => s.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, a, b) => a + b.toUpperCase())

/** Made-up weather: the same city always gets the same weather (port of fake_weather()). */
async function fakeWeather(city) {
  const c = String(city ?? '').trim().slice(0, 80)
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.toLowerCase()))
  const hsh = BigInt('0x' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''))
  const cond = CONDITIONS[Number(hsh % BigInt(CONDITIONS.length))]
  const temp = Number((hsh / 7n) % 22n) - (cond === 'snowing' ? 6 : -2)
  return JSON.stringify({ city: titleCase(c), temperature_c: temp, conditions: cond, note: 'made-up weather for this lesson' })
}

async function runTool(name, args, shopping) {
  if (name === 'get_weather') return fakeWeather(args.city)
  if (name === 'calculate') return JSON.stringify({ expression: args.expression, result: safeCalc(args.expression) })
  if (name === 'add_to_shopping_list') {
    const item = String(args.item ?? '').trim().slice(0, 60)
    const q = parseInt(args.quantity, 10)
    const quantity = Number.isFinite(q) ? Math.max(1, Math.min(99, q)) : 1
    if (!item) throw new Error('item is empty')
    shopping.push({ item, quantity })
    return JSON.stringify({ ok: true, list_now: shopping })
  }
  throw new Error(`no tool called ${name}`)
}

/** Find the tool calls in the model's text. Returns { calls, text } (text = anything outside the calls). */
function parseToolCalls(out) {
  const calls = []
  const re = /<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>|$)/g
  let m
  while ((m = re.exec(out))) {
    if (!m[1].trim()) continue
    try {
      const d = JSON.parse(m[1])
      // Keep the arguments as written (even if they're not an object): the page checks them against the schema.
      calls.push({ name: String(d.name ?? ''), arguments: d.arguments === undefined ? {} : d.arguments, raw: m[1] })
    } catch {
      calls.push({ name: '', arguments: {}, raw: m[1], bad: true })
    }
  }
  return { calls, text: out.replace(/<tool_call>[\s\S]*?(<\/tool_call>|$)/g, '').trim() }
}

// ---------------------------------------------------------------- Page

const enabled = new Set(Object.keys(TOOLS))

const { main, badge } = mountLesson({
  slug: 'tool-calling',
  idea: 'A model can only write text. With <b>tool calling</b>, your app tells the model which tools exist. When one would help, the model writes a small request like <code>get_weather(city: "Paris")</code> instead of an answer. <b>Your app</b> runs the real code and hands the result back. The model never runs anything itself.',
})

const pipe = h('div', { class: 'oi-pipe', 'aria-hidden': 'true' },
  h('span', { text: 'You ask' }), h('i', { text: '→' }),
  h('span', { text: 'Model: "please call get_weather"' }), h('i', { text: '→' }),
  h('span', { text: 'App runs it' }), h('i', { text: '→' }),
  h('span', { text: 'Result back to model' }), h('i', { text: '→' }),
  h('span', { text: 'Model answers' }))

// 1 · The tools
const s1 = stage({
  num: 1,
  title: 'The tools your app offers',
  explain: "Each tool is a name, a sentence saying what it does, and the details it needs. That's all the model learns about it. Untick one to take it away and see what the model does instead. The tools are fake and run in this page: the weather is made up, and the shopping list only lives until you leave.",
})
const promptView = h('div')
function drawPrompt() {
  const names = [...enabled]
  promptView.replaceChildren(
    rawDetails('Exactly how the tools are described to the model (JSON)', pretty(names.map(toolSpec))),
    rawDetails('The system prompt the model really gets, with the tools written in', systemPrompt(names)),
  )
}
s1.body.append(
  h('div', { class: 'oi-tools' }, Object.entries(TOOLS).map(([name, t]) => {
    const cb = h('input', { type: 'checkbox', checked: true, value: name })
    cb.addEventListener('change', () => { cb.checked ? enabled.add(name) : enabled.delete(name); drawPrompt() })
    return h('label', { class: 'oi-tool' }, cb, h('span', {},
      h('b', { text: `${name}(${Object.keys(t.parameters.properties).join(', ')})` }),
      h('small', { text: t.description })))
  })),
  promptView,
  h('p', { class: 'oi-small', html: 'Big AI services take the tool list as a separate field in the request. Under the hood it ends up as text like this, in the format the model was trained on. These small Qwen models use <code>&lt;tool_call&gt;</code> tags.' }),
)
drawPrompt()

// 2 · Ask
const s2 = stage({ num: 2, title: 'Ask something' })

// 3 · The back-and-forth
const s3 = stage({
  num: 3,
  title: 'The back-and-forth',
  explain: 'Every message between your app and the model. A model "turn" either asks for tools or gives the final answer.',
})
const log = h('div', { class: 'oi-log' }, h('p', { class: 'e-empty', text: 'Ask something to start.' }))
s3.body.append(log)

// 4 · What the user sees
const s4 = stage({ num: 4, title: 'What the user sees' })
const userView = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s4.body.append(userView)

// ---------------------------------------------------------------- Render (live and recorded runs)

let cur = null // { question, replies: Map(round -> {card, text}), shopping }

function reset(question) {
  cur = { question, replies: new Map() }
  s3.setIdle(false)
  s4.setIdle(true)
  s3.meta.textContent = ''
  log.replaceChildren()
  userView.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
}

function render(ev) {
  if (!cur) reset(ev.question || '')
  if (ev.type === 'start') {
    cur.question = ev.question
  } else if (ev.type === 'request') {
    const f = flow('app', 'App → Model',
      h('p', { text: ev.round === 1 ? `Sends your question, plus the list of ${ev.tools.length ? ev.tools.length + ' tools' : 'tools (none: all unticked)'}.` : ev.nudge ? 'The model only said it would use a tool, so the app reminds it to make the call (once).' : 'Sends the tool results back.' }),
      rawDetails(ev.round === 1 ? 'The exact messages sent (JSON)' : 'The messages added to the conversation (JSON)', pretty(ev.messages)))
    log.append(f.el)
    const out = raw('')
    const m = flow('model', 'Model', h('p', { class: 'oi-meta', text: 'writing…' }), out)
    m.el.classList.add('is-wait')
    log.append(m.el)
    cur.replies.set(ev.round, { card: m, out, text: '' })
  } else if (ev.type === 'token') {
    const r = cur.replies.get(ev.round)
    if (r && !r.blocked) { r.text += ev.text; if (!modelText(r.out, r.text, { partial: true }).ok) r.blocked = true }
  } else if (ev.type === 'blocked') {
    const r = cur.replies.get(ev.round)
    r?.card.el.classList.remove('is-wait')
    r?.card.body.replaceChildren(blockedNotice(ev.category))
    userView.replaceChildren(blockedNotice(ev.category))
    s4.setIdle(false)
  } else if (ev.type === 'reply') {
    const r = cur.replies.get(ev.round)
    if (!r) return
    r.card.el.classList.remove('is-wait')
    const check = checkText(ev.raw)
    if (!check.ok) { r.card.body.replaceChildren(blockedNotice(check.category)); return }
    const head = ev.calls.length
      ? h('p', { text: `Doesn't answer yet. Instead it asks your app to run ${ev.calls.length === 1 ? 'a tool' : `${ev.calls.length} tools`}:` })
      : h('p', { text: 'Gives the final answer.' })
    const callLines = ev.calls.map((c) => h('div', {}, h('span', { class: 'oi-query', text: c.bad ? `(couldn't read this call) ${c.raw}` : `${c.name}(${JSON.stringify(c.arguments)})` })))
    modelText(r.out, ev.raw)
    r.card.body.replaceChildren(head, ...callLines,
      h('p', { class: 'oi-meta', text: `Exactly what it wrote · ${secs(ev.ms)} · read ${ev.usage?.prompt_tokens ?? '?'} new tokens · wrote ${ev.usage?.completion_tokens ?? '?'}` }),
      r.out)
  } else if (ev.type === 'nudge') {
    const r = cur.replies.get(ev.round)
    r?.card.body.firstChild?.replaceWith(h('p', { text: 'Says it will use a tool, but writes no tool call. Nothing would run.' }))
  } else if (ev.type === 'run') {
    log.append(flow('code', 'App runs code',
      h('p', {}, h('b', { text: ev.name || '(no name)' }), ' → ', ev.error ? h('span', { class: 'oi-err', text: 'error' }) : 'result'),
      modelRaw(ev.result, { err: ev.error })).el)
  } else if (ev.type === 'done') {
    s3.meta.textContent = `${ev.rounds} model turn${ev.rounds === 1 ? '' : 's'} · ${secs(ev.ms)}`
    s4.setIdle(false)
    const chat = h('div', { class: 'e-chat' }, chatBubble('user', cur.question).el, chatBubble('assistant', ev.answer || '(no answer)').el)
    userView.replaceChildren(chat)
    if (ev.shopping?.length && checkText(ev.shopping.map((s) => s.item).join('\n')).ok) {
      userView.append(h('p', { class: 'oi-sub', text: 'Your shopping list (changed by a tool)' }),
        h('ul', { class: 'oi-shop' }, ev.shopping.map((s) => h('li', { text: `${s.quantity} × ${s.item}` }))))
    }
  } else if (ev.type === 'error') {
    log.append(notice('error', 'Something went wrong.'))
    log.lastChild.textContent = ev.error
  }
}

// ---------------------------------------------------------------- Live run

async function runLive(question, emit) {
  const t0 = performance.now()
  const names = [...enabled]
  emit('start', { question, tools: names })
  const messages = [{ role: 'system', content: systemPrompt(names) }, { role: 'user', content: question }]
  const shopping = []
  let nudged = false
  let nudgeNext = false
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    emit('request', { round, tools: names, nudge: nudgeNext, messages: round === 1 ? messages : messages.slice(-2) })
    nudgeNext = false
    const guard = liveGuard() // output filter: stops the model if its text so far trips it
    const r = await llm.chat(messages, {
      max_tokens: 300,
      temperature: 0.3,
      signal: guard.signal,
      onToken: (d) => { if (guard.push(d)) emit('token', { round, text: d }) },
    })
    const out = (r.answer || r.content || '').trim()
    const bad = guard.blocked || (checkText(out).ok ? null : checkText(out).category)
    if (bad) {
      emit('blocked', { round, category: bad })
      return
    }
    const { calls, text } = names.length ? parseToolCalls(out) : { calls: [], text: out }
    emit('reply', { round, raw: out, calls, ms: Math.round(r.ms ?? 0), usage: r.usage || {} })
    if (!calls.length && names.length && !nudged && ANNOUNCES.test(text || out)) {
      // It promised a tool call but didn't make one. Remind it once, the way agent apps do.
      nudged = nudgeNext = true
      emit('nudge', { round })
      messages.push({ role: 'assistant', content: out }, { role: 'user', content: NUDGE })
      continue
    }
    if (!calls.length) {
      emit('done', { answer: text || out, rounds: round, shopping: [...shopping], ms: Math.round(performance.now() - t0) })
      return
    }
    messages.push({ role: 'assistant', content: out })
    const results = []
    for (const c of calls) {
      let result
      let error = false
      try {
        if (c.bad) throw new Error("couldn't read the tool call: it isn't valid JSON")
        if (!names.includes(c.name)) throw new Error(`no tool called ${c.name}`)
        // Check the model's arguments against the tool's schema before running anything.
        const invalid = validationMessage(c.arguments, TOOLS[c.name].parameters, c.name)
        if (invalid) throw new Error(invalid)
        result = await runTool(c.name, c.arguments, shopping)
      } catch (e) {
        result = JSON.stringify({ error: String(e.message || e) })
        error = true
      }
      emit('run', { round, name: c.name, args: c.arguments, result, error, shopping: [...shopping] })
      results.push(`<tool_response>\n${result}\n</tool_response>`)
    }
    // Qwen's chat template puts tool results in a user turn, wrapped in <tool_response> tags.
    messages.push({ role: 'user', content: results.join('\n') })
  }
  emit('done', { answer: `(stopped after ${MAX_ROUNDS} rounds)`, rounds: MAX_ROUNDS, shopping: [...shopping], ms: Math.round(performance.now() - t0) })
}

const runner = createRunner({ slug: 'tool-calling', badge, render, reset, runLive, examples: EXAMPLES, placeholder: 'Ask something…' })
s2.body.append(runner.askEl)
s3.setIdle(true)
s4.setIdle(true)

main.append(
  pipe,
  runner.card.el,
  runner.recordBar,
  s1.el,
  s2.el,
  s3.el,
  s4.el,
  h('div', { class: 'e-cols' },
    h('div', { class: 'e-card', html: '<b>Small models slip.</b> The model here is tiny, so it sometimes calls the wrong tool, gets a detail wrong, or answers without a tool when it should use one. Big models do this far less, but your app should still check every call before running it.' }),
    h('div', { class: 'e-card', html: '<b>Nothing real happens.</b> The weather, the calculator and the shopping list are a few lines of JavaScript in this page. A real app would call a weather service or write to your list, which is why it should ask you first for anything that changes things.' })),
  remember([
    'The model only <b>asks</b> for a tool; your app decides whether to run it.',
    "Tools give the model facts it can't know (today's weather) and skills it's bad at (exact maths).",
    'Some tools <b>change things</b> (like adding to a list). Those are the ones to be careful with.',
    'This is the foundation of MCP and of agents.',
  ]),
)
