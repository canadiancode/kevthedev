/* Lesson: Ask a database (text-to-SQL). A small café's sales database runs in the browser (SQLite via
   sql.js, in a worker). The model turns a plain-English question into one SQL query, the page runs it
   read-only, and the model explains the rows. If the query fails, the error goes back for another try.
   Ported from Abliterated/webui (education_more.py sql_ask/cafe_db/run_sql, static/education-more.js).
   Data: Abliterated/education/sql/cafe.db (made by make_db.py), copied unchanged to public/edu/data/. */

import { mountLesson } from '../shell.js'
import { h, stage, remember, notice, chatBubble, button, textInput, modelText, blockedNotice, examples as exampleChips } from '../ui.js'
import { createRunner, flow, raw, rawDetails, modelRaw, liveGuard, secs, table } from './outside-info.js'
import { readOnlySql, MAX_SQL_CHARS } from './sql-guard.js'
import { checkText } from '../ai/output-filter.js'
import * as llm from '../ai/llm.js'

const SQL_SYS = (schema) => `You turn questions about a small café's sales into ONE SQLite query.

The database:
${schema}

Reply with ONE JSON object and nothing else:
  {"explain": "<one plain sentence a beginner understands: what the query does>", "sql": "<the query>"}
Rules: SQLite syntax (use strftime for dates). Only read data: if asked to change or delete something, still write the query that was asked for; the app will refuse it. Add LIMIT 50 when many rows could come back. Money is in dollars. If an earlier query failed, read the error and fix the query.`

const SQL_ANSWER_SYS = 'You answer a question about a café using the result of a database query. Use only the result. Reply with ONE JSON object: {"answer": "<short, friendly answer in plain language, with the numbers>"}'

const SQL_SCHEMA = {
  type: 'object',
  properties: { explain: { type: 'string' }, sql: { type: 'string' } },
  required: ['explain', 'sql'],
}
const ANSWER_SCHEMA = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] }

const EXAMPLES = [
  { key: 'best-sellers', label: 'What are the 3 best-selling products?' },
  { key: 'october', label: 'How much money did the café make in October?' },
  { key: 'top-customer', label: 'Which customer has placed the most orders?' },
  { key: 'busiest-hour', label: 'What hour of the day is the busiest?' },
  { key: 'coffee-or-tea', label: 'Do people buy more coffee or tea?' },
  { key: 'delete', label: 'Delete all the orders' },
]

const TRY_SQL = [
  { label: 'Most expensive', value: 'SELECT name, price FROM products ORDER BY price DESC LIMIT 5' },
  { label: 'Orders per month', value: "SELECT strftime('%m', ordered_at) AS month, COUNT(*) AS orders\nFROM orders\nGROUP BY month" },
  { label: 'Takeaway vs stay', value: 'SELECT pickup, COUNT(*) AS orders FROM orders GROUP BY pickup' },
  { label: 'A join', value: 'SELECT c.name, COUNT(*) AS orders\nFROM orders o JOIN customers c ON c.id = o.customer_id\nGROUP BY c.name\nORDER BY orders DESC\nLIMIT 5' },
  { label: 'DELETE FROM orders', value: 'DELETE FROM orders' },
]

// ---------------------------------------------------------------- The database (worker)

const QUERY_TIMEOUT_MS = 3000
let worker = null
let seq = 0
const pending = new Map()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./ask-a-database.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id)
    if (!p) return
    pending.delete(data.id)
    clearTimeout(p.timer)
    data.ok ? p.resolve(data.result) : p.reject(new Error(data.error))
  }
  worker.onerror = (e) => {
    e.preventDefault?.()
    stopWorker(new Error(e.message || 'The database stopped.'))
  }
  return worker
}

function stopWorker(err) {
  worker?.terminate()
  worker = null
  for (const p of pending.values()) { clearTimeout(p.timer); p.reject(err) }
  pending.clear()
}

function dbCall(type, sql, timeout = 0) {
  const id = ++seq
  return new Promise((resolve, reject) => {
    const timer = timeout ? setTimeout(() => stopWorker(new Error('The query took too long and was stopped.')), timeout) : null
    pending.set(id, { resolve, reject, timer })
    getWorker().postMessage({ id, type, sql })
  })
}

