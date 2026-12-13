// Small UI helpers for Embedding Galaxy: the Basic/Standard/Engineer level state,
// and number formatting for vectors.
import { LEVELS } from './concepts.js'

// Level state, persisted, with listeners. Any button with [data-level] becomes a radio for it.
const KEY = 'eg-level'
let level = 'standard'
try { const l = localStorage.getItem(KEY); if (LEVELS.some((x) => x.key === l)) level = l } catch {}
const subs = new Set()
export const getLevel = () => level
export function setLevel(l) {
  if (!LEVELS.some((x) => x.key === l)) return
  level = l
  document.body.dataset.level = l
  for (const b of document.querySelectorAll('button[data-level]')) b.setAttribute('aria-checked', String(b.dataset.level === l))
  try { localStorage.setItem(KEY, l) } catch {}
  for (const f of subs) f(l)
}
export const onLevel = (f) => { subs.add(f); return () => subs.delete(f) }
export function bindLevelButtons(root = document) {
  for (const b of root.querySelectorAll('button[data-level]')) if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => setLevel(b.dataset.level)) }
  setLevel(level)
}
export function levelRadios(extraClass = '') {
  return `<div class="level ${extraClass}" role="radiogroup" aria-label="Detail level">${LEVELS.map((l) => `<button type="button" role="radio" data-level="${l.key}" aria-checked="${l.key === level}">${l.label}</button>`).join('')}</div>`
}

export const fmt = (x, d = 2) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(d)
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const $ = (id) => document.getElementById(id)
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
