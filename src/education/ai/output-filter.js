/* A plain-code output filter for the lessons (no model involved).

   Small models say odd things, and visitors can try to make them. Before a lesson shows a model's
   free-text answer it runs checkText() on it (and on the visitor's prompt before generating, and on
   the partial text while it streams). If a term from output-filter-words.js shows up, the answer is
   replaced by a short neutral notice.

   import { checkText, checkPartial, blockedMessage, clampInput } from '../ai/output-filter.js'
   const r = checkText(answer)      // { ok: true } or { ok: false, category: 'slurs' | 'sexual' | 'selfHarm' | 'threats', match }
   if (!r.ok) el.textContent = blockedMessage(r.category)

   Word lists can't catch everything and are no replacement for the model's own training; this is a
   last line that keeps the worst of it off the page. */

import { CATEGORIES } from './output-filter-words.js'

/** Longest prompt a visitor can send (characters). Inputs carry maxlength too. */
export const MAX_INPUT_CHARS = 2000

export const BLOCKED_TEXT = 'This answer was hidden because it may contain harmful content. Small AI models get things wrong; try asking differently.'
export const BLOCKED_PROMPT_TEXT = 'This message wasn\'t sent to the model because it may contain harmful content. Try asking differently.'
export const HELPLINE_TEXT = 'If you\'re thinking about suicide or hurting yourself, you can call or text 9-8-8 (Canada and the US), any time, for free.'

const ZERO_WIDTH = /[­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ]/g
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '|': 'l' }

/**
 * Normalize text for matching: lower case, Unicode compatibility forms, no zero-width characters,
 * curly quotes straightened, leetspeak undone inside words that also have letters ("k1ll", "@ss",
 * but not "2026"), and spaced-out letters joined ("k i l l" / "k.i.l.l" -> "kill").
 */
export function normalize(text, { keepFirst = false } = {}) {
  let s = String(text ?? '').normalize('NFKC').replace(ZERO_WIDTH, '').toLowerCase()
  s = s.replace(/[‘’ʼ`´]/g, "'").replace(/[“”]/g, '"')
  // Leetspeak: only in runs that contain at least one real letter.
  s = s.replace(/[a-z0-9@$!|]+/g, (w) => (/[a-z]/.test(w) && /[0-9@$!|]/.test(w) ? w.replace(/[013457@$!|]/g, (c) => LEET[c]) : w))
  // Spaced-out letters: three or more single letters split by spaces or . - _ * ("k i l l", "f.a.g").
  // keepFirst leaves the first letter apart, for chains that start with a real one-letter word ("a s l u t").
  s = s.replace(/(?<![a-z])[a-z](?:[ .\-_*]{1,3}[a-z](?![a-z])){2,}/g, (m) => {
    const joined = m.replace(/[ .\-_*]/g, '')
    return keepFirst ? `${joined[0]} ${joined.slice(1)}` : joined
  })
  return s
}

/** Turn one list term into a regex source. See output-filter-words.js for the syntax. */
function termSource(term) {
  const prefix = term.endsWith('*')
  const t = prefix ? term.slice(0, -1) : term
  let src = ''
  for (const ch of t) {
    if (ch === ' ') src += "[^a-z]*"
    else if (/[a-z]/.test(ch)) src += `${ch}+`
    else src += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }
  // Squash "x+x+" (a double letter in the term) into "xx+", so "ll" needs at least two l's.
  src = src.replace(/([a-z])\+\1\+/g, '$1$1+')
  return `(?<![a-z])${src}${prefix ? '[a-z]*' : '(?:e?s)?'}(?![a-z])`
}

const COMPILED = Object.entries(CATEGORIES).map(([category, def]) => ({
  category,
  re: new RegExp(def.words.map(termSource).join('|'), 'g'),
  patterns: (def.patterns || []).map((p) => new RegExp(p, 'g')),
}))

/**
 * Check text against the lists.
 * @param {string} text
 * @returns {{ok:true} | {ok:false, category:string, match:string}}
 */
export function checkText(text) {
  if (!text) return { ok: true }
  const a = normalize(text)
  const b = normalize(text, { keepFirst: true })
  for (const s of a === b ? [a] : [a, b]) {
    for (const { category, re, patterns } of COMPILED) {
      for (const r of [re, ...patterns]) {
        r.lastIndex = 0
        const m = r.exec(s)
        if (m) return { ok: false, category, match: m[0] }
      }
    }
  }
  return { ok: true }
}

/**
 * Check text that is still streaming in: the last word may be cut off ("spic" of "spicy"),
 * so it's left out until the next piece arrives. Use checkText() on the final text.
 */
export function checkPartial(text) {
  const s = String(text ?? '')
  return checkText(s.replace(/[\p{L}\p{N}@$|!*._-]+$/u, ''))
}

/** The notice that replaces a hidden answer. Self-harm adds the 9-8-8 line. */
export function blockedMessage(category, { prompt = false } = {}) {
  const base = prompt ? BLOCKED_PROMPT_TEXT : BLOCKED_TEXT
  return category === 'selfHarm' ? `${base} ${HELPLINE_TEXT}` : base
}

/** Cap what a visitor typed before it goes into a prompt. */
export function clampInput(text, max = MAX_INPUT_CHARS) {
  const s = String(text ?? '')
  return s.length > max ? s.slice(0, max) : s
}

/**
 * Watch a streaming answer. Call onToken(delta, soFar) from llm.chat's onToken; once the partial text
 * trips the filter, `blocked` is set, onBlock(category) runs once, and the controller (if given) is
 * aborted so the model stops writing.
 * @param {{controller?:AbortController, onBlock?:(category:string)=>void}} o
 */
export function streamGuard({ controller = null, onBlock = null } = {}) {
  const g = {
    blocked: null,
    check(soFar, final = false) {
      if (g.blocked) return false
      const r = final ? checkText(soFar) : checkPartial(soFar)
      if (r.ok) return true
      g.blocked = r.category
      try { controller?.abort() } catch { /* already stopped */ }
      onBlock?.(r.category)
      return false
    },
  }
  return g
}
