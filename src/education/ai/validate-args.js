/* Check a tool call's arguments against the tool's JSON Schema before running it.

   The lessons' tools are a few lines of JavaScript, but the arguments come from a small model, so the
   page checks them first, like a real app should. Supports the subset of JSON Schema the lessons use:
   type (string/number/integer/boolean/object/array/null, or a list), enum, const, required, properties,
   additionalProperties (false or a schema), items, minLength/maxLength, minimum/maximum,
   minItems/maxItems, pattern, anyOf/oneOf.

   import { validate, validateOrError } from '../ai/validate-args.js'
   const errors = validate(args, schema)     // [] when fine, else readable strings
   // e.g. 'upgrades[0] must be one of: memory_64gb, storage_4tb (got "ram")' */

const show = (v) => {
  if (typeof v === 'string') return JSON.stringify(v.length > 60 ? `${v.slice(0, 60)}…` : v)
  if (v === undefined) return 'nothing'
  try {
    const s = JSON.stringify(v)
    return s.length > 60 ? `${s.slice(0, 60)}…` : s
  } catch {
    return String(v)
  }
}

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v)

function typeOk(v, t) {
  const actual = typeOf(v)
  if (t === 'number') return actual === 'number' || actual === 'integer'
  if (t === 'integer') return actual === 'integer'
  return actual === t
}

const article = (t) => (/^[aeiou]/.test(t) ? `an ${t}` : `a ${t}`)

/**
 * @param {any} value the arguments
 * @param {object} schema JSON Schema (subset)
 * @param {string} [path] name used in messages (default: "arguments")
 * @param {number} [maxErrors]
 * @returns {string[]} readable problems; empty if the value fits
 */
export function validate(value, schema, path = 'arguments', maxErrors = 5) {
  const errors = []
  check(value, schema || {}, path, errors)
  return errors.slice(0, maxErrors)
}

function check(v, s, path, errors) {
  if (!s || typeof s !== 'object') return
  if (s.anyOf || s.oneOf) {
    const opts = s.anyOf || s.oneOf
    const fits = opts.filter((o) => validate(v, o, path).length === 0).length
    if (s.oneOf ? fits !== 1 : fits === 0) {
      // Show the closest option's problems: the one with the fewest.
      const best = opts.map((o) => validate(v, o, path)).sort((a, b) => a.length - b.length)[0] || []
      errors.push(...(best.length ? best : [`${path} doesn't match any of the allowed shapes`]))
      return
    }
  }
  if (s.type) {
    const types = Array.isArray(s.type) ? s.type : [s.type]
    if (!types.some((t) => typeOk(v, t))) {
      errors.push(`${path} must be ${types.map(article).join(' or ')} (got ${show(v)})`)
      return
    }
  }
  if ('const' in s && v !== s.const) errors.push(`${path} must be ${show(s.const)} (got ${show(v)})`)
  if (Array.isArray(s.enum) && !s.enum.includes(v)) {
    errors.push(`${path} must be one of: ${s.enum.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join(', ')} (got ${show(v)})`)
  }
  if (typeof v === 'string') {
    if (s.minLength != null && v.length < s.minLength) errors.push(s.minLength === 1 ? `${path} can't be empty` : `${path} must be at least ${s.minLength} characters (got ${v.length})`)
    if (s.maxLength != null && v.length > s.maxLength) errors.push(`${path} must be at most ${s.maxLength} characters (got ${v.length})`)
    if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) errors.push(`${path} has the wrong format (got ${show(v)})`)
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) errors.push(`${path} must be a finite number (got ${show(v)})`)
    if (s.minimum != null && v < s.minimum) errors.push(`${path} must be at least ${s.minimum} (got ${v})`)
    if (s.maximum != null && v > s.maximum) errors.push(`${path} must be at most ${s.maximum} (got ${v})`)
    if (s.exclusiveMinimum != null && v <= s.exclusiveMinimum) errors.push(`${path} must be more than ${s.exclusiveMinimum} (got ${v})`)
    if (s.exclusiveMaximum != null && v >= s.exclusiveMaximum) errors.push(`${path} must be less than ${s.exclusiveMaximum} (got ${v})`)
  }
  if (Array.isArray(v)) {
    if (s.minItems != null && v.length < s.minItems) errors.push(`${path} needs at least ${s.minItems} item${s.minItems === 1 ? '' : 's'} (got ${v.length})`)
    if (s.maxItems != null && v.length > s.maxItems) errors.push(`${path} can have at most ${s.maxItems} item${s.maxItems === 1 ? '' : 's'} (got ${v.length})`)
    if (s.items) v.forEach((item, i) => check(item, s.items, `${path}[${i}]`, errors))
  }
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const props = s.properties || {}
    for (const k of s.required || []) if (!(k in v) || v[k] === undefined) errors.push(`${path} is missing "${k}"`)
    for (const [k, val] of Object.entries(v)) {
      const sub = path === 'arguments' ? k : `${path}.${k}`
      if (props[k]) check(val, props[k], sub, errors)
      else if (s.additionalProperties === false) {
        const known = Object.keys(props)
        errors.push(`${path} has an unknown field "${k}"${known.length ? ` (allowed: ${known.join(', ')})` : ''}`)
      } else if (s.additionalProperties && typeof s.additionalProperties === 'object') check(val, s.additionalProperties, sub, errors)
    }
  }
}

/** One readable sentence, or '' if the arguments are fine. */
export function validationMessage(value, schema, toolName = '') {
  const errs = validate(value, schema)
  if (!errs.length) return ''
  return `${toolName ? `Invalid arguments for ${toolName}: ` : 'Invalid arguments: '}${errs.join('; ')}.`
}
