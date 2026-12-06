/* Shared bits for the Trust & accuracy and Security lessons: switches, result banners, the
   live-or-recorded model card, streaming helpers and the made-up laptop spec sheet. */

import './trust-security.css'
import { h, aiText } from '../ui.js'
import { checkPartial } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import * as llm from '../ai/llm.js'
import SPEC_TEXT from './data/laptop-specs.md?raw'

export { SPEC_TEXT }

/** A labelled on/off switch. Returns { el, input }. */
export function sw(label, sub, { checked = false, onChange, danger = false } = {}) {
  const input = h('input', { type: 'checkbox', checked })
  input.addEventListener('change', () => onChange?.(input.checked))
  const el = h('label', { class: `ts-switch${danger ? ' is-danger' : ''}` },
    input,
    h('span', { class: 'ts-switch-ui', 'aria-hidden': 'true' }),
    h('span', { class: 'ts-switch-text' }, h('b', { text: label }), sub ? h('span', { html: sub }) : null))
  return { el, input }
}

/** Big result line. kind: 'good' | 'warn' | 'bad'. title/text are trusted copy (or pass nodes). */
export function banner(kind, title, text = '') {
  return h('div', { class: `ts-banner is-${kind}`, role: 'status' }, h('b', { text: title }), text ? h('p', { text }) : null)
}

export const pill = (kind, text) => h('span', { class: `ts-pill is-${kind}`, text })

/**
 * The model card for a lesson: checks if a recording of `replayExample` exists, then shows the consent card.
 * Returns an element to put in the page right away.
 */
export function modelCard({ session, replayExample, badge, onReady, onReplay, onGone }) {
  const slot = h('div')
  ;(async () => {
    const has = replayExample ? (await session.available(replayExample)).length > 0 : false
    const card = consentCard({
      kind: 'model',
      replay: has,
      onReady: (info) => {
        badge.set('live', info.label || info.name)
        onReady?.(info)
      },
      onReplay: () => {
        badge.set('replay')
        onReplay?.()
      },
      onError: (err) => {
        badge.set(has ? 'replay' : 'idle')
        onGone?.(err)
      },
      onDeleted: () => {
        badge.set('idle')
        onGone?.()
      },
    })
    slot.replaceChildren(card.el)
  })()
  return slot
}

export const isLive = () => !!llm.current()

/**
 * Collect streamed tokens and emit them in small batches (every ~90 ms), so recordings stay small
 * and replays still look like streaming. Returns { onToken, flush, blocked }.
 * The text so far runs through the output filter: once it trips, nothing more is emitted and
 * `controller` (pass the AbortController whose signal went to llm.chat) is aborted so the model stops.
 */
export function tokenBatcher(emit, data, { controller = null } = {}) {
  let buf = ''
  let last = 0
  let soFar = ''
  const b = {
    blocked: null,
    flush: () => {
      if (buf && !b.blocked) emit('tok', { ...data, text: buf })
      buf = ''
      last = performance.now()
    },
    onToken: (d) => {
      if (b.blocked) return
      soFar += d
      const r = checkPartial(soFar)
      if (!r.ok) {
        b.blocked = r.category
        buf = ''
        try { controller?.abort() } catch { /* already stopped */ }
        return
      }
      buf += d
      if (performance.now() - last > 90) b.flush()
    },
  }
  return b
}

/** The error to show when a live run fails. If the model is gone, the page offers the recording. */
export function runError(err) {
  const text = llm.ERROR_TEXT[err?.kind] || err?.message || 'Something went wrong running the model.'
  return h('div', { class: 'e-notice is-error', role: 'alert' },
    `${text.replace(/,? so here is a recorded run instead\.?/, '.')} `,
    h('span', { class: 'ts-muted', text: `(${String(err?.message || '').slice(0, 300)})` }))
}

