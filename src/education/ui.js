/* Small UI building blocks for lessons. Plain DOM, no framework. Styles live in lesson.css
   (classes start with "e-"). Every helper returns a real element (or an object with .el),
   so lessons can append them anywhere.

   Text from the user or a model always goes in through textContent or esc(), never raw HTML.
   Never use style="" attributes or <style> tags: the CSP blocks them. Set el.style.x in JS or add a class. */

/** Escape text for use inside an HTML string. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

/**
 * Create an element. h('button', { class: 'e-btn', onclick: fn }, 'Go')
 * attrs: class, text (textContent), html (trusted HTML only), on<event> handlers, dataset {}, anything else -> setAttribute.
 * children: strings (added as text) or nodes; null/false are skipped.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k === 'text') el.textContent = v
    else if (k === 'html') el.innerHTML = v
    else if (k === 'dataset') Object.assign(el.dataset, v)
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
    else if (v === true) el.setAttribute(k, '')
    else el.setAttribute(k, v)
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c))
  return el
}

/** Show spaces, newlines and tabs inside token text. Returns safe HTML. */
export function showWS(text) {
  return esc(text)
    .replace(/ /g, '<span class="e-ws">·</span>')
    .replace(/\n/g, '<span class="e-ws">↵</span>\n')
    .replace(/\t/g, '<span class="e-ws">→</span>')
}

// ---------------------------------------------------------------- Boxes

/** The "The idea" box at the top of a lesson. html is trusted (your own copy). */
export function ideaBox(html, label = 'The idea') {
  return h('div', { class: 'e-idea' }, h('span', { class: 'e-idea-k', text: label }), h('p', { html }))
}

/** The "Remember" box at the end of a lesson. items: trusted HTML strings. */
export function remember(items, label = 'Remember') {
  return h('div', { class: 'e-idea is-remember' }, h('span', { class: 'e-idea-k', text: label }), h('ul', {}, items.map((i) => h('li', { html: i }))))
}

/**
 * A numbered step card ("1 · Type anything"). Put the step's content in .body.
 * @returns {{el:HTMLElement, body:HTMLElement, meta:HTMLElement, explain:HTMLElement, setIdle(idle:boolean):void}}
 */
export function stage({ num, title, explain = '', meta = '' } = {}) {
  const metaEl = h('span', { class: 'e-stage-meta', text: meta })
  const explainEl = h('p', { class: 'e-stage-explain', html: explain })
  explainEl.hidden = !explain
  const body = h('div', { class: 'e-stage-body' })
  const el = h('section', { class: 'e-stage' },
    h('header', {}, num != null ? h('span', { class: 'e-stage-num', text: String(num) }) : null, h('h2', { text: title }), metaEl),
    explainEl,
    body)
  return { el, body, meta: metaEl, explain: explainEl, setIdle: (idle) => el.classList.toggle('is-idle', !!idle) }
}

/** A short message line. kind: 'info' | 'warn' | 'error' | 'ok'. html is trusted. */
export function notice(kind, html) {
  return h('div', { class: `e-notice is-${kind}`, role: kind === 'error' ? 'alert' : 'status', html })
}

/** A row of "label: value" stats. items: [{ value, label, big? , muted? }] */
export function stats(items) {
  const el = h('div', { class: 'e-stats' })
  const set = (list) => {
    el.replaceChildren(...list.map((s) => h('span', { class: [s.big && 'is-big', s.muted && 'is-muted'].filter(Boolean).join(' ') }, s.value != null ? h('b', { text: String(s.value) }) : null, s.value != null ? ' ' : '', s.label)))
  }
  set(items || [])
  return { el, set }
}

// ---------------------------------------------------------------- Controls

/** variant: 'primary' (copper) | 'ghost' (outline) | 'quiet' (text-like). */
export function button(label, { onClick, variant = 'primary', small = false, title, disabled = false } = {}) {
  return h('button', { type: 'button', class: `e-btn is-${variant}${small ? ' is-small' : ''}`, onclick: onClick, title, disabled }, label)
}

/** A row of example chips. list: strings or { label, value }. */
export function examples(list, onPick, { label = 'Try:' } = {}) {
  const el = h('div', { class: 'e-examples' }, label ? h('span', { class: 'e-examples-k', text: label }) : null)
  for (const item of list) {
    const value = typeof item === 'string' ? item : item.value
    const text = typeof item === 'string' ? item.split('\n')[0] : item.label
    el.append(h('button', { type: 'button', class: 'e-chip', onclick: () => onPick(value), title: value }, text))
  }
  return el
}

