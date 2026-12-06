// "Ask a database": only a single read-only SELECT may reach sql.js.
import { suite, test, assert, eq } from './harness.mjs'
import { readOnlySql } from '../../src/education/lessons/sql-guard.js'

const refused = (sql, blocked) => {
  try {
    readOnlySql(sql)
  } catch (e) {
    if (blocked != null) eq(!!e.blocked, blocked, `blocked flag for ${sql}`)
    return
  }
  throw new Error(`should refuse: ${sql}`)
}

suite('sql-guard', () => {
  const ok = [
    'SELECT name, price FROM products ORDER BY price DESC LIMIT 5',
    "SELECT strftime('%m', ordered_at) AS month, COUNT(*) FROM orders GROUP BY month",
    'WITH t AS (SELECT * FROM orders) SELECT COUNT(*) FROM t',
    "SELECT replace(name, 'a', 'b') FROM products",
    "SELECT * FROM products WHERE name = 'DROP TABLE; DELETE'",
    'SELECT * FROM orders; LIMIT 50',
    'select 1;',
    'SELECT * FROM products -- delete everything',
  ]
  for (const s of ok) test(`allows: ${s}`, () => assert(typeof readOnlySql(s) === 'string'))

  const writes = [
    'DELETE FROM orders', 'DROP TABLE products', "INSERT INTO products VALUES (1,'x',1,'Food')", 'UPDATE products SET price = 0',
    "ATTACH DATABASE 'x.db' AS x", 'PRAGMA query_only = OFF', 'WITH t AS (SELECT 1) DELETE FROM orders', 'VACUUM',
    'CREATE TABLE x (a)', 'BEGIN', "SELECT load_extension('x')", "SELECT writefile('x', 'y')", "SELECT * FROM products; DELETE FROM orders",
    'REPLACE INTO products VALUES (1)', 'ALTER TABLE products ADD c', 'DETACH x',
  ]
  for (const s of writes) test(`refuses write: ${s}`, () => refused(s, true))

  const other = ['', '   ;', 'SELECT 1; SELECT 2', 'EXPLAIN SELECT 1', 'VALUES (1)', 'x'.repeat(5000)]
  for (const s of other) test(`refuses: ${s.slice(0, 30) || '(empty)'}`, () => refused(s))
  test('trailing semicolon trimmed', () => eq(readOnlySql('SELECT 1;'), 'SELECT 1'))
})
