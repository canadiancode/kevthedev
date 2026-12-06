/* SHA-256 fingerprints for downloaded model files.

   crypto.subtle.digest() can only hash a buffer that is already whole in memory, and the chat models
   are files of up to 2.5 GB. So this is a small incremental SHA-256 (update() as many times as you
   like, then digest()), used to hash a file piece by piece, plus helpers built on it:

     const h = new Sha256(); h.update(bytes); h.update(more); h.hex()
     await hashBlob(file, { onProgress: (fraction) => ... })   // a File/Blob of any size, in chunks
     await sha256Hex(arrayBuffer)                               // small, whole buffers: crypto.subtle
     pinTransformersDownloads(T, PINNED_HF_FILES)               // Transformers.js: check every file

   Hash big files in a worker (llm-worker.js, embed-worker.js do), never on the main thread.
   Tested against the NIST vectors and `shasum -a 256`: scripts/edu-tests/sha256.test.mjs. */

const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

const toBytes = (data) =>
  data instanceof Uint8Array ? data
    : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data)

export class Sha256 {
  constructor() {
    this.state = Int32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19)
    this.w = new Int32Array(64)
    this.block = new Uint8Array(64) // a part-filled block carried over between update() calls
    this.blockLen = 0
    this.bytes = 0 // total length; a Number is exact up to 9 PB
    this.finished = null
  }

  /** Add bytes (Uint8Array, any typed array or ArrayBuffer). Returns this. */
  update(data) {
    if (this.finished) throw new Error('Sha256: update() after digest()')
    const d = toBytes(data)
    let off = 0
    const n = d.length
    this.bytes += n
    if (this.blockLen) {
      const take = Math.min(64 - this.blockLen, n)
      this.block.set(d.subarray(0, take), this.blockLen)
      this.blockLen += take
      off = take
      if (this.blockLen < 64) return this
      this.compress(this.block, 0)
      this.blockLen = 0
    }
    for (; off + 64 <= n; off += 64) this.compress(d, off)
    if (off < n) {
      this.block.set(d.subarray(off), 0)
      this.blockLen = n - off
    }
    return this
  }

  /** The 32-byte digest. The hasher can't be updated afterwards. */
  digest() {
    if (this.finished) return this.finished.slice()
    const bits = this.bytes
    const tail = new Uint8Array(this.blockLen + 9 > 64 ? 128 : 64)
    tail.set(this.block.subarray(0, this.blockLen))
    tail[this.blockLen] = 0x80
    // Message length in bits, big-endian 64-bit: high and low 32-bit halves of bytes * 8.
    const hi = Math.floor(bits / 0x20000000)
    const lo = (bits % 0x20000000) * 8
    const dv = new DataView(tail.buffer)
    dv.setUint32(tail.length - 8, hi)
    dv.setUint32(tail.length - 4, lo)
    for (let o = 0; o < tail.length; o += 64) this.compress(tail, o)
    const out = new Uint8Array(32)
    const odv = new DataView(out.buffer)
    for (let i = 0; i < 8; i++) odv.setInt32(i * 4, this.state[i])
    this.finished = out
    return out.slice()
  }

  /** The digest as 64 lowercase hex characters (what `shasum -a 256` prints). */
  hex() {
    return toHex(this.digest())
  }

  compress(p, o) {
    const w = this.w
    for (let i = 0; i < 16; i++, o += 4) w[i] = (p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3]
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]
      const b = w[i - 2]
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0
    }
    const s = this.state
    let a = s[0], b = s[1], c = s[2], d = s[3], e = s[4], f = s[5], g = s[6], h = s[7]
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0
      h = g
      g = f
      f = e
      e = (d + t1) | 0
      d = c
      c = b
      b = a
      a = (t1 + t2) | 0
    }
    s[0] = (s[0] + a) | 0
    s[1] = (s[1] + b) | 0
    s[2] = (s[2] + c) | 0
    s[3] = (s[3] + d) | 0
    s[4] = (s[4] + e) | 0
    s[5] = (s[5] + f) | 0
    s[6] = (s[6] + g) | 0
    s[7] = (s[7] + h) | 0
  }
}

export function toHex(bytes) {
  let s = ''
  for (const b of bytes) s += (b < 16 ? '0' : '') + b.toString(16)
  return s
}

/** SHA-256 of a whole buffer that's already in memory (fast, native). Hex string. */
export async function sha256Hex(data) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', toBytes(data))))
}

/**
 * SHA-256 of a File or Blob of any size, read in chunks (the next chunk is read while this one is
 * hashed). Run it in a worker for big files.
 * @param {Blob} blob
 * @param {{onProgress?:(fraction:number)=>void, chunkSize?:number, signal?:AbortSignal}} [opts]
 * @returns {Promise<string>} hex digest
 */
