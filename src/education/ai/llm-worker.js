/* The chat model in a Web Worker: wllama (llama.cpp compiled to WebAssembly, using WebGPU when the
   browser has it). The library is imported dynamically on the first 'load' message, so a visitor who
   never clicks Download never fetches it. Talk to it through llm.js only.

   The model is one GGUF file, downloaded from its maker's own Hugging Face repository at a pinned
   commit and kept in the browser's private file storage (OPFS, folder "cache").

   Messages in:  { id, type: 'load'|'chat'|'abort'|'unload', ... }
   Messages out: { id, type: 'progress'|'delta'|'done'|'error', ... } */

let mod = null
let wllama = null
let loadedUrl = null
let loadedCtx = null
let chatAbort = null

const WASM = { default: new URL('/wllama/wllama.wasm', self.location.origin).href }

async function lib() {
  if (!mod) mod = await import('@wllama/wllama')
  return mod
}

/** Turn whatever went wrong into something the page can explain in plain words. */
function describe(err) {
  const name = err?.name || 'Error'
  const message = String(err?.message || err)
  let kind = 'other'
  if (name === 'WllamaAbortError' || name === 'AbortError') kind = 'aborted'
  else if (err?.type === 'kv_cache_full' || /context (window )?size|exceed(s|ed)? (the )?(available )?context|kv cache|kv_cache|n_ctx/i.test(message)) kind = 'context'
  else if (/device (was )?lost|GPUDevice.*lost/i.test(message)) kind = 'device-lost'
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

self.onmessage = async ({ data: msg }) => {
  const { id, type } = msg
  try {
    if (type === 'load') {
      const { Wllama } = await lib()
      if (wllama && (loadedUrl !== msg.url || loadedCtx !== msg.contextWindow)) {
        await wllama.exit().catch(() => {})
        wllama = null
      }
      if (!wllama) wllama = new Wllama(WASM, { suppressNativeLog: true, allowOffline: true })
      const fromCache = await inCache(wllama.cacheManager, msg.url, msg.bytes)
      if (!wllama.isModelLoaded()) {
        await wllama.loadModelFromUrl(msg.url, {
          n_ctx: msg.contextWindow,
          n_parallel: 1,
          // Keep Qwen3's <think>…</think> in the reply text (llm.js splits it) and don't turn
          // <tool_call> text into structured calls: the lessons parse the raw reply themselves.
          reasoning_format: 'none',
          skip_chat_parsing: true,
          progressCallback: ({ loaded, total }) => post({ id, type: 'progress', progress: { progress: total ? loaded / total : 0, loaded, total } }),
        })
      }
      loadedUrl = msg.url
      loadedCtx = msg.contextWindow
      post({ id, type: 'done', result: { modelId: msg.url, fromCache, webgpu: wllama.isSupportWebGPU?.() ?? null } })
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
      post({ id, type: 'done', result: true })
    } else {
      throw new Error(`Unknown message ${type}`)
    }
  } catch (err) {
    post({ id, type: 'error', error: describe(err) })
  }
}
