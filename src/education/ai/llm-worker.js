/* The chat model in a Web Worker: wllama (llama.cpp compiled to WebAssembly, using WebGPU when the
   browser has it). The library is imported dynamically on the first 'load' message, so a visitor who
   never clicks Download never fetches it. Talk to it through llm.js only.

   The model is one GGUF file, downloaded from its maker's own Hugging Face repository at a pinned
   commit and kept in the browser's private file storage (OPFS, folder "cache"). wllama downloads it
   (in parts, resuming after a dropped connection); before it's loaded, this worker checks the whole
   file against the SHA-256 in models.config.js. A file that doesn't match is deleted and not loaded.

   Checking 2.5 GB takes a while, so after a file matched once a small marker is saved next to it
   (OPFS folder "edu-verified": file name, size, last-modified time, SHA-256). While the marker still
   matches the file, the check is skipped; if the file's size or last-modified time changes, or the
   expected SHA-256 changes, it's checked again in full.

   Messages in:  { id, type: 'load'|'chat'|'abort'|'unload', ... }
   Messages out: { id, type: 'progress'|'delta'|'done'|'error', ... } */

import { hashBlob, mismatchMessage, VERIFIED_DIR } from './sha256.js'

let mod = null
let wllama = null
let loadedUrl = null
let loadedCtx = null
let chatAbort = null
let threadInfo = null // how many threads llama.cpp runs with (logged, and returned by load)

// Both builds of the runtime come from this site, never a CDN: the main build, and the compatibility
// build that wllama switches to on browsers without JSPI or relaxed SIMD (Safari). wllama's default
// for the latter is cdn.jsdelivr.net, which the CSP blocks anyway. scripts/copy-runtime.mjs copies both.
const WASM = { default: new URL('/wllama/wllama.wasm', self.location.origin).href }
const COMPAT_WASM = { wasm: new URL('/wllama/compat/wllama.wasm', self.location.origin).href }

async function lib() {
  if (!mod) mod = await import('@wllama/wllama')
  return mod
}

/** Turn whatever went wrong into something the page can explain in plain words. */
function describe(err) {
  const name = err?.name || 'Error'
  const message = String(err?.message || err)
  let kind = 'other'
  if (err?.kind === 'integrity') kind = 'integrity'
  else if (name === 'WllamaAbortError' || name === 'AbortError') kind = 'aborted'
  else if (err?.type === 'kv_cache_full' || /context (window )?size|exceed(s|ed)? (the )?(available )?context|kv cache|kv_cache|n_ctx/i.test(message)) kind = 'context'
  else if (/device (was )?lost|GPUDevice.*lost/i.test(message)) kind = 'device-lost'
  // Safari/WebKit storage (OPFS) failures are a DOMException "UnknownError" whose message says "(e.g. out of memory)".
  // They happen in private windows, which can't keep files: a storage problem, not a memory one. Check before 'oom'.
  else if (name === 'UnknownError' || /unknown transient reason/i.test(message)) kind = 'storage'
  else if (/out of memory|OutOfMemory|failed to allocate|insufficient memory|Cannot enlarge memory|Aborted\(OOM\)/i.test(message)) kind = 'oom'
  else if (name === 'QuotaExceededError' || /quota/i.test(message)) kind = 'storage'
  else if (err?.type === 'download_error' || /fetch|network|Failed to fetch|NetworkError|load failed/i.test(message)) kind = 'network'
  return { name, message, kind }
}

const post = (msg) => self.postMessage(msg)

/** Is the file already in wllama's cache (same name scheme: sha1(url)_filename), complete? */
async function inCache(cm, url, bytes) {
  try {
    const name = await cm.getNameFromURL(url)
    const size = await cm.getSize(name)
    return bytes ? size === bytes : size > 0
  } catch {
    return false
  }
}

