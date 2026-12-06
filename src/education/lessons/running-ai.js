/* Small helpers shared by the "Running AI at home" lessons (model-size, will-it-fit, local-vs-cloud).
   Not a lesson page itself. */

import './running-ai.css'
import { h } from '../ui.js'

/**
 * A row of buttons where one is selected.
 * options: [{ value, label, title? }]. Returns { el, set(value) }.
 */
export function seg(label, options, value, onPick) {
  const btns = new Map()
  const el = h('div', { class: 'ra-seg', role: 'group', 'aria-label': label }, label ? h('span', { class: 'ra-seg-k', text: label }) : null)
  const set = (v) => {
    value = v
    for (const [val, b] of btns) {
      b.classList.toggle('is-on', val === v)
      b.setAttribute('aria-pressed', String(val === v))
    }
  }
  for (const o of options) {
    const b = h('button', { type: 'button', title: o.title || null, onclick: () => { set(o.value); onPick(o.value) } }, o.label)
    btns.set(o.value, b)
    el.append(b)
  }
  set(value)
  return { el, set }
}

/** A colored verdict banner. kind: 'good' | 'warn' | 'bad'. title and text are plain text. */
export function verdict(kind, title, text = '') {
  return h('div', { class: `ra-verdict is-${kind}` }, h('b', { text: title }), text ? h('p', { text }) : null)
}

/** 13.456 -> "13.5 GB", 0.25 -> "250 MB" */
export function fmtGB(gb) {
  if (gb < 1) return `${Math.round(gb * 1000)} MB`
  if (gb < 100) return `${gb.toFixed(1).replace(/\.0$/, '')} GB`
  return `${Math.round(gb)} GB`
}

/** "0.5B" -> 0.5 */
export const paramsOf = (s) => parseFloat(String(s))

/** Weight memory in GB: billions of parameters × bits ÷ 8. */
export const weightsGB = (billions, bits) => (billions * bits) / 8

/** A labelled number input (for calculators). Returns { el, input }. */
export function numberField(label, value, { step = 'any', min = 0, onInput } = {}) {
  const input = h('input', { type: 'number', class: 'e-input', step, min, inputmode: 'decimal' })
  input.value = String(value)
  input.addEventListener('input', () => onInput?.(Math.max(0, +input.value || 0)))
  return { el: h('label', { class: 'e-slider' }, h('span', { text: label }), input), input }
}
