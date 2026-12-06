/* The agent loop behind the "agent loop" lesson, kept apart from the page so it can be tested on its own.
   runAgent() talks to the model through llm.json() and reports every step through emit(); the page draws them.

   Small models lose their way in a loop, so the harness (this code) helps the way real agent apps do:
   - every reply must match a schema with one branch per tool, so a call always has the fields it needs;
   - read_file only offers files not read yet, and list_files is offered once;
   - calculate only accepts numbers and operators;
   - a repeated step isn't run again: the result says so, and that tool is left out of the next turn;
   - each result ends with a one-line progress note (steps left, files read).
   - every tool call's arguments are checked against the tool's schema (validate-args.js) before it runs;
   - a reply that trips the output filter (output-filter.js) stops the run: the page shows a notice instead.
   The tools only touch the in-memory FILES copy below: no network, no real files, no storage.
   Tested on the three examples (Dec 2026): Qwen3 1.7B gets all three right; models under 1B mostly don't.
   The lesson page explains this to the visitor. */

import * as llm from '../ai/llm.js'
import { estTokens } from './agents-kit.js'
import { checkText } from '../ai/output-filter.js'
import { validationMessage } from '../ai/validate-args.js'

export const FILES = {
  'guests.txt':
    'Party guests (Saturday, 3 pm)\n\n' +
    'Anna - coming - vegetarian\nBilal - coming\nCarla - coming - gluten-free\nDev - maybe - vegetarian\n' +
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

// Each task names what it needs, so a small model can get it right and the loop is what you watch.
// Answers: 4 vegetarians (Anna, Elif, Iris coming; Dev maybe). No answer yet: Hassan and Jonas.
// One of each vegetarian item: 3.50 + 8.00 + 12.00 + 7.50 + 11.00 + 15.00 = 57.00, inside the $60 budget.
export const EXAMPLES = [
  { id: 'vegetarians', label: 'How many vegetarians might come?', value: 'How many vegetarian guests are coming or maybe coming?' },
  { id: 'reminder', label: 'Write a reminder to guests who haven’t answered', value: "Find the guests with no answer yet and write them a short, friendly reminder. Save it as reminder.txt" },
  { id: 'shopping-list', label: 'Make a shopping list within budget', value: 'Make a shopping list with one of each vegetarian item in prices.csv. Add up the total and check it against budget.txt. Save the list and total as shopping-list.txt' },
]

export const CONTEXT_BUDGET = 3300 // tokens; the model's window is 4096 and each reply needs room too
export const STEP_TOKENS = 450

export const SYSTEM =
  'You are an agent. You get a task done one step at a time, using tools on a small folder of files.\n' +
  'Tools:\n' +
  '  list_files                 see the file names\n' +
  '  read_file(name)            read one file\n' +
  '  find_lines(name, text)     the lines of a file that contain some text, and how many there are\n' +
  '  write_file(name, content)  save a file; content is the full text that goes in it\n' +
  '  calculate(expression)      exact arithmetic, written with numbers only (no words)\n' +
  '  finish(summary)            stop and give the user your answer\n' +
  'Each turn, reply with ONE JSON object: a short "thought" (what you know so far and what you do next), then the "action" and its fields.\n' +
  'After each action you get its RESULT. Read the files you need before you answer. Never repeat a step you already did: use its result.\n' +
  'To count or pick out lines (for example everyone marked "coming"), use find_lines. To add up prices, use calculate with the numbers.\n' +
  'When you have what the task asks for, finish with a summary that gives the answer.\n\n' +
  'Example, for a different folder and task ("Which films in films.txt are comedies, and what do their tickets cost together?"):\n' +
  '{"thought": "I need the comedies. find_lines can pick out the lines that say comedy.", "action": "find_lines", "name": "films.txt", "text": "comedy"}\n' +
  'RESULT of find_lines(films.txt): 2 lines in films.txt contain "comedy": Up North - comedy - 9.00 / Big Day - comedy - 7.50\n' +
  '{"thought": "The comedies are Up North (9.00) and Big Day (7.50). I will add both prices.", "action": "calculate", "expression": "9.00 + 7.50"}\n' +
  'RESULT of calculate: 9.00 + 7.50 = 16.5\n' +
  '{"thought": "Up North and Big Day cost 16.50 together. That answers the task.", "action": "finish", "summary": "The comedies are Up North and Big Day. Their tickets cost $16.50 together."}'

const fileList = (files) => Object.keys(files).sort().join(', ')
const firstMessage = (goal, files) => `Task: ${goal}\n\nFiles in the folder: ${fileList(files)}`

/** This turn's reply shape: one branch per tool the model may use now (the runtime turns it into a grammar).
    Out of steps: only "finish". */
function stepSchema(files, finishOnly, st) {
  const thought = { type: 'string' }
  const branch = (action, props, required) => ({
    type: 'object',
    properties: { thought, action: { type: 'string', enum: [action] }, ...props },
    required: ['thought', 'action', ...required],
    additionalProperties: false,
  })
  const finish = branch('finish', { summary: { type: 'string' } }, ['summary'])
  if (finishOnly) return finish
  const ok = (a) => st.blocked !== a
  const names = Object.keys(files).sort()
  const unread = names.filter((n) => !st.read.has(n))
  return {
    anyOf: [
      unread.length && ok('read_file') ? branch('read_file', { name: { type: 'string', enum: unread } }, ['name']) : null,
      ok('find_lines') ? branch('find_lines', { name: { type: 'string', enum: names }, text: { type: 'string' } }, ['name', 'text']) : null,
      st.listed ? null : branch('list_files', {}, []),
      ok('write_file') ? branch('write_file', { name: { type: 'string' }, content: { type: 'string' } }, ['name', 'content']) : null,
      ok('calculate') ? branch('calculate', { expression: { type: 'string', pattern: '^[0-9 .+*/()%-]+$' } }, ['expression']) : null,
      finish,
    ].filter(Boolean),
  }
}

/** Argument schemas of the tools, checked before a tool runs (the grammar should already enforce them). */
export const TOOL_ARGS = {
  list_files: { type: 'object', properties: {}, additionalProperties: false },
  read_file: { type: 'object', properties: { name: { type: 'string', minLength: 1, maxLength: 60 } }, required: ['name'], additionalProperties: false },
  find_lines: { type: 'object', properties: { name: { type: 'string', minLength: 1, maxLength: 60 }, text: { type: 'string', minLength: 1, maxLength: 200 } }, required: ['name', 'text'], additionalProperties: false },
  write_file: { type: 'object', properties: { name: { type: 'string', minLength: 1, maxLength: 60 }, content: { type: 'string' } }, required: ['name', 'content'], additionalProperties: false },
  calculate: { type: 'object', properties: { expression: { type: 'string', minLength: 1, maxLength: 200, pattern: '^[0-9 .+*/()%,$-]+$' } }, required: ['expression'], additionalProperties: false },
}

/** Replies are flat ({action, name, ...}); the page and recordings use {action, args}. */
function argsOf(d) {
  const args = {}
  for (const k of ['name', 'text', 'content', 'expression']) if (d[k] != null) args[k] = d[k]
  return args
}

/** Runs the agent. Events (same as the recordings): start, think, decide, observe, full, stopped, done. */
export async function runAgent({ goal, maxSteps, signal, emit }) {
  const t0 = performance.now()
  const files = { ...FILES }
  const st = { read: new Set(), listed: false, blocked: null }
  const seen = new Map() // tool call -> turn it was first made
  const msgs = [{ role: 'system', content: SYSTEM }, { role: 'user', content: firstMessage(goal, files) }]
  emit('start', { goal, maxSteps })
  for (let step = 1; step <= maxSteps + 1; step++) {
    if (step > maxSteps) msgs.push({ role: 'user', content: "You're out of steps. Finish now with a summary." })
    const used = msgs.reduce((n, m) => n + estTokens(m.content) + 4, 0)
    if (used > CONTEXT_BUDGET) {
      emit('full', { tokens: used })
      emit('done', { summary: '(The agent ran out of memory before it finished.)', steps: step - 1, files, ms: performance.now() - t0 })
      return
    }
    emit('think', { step, tokens: used })
    const schema = stepSchema(files, step > maxSteps, st)
    st.blocked = null
    const r = await llm.json(msgs, schema, { max_tokens: STEP_TOKENS, signal })
    if (r.aborted) {
      emit('stopped', { step })
      return
    }
    const reply = (r.answer || r.content || '').trim() // without Qwen3's empty <think></think>
    const d = r.data || { thought: "(reply wasn't valid JSON)", action: 'finish', summary: reply }
    const args = argsOf(d)
    let action = String(d.action || 'finish')
    if (step > maxSteps) action = 'finish'
    // Output filter: a reply with harmful text (in its thought, a file it writes or its summary) ends the run.
    const check = checkText(reply)
    if (!check.ok) {
      emit('blocked', { step, category: check.category })
      return
    }
    emit('decide', { step, thought: d.thought || '', action, args, raw: reply, ms: Math.round(r.ms || 0), tokens: used, messages: msgs.length })
    msgs.push({ role: 'assistant', content: reply })
    if (action === 'finish') {
      emit('done', { summary: String(d.summary || d.thought || '').trim(), steps: step, files, ms: Math.round(performance.now() - t0) })
      return
    }
    let out
    let changed = false
    let error = false
    const key = `${action}(${JSON.stringify(args)})`
    const badArgs = TOOL_ARGS[action] ? validationMessage(args, TOOL_ARGS[action], action) : ''
    if (badArgs) {
      out = `Error: ${badArgs}`
      error = true
    } else if (action === 'write_file' && cleanName(args.name) in FILES) {
      out = `Error: ${cleanName(args.name)} is one of the original files, so it can't be changed. Save your work under a new name.`
      error = true
    } else if (seen.has(key) && action !== 'write_file') {
      // A repeat isn't run again: say so, and leave that tool out of the next turn.
      out = `You already did exactly this in turn ${seen.get(key)}; the result is above. Use it: take a different next step, or finish if you have the answer.`
      error = true
      st.blocked = action
    } else {
      try {
        ;[out, changed] = runTool(files, action, args)
      } catch (e) {
        out = `Error: ${e.message}`
        error = true
      }
      if (!seen.has(key)) seen.set(key, step)
      if (!error && action === 'read_file') st.read.add(args.name)
      if (action === 'list_files') st.listed = true
    }
    emit('observe', { step, result: out, error, files: changed ? { ...files } : null, changed: changed ? cleanName(args.name) : null })
    const call = args.name ? `${action}(${args.name})` : action
    const progress = `\n\n(Steps left: ${maxSteps - step}. Files read: ${[...st.read].join(', ') || 'none'}.)`
    msgs.push({ role: 'user', content: `RESULT of ${call}:\n${out.slice(0, 1500)}${progress}` })
  }
}

// The tools: plain JS over the in-page folder ------------------------------------
export const cleanName = (n) => String(n || '').replace(/[^\w.\- ]/g, '').slice(0, 60)

export function runTool(files, action, args) {
  if (action === 'list_files') return [Object.keys(files).sort().join('\n'), false]
  if (action === 'read_file') {
    const name = String(args.name || '')
    if (!(name in files)) throw new Error(`No file called '${name}'. Files: ${Object.keys(files).sort().join(', ')}`)
    return [files[name], false]
  }
  if (action === 'find_lines') {
    const name = String(args.name || '')
    if (!(name in files)) throw new Error(`No file called '${name}'. Files: ${Object.keys(files).sort().join(', ')}`)
    const text = String(args.text || '').trim()
    if (!text) throw new Error('find_lines needs some text to look for')
    const hits = files[name].split('\n').filter((l) => l.toLowerCase().includes(text.toLowerCase()))
    return [`${hits.length} line${hits.length === 1 ? '' : 's'} in ${name} contain "${text}":\n${hits.join('\n')}`, false]
  }
  if (action === 'write_file') {
    const name = cleanName(args.name)
    if (!name) throw new Error('write_file needs a name')
    files[name] = String(args.content || '').slice(0, 4000)
    return [`Saved ${name} (${files[name].length} characters).`, true]
  }
  if (action === 'calculate') return [`${args.expression} = ${calc(String(args.expression || ''))}`, false]
  throw new Error(`Unknown tool '${action}'. Use list_files, read_file, find_lines, write_file, calculate or finish.`)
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