/**
 * Labelled range slider.
 * @returns {{el:HTMLElement, input:HTMLInputElement, value:number, set(v:number):void}}
 */
export function slider({ label, min = 0, max = 100, step = 1, value = 0, format = (v) => String(v), onInput } = {}) {
  const out = h('b', { text: format(value) })
  const input = h('input', { type: 'range', min, max, step, value })
  const el = h('label', { class: 'e-slider' }, h('span', {}, label, ': ', out), input)
  input.addEventListener('input', () => {
    out.textContent = format(+input.value)
    onInput?.(+input.value)
  })
  return {
    el,
    input,
    get value() { return +input.value },
    set(v) { input.value = v; out.textContent = format(+input.value) },
  }
}

/** Checkbox with a label. */
export function toggle(label, { checked = false, onChange } = {}) {
  const input = h('input', { type: 'checkbox', checked })
  input.addEventListener('change', () => onChange?.(input.checked))
  return { el: h('label', { class: 'e-toggle' }, input, ' ', label), input }
}

/** Text area or one-line input styled for lessons. */
export function textInput({ value = '', rows = 3, placeholder = '', mono = false, onInput } = {}) {
  const el = rows > 1 ? h('textarea', { class: `e-input${mono ? ' is-mono' : ''}`, rows, placeholder, spellcheck: 'false' }) : h('input', { class: `e-input${mono ? ' is-mono' : ''}`, placeholder, spellcheck: 'false' })
  el.value = value
  if (onInput) el.addEventListener('input', () => onInput(el.value))
  return el
}

// ---------------------------------------------------------------- Badges

/**
 * Says how the lesson is running: live on this device, a recorded run, or no model at all.
 * @returns {{el:HTMLElement, set(mode:'live'|'replay'|'idle'|'none', model?:string):void}}
 */
export function modeBadge(mode = 'idle', model = '') {
  const el = h('span', { class: 'e-badge' })
  const set = (m, name = '') => {
    el.className = `e-badge is-${m}`
    const what = { live: 'Live on your device', replay: 'Recorded run', idle: 'Not running yet', none: 'No model needed' }[m] || m
    el.replaceChildren(...[h('i', { 'aria-hidden': 'true' }), what, name && h('span', { class: 'e-badge-model', text: name })].filter(Boolean))
  }
  set(mode, model)
  return { el, set }
}

// ---------------------------------------------------------------- Text output

/**
 * Escaped, monospaced text block (prompts, raw output, JSON). Always uses textContent.
 * @returns {{el:HTMLElement, pre:HTMLElement, set(text:string):void, append(text:string):void}}
 */
export function codeView(text = '', { title = '', collapsible = false, copy = false } = {}) {
  const pre = h('pre', { class: 'e-code-pre' })
  pre.textContent = typeof text === 'string' ? text : JSON.stringify(text, null, 2)
  const head = title || copy ? h('figcaption', {}, h('span', { text: title })) : null
  if (copy && head) {
    const b = button('Copy', { variant: 'ghost', small: true, onClick: async () => {
      try { await navigator.clipboard.writeText(pre.textContent); b.textContent = 'Copied' } catch { b.textContent = 'Copy failed' }
      setTimeout(() => (b.textContent = 'Copy'), 1500)
    } })
    head.append(b)
  }
  const el = h('figure', { class: 'e-code' }, head, pre)
  if (collapsible) {
    el.classList.add('is-collapsible')
    const more = h('button', { type: 'button', class: 'e-code-more' }, 'Show all')
    more.addEventListener('click', () => { const open = el.classList.toggle('is-open'); more.textContent = open ? 'Show less' : 'Show all' })
    el.append(more)
  }
  return {
    el,
    pre,
    set: (t) => { pre.textContent = typeof t === 'string' ? t : JSON.stringify(t, null, 2) },
    append: (t) => { pre.textContent += t },
  }
}

/** Collapsible "raw" details block. */
export function details(summary, content) {
  const d = h('details', { class: 'e-details' }, h('summary', { text: summary }))
  d.append(content instanceof Node ? content : codeView(content).el)
  return d
}

// ---------------------------------------------------------------- Tokens

/**
 * Colored token chips. tokens: [{ ids:number[], text:string }] (tokenizer.tokenize() output).
 * @returns {HTMLElement}
 */
