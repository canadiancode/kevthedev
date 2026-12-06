/* A pretend MCP server that runs inside this page. The page shows this file's source, so keep it readable.

   Real MCP (Model Context Protocol) servers are separate programs. The app that uses them (the "host":
   Claude, an editor, a chat app) starts them and they talk JSON-RPC 2.0: with the "stdio" transport, one
   JSON message per line over the program's input and output; remote servers use HTTP instead.
   A browser page can't start programs, so here the "server" is a JavaScript object and the "wire" is a
   function call. Every message is still a real JSON-RPC string, turned into text and read back, exactly
   as it would be over stdio. A server answers four kinds of message for tools:

     initialize                 -> who are you, which protocol version, what can you do (capabilities)
     notifications/initialized  -> the host is ready (a notification: no "id", so no reply)
     tools/list                 -> the tools: name, description, and a JSON Schema for the arguments
     tools/call                 -> run one tool with arguments; the result is a list of content blocks

   Ported from Abliterated/education/mcp/mini_mcp.py and its three example servers. */

import { validationMessage } from '../ai/validate-args.js'

export const PROTOCOL_VERSION = '2025-06-18'

/** Forgive small slips before checking: "standard" for "Standard", {"name": "storage_4tb"} for "storage_4tb". */
function tidyArgs(args, schema) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return args
  const out = { ...args }
  const fix = (v, s) => {
    if (s?.enum && typeof v === 'object' && v && !Array.isArray(v)) v = v.name ?? v.upgrade ?? v.id ?? v // small models sometimes wrap the value
    if (s?.enum && typeof v === 'string') return s.enum.find((e) => String(e).toLowerCase() === v.trim().toLowerCase()) ?? v
    return v
  }
  for (const [k, s] of Object.entries(schema.properties || {})) {
    if (!(k in out)) continue
    if (s.type === 'array' && s.items) out[k] = (Array.isArray(out[k]) ? out[k] : [out[k]]).map((v) => fix(v, s.items))
    else out[k] = fix(out[k], s)
  }
  return out
}

export class Server {
  constructor(name, version, instructions = '') {
    Object.assign(this, { name, version, instructions })
    this.tools = new Map()
  }

  /** Register a function as a tool. properties is the JSON Schema for its arguments. */
  tool(name, description, properties, required, fn) {
    this.tools.set(name, { fn, spec: { name, description, inputSchema: { type: 'object', properties, required } } })
  }

  async handle(msg) {
    const { method, params = {} } = msg
    if (method === 'initialize') {
      return {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: this.name, version: this.version },
        instructions: this.instructions,
      }
    }
    if (method === 'tools/list') return { tools: [...this.tools.values()].map((t) => t.spec) }
    if (method === 'tools/call') {
      const t = this.tools.get(params.name)
      if (!t) throw Object.assign(new Error(`Unknown tool: ${params.name}`), { code: -32601 })
      try {
        // Check the arguments against the tool's JSON Schema first: a readable error, never "[object Object]".
        const args = tidyArgs(params.arguments ?? {}, t.spec.inputSchema)
        const invalid = validationMessage(args, t.spec.inputSchema)
        if (invalid) throw new Error(invalid)
        const text = await t.fn(args)
        return { content: [{ type: 'text', text: String(text) }], isError: false }
      } catch (e) {
        // A tool failing is a normal result the model can read, not a protocol error.
        return { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true }
      }
    }
    if (method === 'ping') return {}
    throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 })
  }

  /** One line in, one line out (or nothing, for a notification). Like reading stdin and writing stdout. */
  async receive(line) {
    const msg = JSON.parse(line)
    if (!('id' in msg)) return null // a notification, e.g. notifications/initialized: never answered
    try {
      return JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: await this.handle(msg) })
    } catch (e) {
      return JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: e.code || -32603, message: e.message } })
    }
  }
}

// ---------------------------------------------------------------- Server 1: laptop-docs
// Read-only access to the Norrland Atlas 14 Pro spec sheet (the same one the Reading Documents lessons use).

export function docsServer(specText) {
  const srv = new Server('laptop-docs', '1.0', 'The official spec sheet for the Norrland Atlas 14 Pro laptop. No prices.')
  const sections = () => {
    const out = {}
    let cur = null
    for (const line of specText.split('\n')) {
      if (line.startsWith('## ')) out[(cur = line.slice(3).trim())] = []
      else if (cur) out[cur].push(line)
    }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join('\n').trim()]))
  }

  srv.tool('list_sections', "List the spec sheet's section titles.", {}, [], () => Object.keys(sections()).join('\n'))

  srv.tool('read_section', "Read one whole section of the spec sheet, by its number or a word from its title (for example 8 or 'Ports').",
    { section: { type: 'string', description: 'Section number or title word' } }, ['section'],
    ({ section }) => {
      const s = String(section ?? '').trim().toLowerCase()
      for (const [title, body] of Object.entries(sections())) {
        const [num, name] = [title.split('. ')[0], title.split('. ').slice(1).join('. ')]
        if (s === num || (s && name.toLowerCase().includes(s))) return `## ${title}\n${body}`
      }
      return `No section matches '${section}'. Sections: ${Object.keys(sections()).join('; ')}`
    })

  srv.tool('search_specs', 'Keyword search across the spec sheet. Returns the best-matching sections, shortened.',
    { query: { type: 'string', description: 'A few keywords' } }, ['query'],
    ({ query }) => {
      const words = (String(query ?? '').toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length > 2)
      const count = (text, w) => text.split(w).length - 1
      const scored = Object.entries(sections())
        .map(([t, b]) => ({ t, b, score: words.reduce((n, w) => n + count(b.toLowerCase(), w) + 3 * count(t.toLowerCase(), w), 0) }))
        .sort((a, b) => b.score - a.score || (a.t < b.t ? 1 : -1))
      const hits = scored.slice(0, 2).filter((x) => x.score > 0).map((x) => `## ${x.t}\n${x.b.slice(0, 700)}`)
      return hits.join('\n\n') || 'No matches.'
    })
  return srv
}

