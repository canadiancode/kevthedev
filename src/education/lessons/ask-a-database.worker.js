/* The café database for "Ask a database", running in a Web Worker so a slow query can't freeze the page
   (the page stops the worker after a few seconds). sql.js is SQLite compiled to WebAssembly
   (https://github.com/sql-js/sql.js, MIT). Its .wasm file and cafe.db are served from this site.
   The database lives only in this worker's memory and is opened with PRAGMA query_only, so nothing can
   change it; the page also refuses anything but a single SELECT before it gets here. */

import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { readOnlySql, MAX_ROWS } from './sql-guard.js'

const TABLE_NOTES = {
  products: "Everything the café sells, with its price in dollars. category is one of 'Coffee', 'Tea', 'Other drinks', 'Bakery', 'Food' (spelled exactly like that).",
  customers: 'People with a loyalty card. joined_on is a date (YYYY-MM-DD).',
  orders: "One row per order. ordered_at is 'YYYY-MM-DD HH:MM' in 2026. pickup is 1 for takeaway, 0 to stay.",
  order_items: 'What was in each order: which product and how many. It has no price: join products to get products.price.',
}

const MAX_CELL_CHARS = 2000 // long text values are cut, so a query can't flood the page

const ready = (async () => {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const res = await fetch('/edu/data/cafe.db')
  if (!res.ok) throw new Error(`Couldn't load the database (HTTP ${res.status}).`)
  const db = new SQL.Database(new Uint8Array(await res.arrayBuffer()))
  db.exec('PRAGMA query_only = ON')
  return db
})()

function all(db, sql) {
  const stmt = db.prepare(sql)
  const rows = []
  while (stmt.step()) rows.push(stmt.get())
  stmt.free()
  return rows
}

function schema(db) {
  return all(db, "SELECT name FROM sqlite_master WHERE type='table' ORDER BY rowid").map(([name]) => ({
    name,
    note: TABLE_NOTES[name] || '',
    columns: all(db, `PRAGMA table_info(${name})`).map((r) => [r[1], r[2]]),
    rows: all(db, `SELECT COUNT(*) FROM ${name}`)[0][0],
    sample: all(db, `SELECT * FROM ${name} LIMIT 3`),
    sampleColumns: columnNames(db, `SELECT * FROM ${name} LIMIT 0`),
  }))
}

function columnNames(db, sql) {
  const stmt = db.prepare(sql)
  const names = stmt.getColumnNames()
  stmt.free()
  return names
}

function run(db, sql) {
  const t = performance.now()
  // Same check as the page (single read-only SELECT), in case something gets here without it.
  const stmt = db.prepare(readOnlySql(sql))
  try {
    const columns = stmt.getColumnNames()
    const rows = []
    while (rows.length <= MAX_ROWS && stmt.step()) rows.push(stmt.get().map(cell))
    return { columns, rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS, ms: Math.round((performance.now() - t) * 10) / 10 }
  } finally {
    stmt.free()
  }
}

/** Cell values the page can show: long text is cut, binary data becomes a short note. */
function cell(v) {
  if (typeof v === 'string') return v.length > MAX_CELL_CHARS ? `${v.slice(0, MAX_CELL_CHARS)}…` : v
  if (v instanceof Uint8Array) return `(${v.length} bytes of binary data)`
  return v
}

self.onmessage = async ({ data }) => {
  const { id, type, sql } = data
  try {
    const db = await ready
    const result = type === 'schema' ? schema(db) : run(db, sql)
    self.postMessage({ id, ok: true, result })
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) })
  }
}