export function tokenChips(tokens, { showIds = false, empty = 'Type something above.' } = {}) {
  const el = h('div', { class: `e-tokens${showIds ? ' has-ids' : ''}` })
  if (!tokens.length) {
    el.append(h('p', { class: 'e-empty', text: empty }))
    return el
  }
  tokens.forEach((t, i) => {
    const title = `ID ${t.ids.join(', ')}${t.ids.length > 1 ? ` (${t.ids.length} tokens make this one character)` : ''}`
    if (!showIds) {
      el.append(h('span', { class: `e-tok c${i % 6}`, title, html: showWS(t.text) }))
      return
    }
    // With IDs: each chip is the token with its ID number underneath. Line breaks in the text
    // become a break between chips (the ↵ mark stays on the chip).
    el.append(h('span', { class: `e-tok c${i % 6}`, title },
      h('span', { class: 'e-tok-t', html: showWS(t.text).replace(/\n/g, '') }),
      h('span', { class: 'e-tok-id', text: t.ids.join('+') })))
    if (t.text.includes('\n')) el.append(h('span', { class: 'e-tok-br', 'aria-hidden': 'true' }))
  })
  return el
}

// ---------------------------------------------------------------- Charts

/**
 * Horizontal bars, e.g. next-token probabilities or search scores.
 * rows: [{ label, value (0..1 or any number), note?, highlight? }]
 * @returns {{el:HTMLElement, set(rows:any[]):void}}
 */
export function barChart(rows = [], { format = (v) => `${(v * 100).toFixed(1)}%`, max = null, onPick = null, showWhitespace = true } = {}) {
  const el = h('div', { class: 'e-bars' })
  const set = (list) => {
    const top = max ?? Math.max(...list.map((r) => r.value), 1e-9)
    el.replaceChildren(...list.map((r) => {
      const label = h('span', { class: 'e-bar-label', html: showWhitespace ? showWS(r.label) : esc(r.label) })
      // Width through CSSOM, not a style="" attribute: the CSP blocks inline style attributes.
      const fill = h('span', { class: 'e-bar-fill' })
      fill.style.width = `${Math.max(0.5, (r.value / top) * 100)}%`
      const row = h(onPick ? 'button' : 'div', { class: `e-bar${r.highlight ? ' is-hi' : ''}`, type: onPick ? 'button' : null, onclick: onPick ? () => onPick(r) : null },
        label,
        h('span', { class: 'e-bar-track' }, fill),
        h('span', { class: 'e-bar-value', text: format(r.value) }),
        r.note ? h('span', { class: 'e-bar-note', text: r.note }) : null)
      return row
    }))
  }
  set(rows)
  return { el, set }
}

/** A progress bar. set(0..1). */
export function progressBar() {
  const fill = h('span', { class: 'e-progress-fill' })
  const el = h('div', { class: 'e-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill)
  return {
    el,
    set(p) {
      const pct = Math.round(Math.max(0, Math.min(1, p)) * 100)
      fill.style.width = `${pct}%`
      el.setAttribute('aria-valuenow', String(pct))
    },
    /** Moving stripe for "working, but no number yet" (starting up, or busy after the download). */
    busy(on) {
      el.classList.toggle('is-busy', on)
      if (on) el.removeAttribute('aria-valuenow')
    },
  }
}

/** Small spinning circle that says "working on it". */
export function spinner() {
  return h('span', { class: 'e-spinner', 'aria-hidden': 'true' })
}

// ---------------------------------------------------------------- Chat

/**
 * A chat bubble. role: 'user' | 'assistant' | 'system' | 'tool'. Text is set with textContent.
 * @returns {{el:HTMLElement, text:HTMLElement, set(t:string):void, append(t:string):void, setMeta(t:string):void, setThinking(t:string):void}}
 */
export function chatBubble(role, text = '', { name = '', meta = '' } = {}) {
  const who = name || { user: 'You', assistant: 'AI', system: 'Instructions', tool: 'Tool' }[role] || role
  const body = h('div', { class: 'e-bubble-text' })
  body.textContent = text
  const metaEl = h('span', { class: 'e-bubble-meta', text: meta })
  let thinkEl = null
  const el = h('div', { class: `e-bubble is-${role}` }, h('div', { class: 'e-bubble-head' }, h('b', { text: who }), metaEl), body)
  return {
    el,
    text: body,
    set: (t) => { body.textContent = t },
    append: (t) => { body.textContent += t },
    setMeta: (t) => { metaEl.textContent = t },
    setThinking: (t) => {
      if (!thinkEl) {
        thinkEl = h('details', { class: 'e-bubble-think' }, h('summary', { text: 'What it was thinking' }), h('div'))
        el.insertBefore(thinkEl, body)
      }
      thinkEl.lastChild.textContent = t
    },
  }
}

/** Wait helper for animations and replays. */
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