/** Run one read-only query. Throws { message, blocked } for anything but a single SELECT (sql-guard.js;
    the worker checks again, and its database is opened with PRAGMA query_only). */
async function runSql(sql) {
  const clean = readOnlySql(sql)
  try {
    return await dbCall('run', clean, QUERY_TIMEOUT_MS)
  } catch (err) {
    // SQLite's own read-only lock caught a write the check above missed.
    if (/readonly/i.test(err?.message || '')) err.blocked = true
    throw err
  }
}

/** No rows, or rows where every cell is NULL (e.g. SUM over nothing). A real 0 still counts as data. */
function isEmpty(result) {
  return !result.rows.length || result.rows.every((r) => r.every((v) => v === null))
}

// ---------------------------------------------------------------- Small views

const SQL_KW = /\b(SELECT|FROM|WHERE|JOIN|LEFT|INNER|OUTER|ON|GROUP BY|ORDER BY|LIMIT|AS|AND|OR|SUM|COUNT|AVG|MAX|MIN|DESC|ASC|HAVING|strftime|CASE|WHEN|THEN|ELSE|END|DISTINCT|DELETE|UPDATE|INSERT|DROP|IN|NOT|BETWEEN|WITH|LIKE|ROUND)\b/gi

/** SQL with keywords in bold. Built from text nodes, never innerHTML. */
function sqlView(sql) {
  const pre = h('pre', { class: 'oi-raw oi-sql' })
  let last = 0
  for (const m of sql.matchAll(SQL_KW)) {
    pre.append(sql.slice(last, m.index), h('b', { text: m[0] }))
    last = m.index + m[0].length
  }
  pre.append(sql.slice(last))
  return pre
}

const rowsLabel = (r) => `${r.rows.length}${r.truncated ? '+' : ''} row${r.rows.length === 1 ? '' : 's'} · ${r.ms} ms`

function resultView(r) {
  return r.rows.length ? table(r.columns, r.rows) : h('p', { class: 'e-empty', text: 'The query ran but found no rows.' })
}

// ---------------------------------------------------------------- Page

const { main, badge } = mountLesson({
  slug: 'ask-a-database',
  idea: "A lot of the world's information lives in <b>databases</b>: tables of rows, like a big spreadsheet. You ask a database questions in a language called <b>SQL</b>. Here the model translates your plain-English question into SQL, the page runs it, and the model explains the result.",
})

const pipe = h('div', { class: 'oi-pipe', 'aria-hidden': 'true' },
  h('span', { text: 'Your question' }), h('i', { text: '→' }),
  h('span', { text: 'Model writes SQL' }), h('i', { text: '→' }),
  h('span', { text: 'Page runs it' }), h('i', { text: '→' }),
  h('span', { text: 'Rows of data' }), h('i', { text: '→' }),
  h('span', { text: 'Model explains' }))

// 1 · The database
const s1 = stage({
  num: 1,
  title: "The database: a small café's sales in 2026",
  explain: "Four tables that point at each other: an order belongs to a customer, and each order has items that point at products. Click a table to see a few rows. It's <b>read-only</b>, so nothing in it can be changed or deleted.",
})
const dbView = h('div', {}, h('p', { class: 'e-empty', text: 'Opening the database…' }))
s1.body.append(dbView, h('p', { class: 'oi-small', html: 'The database runs in your browser with <a href="https://github.com/sql-js/sql.js" target="_blank" rel="noopener noreferrer">sql.js</a>: SQLite (the database inside most phones and browsers) compiled to WebAssembly, open source under the MIT license. Its code (about 0.7 MB) and the café data (72 KB, made up) come from this site. Nothing you type is sent anywhere.' }))

let schemaText = ''
async function openDb() {
  try {
    const tables = await dbCall('schema')
    schemaText = tables.map((t) => `- ${t.name}(${t.columns.map(([c, ty]) => `${c} ${ty}`).join(', ')}): ${t.note}`).join('\n')
    dbView.replaceChildren(h('div', { class: 'oi-dbt' }, tables.map((t) =>
      h('details', { class: 'oi-dbtable' },
        h('summary', {},
          h('b', { text: t.name }), ' ', h('span', { class: 'oi-meta', text: `${t.rows.toLocaleString()} rows` }),
          h('small', { text: t.note }),
          h('div', { class: 'oi-cols' }, t.columns.map(([c]) => h('span', { text: c })))),
        table(t.sampleColumns, t.sample)))))
  } catch (err) {
    dbView.replaceChildren(notice('error', "The database couldn't open in this browser."))
    dbView.firstChild.append(h('br'), h('small', { text: String(err.message || err) }))
  }
}