export async function hashBlob(blob, { onProgress, chunkSize = 16 * 2 ** 20, signal } = {}) {
  const h = new Sha256()
  const size = blob.size
  const read = (o) => blob.slice(o, Math.min(o + chunkSize, size)).arrayBuffer()
  let next = size ? read(0) : null
  let lastReport = -1
  for (let o = 0; o < size; o += chunkSize) {
    if (signal?.aborted) throw Object.assign(new Error('Stopped.'), { name: 'AbortError' })
    const buf = await next
    next = o + chunkSize < size ? read(o + chunkSize) : null
    h.update(buf)
    const frac = Math.min(1, (o + buf.byteLength) / size)
    // Report about every 1 %, not every chunk.
    if (onProgress && (frac === 1 || frac - lastReport >= 0.01)) {
      lastReport = frac
      onProgress(frac)
    }
  }
  if (!size) onProgress?.(1)
  return h.hex()
}

/** A file whose bytes don't match the fingerprint published for it. */
export class IntegrityError extends Error {
  constructor(message) {
    super(message)
    this.name = 'IntegrityError'
    this.kind = 'integrity'
  }
}

/** Short message for a mismatch: which file, expected vs got (first 12 hex digits each). */
export function mismatchMessage(label, expected, got, extra = '') {
  const short = (x) => (x ? `${String(x).slice(0, 12)}…` : 'nothing')
  return `${label} doesn't match its published fingerprint (expected sha256 ${short(expected)}, got ${short(got)}). ${extra}`.trim()
}

/* ----------------------------------------------------------------------------------------------
   Transformers.js: every file from Hugging Face is checked against its pinned SHA-256.

   pins: { 'BAAI/bge-small-en-v1.5': { rev, files: { 'onnx/model.onnx': { sha256, bytes }, ... } } }

   - env.fetch: a download from huggingface.co is sent to the pinned commit (Transformers.js asks some
     files at "main" to work out what to load; those are redirected to the pinned commit too), hashed
     while it streams in, and fails at the end if it doesn't match, before Transformers.js can use it.
     Repositories that aren't pinned are blocked, and so are files of a pinned repository that aren't
     on its list (unless the answer is a 404 or just a size probe).
   - env.customCache (on top of Cache Storage 'transformers-cache', where the files always were): a
     cached file is hashed before it's handed out; on a mismatch it's deleted and never used
     (Transformers.js then downloads it again, and that copy is checked by env.fetch). Only
     files that matched are stored. Each stored copy carries an "x-edu-sha256" header, which is what
     isPinnedCached() checks, so "is it downloaded?" doesn't need to hash anything.
   ---------------------------------------------------------------------------------------------- */

export const TRANSFORMERS_CACHE = 'transformers-cache'
/** OPFS folder of the "this cached chat model matched its SHA-256" markers (llm-worker.js writes them). */
export const VERIFIED_DIR = 'edu-verified'
const HF_RESOLVE = /^https:\/\/huggingface\.co\/([^/?#]+\/[^/?#]+)\/resolve\/([^/?#]+)\/([^?#]+)/
const VERIFIED_HEADER = 'x-edu-sha256'

const pinnedUrl = (repo, rev, file) => `https://huggingface.co/${repo}/resolve/${rev}/${file}`

/** The pinned URL, entry and label for a Hugging Face file URL, or null if it isn't a resolve URL. */
function lookup(pins, url) {
  const m = String(url).match(HF_RESOLVE)
  if (!m) return null
  const repo = m[1]
  let file
  try {
    file = decodeURIComponent(m[3])
  } catch {
    file = m[3]
  }
  const pin = pins[repo]
  if (!pin) return { repo, file, pin: null, entry: null }
  return { repo, file, pin, entry: pin.files[file] || null, url: pinnedUrl(repo, pin.rev, file), label: `${repo}/${file}` }
}

const urlOf = (input) => (typeof input === 'string' ? input : input?.url ?? String(input))
const isRangeRequest = (input, init) => {
  const h = new Headers(init?.headers || (typeof input === 'object' && input?.headers) || undefined)
  return h.has('Range')
}

function checkBytes(f, label, bytes, got) {
  if (bytes !== f.bytes || got !== f.sha256) {
    const extra = bytes !== f.bytes ? `Size ${bytes} bytes instead of ${f.bytes}.` : ''
    throw new IntegrityError(mismatchMessage(label, f.sha256, got, `${extra} It was not used.`.trim()))
  }
}

/** A Response whose body is hashed as it's read; reading it fails at the end on a mismatch. */
function verifyingResponse(res, f, label) {
  const reader = res.body.getReader()
  const h = new Sha256()
  let n = 0
  const body = new ReadableStream({
    async pull(c) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          checkBytes(f, label, n, h.hex())
          c.close()
          return
        }
        h.update(value)
        n += value.byteLength
        c.enqueue(value)
      } catch (err) {
        c.error(err)
      }
    },
    cancel(reason) {
      return reader.cancel(reason)
    },
  })
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
}