// ---------------------------------------------------------------- Server 2: norrland-store
// A made-up online shop with prices and stock: data the spec sheet doesn't have, and that changes over time.

const BASE = { standard: 1299, performance: 1999, creator: 2899 }
const UPGRADES = { 'performance|memory_64gb': 400, 'performance|storage_4tb': 450, 'creator|storage_4tb': 450 }
const STOCK = {
  'standard|graphite': 42, 'standard|glacier silver': 17, 'performance|graphite': 8,
  'performance|glacier silver': 0, 'creator|graphite': 3, 'creator|glacier silver': 11,
}
const CONFIG = { type: 'string', enum: ['Standard', 'Performance', 'Creator'] }
const usd = (n) => `$${n.toLocaleString('en-US')}`
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function cfg(c) {
  const k = String(c ?? '').trim().toLowerCase()
  if (!(k in BASE)) throw new Error(`Unknown configuration '${k}'. Use Standard, Performance or Creator.`)
  return k
}

export function storeServer() {
  const srv = new Server('norrland-store', '1.0', 'Live prices and stock for the Norrland Atlas 14 Pro (sample data).')

  srv.tool('get_price', 'Price in US dollars for one laptop, with optional build-to-order upgrades. Also the way to check whether an upgrade (more memory, more storage) can be ordered for a configuration.',
    { configuration: CONFIG, upgrades: { type: 'array', items: { type: 'string', enum: ['memory_64gb', 'storage_4tb'] } } },
    ['configuration'],
    ({ configuration, upgrades = [] }) => {
      const c = cfg(configuration)
      let total = BASE[c]
      const lines = [`${title(c)} base price: ${usd(BASE[c])}`]
      for (const u of upgrades) { // already checked against the schema: plain strings from the enum
        const cost = UPGRADES[`${c}|${u}`]
        if (cost == null) {
          const ok = Object.keys(UPGRADES).filter((k) => k.startsWith(`${c}|`)).map((k) => k.split('|')[1])
          throw new Error(`The ${title(c)} configuration can't be ordered with ${u}. ` +
            (ok.length ? `Upgrades it can take: ${ok.join(', ')}.` : 'It has no build-to-order upgrades.'))
        }
        total += cost
        lines.push(`+ ${u}: ${usd(cost)}`)
      }
      return [...lines, `Total: ${usd(total)} (before tax)`].join('\n')
    })

  srv.tool('check_stock', 'How many are in stock right now, for one configuration and color. Stock only: it says nothing about memory or storage options.',
    { configuration: CONFIG, color: { type: 'string', enum: ['Graphite', 'Glacier Silver'] } }, ['configuration', 'color'],
    ({ configuration, color }) => {
      const c = cfg(configuration)
      const col = String(color ?? '').trim().toLowerCase()
      if (!(`${c}|${col}` in STOCK)) throw new Error('Colors are Graphite and Glacier Silver.')
      const n = STOCK[`${c}|${col}`]
      return `${title(c)} in ${color}: ${n} in stock${n ? '' : ' (back in about 3 weeks)'}`
    })
  return srv
}

// ---------------------------------------------------------------- Server 3: utilities
// A calculator and a clock: two things language models are bad at on their own.

export function utilsServer(safeCalc) {
  const srv = new Server('utilities', '1.0', 'Exact arithmetic and the current time.')

  srv.tool('calculate', 'Work out an arithmetic expression exactly, for example (1999 + 450) * 2 * 1.08.',
    { expression: { type: 'string' } }, ['expression'],
    ({ expression }) => `${expression} = ${safeCalc(expression).toLocaleString('en-US', { maximumFractionDigits: 6 })}`)

  srv.tool('current_time', 'The current date and time in a time zone, for example Europe/Stockholm or Asia/Tokyo.',
    { timezone: { type: 'string', description: 'IANA time zone name' } }, ['timezone'],
    ({ timezone }) => {
      const tz = String(timezone ?? '')
      let f
      try {
        f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      } catch {
        throw new Error(`Unknown time zone '${tz}'. Use a name like Europe/Stockholm.`)
      }
      const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]))
      return `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} (${tz})`
    })
  return srv
}