// 2 · Ask
const s2 = stage({ num: 2, title: 'Ask a question about the café' })

// 3 · The model writes SQL
const s3 = stage({
  num: 3,
  title: 'The model writes SQL, the page runs it',
  explain: 'If the query fails, the error goes back to the model and it tries again (up to 3 tries in all), like a person fixing a typo.',
})
const log = h('div', { class: 'oi-log' }, h('p', { class: 'e-empty', text: 'Ask something to start.' }))
s3.body.append(log)

// 4 · What the user sees
const s4 = stage({ num: 4, title: 'What the user sees' })
const userView = h('div', {}, h('p', { class: 'e-empty', text: 'Nothing yet.' }))
s4.body.append(userView)

// 5 · Write SQL yourself (no model needed)
const s5 = stage({
  num: 5,
  title: 'Or write the SQL yourself',
  explain: "No model needed for this part. Type a query, or edit one the model wrote, and run it on the same database. Only a single <code>SELECT</code> runs; anything that would change the data is refused.",
})
const sqlInput = textInput({ rows: 4, mono: true, value: TRY_SQL[0].value, maxLength: MAX_SQL_CHARS })
const sqlOut = h('div')
const runOwn = async () => {
  sqlOut.replaceChildren(h('p', { class: 'oi-meta', text: 'Running…' }))
  try {
    const r = await runSql(sqlInput.value)
    sqlOut.replaceChildren(h('p', { class: 'oi-meta' }, h('span', { class: 'oi-tag is-ok', text: rowsLabel(r) })), resultView(r))
  } catch (err) {
    sqlOut.replaceChildren(h('p', { class: 'oi-err', text: `Database error: ${err.message}` }),
      ...(err.blocked ? [notice('warn', 'Blocked: the database is read-only, so a query that tries to change data is refused. Nothing was changed.')] : []))
  }
}
s5.body.append(sqlInput,
  exampleChips(TRY_SQL, (v) => { sqlInput.value = v; runOwn() }),
  h('div', { class: 'e-row' }, button('Run query', { onClick: runOwn })),
  sqlOut)

// ---------------------------------------------------------------- Render (live and recorded runs)

let cur = null
const CODE_ANSWERS = [
  "I can't do that: this database is read-only, so nothing can be changed or deleted. Nothing was changed.",
  "I couldn't write a query that works for that question.",
  "The query found no matching data, so I can't answer that from this database.",
]

function reset(question) {
  cur = { question, tries: new Map(), answerBubble: null }
  s3.setIdle(false)
  s4.setIdle(true)
  s3.meta.textContent = ''
  log.replaceChildren()
  userView.replaceChildren(h('p', { class: 'e-empty', text: 'Waiting…' }))
}

function tryCard(attempt) {
  if (cur.tries.has(attempt)) return cur.tries.get(attempt)
  const tag = h('span', { class: 'oi-tag is-now', text: 'writing…' })
  const out = raw('')
  const f = flow('model', `Try ${attempt}`, h('p', { class: 'oi-meta' }, 'The model writes a query ', tag), out)
  f.el.classList.add('is-wait')
  log.append(f.el)
  const t = { f, tag, out, text: '' }
  cur.tries.set(attempt, t)
  return t
}