/**
 * Make a Transformers.js instance check every Hugging Face file against `pins`.
 * @param {any} T the imported '@huggingface/transformers' module
 * @param {Record<string, {rev:string, files:Record<string,{sha256:string, bytes:number}>}>} pins
 */
export function pinTransformersDownloads(T, pins) {
  const env = T.env
  if (env.__eduPinned) return
  env.__eduPinned = true
  const baseFetch = env.fetch || ((...a) => fetch(...a))

  env.fetch = async (input, init) => {
    const url = urlOf(input)
    const hit = lookup(pins, url)
    if (!hit) {
      if (/^https:\/\/([a-z0-9-]+\.)*(huggingface\.co|hf\.co)\//i.test(url)) {
        throw new IntegrityError(`Blocked a download that isn't on this site's pinned list: ${url}`)
      }
      return baseFetch(input, init)
    }
    if (!hit.pin) throw new IntegrityError(`Blocked a download from a repository that isn't pinned: ${hit.repo}`)
    const res = await baseFetch(hit.url, init)
    const range = isRangeRequest(input, init)
    if (!hit.entry) {
      // Not on the list: fine as a 404 (an optional file that doesn't exist) or a size probe.
      if (!res.ok || range) return res
      res.body?.cancel().catch(() => {})
      throw new IntegrityError(`Blocked ${hit.label}: it isn't on this site's list of checked files.`)
    }
    if (range || res.status !== 200 || !res.body) return res
    return verifyingResponse(res, hit.entry, hit.label)
  }

  const store = () => caches.open(TRANSFORMERS_CACHE)
  env.useCustomCache = true
  env.customCache = {
    async match(key) {
      const hit = lookup(pins, urlOf(key))
      if (!hit?.entry) return undefined // never hand out a file we can't check
      const c = await store()
      const r = await c.match(hit.url)
      if (!r) return undefined
      const buf = await r.arrayBuffer()
      const got = await sha256Hex(buf)
      if (buf.byteLength !== hit.entry.bytes || got !== hit.entry.sha256) {
        await c.delete(hit.url).catch(() => {})
        // Transformers.js treats a cache error as a miss, so it then downloads the file fresh (and
        // env.fetch above checks that copy); the warning says why.
        const err = new IntegrityError(mismatchMessage(`The saved copy of ${hit.label}`, hit.entry.sha256, got, 'It was deleted and will be downloaded again.'))
        console.warn(err.message)
        throw err
      }
      const headers = new Headers(r.headers)
      if (headers.get(VERIFIED_HEADER) !== got) {
        // Saved before files were checked: mark it as checked now.
        headers.set(VERIFIED_HEADER, got)
        await c.put(hit.url, new Response(buf, { headers })).catch(() => {})
      }
      return new Response(buf, { status: 200, headers })
    },
    async put(key, response) {
      const hit = lookup(pins, urlOf(key))
      if (!hit?.entry) return
      const buf = await response.arrayBuffer()
      const got = await sha256Hex(buf)
      checkBytes(hit.entry, hit.label, buf.byteLength, got)
      const headers = new Headers(response.headers)
      headers.set(VERIFIED_HEADER, got)
      headers.set('content-length', String(buf.byteLength))
      await (await store()).put(hit.url, new Response(buf, { status: 200, headers }))
    },
    async delete(key) {
      const hit = lookup(pins, urlOf(key))
      return (await store()).delete(hit?.url || urlOf(key))
    },
  }
}

/** Are all of a pinned repository's files in Cache Storage, each saved after its fingerprint matched?
    Reads headers only (no hashing, no Transformers.js). */
export async function isPinnedCached(pins, repo) {
  const pin = pins[repo]
  if (!pin || typeof caches === 'undefined') return false
  try {
    const c = await caches.open(TRANSFORMERS_CACHE)
    for (const [file, f] of Object.entries(pin.files)) {
      const r = await c.match(pinnedUrl(repo, pin.rev, file))
      if (!r || r.headers.get(VERIFIED_HEADER) !== f.sha256) return false
    }
    return true
  } catch {
    return false
  }
}