/* The "checked" marker of a cached file: OPFS edu-verified/<cache name>.json. */
async function markerDir(create = false) {
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle(VERIFIED_DIR, { create })
}
async function readMarker(name) {
  try {
    const f = await (await (await markerDir()).getFileHandle(`${name}.json`)).getFile()
    return JSON.parse(await f.text())
  } catch {
    return null
  }
}
async function writeMarker(name, marker) {
  const handle = await (await markerDir(true)).getFileHandle(`${name}.json`, { create: true })
  const bytes = new TextEncoder().encode(JSON.stringify(marker))
  if (handle.createSyncAccessHandle) {
    // Workers have sync access handles everywhere OPFS exists (createWritable is missing in older Safari).
    const h = await handle.createSyncAccessHandle()
    try {
      h.truncate(0)
      h.write(bytes, { at: 0 })
      h.flush()
    } finally {
      h.close()
    }
  } else {
    const w = await handle.createWritable()
    await w.write(bytes)
    await w.close()
  }
}
async function deleteMarker(name) {
  try {
    await (await markerDir()).removeEntry(`${name}.json`)
  } catch {}
}

const integrityError = (message) => Object.assign(new Error(message), { name: 'IntegrityError', kind: 'integrity' })

/**
 * Check the cached file against its SHA-256 (or a still-valid marker). On a mismatch: delete the file
 * and its marker, and throw. Returns true if it was hashed now, false if the marker was still valid.
 */
async function verifyCached(cm, name, file, expected, bytes, report) {
  const marker = await readMarker(name)
  if (marker && marker.name === name && marker.size === file.size && marker.lastModified === file.lastModified && marker.sha256 === expected) return false
  await deleteMarker(name)
  let got = null
  if (file.size === bytes) {
    report(0)
    got = await hashBlob(file, { onProgress: report })
  }
  if (got !== expected) {
    await cm.delete(name).catch(() => {})
    const why = file.size !== bytes ? `It has ${file.size} bytes instead of ${bytes}.` : ''
    throw integrityError(mismatchMessage('The downloaded model file', expected, got, `${why} It was deleted and not loaded; download it again.`))
  }
  await writeMarker(name, { name, size: file.size, lastModified: file.lastModified, sha256: got, checkedAt: Date.now() }).catch(() => {})
  return true
}