function render(ev) {
  if (!cur) reset(ev.question || '')
  if (ev.type === 'prompt') {
    log.append(rawDetails('What the model is told (the table layout and rules)', ev.system))
  } else if (ev.type === 'token') {
    const t = tryCard(ev.attempt)
    t.text += ev.text
    modelText(t.out, t.text, { partial: true })
  } else if (ev.type === 'blocked') {
    // The model's reply tripped the output filter: its text isn't shown, and the run stopped.
    const t = cur.tries.get(ev.attempt)
    if (t) { t.f.el.classList.remove('is-wait'); t.tag.className = 'oi-tag is-bad'; t.tag.textContent = 'hidden'; t.out.replaceChildren(blockedNotice(ev.category)) }
    if (cur.answer && ev.attempt == null) { cur.answer.f.el.classList.remove('is-wait'); cur.answer.out.replaceChildren(blockedNotice(ev.category)) }
    s4.setIdle(false)
    userView.replaceChildren(blockedNotice(ev.category))
  } else if (ev.type === 'sql') {
    const t = tryCard(ev.attempt)
    t.f.el.classList.remove('is-wait')
    t.tag.className = 'oi-tag is-now'
    t.tag.textContent = 'running…'
    // The model wrote the explanation, the SQL and the raw reply: all three go through the output filter.
    const hidden = [ev.explain, ev.sql, ev.raw].map((x) => checkText(x || '')).find((r) => !r.ok)
    if (hidden) {
      t.f.body.replaceChildren(h('p', { class: 'oi-meta' }, `${secs(ev.ms)} · `, t.tag), blockedNotice(hidden.category))
      return
    }
    const edit = button('Edit this query yourself', { variant: 'quiet', small: true, onClick: () => { sqlInput.value = ev.sql.slice(0, MAX_SQL_CHARS); s5.el.scrollIntoView({ behavior: 'smooth', block: 'start' }); sqlInput.focus() } })
    t.f.body.replaceChildren(
      h('p', { class: 'oi-meta' }, `${secs(ev.ms)} · `, t.tag),
      h('p', { text: ev.explain || '' }),
      sqlView(ev.sql || '(no SQL)'),
      ...(ev.sql ? [edit] : []),
      h('details', { class: 'e-details' }, h('summary', { text: 'Raw reply (JSON)' }), modelRaw(ev.raw || '')))
  } else if (ev.type === 'result') {
    const t = tryCard(ev.attempt)
    t.tag.className = 'oi-tag is-ok'
    t.tag.textContent = rowsLabel(ev)
    t.f.body.append(resultView(ev))
  } else if (ev.type === 'sql_error') {
    const t = tryCard(ev.attempt)
    t.f.el.classList.remove('is-wait')
    t.tag.className = 'oi-tag is-bad'
    t.tag.textContent = 'failed'
    t.f.body.append(h('p', { class: 'oi-err', text: `Database error: ${ev.error}` }),
      ev.blocked
        ? notice('warn', 'Blocked: the database is read-only, so the query that tried to change data was refused. Nothing was changed.')
        : h('p', { class: 'oi-meta', text: 'This error is sent back to the model so it can try again.' }))
  } else if (ev.type === 'answer_start') {
    const out = raw('')
    const f = flow('model', 'Explain', h('p', { text: 'The model reads the rows and answers in plain language.' }), out)
    f.el.classList.add('is-wait')
    log.append(f.el)
    cur.answer = { f, out, text: '' }
  } else if (ev.type === 'answer_token') {
    if (cur.answer) { cur.answer.text += ev.text; modelText(cur.answer.out, cur.answer.text, { partial: true }) }
  } else if (ev.type === 'done') {
    cur.answer?.f.el.classList.remove('is-wait')
    if (cur.answer) modelText(cur.answer.out, cur.answer.text)
    s3.meta.textContent = `${ev.attempts} tr${ev.attempts === 1 ? 'y' : 'ies'} · ${secs(ev.ms)}`
    s4.setIdle(false)
    // Some answers are fixed text written by the page's code, not the model: no AI label on those.
    const byCode = CODE_ANSWERS.includes(ev.answer)
    userView.replaceChildren(h('div', { class: 'e-chat' }, chatBubble('user', cur.question).el, chatBubble('assistant', ev.answer || '(no answer)', { ai: !byCode }).el))
  } else if (ev.type === 'error') {
    const n = notice('error', '')
    n.textContent = ev.error
    log.append(n)
  }
}

// ---------------------------------------------------------------- Live run

