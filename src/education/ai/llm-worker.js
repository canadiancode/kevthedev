/* WebLLM in a Web Worker. The library is imported dynamically on the first 'load' message,
   so a visitor who never clicks Download never fetches it. Talk to it through llm.js only.

   Messages in:  { id, type: 'load'|'chat'|'abort'|'unload', ... }
   Messages out: { id, type: 'progress'|'delta'|'done'|'error', ... } */

let webllm = null
let engine = null
let loadedId = null

async function lib() {
  if (!webllm) webllm = await import('@mlc-ai/web-llm')
  return webllm
}

/** WebLLM's own model record, with model_lib pointing at our self-hosted copy and the weights
    locked to one Hugging Face commit (modelUrl ends in /resolve/<commit>/). */
function appConfigFor(w, modelId, libPath, modelUrl) {
  const rec = w.prebuiltAppConfig.model_list.find((m) => m.model_id === modelId)
  if (!rec) throw new Error(`WebLLM doesn't know the model ${modelId}`)
  const model_lib = libPath ? new URL(libPath, self.location.origin).href : rec.model_lib
  return { ...w.prebuiltAppConfig, model_list: [{ ...rec, model: modelUrl || rec.model, model_lib }] }
}

/** Turn whatever went wrong into something the page can explain in plain words. */
function describe(err) {
  const name = err?.name || 'Error'
  const message = String(err?.message || err)
  let kind = 'other'
  if (name === 'ContextWindowSizeExceededError' || /context window size|exceed(s|ed)? (the )?context/i.test(message)) kind = 'context'
  else if (name === 'DeviceLostError' || /device (was )?lost|GPUDevice.*lost/i.test(message)) kind = 'device-lost'
  else if (/out of memory|OutOfMemory|allocat|insufficient memory|exceeds.*(limit|size)/i.test(message)) kind = 'oom'
  else if (name === 'WebGPUNotAvailableError' || /WebGPU/i.test(message) && /not (available|supported)/i.test(message)) kind = 'no-webgpu'
  else if (name === 'ShaderF16SupportError' || /shader-f16/i.test(message)) kind = 'no-f16'
  else if (name === 'QuotaExceededError' || /quota/i.test(message)) kind = 'storage'
  else if (/fetch|network|Failed to fetch|NetworkError|load failed/i.test(message)) kind = 'network'
  return { name, message, kind }
}

const post = (msg) => self.postMessage(msg)

self.onmessage = async ({ data: msg }) => {
  const { id, type } = msg
  try {
    if (type === 'load') {
      const w = await lib()
      const appConfig = appConfigFor(w, msg.modelId, msg.lib, msg.modelUrl)
      const fromCache = await w.hasModelInCache(msg.modelId, appConfig).catch(() => false)
      if (!engine) engine = new w.MLCEngine({ appConfig, initProgressCallback: (p) => post({ id, type: 'progress', progress: p }) })
      else {
        engine.setAppConfig(appConfig)
        engine.setInitProgressCallback((p) => post({ id, type: 'progress', progress: p }))
      }
      await engine.reload(msg.modelId, { context_window_size: msg.contextWindow })
      loadedId = msg.modelId
      post({ id, type: 'done', result: { modelId: msg.modelId, fromCache } })
    } else if (type === 'chat') {
      if (!engine || !loadedId) throw new Error('No model is loaded yet.')
      const req = { ...msg.request, stream: true, stream_options: { include_usage: true } }
      const t0 = performance.now()
      const chunks = await engine.chat.completions.create(req)
      let content = ''
      let finish = null
      let usage = null
      const logprobs = []
      for await (const chunk of chunks) {
        const choice = chunk.choices?.[0]
        const delta = choice?.delta?.content || ''
        const lp = choice?.logprobs?.content || null
        if (delta || lp) {
          content += delta
          post({ id, type: 'delta', delta, logprobs: lp })
          if (lp) logprobs.push(...lp)
        }
        if (choice?.finish_reason) finish = choice.finish_reason
        if (chunk.usage) usage = chunk.usage
      }
      post({ id, type: 'done', result: { content, finish_reason: finish, usage, logprobs: req.logprobs ? logprobs : null, ms: Math.round(performance.now() - t0), model: loadedId } })
    } else if (type === 'abort') {
      await engine?.interruptGenerate()
      post({ id, type: 'done', result: true })
    } else if (type === 'unload') {
      await engine?.unload()
      loadedId = null
      post({ id, type: 'done', result: true })
    } else {
      throw new Error(`Unknown message ${type}`)
    }
  } catch (err) {
    post({ id, type: 'error', error: describe(err) })
  }
}
