// validate-args.js: readable errors that list the valid values.
import { suite, test, assert, eq } from './harness.mjs'
import { validate, validationMessage } from '../../src/education/ai/validate-args.js'

const UPGRADE = {
  type: 'object',
  properties: {
    sku: { type: 'string', enum: ['atlas-14', 'atlas-16'] },
    upgrades: { type: 'array', items: { type: 'string', enum: ['memory_64gb', 'storage_4tb'] }, maxItems: 2 },
    qty: { type: 'integer', minimum: 1, maximum: 5 },
    note: { type: 'string', minLength: 1, maxLength: 10 },
  },
  required: ['sku'],
  additionalProperties: false,
}

suite('validate-args', () => {
  test('valid args pass', () => eq(validate({ sku: 'atlas-14', upgrades: ['memory_64gb'], qty: 2 }, UPGRADE).length, 0))
  test('enum inside array lists the valid values', () =>
    eq(validate({ sku: 'atlas-14', upgrades: ['ram'] }, UPGRADE)[0], 'upgrades[0] must be one of: memory_64gb, storage_4tb (got "ram")'))
  test('object where a string goes is shown, not [object Object]', () => {
    const e = validate({ sku: 'atlas-14', upgrades: [{ name: 'ram' }] }, UPGRADE)[0]
    assert(!e.includes('[object Object]'), e)
    assert(e.includes('{"name":"ram"}'), e)
  })
  test('missing required', () => eq(validate({}, UPGRADE)[0], 'arguments is missing "sku"'))
  test('unknown field lists allowed', () => assert(/unknown field "color" \(allowed: sku, upgrades, qty, note\)/.test(validate({ sku: 'atlas-14', color: 'red' }, UPGRADE)[0])))
  test('wrong type', () => eq(validate({ sku: 5 }, UPGRADE)[0], 'sku must be a string (got 5)'))
  test('integer', () => eq(validate({ sku: 'atlas-14', qty: 1.5 }, UPGRADE)[0], 'qty must be an integer (got 1.5)'))
  test('min/max', () => eq(validate({ sku: 'atlas-14', qty: 9 }, UPGRADE)[0], 'qty must be at most 5 (got 9)'))
  test('minLength', () => eq(validate({ sku: 'atlas-14', note: '' }, UPGRADE)[0], "note can't be empty"))
  test('maxLength', () => eq(validate({ sku: 'atlas-14', note: 'x'.repeat(11) }, UPGRADE)[0], 'note must be at most 10 characters (got 11)'))
  test('maxItems', () => assert(/at most 2 items/.test(validate({ sku: 'atlas-14', upgrades: ['memory_64gb', 'memory_64gb', 'storage_4tb'] }, UPGRADE)[0])))
  test('top-level not an object', () => eq(validate('hi', UPGRADE)[0], 'arguments must be an object (got "hi")'))
  test('null', () => eq(validate(null, UPGRADE)[0], 'arguments must be an object (got null)'))
  test('anyOf picks closest', () => {
    const s = { anyOf: [{ type: 'object', properties: { a: { type: 'string' } }, required: ['a'] }, { type: 'object', properties: { b: { type: 'number' } }, required: ['b'] }] }
    eq(validate({ b: 1 }, s).length, 0)
    assert(validate({ c: 1 }, s).length > 0)
  })
  test('message sentence', () => eq(validationMessage({ sku: 'x' }, UPGRADE, 'buy'), 'Invalid arguments for buy: sku must be one of: atlas-14, atlas-16 (got "x").'))
  test('nested object path', () => eq(validate({ o: { n: 'x' } }, { type: 'object', properties: { o: { type: 'object', properties: { n: { type: 'number' } } } } })[0], 'o.n must be a number (got "x")'))
})