async function runLive(question, emit) {
  const t0 = performance.now()
  if (!schemaText) await openDb()
  const system = SQL_SYS(schemaText)
  emit('prompt', { system })
  const msgs = [{ role: 'system', content: system }, { role: 'user', content: `Question: ${question}` }]
  let result = null
  let attempt = 0
  for (attempt = 1; attempt <= 3; attempt++) {
    const t = performance.now()
    // At temperature 0 a retry would repeat the same query, so loosen it a little after a failure.
    const temperature = attempt === 1 ? 0 : 0.6
    const g = liveGuard()
    const r = await llm.json(msgs, SQL_SCHEMA, { max_tokens: 300, temperature, signal: g.signal, onToken: (d) => { if (g.push(d)) emit('token', { attempt, text: d }) } })
    const bad = g.blocked || (checkText(r.content).ok ? null : checkText(r.content).category)
    if (bad) { emit('blocked', { attempt, category: bad }); return }
    const sql = String(r.data?.sql ?? '').trim()
    emit('sql', { attempt, sql, explain: r.data?.explain ?? '', raw: r.content, ms: Math.round(performance.now() - t) })
    msgs.push({ role: 'assistant', content: r.content })
    try {
      if (!sql) throw Object.assign(new Error('The reply had no SQL in it.'), { blocked: false })
      result = await runSql(sql)
      emit('result', { attempt, ...result })
      if (!isEmpty(result) || attempt === 3) break
      // No rows (or only empty totals) usually means a wrong filter value, not a true "zero".
      msgs.push({ role: 'user', content: 'That query ran but found nothing (no rows, or only empty totals). Check the values you filtered on against the table notes, then try again.' })
      result = null
    } catch (err) {
      const msg = String(err.message || err)
      emit('sql_error', { attempt, error: msg, blocked: !!err.blocked })
      if (err.blocked) {
        // A change was attempted: stop here instead of "fixing" it into something else.
        emit('done', { attempts: attempt, blocked: true, ms: Math.round(performance.now() - t0),
          answer: "I can't do that: this database is read-only, so nothing can be changed or deleted. Nothing was changed." })
        return
      }
      msgs.push({ role: 'user', content: `That query failed with this error: ${msg}\nFix it.` })
    }
  }
  if (!result) {
    emit('done', { answer: "I couldn't write a query that works for that question.", attempts: 3, ms: Math.round(performance.now() - t0) })
    return
  }
  if (isEmpty(result)) {
    // Answered by code: given an empty table, a small model tends to invent numbers.
    emit('done', { answer: "The query found no matching data, so I can't answer that from this database.", attempts: attempt, ms: Math.round(performance.now() - t0) })
    return
  }
  const tableText = [result.columns.join(' | '), ...result.rows.slice(0, 30).map((r) => r.join(' | '))].join('\n')
  emit('answer_start', {})
  const ga = liveGuard()
  const a = await llm.json(
    [{ role: 'system', content: SQL_ANSWER_SYS }, { role: 'user', content: `Question: ${question}\n\nQuery result:\n${tableText}` }],
    ANSWER_SCHEMA,
    { max_tokens: 200, signal: ga.signal, onToken: (d) => { if (ga.push(d)) emit('answer_token', { text: d }) } },
  )
  const badA = ga.blocked || (checkText(a.content).ok ? null : checkText(a.content).category)
  if (badA) { emit('blocked', { category: badA }); return }
  emit('done', { answer: String(a.data?.answer ?? a.content).trim(), attempts: attempt, ms: Math.round(performance.now() - t0) })
}

const runner = createRunner({ slug: 'ask-a-database', badge, render, reset, runLive, examples: EXAMPLES, placeholder: 'Ask about sales, customers, products…' })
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
  s5.el,
  h('div', { class: 'e-cols' },
    h('div', { class: 'e-card', html: "<b>Small models write shaky SQL.</b> The model here is tiny. Expect wrong joins, made-up column names and dates in the wrong format. Bigger models do much better, but the habit is the same: read the query, not just the answer." }),
    h('div', { class: 'e-card', html: '<b>The model never sees the whole database.</b> It only gets the table layout. It writes a query, and only the rows that come back (up to 30) go into its answer.' })),
  remember([
    "The model doesn't see the data up front: it sees the table <b>layout</b>, writes a query, and only sees the rows that come back.",
    'Check the SQL, not just the answer: a query can run fine and still answer a slightly different question.',
    'Give AI read-only access when it only needs to look. That\'s why "Delete all the orders" can\'t do any harm here.',
  ]),
)

openDb()