self.onmessage = async ({ data: msg }) => {
  const { id, type } = msg
  try {
    if (type === 'load') {
      const { Wllama } = await lib()
      if (wllama && (loadedUrl !== msg.url || loadedCtx !== msg.contextWindow)) {
        await wllama.exit().catch(() => {})
        wllama = null
      }
      if (!wllama) {
        wllama = new Wllama(WASM, { suppressNativeLog: true, allowOffline: true })
        wllama.setCompat(COMPAT_WASM)
      }
      if (!msg.sha256) throw integrityError('This model has no SHA-256 fingerprint in models.config.js, so it is not loaded.')
      const cm = wllama.cacheManager
      const fromCache = await inCache(cm, msg.url, msg.bytes)
      let verified = false
      if (!wllama.isModelLoaded()) {
        // 1. Download into the cache (or find it there).
        const model = await wllama.modelManager.getModelOrDownload(
          { url: msg.url },
          { progressCallback: ({ loaded, total }) => post({ id, type: 'progress', progress: { phase: 'download', progress: total ? loaded / total : 0, loaded, total } }) },
        )
        // 2. Check it. The File handed to wllama is the one that was hashed (a File from OPFS is a
        //    snapshot: reading it fails if the file changes afterwards).
        const name = await cm.getNameFromURL(msg.url)
        const [file] = await model.open()
        if (!file) throw integrityError('The downloaded model file is missing from the browser storage.')
        const report = (f) => post({ id, type: 'progress', progress: { phase: 'verify', progress: f, text: `Checking file fingerprint… ${Math.floor(f * 100)}%` } })
        verified = await verifyCached(cm, name, file, msg.sha256, msg.bytes, report)
        // 3. Load exactly that file.
        await wllama.loadModel([file], {
          n_ctx: msg.contextWindow,
          n_parallel: 1,
          // Keep Qwen3's <think>…</think> in the reply text (llm.js splits it) and don't turn
          // <tool_call> text into structured calls: the lessons parse the raw reply themselves.
          reasoning_format: 'none',
          skip_chat_parsing: true,
        })
        const threads = { threads: wllama.getNumThreads(), multithread: wllama.isMultithread(), crossOriginIsolated: !!self.crossOriginIsolated, hardwareConcurrency: navigator.hardwareConcurrency || null }
        console.info(`[llm] wllama loaded ${msg.url.split('/').pop()}: ${threads.threads} thread(s), multithread ${threads.multithread}, crossOriginIsolated ${threads.crossOriginIsolated}, hardwareConcurrency ${threads.hardwareConcurrency}, fingerprint ${verified ? 'checked now' : 'checked earlier (marker)'}`)
        threadInfo = threads
      }
      loadedUrl = msg.url
      loadedCtx = msg.contextWindow
      post({ id, type: 'done', result: { modelId: msg.url, fromCache, verified, ...(threadInfo || {}), webgpu: wllama.isSupportWebGPU?.() ?? null } })
    } else if (type === 'chat') {
      if (!wllama?.isModelLoaded()) throw new Error('No model is loaded yet.')
      chatAbort = new AbortController()
      const req = { ...msg.request, stream: true, abortSignal: chatAbort.signal }
      const t0 = performance.now()
      let content = ''
      let finish = null
      let usage = null
      let timings = null
      const logprobs = []
      try {
        if (req.logprobs) {
          // llama.cpp leaves the end-of-message token out of streamed odds, but keeps it in a
          // non-streamed reply (as an empty string). The next-word lesson needs it, so ask in one go
          // and give end tokens a readable name.
          const res = await wllama.createChatCompletion({ ...req, stream: false })
          const choice = res.choices?.[0]
          content = choice?.message?.content || ''
          finish = choice?.finish_reason || null
          usage = res.usage || null
          timings = res.timings || null
          const name = (t) => (t.token === '' && wllama.isTokenEOG(t.id) ? { ...t, token: '<|end|>' } : t)
          for (const t of choice?.logprobs?.content || []) logprobs.push({ ...name(t), top_logprobs: (t.top_logprobs || []).map(name) })
          post({ id, type: 'delta', delta: content, logprobs })
        } else {
          const chunks = await wllama.createChatCompletion(req)
          for await (const chunk of chunks) {
            const choice = chunk.choices?.[0]
            const delta = choice?.delta?.content || ''
            if (delta) {
              content += delta
              post({ id, type: 'delta', delta, logprobs: null })
            }
            if (choice?.finish_reason) finish = choice.finish_reason
            if (chunk.usage) usage = chunk.usage
            if (chunk.timings) timings = chunk.timings
          }
        }
      } catch (err) {
        if (!chatAbort.signal.aborted) throw err
        finish = 'abort'
      } finally {
        chatAbort = null
      }
      if (timings) {
        usage = {
          prompt_tokens: usage?.prompt_tokens ?? timings.prompt_n,
          completion_tokens: usage?.completion_tokens ?? timings.predicted_n,
          ...usage,
          extra: {
            prefill_tokens_per_s: timings.prompt_per_second,
            decode_tokens_per_s: timings.predicted_per_second,
            time_to_first_token_s: timings.prompt_ms / 1000,
          },
        }
      }
      post({ id, type: 'done', result: { content, finish_reason: finish, usage, logprobs: req.logprobs ? logprobs : null, ms: Math.round(performance.now() - t0), model: loadedUrl } })
    } else if (type === 'abort') {
      chatAbort?.abort()
      post({ id, type: 'done', result: true })
    } else if (type === 'unload') {
      await wllama?.exit().catch(() => {})
      wllama = null
      loadedUrl = null
      threadInfo = null
      post({ id, type: 'done', result: true })
    } else {
      throw new Error(`Unknown message ${type}`)
    }
  } catch (err) {
    post({ id, type: 'error', error: describe(err) })
  }
}
