// Tests for src/education/ai/sha256.js (incremental SHA-256 + the Transformers.js download pinning).
// Standalone: node scripts/edu-tests/sha256.test.mjs [path-to-a-big-file]
//   or SHA256_BIG_FILE=/path/to/file node scripts/edu-tests/sha256.test.mjs
// Without a path it hashes a generated 64 MB file. Each big file is compared with node:crypto and,
// when available, with `shasum -a 256`.
import { createHash, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { openAsBlob, writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Sha256, hashBlob, sha256Hex, pinTransformersDownloads, isPinnedCached, IntegrityError } from '../../src/education/ai/sha256.js'

let pass = 0
let fail = 0
async function test(name, fn) {
  try {
    await fn()
    pass++
    console.log(`ok   ${name}`)
  } catch (e) {
    fail++
    console.log(`FAIL ${name}: ${e.message}`)
  }
}
const eq = (a, b, msg = '') => {
  if (a !== b) throw new Error(`${msg ? msg + ': ' : ''}expected ${b}, got ${a}`)
}
const enc = (s) => new TextEncoder().encode(s)
const hexOf = (s) => new Sha256().update(typeof s === 'string' ? enc(s) : s).hex()
const nodeHex = (b) => createHash('sha256').update(b).digest('hex')

// NIST FIPS 180-2 / CAVS example vectors.
const NIST = [
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
  ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
]

for (const [msg, want] of NIST) await test(`NIST "${msg.slice(0, 20)}${msg.length > 20 ? '…' : ''}"`, () => eq(hexOf(msg), want))

await test('NIST one million "a" (fed in odd-sized pieces)', () => {
  const h = new Sha256()
  const piece = enc('a'.repeat(997))
  let left = 1e6
  while (left > 0) {
    const n = Math.min(left, piece.length)
    h.update(piece.subarray(0, n))
    left -= n
  }
  eq(h.hex(), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0')
})

await test('every length 0..300 and every split point matches node:crypto', () => {
  const data = randomBytes(300)
  for (let len = 0; len <= 300; len++) {
    const want = nodeHex(data.subarray(0, len))
    eq(hexOf(data.subarray(0, len)), want, `len ${len}`)
    const split = (len * 7) % (len + 1)
    eq(new Sha256().update(data.subarray(0, split)).update(data.subarray(split, len)).hex(), want, `len ${len} split ${split}`)
  }
})

await test('accepts ArrayBuffer and other typed arrays; digest() is stable', () => {
  const data = randomBytes(1000)
  const h = new Sha256().update(data.buffer.slice(data.byteOffset, data.byteOffset + 1000))
  eq(h.hex(), nodeHex(data))
  eq(h.hex(), nodeHex(data), 'second digest')
  eq(new Sha256().update(new Uint32Array(data.buffer, data.byteOffset, 250)).hex(), nodeHex(data))
})

await test('sha256Hex (crypto.subtle) agrees', async () => {
  const data = randomBytes(5000)
  eq(await sha256Hex(data), nodeHex(data))
})

// Big file: given one, or a generated 64 MB file.
const dir = mkdtempSync(join(tmpdir(), 'sha256-test-'))
try {
  let big = process.argv[2] || process.env.SHA256_BIG_FILE
  if (!big) {
    big = join(dir, 'big.bin')
    const chunk = randomBytes(2 ** 20)
    const parts = []
    for (let i = 0; i < 64; i++) parts.push(chunk.map((b) => b ^ i))
    writeFileSync(big, Buffer.concat(parts))
  }
  const blob = await openAsBlob(big)
  let ref = null
  try {
    ref = execFileSync('shasum', ['-a', '256', big], { encoding: 'utf8' }).split(' ')[0]
  } catch {}
  const viaNode = createHash('sha256')
  for (let o = 0; o < blob.size; o += 64 * 2 ** 20) viaNode.update(Buffer.from(await blob.slice(o, o + 64 * 2 ** 20).arrayBuffer()))
  const want = viaNode.digest('hex')
  await test(`hashBlob on ${(blob.size / 1e6).toFixed(0)} MB matches node:crypto${ref ? ' and shasum' : ''}`, async () => {
    let calls = 0
    let last = 0
    const t0 = performance.now()
    const got = await hashBlob(blob, { onProgress: (f) => { calls++; last = f }, chunkSize: 8 * 2 ** 20 + 3 })
    const s = (performance.now() - t0) / 1000
    console.log(`     ${got}  (${(blob.size / 1e6 / s).toFixed(0)} MB/s)`)
    eq(got, want, 'node:crypto')
    if (ref) eq(got, ref, 'shasum')
    eq(last, 1, 'last progress')
    if (calls < 2 && blob.size > 32 * 2 ** 20) throw new Error('no progress reported')
  })
} finally {
  rmSync(dir, { recursive: true, force: true })
}

// ---- Transformers.js pinning (fake fetch + fake Cache Storage) ----
const good = enc('{"hello":"world"}')
const pins = {
  'BAAI/bge-small-en-v1.5': {
    rev: 'abc123',
    files: { 'config.json': { sha256: nodeHex(good), bytes: good.length } },
  },
}
const store = new Map()
globalThis.caches = {
  open: async () => ({
    match: async (u) => (store.has(u) ? new Response(store.get(u).body.slice(), { headers: store.get(u).headers }) : undefined),
    put: async (u, r) => store.set(u, { body: new Uint8Array(await r.arrayBuffer()), headers: new Headers(r.headers) }),
    delete: async (u) => store.delete(u),
  }),
}
let served = good
const asked = []
const T = { env: { fetch: async (url, init) => { asked.push(url); return new Response(served.slice(), { status: 200, headers: { 'content-length': String(served.length) } }) } } }
pinTransformersDownloads(T, pins)
const PINNED = 'https://huggingface.co/BAAI/bge-small-en-v1.5/resolve/abc123/config.json'

await test('pinned file: right bytes pass', async () => {
  served = good
  const r = await T.env.fetch('https://huggingface.co/BAAI/bge-small-en-v1.5/resolve/abc123/config.json')
  eq(new TextDecoder().decode(await r.arrayBuffer()), '{"hello":"world"}')
})

await test('a "main" request is sent to the pinned commit', async () => {
  asked.length = 0
  served = good
  await (await T.env.fetch('https://huggingface.co/BAAI/bge-small-en-v1.5/resolve/main/config.json')).arrayBuffer()
  eq(asked[0], PINNED)
})

await test('pinned file: wrong bytes fail when read', async () => {
  served = enc('{"hello":"WORLD"}')
  const r = await T.env.fetch(PINNED)
  let err = null
  try {
    await r.arrayBuffer()
  } catch (e) {
    err = e
  }
  if (!err || !/fingerprint/.test(err.message)) throw new Error(`expected a fingerprint error, got ${err?.message}`)
})

await test('unpinned repository and unlisted file are blocked', async () => {
  served = good
  let n = 0
  for (const u of ['https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/main/config.json', 'https://huggingface.co/BAAI/bge-small-en-v1.5/resolve/abc123/other.json']) {
    try {
      await T.env.fetch(u)
    } catch (e) {
      if (e instanceof IntegrityError) n++
    }
  }
  eq(n, 2)
})

await test('cache: put stores only matching files, match re-checks and deletes a bad copy', async () => {
  const c = T.env.customCache
  await c.put('https://huggingface.co/BAAI/bge-small-en-v1.5/resolve/main/config.json', new Response(good.slice()))
  eq(store.has(PINNED), true, 'stored under the pinned URL')
  eq(await isPinnedCached(pins, 'BAAI/bge-small-en-v1.5'), true, 'isPinnedCached')
  const r = await c.match(PINNED)
  eq(new TextDecoder().decode(await r.arrayBuffer()), '{"hello":"world"}')
  let threw = false
  try {
    await c.put(PINNED, new Response(enc('tampered')))
  } catch {
    threw = true
  }
  eq(threw, true, 'bad put throws')
  store.set(PINNED, { body: enc('tampered!!!!!!!!!'), headers: new Headers() })
  threw = false
  try {
    await c.match(PINNED)
  } catch (e) {
    threw = e instanceof IntegrityError
  }
  eq(threw, true, 'bad cached copy throws')
  eq(store.has(PINNED), false, 'bad cached copy deleted')
  eq(await isPinnedCached(pins, 'BAAI/bge-small-en-v1.5'), false, 'not cached after delete')
})

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
