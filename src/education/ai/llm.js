/* Main-thread client for the chat model. The runtime (wllama, llama.cpp in WebAssembly) lives in
   llm-worker.js and is only fetched when load() is called (after the visitor clicked Download in the
   consent card). The model file comes from its maker's own Hugging Face repository.

   import * as llm from '../ai/llm.js'
   await llm.load('auto', { onProgress, signal })
   const r = await llm.chat([{ role: 'user', content: 'Hi' }], { onToken: (t, all) => ..., max_tokens: 200 })
   const { data } = await llm.json(messages, schema, { max_tokens: 300 })

   One chat model at a time: loading a different model (another tier, or another context window)
   first unloads the old one and terminates its worker, so two models never sit in memory together.
   Leaving the page (pagehide) does the same; if the page comes back from the back/forward cache, the
   model is loaded again (from the browser's storage) on the next chat() call. */

import { detect } from './capabilities.js'
import { resolveChatModel, DEFAULT_CONTEXT_WINDOW, CHAT_MODELS, TIERS } from './models.config.js'
import { schemaToGrammar } from './json-grammar.js'
import { VERIFIED_DIR } from './sha256.js'

/** Hard ceilings for every chat() call. Lessons ask for less; these only stop a runaway request. */
export const MAX_TOKENS_CEILING = 2048
/** Prompt size ceiling in characters, per token of context window (about 4 characters a token, x2 margin). */
const PROMPT_CHARS_PER_CTX_TOKEN = 8

export class LLMError extends Error {
  /** kind: 'oom' | 'device-lost' | 'no-webgpu' | 'no-f16' | 'storage' | 'network' | 'aborted' | 'crashed' | 'context' | 'integrity' | 'other' */
  constructor(message, kind = 'other', name = 'LLMError') {
    super(message)
    this.name = name
    this.kind = kind
  }
}

/** Plain-language explanation for each error kind, for the replay fallback message. */
export const ERROR_TEXT = {
  oom: 'Your device ran out of memory for this model, so here is a recorded run instead.',
  'device-lost': 'The graphics chip gave up on this model (usually not enough memory), so here is a recorded run instead.',
  'no-webgpu': "This browser can't run the model (no WebGPU), so here is a recorded run instead.",
  'no-f16': "This graphics chip can't run this model build. Try a smaller model.",
  storage: "This browser couldn't store the model. Either there isn't enough free storage, or this is a private window (private windows can't keep model files). Try a normal window.",
  network: 'The download stopped. Check your connection and try again; finished parts are kept.',
  aborted: 'Stopped.',
  crashed: 'The model crashed, probably out of memory, so here is a recorded run instead.',
  context: "The conversation got longer than the model can hold in its memory (its context window). Start over or clear some of it and try again.",
  integrity: "The downloaded model file didn't match the fingerprint its maker published, so it was deleted and not used. Try the download again.",
  other: 'Something went wrong running the model.',
}

let worker = null
let seq = 0
const pending = new Map() // id -> { resolve, reject, onMessage }
let loaded = null // { key, id, label, ... }
let loading = null // promise of the load in progress
let queue = Promise.resolve() // chat calls run one at a time
let loadSeq = 0 // newest load() call wins
let workerModel = null // { id, contextWindow } the worker was last asked to load
let resume = null // { key, contextWindow }: the model to bring back after a back/forward-cache restore
let resuming = null

/** Fires 'unloaded' when the model is gone without the page asking (crash, out of memory). */
export const events = new EventTarget()
function dropModel() {
  const had = loaded
  loaded = null
  if (had) events.dispatchEvent(new Event('unloaded'))
}

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id)
    if (!p) return
    if (data.type === 'done') {
      pending.delete(data.id)
      p.resolve(data.result)
    } else if (data.type === 'error') {
      pending.delete(data.id)
      const e = data.error
      if (e.kind === 'device-lost' || e.kind === 'oom') dropModel()
      p.reject(new LLMError(e.message, e.kind, e.name))
    } else p.onMessage?.(data)
  }
  worker.onerror = (ev) => {
    ev.preventDefault?.()
    killWorker(new LLMError(ev.message || 'The model worker crashed.', 'crashed'))
  }
  return worker
}