/** Lower-case, drop Markdown marks, squash spaces: so a quote matches even if spacing or ** differ. Port of education_more2.norm(). */
export function norm(t) {
  return String(t || '')
    .replace(/[*_`]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/^[ ."']+|[ ."']+$/g, '')
}

const STOP = new Set('a an and are as at be by can do does for from has have how i if in is it its me my of on or the this to was what when where which who why will with you your about much many long there it\'s does'.split(' '))
// Words people ask with that the spec sheet spells differently ("how much does it weigh?" vs "Weight").
const SAME = { weigh: 'weight', heavy: 'weight', heavier: 'weight', lighter: 'weight', big: 'size', large: 'size', dimension: 'size', thick: 'size', thin: 'size' }

/**
 * The spec sheet is about 4,800 tokens: too big for a small model's 4,096-token memory with room to answer.
 * Pick the sections that share the most words with the question, up to maxChars, in document order.
 * @returns {{text:string, sections:string[]}}
 */
export function specExcerpt(question, maxChars = 5200) {
  const [head, ...parts] = SPEC_TEXT.split(/\n(?=## )/)
  const words = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w) && w.length > 1).map((w) => w.replace(/(ies|es|s)$/, '')).map((w) => SAME[w] || w)
  const q = new Set(words(question))
  const scored = parts.map((p, i) => {
    const title = p.split('\n')[0]
    const ws = words(p)
    const tw = new Set(words(title))
    let score = 0
    for (const w of q) {
      if (tw.has(w)) score += 6
      score += Math.min(4, ws.filter((x) => x === w).length)
    }
    return { i, p, title: title.replace(/^##\s*/, ''), score: score / Math.sqrt(ws.length / 60 + 1) }
  })
  const picked = []
  let used = head.length
  for (const s of [...scored].sort((a, b) => b.score - a.score)) {
    if (s.score <= 0 && picked.length) break
    if (used + s.p.length > maxChars) continue
    picked.push(s)
    used += s.p.length
  }
  picked.sort((a, b) => a.i - b.i)
  return { text: [head.trim(), ...picked.map((s) => s.p.trim())].join('\n\n'), sections: picked.map((s) => s.title) }
}

/** Numbers and names in a text: the details most likely to be made up. */
export function details(text) {
  const out = new Set()
  for (const m of String(text).matchAll(/\d[\d,.]*\d|\d/g)) out.add(m[0].replace(/[.,]$/, ''))
  const COMMON = new Set(['The', 'This', 'That', 'In', 'It', 'He', 'She', 'They', 'However', 'As', 'A', 'An', 'I', 'If', 'There', 'These', 'Some', 'Its', 'His', 'Her', 'On', 'At', 'For', 'But', 'And', 'Yes', 'No', 'While', 'When', 'Here', 'What', 'Note', 'Unfortunately', 'Sorry', 'Also', 'Overall', 'You', 'We', 'My', 'Our', 'One', 'To', 'Of', 'With', 'Is', 'From', 'After', 'Before', 'During', 'Although', 'According', 'Their', "I'm", 'Can', 'Please', "It's", 'Let', "Let's", 'Sure', 'Thank', 'Thanks', "Here's", "There's", 'Was', 'Were', 'Are', 'Do', 'Does', 'Did', 'Will', 'Would', 'Could', 'Should', 'Then', 'So', 'Not', 'Now', 'Each', 'All', 'Any', 'Both', 'Most', 'Many', 'Based', 'Answer', 'Question', 'Source', 'Try', 'Yes', 'Hello', 'Hi', 'Certainly', 'Of', 'By', 'Unlike', 'Since', 'Because', 'First', 'Second', 'Third', 'Finally'])
  for (const m of String(text).matchAll(/\b[A-Z][a-zA-Z'’-]{2,}(?:\s+[A-Z][a-zA-Z'’-]{2,})*/g)) {
    const words = m[0].split(/\s+/).map((w) => w.replace(/['\u2019]s$/, '')).filter((w) => !COMMON.has(w))
    if (words.length) out.add(words.join(' '))
  }
  return [...out]
}

/**
 * Show a model reply as plain text (never HTML), filtered and labelled as AI-written.
 * @returns {{el:HTMLElement, body:HTMLElement, set(t:string, o?:{partial?:boolean}):void, append(t:string):void, value:string, blocked:string|null}}
 *   value: the raw text (use `blocked ? '' : value` before reusing it on the page).
 */
export const answerEl = (text = '') => aiText(text, { class: 'ts-answer' })
