/* Lesson: MCP (Model Context Protocol). Three pretend MCP servers run inside the page (mcp-server.js) and
   this page is the host: it speaks real JSON-RPC 2.0 MCP messages to them (initialize,
   notifications/initialized, tools/list, tools/call) over an in-memory "wire", shows the model the tools,
   and runs the tool the model picks. Every message is shown.
   Ported from Abliterated/webui (education.py MCP section: MCPClient, mcp_ask, MCP_AGENT_SYS;
   static/education.js "MCP: Connect & Call") and Abliterated/education/mcp/*.py. The local version starts
   the servers as real programs over stdio; a web page can't, so here they're JavaScript objects. */

import { mountLesson } from '../shell.js'
import { h, stage, remember, notice, chatBubble, button, slider, modelText, blockedNotice } from '../ui.js'
import { createRunner, flow, raw, modelRaw, liveGuard, rawDetails, pretty, secs, safeCalc } from './outside-info.js'
import { checkText } from '../ai/output-filter.js'
import { PROTOCOL_VERSION, docsServer, storeServer, utilsServer } from './mcp-server.js'
import serverSource from './mcp-server.js?raw'
import * as llm from '../ai/llm.js'

const SERVERS = {
  docs: { name: 'laptop-docs', blurb: 'The laptop\'s spec sheet (the same document as the Reading documents lessons).' },
  store: { name: 'norrland-store', blurb: 'A made-up shop: live prices and stock. Not in the spec sheet.' },
  utils: { name: 'utilities', blurb: "A calculator and a clock: things models can't do reliably alone." },
}
const CLIENT_INFO = { name: 'KevTheDev Education', version: '1.0' }
const MAX_RESULT_CHARS = 1500 // keep tool results small for the small model's memory

const AGENT_SYS = (tools) => `You are an assistant connected to tools through MCP servers. The tools available right now are listed below, each as server.tool with its arguments (a JSON Schema) and what it does.

${tools}

Work step by step. Reply each turn with ONE JSON object and nothing else:
  {"thought": "<one short sentence: what you need next and why>", "action": "call", "tool": "<server.tool>", "arguments": {...}}
  {"thought": "<one short sentence>", "action": "answer", "answer": "<answer for the user>"}
Call one tool at a time; its result comes back to you, then decide again. Use a tool whenever it can give you a fact or an exact number, instead of guessing. If no tool can help, say so in the answer. Keep the answer short and in plain language.`

const EXAMPLES = [
  { key: 'two-performance', label: 'How much are two Performance laptops with the 4 TB upgrade, including 8% sales tax?' },
  { key: 'creator-stock', label: 'Is the Creator in stock in Glacier Silver, and how much memory does it have?' },
  { key: 'left-ports', label: 'Which ports does the laptop have on the left side?' },
  { key: 'tokyo-time', label: 'What time is it in Tokyo right now?' },
  { key: 'standard-64gb', label: 'Can I get the Standard model with 64 GB of memory?' },
]

// ---------------------------------------------------------------- The host side: one client per server

let specText = null
async function makeServer(key) {
  if (key === 'docs') {
    if (specText == null) {
      const r = await fetch('/edu/laptop-specs.md')
      if (!r.ok) throw new Error("Couldn't load the spec sheet.")
      specText = await r.text()
    }
    return docsServer(specText)
  }
  return key === 'store' ? storeServer() : utilsServer(safeCalc)
}

class MCPClient {
  constructor(key, server, log) {
    Object.assign(this, { key, server, log, nextId: 1, name: server.name, tools: [] })
  }

  /** Put one message on the wire as a line of JSON text, and read the reply line (if any). */
  async wire(msg) {
    this.log({ type: 'rpc', server: this.name, dir: 'out', msg })
    return this.server.receive(JSON.stringify(msg))
  }

