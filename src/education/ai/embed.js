/* Main-thread client for the search model (bge-small-en-v1.5 via Transformers.js, in embed-worker.js).

   import * as embed from '../ai/embed.js'
   await embed.load({ onProgress, signal })
   const [q] = await embed.embed(['how heavy is it?'], { query: true })   // adds bge's query prefix
   const docs = await embed.embed(chunks)                                  // passages: no prefix
   embed.cosine(q, docs[0])

   Leaving the page (pagehide) terminates the worker; after a back/forward-cache restore it's started
   again (from the browser cache) on the next embed() call. */

import { EMBEDDER, PINNED_HF_FILES } from './models.config.js'
import { isPinnedCached } from './sha256.js'

let worker = null
let seq = 0
const pending = new Map()
let ready = false
let loading = null
let resume = false // was loaded when the page was hidden: load again on the next embed()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./embed-worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id)
    if (!p) return
    if (data.type === 'done') {
      pending.delete(data.id)
      p.resolve(data.result)
    } else if (data.type === 'error') {
      pending.delete(data.id)
      const e = new Error(data.error.message)
      e.name = data.error.name
      e.kind = data.error.kind || (e.name === 'IntegrityError' ? 'integrity' : /fetch|network/i.test(e.message) ? 'network' : 'other')
      p.reject(e)
    } else p.onMessage?.(data)
  }
  worker.onerror = (ev) => {
    ev.preventDefault?.()
    kill(Object.assign(new Error(ev.message || 'The search model crashed.'), { kind: 'crashed' }))
  }
  return worker
}

function kill(err) {
  worker?.terminate()
  worker = null
  ready = false
  loading = null
  for (const p of pending.values()) p.reject(err)
  pending.clear()
}

function call(type, payload = {}, onMessage) {
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onMessage })
    getWorker().postMessage({ id, type, ...payload })
  })
}

/**
 * Download (or load from cache) the embedder.
 * @param {{onProgress?:(p:{progress:number,loaded:number,total:number})=>void, signal?:AbortSignal}} opts
 * @returns {Promise<{label:string, dims:number, fromCache:boolean}>}
 */
export async function load({ onProgress, signal } = {}) {
  const info = { label: EMBEDDER.label, dims: EMBEDDER.dims, fromCache: false }
  if (ready) return { ...info, fromCache: true }
  if (loading) return loading
  info.fromCache = await isCached()
  const onAbort = () => kill(Object.assign(new Error('Download cancelled.'), { kind: 'aborted' }))
  signal?.addEventListener('abort', onAbort, { once: true })
  loading = call('load', { repo: EMBEDDER.repo, revision: EMBEDDER.revision, dtype: EMBEDDER.dtype }, (m) => m.type === 'progress' && onProgress?.(m.progress))
    .then(() => {
      ready = true
      if (!info.fromCache) navigator.storage?.persist?.().catch(() => {})
      return info
    })
    .finally(() => {
      loading = null
      signal?.removeEventListener('abort', onAbort)
    })
  return loading
}

export function isReady() {
  return ready
}

/**
 * Embed texts. Vectors are normalized, so cosine = dot product.
 * @param {string[]} texts
 * @param {{query?:boolean}} opts query: true adds bge's search prefix (use for questions, not for passages)
 * @returns {Promise<number[][]>}
 */
export async function embed(texts, { query = false } = {}) {
  if (!ready && resume) {
    resume = false
    await load()
  }
  if (!ready) throw new Error('Load the search model first.')
  const input = query ? texts.map((t) => EMBEDDER.queryPrefix + t) : texts
  const r = await call('embed', { texts: input, pooling: EMBEDDER.pooling })
  return r.vectors
}

export function cosine(a, b) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

/** Are all the embedder's files in the browser cache, each saved after it matched its SHA-256?
    Doesn't load Transformers.js. */
export function isCached() {
  return isPinnedCached(PINNED_HF_FILES, EMBEDDER.repo)
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (!worker) return
    resume = ready
    kill(Object.assign(new Error('The page was closed.'), { kind: 'aborted' }))
  })
  window.addEventListener('pageshow', (ev) => {
    if (!ev.persisted) resume = false
  })
}

/** Remove the embedder's files from the browser cache. */
export async function deleteDownloaded() {
  resume = false
  kill(Object.assign(new Error('Model deleted.'), { kind: 'aborted' }))
  try {
    const c = await caches.open('transformers-cache')
    const prefix = `https://huggingface.co/${EMBEDDER.repo}/`
    for (const req of await c.keys()) if (req.url.startsWith(prefix)) await c.delete(req)
  } catch {}
}

export { EMBEDDER }
