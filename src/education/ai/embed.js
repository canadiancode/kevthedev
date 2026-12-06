/* Main-thread client for the search model (bge-small-en-v1.5 via Transformers.js, in embed-worker.js).

   import * as embed from '../ai/embed.js'
   await embed.load({ onProgress, signal })
   const [q] = await embed.embed(['how heavy is it?'], { query: true })   // adds bge's query prefix
   const docs = await embed.embed(chunks)                                  // passages: no prefix
   embed.cosine(q, docs[0]) */

import { EMBEDDER } from './models.config.js'

let worker = null
let seq = 0
const pending = new Map()
let ready = false
let loading = null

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
      e.kind = /fetch|network/i.test(e.message) ? 'network' : 'other'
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

const modelUrl = () => `https://huggingface.co/${EMBEDDER.repo}/resolve/${EMBEDDER.revision}/onnx/model_quantized.onnx`

/** Is the embedder already in the browser cache? Doesn't load Transformers.js. */
export async function isCached() {
  try {
    const c = await caches.open('transformers-cache')
    return !!(await c.match(modelUrl()))
  } catch {
    return false
  }
}

/** Remove the embedder's files from the browser cache. */
export async function deleteDownloaded() {
  kill(Object.assign(new Error('Model deleted.'), { kind: 'aborted' }))
  try {
    const c = await caches.open('transformers-cache')
    const prefix = `https://huggingface.co/${EMBEDDER.repo}/`
    for (const req of await c.keys()) if (req.url.startsWith(prefix)) await c.delete(req)
  } catch {}
}

export { EMBEDDER }
