// Tiny test harness for the education safety tests (no dependencies).
export const results = { pass: 0, fail: 0, failures: [] }
let current = ''

export function suite(name, fn) {
  current = name
  fn()
}

export function test(name, fn) {
  try {
    fn()
    results.pass++
  } catch (e) {
    results.fail++
    results.failures.push(`[${current}] ${name}: ${e.message}`)
  }
}

export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new Error(msg)
}

export function eq(a, b, msg = '') {
  if (a !== b) throw new Error(`${msg ? msg + ': ' : ''}expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`)
}