function killWorker(err) {
  worker?.terminate()
  worker = null
  workerModel = null
  loading = null
  if (err?.kind !== 'aborted') dropModel()
  else loaded = null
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

/** Which model a target ('auto' | tier | model key) means on this device. */
export async function pick(target = 'auto') {
  const caps = await detect()
  let t = target
  if (t === 'auto') {
    if (caps.tier === 'replay') throw new LLMError(caps.reason || ERROR_TEXT['no-webgpu'], 'no-webgpu')
    t = caps.tier
  }
  return { ...resolveChatModel(t), tier: TIERS[t] ? t : null }
}

/**
 * Download (or load from the browser cache) and start a chat model.
 * @param {string} target 'auto' | 'light' | 'standard' | 'full' | model key like 'qwen3-0.6b'
 * @param {{onProgress?:(p:{progress:number,text:string,timeElapsed:number})=>void, signal?:AbortSignal, contextWindow?:number}} opts
 * @returns {Promise<{key:string,id:string,label:string,downloadMB:number,fromCache:boolean,thinking:boolean,contextWindow:number}>}
 */
export async function load(target = 'auto', { onProgress, signal, contextWindow = DEFAULT_CONTEXT_WINDOW } = {}) {
  const cancelled = () => new LLMError('Download cancelled.', 'aborted')
  const m = await pick(target)
  const same = () => loaded && loaded.id === m.id && loaded.contextWindow === contextWindow
  if (same()) return loaded
  const mine = ++loadSeq
  // Wait for an earlier load and any running chat, but let this call be cancelled while it waits.
  let started = false
  let mineP = null
  let rejectWait
  const waitAborted = new Promise((_, rej) => (rejectWait = rej))
  waitAborted.catch(() => {})
  const onAbort = () => (started ? killWorker(cancelled()) : rejectWait(cancelled()))
  if (signal?.aborted) throw cancelled()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    while (loading) await Promise.race([loading.catch(() => {}), waitAborted])
    await Promise.race([queue, waitAborted])
    if (mine !== loadSeq) throw cancelled() // a newer load() took over
    if (same()) return loaded
    started = true
    // A different model (or window) than the worker holds: free the old one completely first.
    if (worker && workerModel && (workerModel.id !== m.id || workerModel.contextWindow !== contextWindow)) await shutdownWorker()
    workerModel = { id: m.id, contextWindow }
    loading = mineP = call('load', { url: m.url, bytes: m.gguf.bytes, sha256: m.gguf.sha256, contextWindow }, (msg) => msg.type === 'progress' && onProgress?.(msg.progress))
    // A failed load leaves nothing behind: the worker (and whatever it half-loaded) goes.
    const r = await mineP.catch((err) => {
      if (worker && err?.kind !== 'aborted') killWorker(new LLMError('Model load failed.', 'aborted'))
      throw err
    })
    loaded = { key: m.key, id: m.id, label: m.label, downloadMB: m.downloadMB, thinking: m.thinking, systemRole: m.systemRole !== false, tier: m.tier, contextWindow, fromCache: r.fromCache,
      verified: r.verified, threads: r.threads ?? null, multithread: r.multithread ?? null }
    if (!r.fromCache) navigator.storage?.persist?.().catch(() => {})
    return loaded
  } finally {
    if (loading === mineP) loading = null
    signal?.removeEventListener('abort', onAbort)
  }
}

/** The model that's loaded right now, or null. */
export function current() {
  return loaded
}

/**
 * Chat completion, streamed. Calls run one at a time.
 * @param {{role:'system'|'user'|'assistant', content:string}[]} messages
 * @param {{onToken?:(delta:string, soFar:string, logprobs?:any[])=>void, max_tokens?:number, temperature?:number,
 *   top_p?:number, stop?:string[], seed?:number, enable_thinking?:boolean, logprobs?:boolean, top_logprobs?:number,
 *   grammar?:string, signal?:AbortSignal}} opts
 * @returns {Promise<{content:string, thinking:string, answer:string, finish_reason:string, usage:object, logprobs:any[]|null, ms:number, model:string, aborted:boolean}>}
 */
