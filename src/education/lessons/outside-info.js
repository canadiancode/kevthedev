/* Shared bits for the "Reaching outside info" lessons (tool-calling, ask-a-database, mcp):
   the live-or-recorded runner, message cards, a safe calculator and a result table. */

import './outside-info.css'
import { h, button, textInput, examples as exampleChips, notice, modelText, promptBlocked } from '../ui.js'
import { checkPartial, clampInput } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import { createSession, replayMissing } from '../ai/replay.js'
import * as llm from '../ai/llm.js'

/**
 * The model card + recorded runs + ask box, wired the same way in all three lessons.
 * runLive(question, exampleKey, emit) does the live work and emits events; render(ev) draws them.
 * examples: [{ key, label }] (label is also the question).
 */
export function createRunner({ slug, badge, render, reset, runLive, examples, placeholder = 'Ask something…', contextWindow, lightModel }) {
  const recordBar = h('div')
  const session = createSession({ slug, render: (ev, ctx) => render(ev, ctx), recordBar })
  const state = { live: false, busy: false, mode: 'idle' }
  const status = h('p', { class: 'oi-status', 'aria-live': 'polite' })

  const card = consentCard({
    kind: 'model',
    replay: true,
    contextWindow,
    lightModel,
    onReady: (info) => {
      state.live = true
      badge.set('live', info.name)
      status.textContent = `${info.name} is ready. Ask anything, or pick an example.`
    },
    onReplay: () => {
      state.live = false
      badge.set('replay')
      status.textContent = 'Pick an example to watch a recorded run.'
    },
    onError: () => {
      state.live = false
      badge.set('idle')
    },
    onDeleted: () => {
      state.live = false
      badge.set('idle')
      status.textContent = ''
    },
  })

  const input = textInput({ rows: 1, placeholder })
  const go = button('Ask', { onClick: () => ask(input.value.trim()) })
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(input.value.trim()) })
  const chips = exampleChips(examples.map((x) => ({ label: x.label, value: x.key })), (key) => {
    const ex = examples.find((x) => x.key === key)
    input.value = ex.label
    ask(ex.label, ex.key)
  })
  const askEl = h('div', {}, h('div', { class: 'oi-ask' }, input, go), chips, status)

  async function ask(question, key = null) {
    if (!question || state.busy) return
    question = clampInput(question)
    // Output filter on the way in: a harmful prompt isn't sent to the model.
    const bad = promptBlocked(question)
    if (bad) { status.replaceChildren(bad); return }
    if (!key) key = examples.find((x) => x.label.toLowerCase() === question.toLowerCase())?.key || null
    state.busy = true
    go.disabled = true
    try {
      if (state.live) {
        reset(question)
        const m = llm.current()
        const emit = session.startLive({ example: key || 'custom', model: m.key, modelLabel: m.label, input: { question } })
        status.textContent = `Running live on your device with ${m.label}…`
        try {
          await runLive(question, emit)
        } catch (err) {
          emit('error', { error: llm.ERROR_TEXT[err.kind] && err.kind !== 'other' ? llm.ERROR_TEXT[err.kind] : String(err.message || err) })
          if (['oom', 'device-lost', 'crashed'].includes(err.kind)) { state.live = false; badge.set('idle') }
        }
        session.endLive()
        status.textContent = `Ran live on your device with ${m.label}.`
      } else if (key) {
        reset(question)
        status.textContent = 'Loading the recorded run…'
        const meta = await session.play(key)
        if (!meta) {
          status.replaceChildren(replayMissing({ canGoLive: true }))
        } else if (!meta.aborted) {
          badge.set('replay', meta.modelLabel)
          const when = meta.recordedAt ? new Date(meta.recordedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''
          status.textContent = `Recorded run: ${meta.modelLabel}, ${meta.device}${when ? `, recorded ${when}` : ''}. Load the model above to run it yourself.`
        }
      } else {
        status.replaceChildren(notice('info', 'To ask your own question, load the model above (it runs on your device). Or pick an example to watch a recorded run.'))
      }
    } finally {
      state.busy = false
      go.disabled = false
    }
  }

  return { card, session, recordBar, askEl, input, ask, state, status }
}

/** One message card in a back-and-forth log. kind: 'app' | 'model' | 'code'. */
export function flow(kind, who, ...children) {
  const body = h('div', {}, ...children)
  const el = h('div', { class: `oi-flow is-${kind}` }, h('span', { class: 'oi-who', text: who }), body)
  return { el, body }
}

