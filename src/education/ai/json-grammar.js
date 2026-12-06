/* JSON schema -> GBNF grammar, so llama.cpp can only write JSON of that shape.
   wllama's built-in schema conversion fails in the browser build ("Failed to initialize samplers")
   and it ignores response_format, but a plain GBNF `grammar` works. This covers the schema features
   the lessons use: object (properties, required, additionalProperties), array (items, minItems,
   maxItems), string (enum, const, maxLength), number, integer, boolean, null, anyOf/oneOf, and
   type lists. Unknown or empty schemas allow any JSON value. Properties come out in schema order. */

const BASE = String.raw`ws ::= | " " | "\n" [ \t]{0,20}
char ::= [^"\\\x7F\x00-\x1F] | [\\] (["\\bfnrt/] | "u" [0-9a-fA-F]{4})
string ::= "\"" char* "\""
integer ::= "-"? ([0-9] | [1-9] [0-9]{0,15})
number ::= integer ("." [0-9]+)? ([eE] [-+]? [0-9]+)?
boolean ::= "true" | "false"
null ::= "null"
value ::= object | array | string | number | boolean | null
object ::= "{" ws ( string ws ":" ws value ( ws "," ws string ws ":" ws value )* )? ws "}"
array ::= "[" ws ( value ( ws "," ws value )* )? ws "]"`

/** A GBNF literal that matches exactly this text. */
const lit = (text) => '"' + text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"'
/** A GBNF literal for this JSON value, e.g. "red" -> "\"red\"". */
const jsonLit = (v) => lit(JSON.stringify(v))

/** @param {object} schema @returns {string} a GBNF grammar whose root matches the schema */
export function schemaToGrammar(schema) {
  const rules = new Map()
  let n = 0
  const add = (body) => {
    const name = `r${n++}`
    rules.set(name, body)
    return name
  }

  const visit = (s) => {
    if (!s || typeof s !== 'object' || s === true) return 'value'
    if ('const' in s) return jsonLit(s.const)
    if (Array.isArray(s.enum)) return add(s.enum.map(jsonLit).join(' | ') || 'value')
    const alts = s.anyOf || s.oneOf
    if (Array.isArray(alts)) return add(alts.map((a) => visit({ ...s, anyOf: undefined, oneOf: undefined, ...a })).join(' | '))
    if (Array.isArray(s.type)) return add(s.type.map((t) => visit({ ...s, type: t })).join(' | '))
    switch (s.type) {
      case 'string':
        return Number.isInteger(s.maxLength) ? add(`"\\"" char{0,${s.maxLength}} "\\""`) : 'string'
      case 'integer':
        return 'integer'
      case 'number':
        return 'number'
      case 'boolean':
        return 'boolean'
      case 'null':
        return 'null'
      case 'array': {
        const item = visit(s.items)
        const min = Math.max(0, s.minItems | 0)
        const max = Number.isInteger(s.maxItems) ? s.maxItems : null
        if (max === 0) return lit('[') + ' ws ' + lit(']')
        const more = (lo, hi) => `( ws "," ws ${item} ){${lo},${hi ?? ''}}`
        const list = min === 0 ? `( ${item} ${more(0, max == null ? null : max - 1)} )?` : `${item} ${more(min - 1, max == null ? null : max - 1)}`
        return add(`"[" ws ${list} ws "]"`)
      }
      case 'object':
      default: {
        const props = s.properties && typeof s.properties === 'object' ? Object.entries(s.properties) : []
        if (!props.length) return s.type === 'object' ? 'object' : 'value'
        const req = new Set(Array.isArray(s.required) ? s.required : [])
        const kv = ([k, v]) => `${jsonLit(k)} ws ":" ws ${visit(v)}`
        const reqKvs = props.filter(([k]) => req.has(k)).map(kv)
        const opt = props.filter(([k]) => !req.has(k)).map(kv)
        // Optional properties, in order, any subset: rest_i ::= kv_i ( "," rest_{i+1} )? | rest_{i+1}
        let rest = null
        for (let i = opt.length - 1; i >= 0; i--) rest = add(rest ? `${opt[i]} ( ws "," ws ${rest} )? | ${rest}` : opt[i])
        const head = reqKvs.join(' ws "," ws ')
        const body = head ? (rest ? `${head} ( ws "," ws ${rest} )?` : head) : rest ? `( ${rest} )?` : ''
        return add(`"{" ws ${body} ws "}"`)
      }
    }
  }

  const root = visit(schema)
  return [`root ::= ${root}`, ...[...rules].map(([k, v]) => `${k} ::= ${v}`), BASE].join('\n')
}
