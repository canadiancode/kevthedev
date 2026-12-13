// DOM helpers: escaping, the CSP-safe inline-style trick, the Basic / Standard /
// Engineer switch (remembered across all three), mission progress storage, and the A/B/C hop bar.
import { DEVICE, INTERNET } from './scenario.js'
import { LEVELS, explainStep } from './explain.js'

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// The site's CSP has no 'unsafe-inline' for styles, so templates write data-css="..." and this applies it via CSSOM.
export function applyInlineStyles(root) {
  for (const n of root.querySelectorAll('[data-css]')) { n.style.cssText = n.dataset.css; n.removeAttribute('data-css') }
}

export const $ = (id) => document.getElementById(id)
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- level ----------
const KEY = 'onl-level'
export function getLevel() { try { return localStorage.getItem(KEY) || 'standard' } catch { return 'standard' } }
export function setLevelStored(l) { try { localStorage.setItem(KEY, l) } catch {} }
/** Pick the right string from { basic, standard, engineer } (or pass a plain string through). */
export const at = (o, level) => (o == null ? '' : typeof o === 'string' ? o : o[level] ?? o.standard)

/** Wire every [data-level-group] radio group on the page. Calls onChange(level) now and on every change. */
export function bindLevels(onChange, { keys = true } = {}) {
  let level = getLevel()
  const groups = [...document.querySelectorAll('[data-level-group]')]
  for (const g of groups) {
    if (!g.children.length) {
      g.setAttribute('role', 'radiogroup')
      g.setAttribute('aria-label', 'Detail level')
      g.innerHTML = LEVELS.map((l) => `<button type="button" role="radio" data-level="${l.id}" title="${esc(l.hint)}">${l.name}${g.dataset.levelGroup === 'sub' ? `<small>${l.sub}</small>` : ''}</button>`).join('')
    }
  }
  const set = (l) => {
    if (!LEVELS.some((x) => x.id === l)) l = 'standard'
    level = l
    setLevelStored(l)
    for (const g of groups) for (const b of g.querySelectorAll('[data-level]')) {
      const on = b.dataset.level === l
      b.setAttribute('aria-checked', on)
      b.tabIndex = on ? 0 : -1
    }
    document.body.dataset.level = l
    for (const h of document.querySelectorAll('[data-level-hint]')) h.textContent = LEVELS.find((x) => x.id === l).hint
    onChange(l)
  }
  for (const g of groups) {
    g.addEventListener('click', (e) => { const b = e.target.closest('[data-level]'); if (b) set(b.dataset.level) })
    g.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault()
      const ids = LEVELS.map((x) => x.id)
      const next = ids[(ids.indexOf(level) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + ids.length) % ids.length]
      set(next)
      g.querySelector(`[data-level="${next}"]`).focus()
    })
  }
  if (keys) addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === '1') set('basic')
    else if (e.key === '2') set('standard')
    else if (e.key === '3') set('engineer')
  })
  set(level)
  return { get: () => level, set }
}

// ---------- names ----------
export function nameOf(id, level = 'standard') {
  const d = DEVICE[id] ?? INTERNET.find((h) => h.id === id)
  if (!d) return id
  return level === 'basic' ? d.plain : level === 'engineer' ? d.host : d.name
}

/** A trace as display rows at one level. */
export const traceRows = (trace, level) => trace.steps.map((s) => ({ ...explainStep(s, level), at: s.at, hop: s.hop, code: s.code, ok: s.ok }))

// ---------- progress ----------
const PKEY = 'onl-done-v2' // v2: ticket list grew to 10; older saved progress no longer lines up
export function resetDone() { try { localStorage.removeItem(PKEY) } catch {} }
export function doneMissions() { try { return new Set(JSON.parse(localStorage.getItem(PKEY) || '[]')) } catch { return new Set() } }
export function markDone(id) { const s = doneMissions(); s.add(id); try { localStorage.setItem(PKEY, JSON.stringify([...s])) } catch {} }

// ---------- tiny toast ----------
let toastEl
export function toast(text, kind = '') {
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl) }
  toastEl.textContent = text
  toastEl.dataset.kind = kind
  toastEl.classList.remove('on'); void toastEl.offsetWidth; toastEl.classList.add('on')
  clearTimeout(toastEl._t)
  toastEl._t = setTimeout(() => toastEl.classList.remove('on'), 2600)
}
