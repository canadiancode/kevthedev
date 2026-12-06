/* Trusted Types for the education pages.

   The lesson pages' CSP will say `require-trusted-types-for 'script'; trusted-types default edu-html`.
   Then every HTML or script-URL sink (innerHTML, new Worker(string), ...) needs a value made by a policy.
   This file registers the two allowed policies. Import it first (ui.js and shell.js both do).

   edu-html  createHTML: a small allow-list sanitizer for the site's own copy (bold, italics, code, line
             breaks, a few classed spans, and links to this site or a short list of hosts). Everything
             else comes out as escaped text. Model output never goes through here: it is set with
             textContent. This is the safety net in case something ever does.
   default   catches sinks in code that doesn't use edu-html (third-party libraries):
             createHTML -> same sanitizer, createScriptURL -> same-origin or same-origin blob: only,
             createScript -> refused.

   The sanitizer is a tokenizer on purpose: DOMParser, <template> and innerHTML are sinks themselves. */

/** Tags that may appear, with the attributes each may carry. */
const TAGS = {
  b: ['class'], strong: [], i: [], em: [], code: [], br: [], mark: ['class'], span: ['class'],
  a: ['href', 'target', 'rel'],
}
const VOID = new Set(['br'])
/** class="" values the site's own copy uses (one class per element). */
const CLASSES = {
  span: new Set(['e-ws', 'ts-mono', 'ts-muted']),
  b: new Set(['d-star-k']),
  mark: new Set(['d-hl']),
}
/** Outside links the site's copy points at. Everything else must be same-site ("/..."). */
export const LINK_HOSTS = [
  { host: 'github.com', path: '/sql-js/' },
  { host: 'modelcontextprotocol.io', path: '' },
  { host: 'webmachinelearning.github.io', path: '' },
  { host: 'www.instagram.com', path: '' },
]

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escText = (s) => s.replace(/[&<>"']/g, (c) => ESC[c])

// One tag: <name attr="v" attr='v'> or </name>, optional "/" before ">". Unquoted values aren't allowed.
const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z][a-zA-Z0-9-]*\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*(\/?)>/y
const ATTR_RE = /([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')/g
const ENTITY_RE = /&(?:amp|lt|gt|quot|apos|nbsp|#39|#x27|#\d{1,5}|#x[0-9a-fA-F]{1,4});/y
const SAFE_PATH = /^[A-Za-z0-9\-._~/%?=#+:@!$()*,;]*$/ // no quotes, spaces, "&", backslash or "<>"

/** Is this href allowed? Same-site paths ("/x", not "//x") or https:// to a listed host. */
export function allowedHref(href) {
  if (typeof href !== 'string' || !href) return false
  if (href.startsWith('/')) return !href.startsWith('//') && SAFE_PATH.test(href)
  const m = href.match(/^https:\/\/([a-z0-9.-]+)(\/.*)?$/)
  if (!m) return false
  const path = m[2] || '/'
  if (!SAFE_PATH.test(path)) return false
  return LINK_HOSTS.some((h) => h.host === m[1] && (!h.path || path.startsWith(h.path)))
}

/** Check one tag's attributes. Returns the rebuilt attribute string, or null if anything isn't allowed. */
function cleanAttrs(name, raw) {
  const allowed = TAGS[name]
  const seen = {}
  let m
  ATTR_RE.lastIndex = 0
  while ((m = ATTR_RE.exec(raw))) {
    const k = m[1].toLowerCase()
    const v = m[2] ?? m[3] ?? ''
    if (!allowed.includes(k) || k in seen) return null
    seen[k] = v
  }
  if ('class' in seen && !CLASSES[name]?.has(seen.class)) return null
  if (name === 'a') {
    if (!allowedHref(seen.href)) return null
    if ('target' in seen && seen.target !== '_blank') return null
    if ('rel' in seen && !/^noopener( noreferrer)?$|^noreferrer( noopener)?$/.test(seen.rel)) return null
    let out = ` href="${seen.href}"`
    if (seen.target) out += ' target="_blank" rel="noopener noreferrer"'
    return out
  }
  return 'class' in seen ? ` class="${seen.class}"` : ''
}

/**
 * Strict allow-list sanitizer. Allowed markup is re-written in a normal form; everything else
 * (unknown tags, any other attribute, bad links, stray "<", unclosed or crossed tags) becomes escaped text.
 * @param {string} input
 * @returns {string} safe HTML
 */
export function sanitizeHTML(input) {
  const s = String(input ?? '')
  let out = ''
  const open = [] // stack of open tag names
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === '<') {
      TAG_RE.lastIndex = i
      const m = TAG_RE.exec(s)
      if (m) {
        const [whole, slash, rawName, attrs, selfClose] = m
        const name = rawName.toLowerCase()
        if (TAGS[name]) {
          if (slash) {
            // A closing tag must close the innermost open tag; otherwise it's text.
            if (!attrs && !selfClose && open[open.length - 1] === name) {
              open.pop()
              out += `</${name}>`
              i += whole.length
              continue
            }
          } else if (VOID.has(name)) {
            if (!attrs) { out += '<br>'; i += whole.length; continue }
          } else if (!selfClose && !(name === 'a' && open.includes('a'))) {
            const a = cleanAttrs(name, attrs)
            if (a != null) {
              open.push(name)
              out += `<${name}${a}>`
              i += whole.length
              continue
            }
          }
        }
      }
      out += '&lt;'
      i++
    } else if (c === '&') {
      ENTITY_RE.lastIndex = i
      const m = ENTITY_RE.exec(s)
      if (m) { out += m[0]; i += m[0].length } else { out += '&amp;'; i++ }
    } else if (c === '>') { out += '&gt;'; i++ }
    else if (c === '"') { out += '&quot;'; i++ }
    else if (c === '\0') { i++ }
    else { out += c; i++ }
  }
  while (open.length) out += `</${open.pop()}>`
  return out
}

/** Allow same-origin script URLs and blob: URLs made by this origin. */
export function allowedScriptURL(url, base = globalThis.location?.href) {
  try {
    const u = new URL(String(url), base)
    const origin = globalThis.location?.origin
    if (u.protocol === 'blob:') return new URL(u.pathname).origin === origin || u.origin === origin
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.origin === origin
  } catch {
    return false
  }
}

let eduPolicy = null
const tt = globalThis.trustedTypes
if (tt?.createPolicy) {
  try {
    eduPolicy = tt.createPolicy('edu-html', { createHTML: (s) => sanitizeHTML(s) })
  } catch (e) {
    console.warn('Trusted Types: edu-html policy not created', e)
  }
  try {
    tt.createPolicy('default', {
      createHTML: (s) => sanitizeHTML(s),
      createScriptURL: (u) => {
        if (allowedScriptURL(u)) return u
        throw new TypeError(`Blocked script URL: ${String(u).slice(0, 80)}`)
      },
      createScript: () => { throw new TypeError('Blocked: building scripts from strings is not allowed here.') },
    })
  } catch (e) {
    // Already made (module loaded twice in dev) or not allowed by the CSP.
    if (!/already exists/i.test(String(e?.message))) console.warn('Trusted Types: default policy not created', e)
  }
}

/** Safe HTML for an innerHTML sink: a TrustedHTML where Trusted Types exist, else the sanitized string. */
export function trustedHTML(s) {
  return eduPolicy ? eduPolicy.createHTML(String(s ?? '')) : sanitizeHTML(s)
}