export function chat(messages, opts = {}) {
  const ready = resumeIfNeeded()
  const run = Promise.all([queue, ready]).then(() => doChat(messages, opts))
  queue = run.catch(() => {})
  return run
}

/** After a back/forward-cache restore: load the model that was loaded before the page was hidden. */
function resumeIfNeeded() {
  if (loaded || !resume) return resuming
  const r = resume
  resume = null
  resuming = load(r.key, { contextWindow: r.contextWindow })
    .catch(() => events.dispatchEvent(new Event('unloaded')))
    .finally(() => (resuming = null))
  return resuming
}

async function doChat(messages, opts) {
  if (!loaded) throw new LLMError('Load a model first.', 'other')
  const { onToken, signal, enable_thinking, ...rest } = opts
  const maxPrompt = loaded.contextWindow * PROMPT_CHARS_PER_CTX_TOKEN
  const promptChars = messages.reduce((n, m) => n + String(m?.content ?? '').length, 0)
  if (promptChars > maxPrompt) throw new LLMError(`${ERROR_TEXT.context} (The prompt has ${promptChars} characters; the limit is ${maxPrompt}.)`, 'context')
  const request = { messages: loaded.systemRole ? messages : foldSystem(messages), max_tokens: 512, ...rest }
  // Hard ceiling: a lesson's own smaller max_tokens is kept as it is.
  const asked = Number(request.max_tokens)
  request.max_tokens = Math.max(1, Math.min(Number.isFinite(asked) && asked > 0 ? Math.floor(asked) : 512, MAX_TOKENS_CEILING))
  // Qwen3 thinks by default; that's slow on small devices. Only think when asked to.
  if (loaded.thinking) request.chat_template_kwargs = { enable_thinking: !!enable_thinking }
  let soFar = ''
  let aborted = false
  const onAbort = () => {
    aborted = true
    call('abort').catch(() => {})
  }
  if (signal?.aborted) throw new LLMError('Stopped.', 'aborted')
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const r = await call('chat', { request }, (msg) => {
      if (msg.type !== 'delta') return
      soFar += msg.delta
      onToken?.(msg.delta, soFar, msg.logprobs)
    })
    return { ...r, ...splitThinking(r.content), aborted, finish_reason: aborted ? 'abort' : r.finish_reason }
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
}

/** For models whose chat format has no "system" role (Gemma): put the system text at the top of the
    first user message, which is what Gemma's own chat template does. */
function foldSystem(messages) {
  const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
  const rest = messages.filter((m) => m.role !== 'system')
  if (!sys) return rest
  const i = rest.findIndex((m) => m.role === 'user')
  if (i < 0) return [{ role: 'user', content: sys }, ...rest]
  return rest.map((m, j) => (j === i ? { ...m, content: `${sys}\n\n${m.content}` } : m))
}

/**
 * Chat with the output forced to match a JSON schema (turned into a llama.cpp grammar).
 * Tell the model about the JSON shape in the prompt too, so it knows what the fields mean.
 * @returns {Promise<{data:any, content:string, ...}>} data is the parsed object (null if it couldn't be parsed, e.g. cut off by max_tokens)
 */
export async function json(messages, schema, opts = {}) {
  // wllama ignores response_format and its own json_schema option fails in the browser build, so the
  // schema goes in as a GBNF grammar (see json-grammar.js).
  const r = await chat(messages, { temperature: 0, ...opts, enable_thinking: false, grammar: schemaToGrammar(schema) })
  let data = null
  let parseError = null
  try {
    data = JSON.parse(r.answer || r.content)
  } catch (e) {
    parseError = e.message
  }
  return { ...r, data, parseError }
}

