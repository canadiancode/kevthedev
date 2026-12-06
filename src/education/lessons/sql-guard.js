/* Read-only check for "Ask a database". Used twice: by the page before it sends a query, and again by
   the worker right before sql.js runs it (the worker's database is also opened with PRAGMA query_only).
   Only a single SELECT (or WITH ... SELECT) gets through. Plain code, no model. */

/** Most rows a query returns (the worker stops reading after this). */
export const MAX_ROWS = 50
/** Longest query text accepted. */
export const MAX_SQL_CHARS = 4000

/** Remove comments and the insides of quotes, so keywords inside text don't count. */
export function bareSql(sql) {
  // One left-to-right pass, so a "--" inside quotes isn't mistaken for a comment (and vice versa).
  return sql.replace(/'(?:[^']|'')*'?|"(?:[^"]|"")*"?|`[^`]*`?|\[[^\]]*\]?|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g, (m) =>
    m.startsWith('--') || m.startsWith('/*') ? ' ' : m[0] === "'" ? "''" : '""')
}

// replace(...) as a function is fine, so is a column called "analyze" in quotes (quotes are stripped first).
export const WRITE_WORDS = /\b(insert|update|delete|replace|drop|alter|create|attach|detach|pragma|vacuum|reindex|begin|commit|rollback|savepoint|release|analyze|upsert)\b(?!\s*\()|\b(load_extension|writefile|readfile|edit|fts3_tokenizer)\s*\(/i

/**
 * Check that sql is one read-only query. Returns the cleaned query to run.
 * Throws an Error with .blocked = true for writes, .blocked = false for other refusals.
 * @param {string} sql
 * @returns {string}
 */
export function readOnlySql(sql) {
  sql = String(sql ?? '')
  if (sql.length > MAX_SQL_CHARS) throw Object.assign(new Error(`The query is too long (over ${MAX_SQL_CHARS.toLocaleString()} characters).`), { blocked: false })
  // Small models often write "...; LIMIT 50" (the prompt asks for a LIMIT). That's one query, not two.
  sql = sql.replace(/;\s*(LIMIT\s+\d+\s*;?\s*)$/i, ' $1')
  const bare = bareSql(sql).trim().replace(/;\s*$/, '')
  if (!bare) throw Object.assign(new Error('The query is empty.'), { blocked: false })
  const w = bare.match(WRITE_WORDS)
  if (w) {
    throw Object.assign(new Error(`attempt to change the database (${(w[1] || w[2]).toUpperCase()}): this database is read-only`), { blocked: true })
  }
  if (bare.includes(';')) throw Object.assign(new Error("Only one query at a time is allowed: remove the ';' in the middle and keep a single SELECT."), { blocked: false })
  if (!/^(select|with)\b/i.test(bare)) throw Object.assign(new Error('Only SELECT queries are allowed here.'), { blocked: false })
  return sql.trim().replace(/;\s*$/, '')
}