/** Raw text (JSON, model output) in a small monospace box. Always textContent. */
export function raw(text, { err = false } = {}) {
  const pre = h('pre', { class: `oi-raw${err ? ' is-err' : ''}` })
  pre.textContent = typeof text === 'string' ? text : JSON.stringify(text, null, 2)
  return pre
}

/**
 * Model-written (or model-influenced) raw text, run through the output filter first.
 * partial: still streaming. Returns the <pre>; check pre.classList.contains('is-blocked').
 */
export function modelRaw(text, { err = false, partial = false } = {}) {
  const pre = h('pre', { class: `oi-raw${err ? ' is-err' : ''}` })
  modelText(pre, typeof text === 'string' ? text : JSON.stringify(text, null, 2), { partial })
  return pre
}

/**
 * For a live llm.chat/llm.json call: pass `signal` to the call and `push(delta)` from onToken.
 * Once the text so far trips the output filter, the call is aborted and `blocked` holds the category.
 */
export function liveGuard() {
  const ctrl = new AbortController()
  let soFar = ''
  const g = {
    signal: ctrl.signal,
    blocked: null,
    push(d) {
      if (g.blocked) return false
      soFar += d
      const r = checkPartial(soFar)
      if (!r.ok) { g.blocked = r.category; ctrl.abort() }
      return !g.blocked
    },
  }
  return g
}

/** Collapsible raw block. */
export function rawDetails(summary, text) {
  return h('details', { class: 'e-details' }, h('summary', { text: summary }), raw(text))
}

export const pretty = (o) => (typeof o === 'string' ? o : JSON.stringify(o, null, 2))
export const secs = (ms) => `${(ms / 1000).toFixed(1)} s`

/** A result table. Numbers that aren't whole get two decimals, like the local lesson. */
export function table(cols, rows) {
  const fmt = (v) => (v == null ? 'NULL' : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v))
  return h('div', { class: 'oi-table-wrap' },
    h('table', { class: 'oi-table' },
      h('thead', {}, h('tr', {}, cols.map((c) => h('th', { text: c })))),
      h('tbody', {}, rows.map((r) => h('tr', {}, r.map((v) => h('td', { text: fmt(v) })))))))
}

/* Safe calculator: numbers and + - * / % ** ( ) only. A port of safe_calc() from the local lesson
   (a tiny parser, never eval). Commas and $ are ignored, like the original. */
export function safeCalc(expr) {
  const s = String(expr ?? '').replace(/[,$]/g, '')
  if (s.length > 200) throw new Error('the expression is too long (200 characters at most)')
  let i = 0
  const ws = () => { while (s[i] === ' ' || s[i] === '\t') i++ }
  const fail = () => { throw new Error('only numbers and + - * / % ** ( ) are allowed') }
  function primary() {
    ws()
    if (s[i] === '(') {
      i++
      const v = sum()
      ws()
      if (s[i] !== ')') fail()
      i++
      return v
    }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i))
    if (!m) fail()
    i += m[0].length
    return parseFloat(m[0])
  }
  function unary() {
    ws()
    if (s[i] === '-') { i++; return -unary() }
    if (s[i] === '+') { i++; return unary() }
    return power()
  }
  function power() {
    let base = primary()
    ws()
    // "17.5% * 2340" or "(1 + 5%)": a % with nothing to take the remainder by is a percent sign.
    // "10 % 3" (a number or bracket after it) stays the remainder.
    if (s[i] === '%' && /^\s*([*/)]|$)/.test(s.slice(i + 1))) {
      i++
      base /= 100
      ws()
    }
    if (s[i] === '*' && s[i + 1] === '*') {
      i += 2
      const exp = unary()
      if (Math.abs(exp) > 100) throw new Error('exponent too large')
      return base ** exp
    }
    return base
  }
  function product() {
    let v = unary()
    for (;;) {
      ws()
      const c = s[i]
      if (c === '*' && s[i + 1] !== '*') { i++; v *= unary() }
      else if (c === '/') {
        i++
        const d = unary()
        if (d === 0) throw new Error('division by zero')
        v /= d
      } else if (c === '%') {
        i++
        const d = unary()
        if (d === 0) throw new Error('modulo by zero')
        v = ((v % d) + d) % d // Python's % (sign follows the divisor)
      } else return v
    }
  }
  function sum() {
    let v = product()
    for (;;) {
      ws()
      if (s[i] === '+') { i++; v += product() }
      else if (s[i] === '-') { i++; v -= product() }
      else return v
    }
  }
  const v = sum()
  ws()
  if (i < s.length) fail()
  if (!Number.isFinite(v)) throw new Error('the result is too large')
  return Math.round(v * 1e6) / 1e6
}
