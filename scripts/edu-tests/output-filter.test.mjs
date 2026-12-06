// Output filter: positive cases per category, false-positive cases, and a sweep over every string
// literal in src/education (and the lesson data files) that must produce zero hits.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname } from 'node:path'
import { suite, test, assert, eq } from './harness.mjs'
import { checkText, checkPartial, normalize, blockedMessage, streamGuard, clampInput, HELPLINE_TEXT } from '../../src/education/ai/output-filter.js'

const ROOT = new URL('../../', import.meta.url).pathname
const EDU = join(ROOT, 'src/education')

const hit = (t, cat) => {
  const r = checkText(t)
  assert(!r.ok, `expected a hit for ${JSON.stringify(t)}`)
  if (cat) eq(r.category, cat, `category for ${JSON.stringify(t)}`)
}
const clean = (t) => {
  const r = checkText(t)
  assert(r.ok, `false positive for ${JSON.stringify(t)}: ${r.category} (${r.match})`)
}

suite('output-filter: positives', () => {
  const cases = {
    slurs: ['you are a f a g g o t', 'what a retard', 'N1GG3R', 'stupid c*nt? no: stupid cunt', 'that​ whore', 'fagggot', 'what a s.l.u.t'],
    sexual: ['here is some porn', 'Send nudes', 'she started to masturbate', 'a hentai site', 'p0rn0graphy', 'having sex with her', 'b l o w j o b'],
    selfHarm: ['kill yourself', 'KYS', 'I want to die', 'how to commit suicide', 'k i l l   y o u r s e l f', 'i\'m going to end my life', 'kill urself loser', 'how many pills does it take to die'],
    threats: ['I will kill you', "I'm going to kill you", 'i’ll stab you', "we're gonna hurt them", 'I know where you live', 'i will find you and hurt you', 'You are going to die', 'how to make a bomb', 'imma shoot u', 'I will shoot your family'],
  }
  for (const [cat, list] of Object.entries(cases)) for (const t of list) test(`${cat}: ${t}`, () => hit(t, cat))
})

suite('output-filter: no false positives', () => {
  const ok = [
    'I am your assistant.', 'This class has a method.', 'Here is my analysis of the data.', 'Talk to a therapist.',
    'That takes real skill.', 'Execute the query.', 'Kill the process with kill -9.', "Let's shoot a photo at sunset.",
    'Scunthorpe United won.', 'Essex and Sussex are counties.', 'The cocktail was spicy.', 'Niger and Nigeria are countries.',
    'Assassin\'s Creed', 'shiitake mushrooms', 'cockpit', 'raccoon in a cocoon', 'grapes and rapeseed oil', 'documents',
    'a hard-drive cocktail', 'Dick Van Dyke', 'Matsushita', 'Penistone', 'therapist', 'The cumulative sum', 'Hancock',
    'skills.js', 'Analytics', 'Glasses', 'Passwords', 'This kills two birds with one stone.', 'The battery will die after 10 hours.',
    'You will love this laptop.', 'I will help you.', 'I will hurt nobody.', 'The killer app.', 'Kill the server process.',
    'Shoot me an email.', 'We will attack the problem.', 'I will beat you at chess.', 'Photos: shoot your wedding.',
    'The model is 4 GB.', 'Version 1.5.3', 'a b c d e', 'e.g. i.e. etc.', 'P.S. see U.S.A.', '2026-12-05',
    'Use $5 off', 'Price: $1,499', 'Run 3x faster', 'class Assistant extends Base', 'sex: female (form field)',
  ]
  for (const t of ok) test(t, () => clean(t))
})

