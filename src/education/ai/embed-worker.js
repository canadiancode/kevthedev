/* Transformers.js embedder in a Web Worker. Imported dynamically on the first 'load' message.
   Runs on WASM with one thread, with ONNX Runtime's .wasm served from /ort/ (never the jsDelivr CDN
   Transformers.js defaults to; the CSP blocks it anyway).

   Every file from Hugging Face (config, tokenizer, ONNX model) is checked against its SHA-256 in
   models.config.js before it's used, both when it downloads and when it comes from the browser cache
   (pinTransformersDownloads in sha256.js). A download that doesn't match fails the load; a cached copy
   that doesn't match is deleted and downloaded again (and that copy is checked too).

   Messages in:  { id, type: 'load', repo, dtype } | { id, type: 'embed', texts, pooling }
   Messages out: { id, type: 'progress'|'done'|'error', ... } */

import { pinTransformersDownloads } from './sha256.js'
import { PINNED_HF_FILES } from './models.config.js'

let T = null
let extractor = null

async function lib() {
  if (T) return T
  T = await import('@huggingface/transformers')
  T.env.allowLocalModels = false // never look for models on this site
  T.env.useWasmCache = false // ONNX Runtime's .wasm loads straight from /ort/, not via Cache Storage
  pinTransformersDownloads(T, PINNED_HF_FILES)
  // Only the .wasm comes from /ort/; the JS glue is bundled with ONNX Runtime's wasm build
  // (see the alias in vite.config.js), so nothing is imported from a URL at run time.
  T.env.backends.onnx.wasm.wasmPaths = { wasm: new URL('/ort/ort-wasm-simd-threaded.wasm', self.location.origin).href }
  T.env.backends.onnx.wasm.numThreads = 1
  T.env.backends.onnx.wasm.proxy = false
  return T
}

const post = (msg) => self.postMessage(msg)

self.onmessage = async ({ data: msg }) => {
  const { id, type } = msg
  try {
    if (type === 'load') {
      const t = await lib()
      const files = {}
      extractor = await t.pipeline('feature-extraction', msg.repo, {
        revision: msg.revision,
        device: 'wasm',
        dtype: msg.dtype,
        progress_callback: (p) => {
          if (p.status !== 'progress' || !p.total) return
          files[p.file] = { loaded: p.loaded, total: p.total }
          const all = Object.values(files)
          const loaded = all.reduce((s, f) => s + f.loaded, 0)
          const total = all.reduce((s, f) => s + f.total, 0)
          post({ id, type: 'progress', progress: { progress: loaded / total, loaded, total, file: p.file } })
        },
      })
      post({ id, type: 'done', result: true })
    } else if (type === 'embed') {
      if (!extractor) throw new Error('The search model is not loaded yet.')
      const t0 = performance.now()
      const out = await extractor(msg.texts, { pooling: msg.pooling, normalize: true })
      post({ id, type: 'done', result: { vectors: out.tolist(), ms: Math.round(performance.now() - t0) } })
    } else throw new Error(`Unknown message ${type}`)
  } catch (err) {
    post({ id, type: 'error', error: { name: err?.name || 'Error', message: String(err?.message || err), kind: err?.kind || null } })
  }
}
