/* Transformers.js embedder in a Web Worker. Imported dynamically on the first 'load' message.
   Runs on WASM with one thread (no cross-origin isolation on this site), with ONNX Runtime's
   .wasm served from /ort/ (the CSP blocks the default CDN).

   Messages in:  { id, type: 'load', repo, dtype } | { id, type: 'embed', texts, pooling }
   Messages out: { id, type: 'progress'|'done'|'error', ... } */

let T = null
let extractor = null

async function lib() {
  if (T) return T
  T = await import('@huggingface/transformers')
  T.env.allowLocalModels = false // never look for models on this site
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
    post({ id, type: 'error', error: { name: err?.name || 'Error', message: String(err?.message || err) } })
  }
}