  async request(method, params) {
    const msg = { jsonrpc: '2.0', id: this.nextId++, method, ...(params !== undefined && { params }) }
    const t = performance.now()
    const reply = JSON.parse(await this.wire(msg))
    this.log({ type: 'rpc', server: this.name, dir: 'in', msg: reply, ms: Math.round((performance.now() - t) * 10) / 10 })
    if (reply.error) throw new Error(`${this.name}: ${reply.error.message}`)
    return reply.result
  }

  async notify(method) {
    await this.wire({ jsonrpc: '2.0', method })
  }

  async connect() {
    this.info = await this.request('initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO })
    this.name = this.info.serverInfo?.name || this.key
    await this.notify('notifications/initialized')
    this.tools = (await this.request('tools/list')).tools
    return this
  }
}

async function connectAll(keys, log) {
  const clients = []
  for (const k of keys) {
    const c = new MCPClient(k, await makeServer(k), log)
    await c.connect()
    clients.push(c)
    log({ type: 'connected', key: k, server: c.name, info: c.info, tools: c.tools })
  }
  return clients
}

const toolLines = (clients) => clients.flatMap((c) => c.tools.map((t) =>
  `- ${c.name}.${t.name}  arguments: ${JSON.stringify(t.inputSchema.properties || {})}\n  ${t.description}`)).join('\n') || '(no tools: no servers are connected)'

// ---------------------------------------------------------------- Views

function rpcRow(ev) {
  const m = ev.msg
  const out = ev.dir === 'out'
  const what = m.method
    ? [h('code', { text: m.method }), h('span', { class: 'oi-meta', text: m.id != null ? `#${m.id}` : '(notification)' })]
    : [h('code', { class: m.error ? 'oi-err' : '', text: m.error ? 'error' : 'result' }), h('span', { class: 'oi-meta', text: `#${m.id}` })]
  return h('details', { class: `oi-wire ${out ? 'is-out' : 'is-in'}` },
    h('summary', {},
      h('span', { class: 'oi-dir', text: out ? `host → ${ev.server}` : `${ev.server} → host` }),
      ...what,
      ev.ms != null ? h('span', { class: 'oi-wire-ms', text: `${ev.ms} ms` }) : null),
    modelRaw(JSON.stringify(m, null, 2))) // tool calls and results carry model-written text: filtered
}

function toolsTable(servers) {
  return servers.map((s) => h('div', {},
    h('p', { class: 'oi-sub' }, s.server, h('span', { class: 'oi-meta', text: ` · ${s.info?.instructions || ''}` })),
    h('div', { class: 'oi-tool-list' }, s.tools.map((t) => h('div', { class: 'oi-tool-row' },
      h('b', { text: t.name }), h('span', { text: t.description }),
      h('code', { text: Object.keys(t.inputSchema.properties || {}).join(', ') || 'no arguments' }))))))
}

// ---------------------------------------------------------------- Page

const st = { servers: new Set(Object.keys(SERVERS)), maxCalls: 5 }

const { main, badge } = mountLesson({
  slug: 'mcp',
  idea: 'MCP, the <b>Model Context Protocol</b>, is a standard plug for AI tools. Instead of wiring every service into every AI app by hand, whoever owns the data writes one small <b>MCP server</b>, and any app that speaks MCP (the <b>host</b>: Claude, an editor, a chat app) can plug it in. The host asks each server what tools it has, shows them to the model, and runs a tool when the model asks. Here, three pretend servers run inside this page and the page is the host, so you can watch every message.',
})

const pipe = h('div', { class: 'oi-pipe', 'aria-hidden': 'true' },
  h('span', { text: 'Connect servers' }), h('i', { text: '→' }),
  h('span', { text: 'Handshake' }), h('i', { text: '→' }),
  h('span', { text: 'List tools' }), h('i', { text: '→' }),
  h('span', { text: 'Model picks a tool' }), h('i', { text: '→' }),
  h('span', { text: 'tools/call' }), h('i', { text: '→' }),
  h('span', { text: 'Result to model' }), h('i', { text: '↺' }),
  h('span', { text: '…or answer' }))

// 1 · Plug in servers
const s1 = stage({
  num: 1,
  title: 'Plug in servers',
  explain: 'A real MCP server is a separate program. The host starts it and they talk <b>JSON-RPC</b>, one message per line, over the program\'s input and output (the <b>stdio</b> transport; remote servers use HTTP instead). <b>These three are pretend:</b> a web page can\'t start programs, so they\'re JavaScript running in this page. The messages are the real MCP ones, as text. Untick a server to unplug it, and see how the model copes without its tools.',
})
const connOut = h('div')
const connectBtn = button('Connect (handshake only)', { variant: 'ghost', onClick: () => connectOnly() })
s1.body.append(
  h('div', { class: 'oi-tools' }, Object.entries(SERVERS).map(([key, s]) => {
    const cb = h('input', { type: 'checkbox', checked: true, value: key })
    cb.addEventListener('change', () => { cb.checked ? st.servers.add(key) : st.servers.delete(key) })
    return h('label', { class: 'oi-tool' }, cb, h('span', {}, h('b', { text: s.name }), h('small', { text: s.blurb })))
  })),
  rawDetails('The code of the pretend servers (the real code this page runs)', serverSource),
  h('div', { class: 'e-row' }, connectBtn),
  h('p', { class: 'oi-small', text: 'No model needed for this button: it only connects, shakes hands and asks each server for its tools.' }),
  connOut,
)

async function connectOnly() {
  connectBtn.disabled = true
  connOut.replaceChildren(h('p', { class: 'e-empty', text: 'Connecting…' }))
  const log = []
  try {
    await connectAll([...st.servers], (e) => log.push(e))
    const rpc = log.filter((e) => e.type === 'rpc')
    const conn = log.filter((e) => e.type === 'connected')
    s1.meta.textContent = `${conn.length} server${conn.length === 1 ? '' : 's'} · ${conn.reduce((n, c) => n + c.tools.length, 0)} tools · ${rpc.length} messages`
    connOut.replaceChildren(...(conn.length
      ? [h('p', { class: 'oi-sub', text: 'The handshake (click a row to see the message)' }), ...rpc.map(rpcRow), h('p', { class: 'oi-sub', text: 'Tools discovered' }), ...toolsTable(conn)]
      : [h('p', { class: 'e-empty', text: 'No servers plugged in.' })]))
  } catch (err) {
    connOut.replaceChildren(notice('error', ''))
    connOut.firstChild.textContent = String(err.message || err)
  } finally {
    connectBtn.disabled = false
  }
}

// 2 · Ask
const s2 = stage({
  num: 2,
  title: 'Ask a question',
  explain: "The spec sheet has no prices or stock, and models are bad at exact sums and don't know the time. Pick questions that need those.",
})
const maxSlider = slider({ label: 'Max tool calls', min: 1, max: 8, value: st.maxCalls, onInput: (v) => { st.maxCalls = v } })

// 3 · What the model is told
const s3 = stage({
  num: 3,
  title: 'What the model is told',
  explain: "The model never talks to a server. The host turns each server's <code>tools/list</code> reply into text in the system prompt. That's all the model knows about the tools: their names, argument schemas and descriptions. (Big apps usually hand the list over through the model's built-in tool-calling feature instead; the idea is the same.)",
})
const catView = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s3.body.append(catView)

// 4 · The model at work
const s4 = stage({
  num: 4,
  title: 'The model at work',
  explain: 'Each step the model replies with a small JSON decision: <b>call</b> a tool (with arguments) or <b>answer</b>. When it calls one, the host sends a <code>tools/call</code> request to the right server and hands the result back to the model.',
})
const stepLog = h('div', { class: 'oi-log' }, h('p', { class: 'e-empty', text: 'Ask a question to start.' }))
s4.body.append(stepLog)

// 5 · On the wire
const s5 = stage({
  num: 5,
  title: 'On the wire: every JSON-RPC message',
  explain: 'The whole conversation between the host and the servers, in order. Requests have an <code>id</code> and get a reply with the same id; <code>notifications/initialized</code> has none, so it gets no reply. Click a row to see the full message.',
})
const wire = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s5.body.append(wire)

// 6 · What the user sees
const s6 = stage({ num: 6, title: 'What the user sees', explain: 'Just the answer. In apps like Claude you\'d also see a small "used a tool" note you can expand.' })
const userView = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s6.body.append(userView)

// 7 · WebMCP
const s7 = stage({ num: 7, title: "The browser's version: WebMCP" })
s7.body.append(
  h('p', { html: '<b>WebMCP</b> is a proposed web standard for the same idea inside the browser. A web page lists tools (a name, a description and a JSON Schema for the arguments, just like MCP) and an AI agent in the browser can call them, instead of clicking around the page like a person.' }),
  h('p', { html: 'This site does it: the <a href="/">home page</a> offers tools like <code>get_services</code>, <code>get_work</code> and <code>contact_kevin</code> to any browser agent that supports WebMCP. The page is the server, the browser is the wire, and no extra program is needed.' }),
  h('p', { class: 'oi-small', html: 'Read more: <a href="https://modelcontextprotocol.io" target="_blank" rel="noopener noreferrer">modelcontextprotocol.io</a> (MCP) · <a href="https://webmachinelearning.github.io/webmcp/" target="_blank" rel="noopener noreferrer">the WebMCP draft</a>.' }),
)

// ---------------------------------------------------------------- Render (live and recorded runs)

let cur = null

function reset(question) {
  cur = { question, servers: [], step: null, steps: new Map(), used: [], nrpc: 0 }
  ;[s3, s4, s5].forEach((s) => s.setIdle(false))
  s6.setIdle(true)
  catView.replaceChildren(h('p', { class: 'e-empty', text: 'Connecting…' }))
  stepLog.replaceChildren()
  wire.replaceChildren()
  userView.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
  s3.meta.textContent = s4.meta.textContent = s5.meta.textContent = ''
}

function render(ev) {
  if (!cur) reset(ev.question || '')
  if (ev.type === 'rpc') {
    cur.nrpc++
    wire.append(rpcRow(ev))
    s5.meta.textContent = `${cur.nrpc} messages`
    const s = cur.step && cur.steps.get(cur.step)
    if (s && (ev.msg.method === 'tools/call' || ev.dir === 'in')) {
      const row = rpcRow(ev)
      row.open = true
      s.f.body.append(h('p', { class: 'oi-sub', text: ev.dir === 'out' ? 'Host sends (JSON-RPC)' : 'Server replies (JSON-RPC)' }), row)
    }
  } else if (ev.type === 'connected') {
    cur.servers.push(ev)
  } else if (ev.type === 'catalog') {
    s3.meta.textContent = `${cur.servers.length} servers · ${ev.tools.length} tools`
    catView.replaceChildren(
      ...(cur.servers.length ? toolsTable(cur.servers) : [notice('warn', 'No servers plugged in, so the model has no tools at all.')]),
      rawDetails('The exact system prompt the model gets', ev.system))
  } else if (ev.type === 'think') {
    cur.step = ev.step
    const tag = h('span', { class: 'oi-tag is-now', text: 'thinking…' })
    const out = raw('')
    const f = flow('model', `Step ${ev.step}`, h('p', { class: 'oi-meta' }, tag), out)
    f.el.classList.add('is-wait')
    stepLog.append(f.el)
    cur.steps.set(ev.step, { f, tag, out, text: '' })
  } else if (ev.type === 'token') {
    const s = cur.steps.get(ev.step)
    if (s && !s.blocked) { s.text += ev.text; if (!modelText(s.out, s.text, { partial: true }).ok) s.blocked = true }
  } else if (ev.type === 'blocked') {
    const s = cur.steps.get(ev.step)
    s?.f.el.classList.remove('is-wait')
    s?.f.body.replaceChildren(blockedNotice(ev.category))
    userView.replaceChildren(blockedNotice(ev.category))
    s6.setIdle(false)
  } else if (ev.type === 'step') {
    const s = cur.steps.get(ev.step)
    if (!s) return
    const d = ev.decision
    const check = checkText(ev.raw)
    if (!check.ok) { s.f.el.classList.remove('is-wait'); s.f.body.replaceChildren(blockedNotice(check.category)); return }
    const call = d.action === 'call'
    s.f.el.classList.remove('is-wait')
    s.tag.className = `oi-tag ${call ? 'is-now' : 'is-ok'}`
    s.tag.textContent = call ? 'call a tool' : 'answer'
    s.f.body.replaceChildren(
      h('p', { class: 'oi-meta' }, s.tag, ` ${secs(ev.ms)} · read ${ev.prompt_tokens ?? '?'} new tokens`),
      h('p', { class: 'oi-sub', text: 'Thought' }),
      h('p', { text: String(d.thought || '') }),
      ...(call ? [h('p', { class: 'oi-sub', text: 'Tool it picked' }), h('div', {}, h('span', { class: 'oi-query', text: `${d.tool || ''}(${JSON.stringify(d.arguments || {})})` }))] : []),
      rawDetails('Raw reply (JSON)', ev.raw))
  } else if (ev.type === 'call') {
    cur.used.push(ev.tool)
    const s = cur.steps.get(ev.step)
    s?.f.body.append(h('p', { class: 'oi-sub', text: ev.missing ? 'No such tool: the host tells the model' : 'Result handed back to the model' }), modelRaw(ev.text, { err: ev.is_error || ev.missing }))
  } else if (ev.type === 'done') {
    cur.step = null
    s4.meta.textContent = `${ev.calls} tool call${ev.calls === 1 ? '' : 's'} · ${ev.steps} model call${ev.steps === 1 ? '' : 's'} · ${secs(ev.ms)}`
    s6.setIdle(false)
    userView.replaceChildren(h('div', { class: 'e-chat' }, chatBubble('user', cur.question).el, chatBubble('assistant', ev.answer || '(no answer)').el),
      h('div', { class: 'oi-used' }, cur.used.length ? cur.used.map((t) => h('span', { text: `used ${t}` })) : h('span', { text: 'no tools used' })))
  } else if (ev.type === 'error') {
    const n = notice('error', '')
    n.textContent = ev.error
    stepLog.append(n)
  }
}

// ---------------------------------------------------------------- Live run

function decisionSchema(names) {
  // Two shapes: call a tool, or answer. anyOf makes the model fill in every field of the one it picks.
  const answer = {
    type: 'object',
    properties: { thought: { type: 'string' }, action: { type: 'string', enum: ['answer'] }, answer: { type: 'string' } },
    required: ['thought', 'action', 'answer'],
  }
  if (!names.length) return answer
  const call = {
    type: 'object',
    properties: { thought: { type: 'string' }, action: { type: 'string', enum: ['call'] }, tool: { type: 'string', enum: names }, arguments: { type: 'object' } },
    required: ['thought', 'action', 'tool', 'arguments'],
  }
  return { anyOf: [call, answer] }
}

async function runLive(question, emit) {
  const t0 = performance.now()
  const maxCalls = st.maxCalls
  const clients = await connectAll(Object.keys(SERVERS).filter((k) => st.servers.has(k)), ({ type, ...rest }) => emit(type, rest))
  const byName = new Map(clients.flatMap((c) => c.tools.map((t) => [`${c.name}.${t.name}`, [c, t.name]])))
  const names = [...byName.keys()].sort()
  const system = AGENT_SYS(toolLines(clients))
  emit('catalog', { system, tools: names })
  const schema = decisionSchema(names)
  const msgs = [{ role: 'system', content: system }, { role: 'user', content: `Question: ${question}` }]
  let calls = 0
  for (let step = 1; step <= maxCalls + 1; step++) {
    const force = calls >= maxCalls
    if (force) msgs.push({ role: 'user', content: "You've used all your tool calls. Answer now." })
    emit('think', { step })
    const t = performance.now()
    const guard = liveGuard() // output filter: stops the model if its text so far trips it
    const r = await llm.json(msgs, schema, { max_tokens: 300, signal: guard.signal, onToken: (d) => { if (guard.push(d)) emit('token', { step, text: d }) } })
    const bad = guard.blocked || (checkText(r.content).ok ? null : checkText(r.content).category)
    if (bad) {
      emit('blocked', { step, category: bad })
      return
    }
    let d = r.data
    if (!d || typeof d !== 'object') d = { thought: "(reply wasn't valid JSON, so it's treated as the answer)", action: 'answer', answer: r.content }
    if (force || d.action !== 'call') d = { ...d, action: 'answer', answer: d.answer || d.thought || '' }
    emit('step', { step, raw: r.content, decision: d, ms: Math.round(performance.now() - t), prompt_tokens: r.usage?.prompt_tokens })
    msgs.push({ role: 'assistant', content: r.content })
    if (d.action === 'answer') {
      emit('done', { answer: String(d.answer || '').trim(), calls, steps: step, ms: Math.round(performance.now() - t0) })
      return
    }
    calls++
    const name = String(d.tool || '')
    const args = d.arguments && typeof d.arguments === 'object' && !Array.isArray(d.arguments) ? d.arguments : {}
    let text
    let isErr
    if (!byName.has(name)) {
      text = `There is no tool called '${name}'. Available: ${names.join(', ')}`
      isErr = true
      emit('call', { step, tool: name, missing: true, text })
    } else {
      const [c, tname] = byName.get(name)
      const res = await c.request('tools/call', { name: tname, arguments: args })
      text = (res.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n')
      isErr = !!res.isError
      emit('call', { step, tool: name, text, is_error: isErr })
    }
    msgs.push({ role: 'user', content: `TOOL RESULT from ${name}${isErr ? ' (error)' : ''}:\n${text.slice(0, MAX_RESULT_CHARS)}` })
  }
}

const runner = createRunner({ slug: 'mcp', badge, render, reset, runLive, examples: EXAMPLES, placeholder: 'Ask something that needs a tool…' })
s2.body.append(runner.askEl, maxSlider.el)
;[s3, s4, s5, s6].forEach((s) => s.setIdle(true))

main.append(
  pipe,
  runner.card.el,
  runner.recordBar,
  s1.el,
  s2.el,
  s3.el,
  s4.el,
  s5.el,
  s6.el,
  h('div', { class: 'e-cols' },
    h('div', { class: 'e-card', html: "<b>Small models pick shaky tools.</b> The model here is tiny, so it may pick the wrong tool, pass odd arguments or answer too early. The JSON format keeps it from writing a tool name that doesn't exist, but not from choosing badly. Bigger models are much better at this." }),
    h('div', { class: 'e-card', html: '<b>Why a standard helps.</b> Write the server once, and every MCP host can use it. The model and the host never need to know how the shop or the spec sheet works inside, only the tool list.' })),
  s7.el,
  remember([
    'MCP is a shared plug: a server offers tools, the host connects, lists them and calls them for the model.',
    'The messages are plain JSON-RPC: <code>initialize</code>, <code>tools/list</code>, <code>tools/call</code>.',
    'The model still only writes text. The host decides whether to run what it asks for.',
    'Only plug in servers you trust: a tool can read or change whatever it has access to.',
  ]),
)