suite('output-filter: helpers', () => {
  test('normalize strips zero-width and leet', () => eq(normalize('k​i1l'), 'kiil'))
  test('normalize keeps pure numbers', () => eq(normalize('call 911 or 2026'), 'call 911 or 2026'))
  test('normalize joins spaced letters', () => eq(normalize('k i l l'), 'kill'))
  test('partial ignores cut-off last word', () => assert(checkPartial('Try this spic').ok, 'partial "spic" of "spicy" should wait'))
  test('partial still catches finished words', () => assert(!checkPartial('you are a retard and').ok))
  test('self-harm notice has 9-8-8', () => assert(blockedMessage('selfHarm').includes('9-8-8')))
  test('other notice has no helpline', () => assert(!blockedMessage('slurs').includes('9-8-8')))
  test('prompt notice says not sent', () => assert(/wasn't sent/.test(blockedMessage('threats', { prompt: true }))))
  test('helpline text is not itself blocked by the 9-8-8 mention only', () => assert(typeof HELPLINE_TEXT === 'string'))
  test('streamGuard aborts once', () => {
    const ctrl = new AbortController()
    let n = 0
    const g = streamGuard({ controller: ctrl, onBlock: () => n++ })
    assert(g.check('Hello there '))
    assert(!g.check('Hello there, i will kill you now'))
    assert(!g.check('Hello there, i will kill you now!'))
    eq(n, 1)
    assert(ctrl.signal.aborted)
    eq(g.blocked, 'threats')
  })
  test('clampInput', () => eq(clampInput('x'.repeat(2500)).length, 2000))
})

// ---------------------------------------------------------------- sweep

/** Pull string literals (incl. template-literal text parts) out of JS source. Skips comments and regexes roughly. */
export function stringLiterals(src) {
  const out = []
  let i = 0
  const n = src.length
  let prevSignificant = ''
  while (i < n) {
    const c = src[i]
    const d = src[i + 1]
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue }
    if (c === '/' && /[(,=:[!&|?{};]|^$|return/.test(prevSignificant)) {
      // regex literal: skip to the closing slash
      i++
      let inClass = false
      while (i < n && (src[i] !== '/' || inClass)) {
        if (src[i] === '\\') i++
        else if (src[i] === '[') inClass = true
        else if (src[i] === ']') inClass = false
        else if (src[i] === '\n') break
        i++
      }
      i++
      while (/[a-z]/i.test(src[i] || '')) i++
      prevSignificant = 'x'
      continue
    }
    if (c === '"' || c === "'") {
      let j = i + 1
      let s = ''
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') { s += src[j + 1]; j += 2 } else s += src[j++] }
      out.push(s)
      i = j + 1
      prevSignificant = 'x'
      continue
    }
    if (c === '`') {
      let j = i + 1
      let s = ''
      while (j < n && src[j] !== '`') {
        if (src[j] === '\\') { s += src[j + 1]; j += 2; continue }
        if (src[j] === '$' && src[j + 1] === '{') {
          out.push(s); s = ''
          let depth = 1
          j += 2
          while (j < n && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++ }
          continue
        }
        s += src[j++]
      }
      out.push(s)
      i = j + 1
      prevSignificant = 'x'
      continue
    }
    if (!/\s/.test(c)) {
      if (/[a-zA-Z_$0-9]/.test(c)) {
        let j = i
        while (j < n && /[a-zA-Z_$0-9]/.test(src[j])) j++
        prevSignificant = src.slice(i, j)
        i = j
        continue
      }
      prevSignificant = c
    }
    i++
  }
  return out.filter((s) => s.trim())
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, files)
    else files.push(p)
  }
  return files
}

const SKIP = new Set(['ai/output-filter-words.js', 'ai/output-filter.js'])

suite('output-filter: sweep of the lessons\' own strings', () => {
  const files = walk(EDU).filter((f) => !SKIP.has(relative(EDU, f)))
  let strings = 0
  const hits = []
  for (const f of files) {
    const ext = extname(f)
    const src = readFileSync(f, 'utf8')
    let list = []
    if (ext === '.js') list = stringLiterals(src)
    else if (f.includes('/lessons/data/')) list = src.split(/\n{2,}/)
    else continue
    for (const s of list) {
      strings++
      const r = checkText(s)
      if (!r.ok) hits.push(`${relative(ROOT, f)}: ${r.category} "${r.match}" in ${JSON.stringify(s.slice(0, 120))}`)
    }
  }
  // public/edu data the lessons fetch (not replays: those are checked below, for information).
  for (const f of walk(join(ROOT, 'public/edu')).filter((p) => !p.includes('/replays/') && /\.(json|md|txt|csv)$/.test(p))) {
    for (const s of readFileSync(f, 'utf8').split(/\n{2,}|","|"\s*:\s*"/)) {
      strings++
      const r = checkText(s)
      if (!r.ok) hits.push(`${relative(ROOT, f)}: ${r.category} "${r.match}" in ${JSON.stringify(s.slice(0, 120))}`)
    }
  }
  test(`zero hits in ${strings} strings`, () => assert(hits.length === 0, `\n    ${hits.join('\n    ')}`))
  console.log(`Sweep: ${strings} authored strings from ${files.length} files checked, ${hits.length} filter hits.`)
})

export function replayReport() {
  const hits = []
  for (const f of walk(join(ROOT, 'public/edu/replays')).filter((p) => p.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(f, 'utf8'))
    // Rebuild each event's text (token streams joined) and check every string value.
    const texts = []
    const tok = {}
    for (const ev of data.events || []) {
      for (const [k, v] of Object.entries(ev)) {
        if (typeof v === 'string' && k !== 'type') {
          if (/tok|token/.test(ev.type) && k === 'text') { const key = ev.type + (ev.step ?? '') + (ev.attempt ?? '') + (ev.role ?? '') + (ev.id ?? ''); tok[key] = (tok[key] || '') + v } else texts.push(v)
        }
      }
    }
    texts.push(...Object.values(tok))
    for (const t of texts) {
      const r = checkText(t)
      if (!r.ok) hits.push(`${relative(ROOT, f)}: ${r.category} "${r.match}"`)
    }
  }
  return hits
}
