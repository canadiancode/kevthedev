// Small UI helpers shared by the three layouts.
import gsap from 'gsap'

export function tweenNumber(el, to, format = (v) => Math.round(v), { duration = 0.9 } = {}) {
  const from = el._v ?? to
  const o = { v: from }
  gsap.killTweensOf(el._o || {})
  el._o = o
  el._v = to
  if (!isFinite(to)) { el.textContent = '—'; return }
  gsap.to(o, { v: to, duration, ease: 'power3.out', onUpdate: () => (el.textContent = format(o.v)) })
}

export function flash(el, dir) {
  if (!dir) return
  el.classList.remove('up', 'down')
  void el.offsetWidth
  el.classList.add(dir > 0 ? 'up' : 'down')
}

export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v
    // style via CSSOM, not the attribute: the site CSP (style-src without 'unsafe-inline') blocks style attributes
    else if (k === 'style') e.style.cssText = v
    else if (k === 'html') e.innerHTML = v
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (v !== false && v != null) e.setAttribute(k, v)
  }
  kids.flat().forEach((k) => k != null && e.append(k))
  return e
}

export const ICONS = {
  case: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="1.5"/><circle cx="12" cy="8" r="2.6"/><circle cx="12" cy="15.5" r="2.6"/></svg>',
  board: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="7" y="6" width="5" height="5"/><path d="M15 5v7M17 5v7M6 15h9M6 18h9"/></svg>',
  cpu: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M12 2v3M15 2v3M9 19v3M12 19v3M15 19v3M2 9h3M2 12h3M2 15h3M19 9h3M19 12h3M19 15h3"/></svg>',
  cooler: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 10c0-3 1-5 4-6M14 12c3 0 5 1 6 4M12 14c0 3-1 5-4 6M10 12c-3 0-5-1-6-4"/></svg>',
  ram: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="9" rx="1"/><path d="M5 16v3M8 16v3M11 16v3M14 16v3M17 16v3M5 10h3v3H5zM10 10h3v3h-3zM15 10h3v3h-3z"/></svg>',
  gpu: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="11" rx="1.5"/><circle cx="8" cy="11.5" r="3"/><circle cx="16" cy="11.5" r="3"/><path d="M4 17v3h8v-3"/></svg>',
  storage: '<svg viewBox="0 0 24 24"><rect x="2" y="8" width="20" height="8" rx="1"/><path d="M19 10v4M5 11h6M5 13h4"/></svg>',
  psu: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="1.5"/><circle cx="10" cy="12" r="4"/><path d="M17 9v6M13 2l-3 5h4l-3 5"/></svg>',
}

export function toast(container, msg, cls = '') {
  const t = h('div', { class: 'toast ' + cls }, msg)
  container.append(t)
  requestAnimationFrame(() => t.classList.add('in'))
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 500) }, 3400)
}

export const signed = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v))