/** Split Qwen3-style "<think>...</think>answer" output. */
export function splitThinking(content = '') {
  const m = content.match(/^\s*<think>([\s\S]*?)(<\/think>|$)([\s\S]*)$/)
  if (!m) return { thinking: '', answer: content }
  return { thinking: m[1].trim(), answer: m[3].replace(/^\s+/, '') }
}

/** Ask the worker to free the model, wait a little for it, then terminate the worker. Doesn't fire 'unloaded'. */
async function shutdownWorker() {
  if (!worker) return
  await Promise.race([call('unload').catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
  killWorker(new LLMError('Model unloaded.', 'aborted'))
}

/** Free the GPU memory and stop the worker (the download stays cached). */
export async function unload() {
  resume = null
  await shutdownWorker()
  loaded = null
}

// Leaving the page: free the model and the worker at once (a page in the back/forward cache would
// otherwise keep gigabytes of GPU memory). Coming back from that cache: reload it on the next chat().
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (!worker) return
    if (loaded) resume = { key: loaded.key, contextWindow: loaded.contextWindow }
    // Terminating the worker frees the WebAssembly memory and the GPU device; no time to ask nicely.
    killWorker(new LLMError('The page was closed.', 'aborted'))
  })
  window.addEventListener('pageshow', (ev) => {
    if (!ev.persisted) resume = null // a fresh page load: nothing to bring back
  })
}

/** wllama keeps downloads in the browser's private file storage (OPFS), folder "cache", named
    sha1(url) + "_" + file name. Read it directly so checking doesn't load the runtime. */
async function opfsCache() {
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle('cache')
}
async function cacheName(url) {
  const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(url))
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex}_${url.split('/').pop()}`
}

/** Is this model in the browser, and has it matched its SHA-256? 'checked': the file is there and the
    "checked" marker written by llm-worker.js still fits it (name, size, last-modified time, and the
    SHA-256 in models.config.js). 'unchecked': the whole file is there but has no valid marker yet
    (e.g. downloaded before markers existed): loading checks it first, with no new download. 'none':
    not downloaded (or only partly). Doesn't load the runtime. */
export async function downloadState(target = 'auto') {
  let m
  try {
    m = await pick(target)
  } catch {
    return 'none'
  }
  let name, file
  try {
    name = await cacheName(m.url)
    file = await (await (await opfsCache()).getFileHandle(name)).getFile()
  } catch {
    return 'none'
  }
  if (file.size !== m.gguf.bytes) return 'none'
  try {
    const root = await navigator.storage.getDirectory()
    const markerFile = await (await (await root.getDirectoryHandle(VERIFIED_DIR)).getFileHandle(`${name}.json`)).getFile()
    const mk = JSON.parse(await markerFile.text())
    return mk.name === name && mk.size === file.size && mk.lastModified === file.lastModified && mk.sha256 === m.gguf.sha256 ? 'checked' : 'unchecked'
  } catch {
    return 'unchecked'
  }
}

/** Downloaded and matched its SHA-256 (see downloadState). */
export async function isCached(target = 'auto') {
  return (await downloadState(target)) === 'checked'
}

/** Delete every downloaded chat model and stop the worker. Also clears files left by the old WebLLM runtime. */
export async function deleteDownloaded() {
  resume = null
  killWorker(new LLMError('Model deleted.', 'aborted'))
  const root = await navigator.storage.getDirectory().catch(() => null)
  for (const dir of ['cache', VERIFIED_DIR]) {
    try {
      await root?.removeEntry(dir, { recursive: true })
    } catch {}
  }
  const names = await caches.keys().catch(() => [])
  await Promise.all(names.filter((n) => n.startsWith('webllm')).map((n) => caches.delete(n)))
  if (indexedDB.databases) {
    const dbs = await indexedDB.databases().catch(() => [])
    dbs.filter((d) => d.name?.startsWith('webllm')).forEach((d) => indexedDB.deleteDatabase(d.name))
  }
}

export { CHAT_MODELS, TIERS }
