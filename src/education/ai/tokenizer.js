/* Real tokenizers in the page (Transformers.js AutoTokenizer). Only the tokenizer files download
   (a few MB, no model). Transformers.js itself is imported on the first load().

   import * as tok from '../ai/tokenizer.js'
   await tok.load('qwen', { onProgress })
   const r = tok.tokenize('strawberry')   // { tokens: [{ ids:[...], text:'straw' }, ...], count, chars, words, vocab }

   Every tokenizer file is checked against its SHA-256 in models.config.js before it's used, when it
   downloads and when it comes from the browser cache (pinTransformersDownloads in sha256.js). */

import { TOKENIZERS, DEFAULT_TOKENIZER, PINNED_HF_FILES } from './models.config.js'
import { pinTransformersDownloads, isPinnedCached } from './sha256.js'

let T = null
const loaded = new Map() // name -> tokenizer

async function lib() {
  if (T) return T
  T = await import('@huggingface/transformers')
  T.env.allowLocalModels = false
  // No ONNX model runs on this page's thread, but never let ONNX Runtime fall back to its CDN default.
  T.env.useWasmCache = false
  if (T.env.backends?.onnx?.wasm) T.env.backends.onnx.wasm.wasmPaths = { wasm: new URL('/ort/ort-wasm-simd-threaded.wasm', location.origin).href }
  pinTransformersDownloads(T, PINNED_HF_FILES)
  return T
}

/**
 * @param {string} name key of TOKENIZERS in models.config.js
 * @param {{onProgress?:(p:{progress:number,loaded:number,total:number})=>void, signal?:AbortSignal}} opts
 * @returns {Promise<{name:string,label:string,vocab:number|null,fromCache:boolean}>}
 */
export async function load(name = DEFAULT_TOKENIZER, { onProgress, signal } = {}) {
  const cfg = TOKENIZERS[name]
  if (!cfg) throw new Error(`Unknown tokenizer ${name}`)
  if (loaded.has(name)) return info(name, true)
  const fromCache = await isCached(name)
  const t = await lib()
  const files = {}
  const work = t.AutoTokenizer.from_pretrained(cfg.repo, {
    revision: cfg.revision,
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return
      files[p.file] = p
      const all = Object.values(files)
      const l = all.reduce((s, f) => s + f.loaded, 0)
      const tot = all.reduce((s, f) => s + f.total, 0)
      onProgress?.({ progress: l / tot, loaded: l, total: tot })
    },
  })
  // Fetches can't be stopped mid-way here; cancelling just stops waiting for them.
  const tk = await (signal
    ? Promise.race([work, new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('Download cancelled.'), { kind: 'aborted' })), { once: true }))])
    : work)
  loaded.set(name, tk)
  return info(name, fromCache)
}

function info(name, fromCache) {
  return { name, label: TOKENIZERS[name].label, vocab: vocabSize(loaded.get(name)), fromCache }
}

function vocabSize(tk) {
  try {
    const v = tk.get_vocab?.()
    if (v) return v instanceof Map ? v.size : Object.keys(v).length
  } catch {}
  return tk?.vocab_size ?? null
}

export function isReady(name = DEFAULT_TOKENIZER) {
  return loaded.has(name)
}

function get(name) {
  const tk = loaded.get(name)
  if (!tk) throw new Error('Load the tokenizer first.')
  return tk
}

const DEC = { skip_special_tokens: false, clean_up_tokenization_spaces: false }

/** Token IDs for a text (no special tokens added). */
export function encode(text, name = DEFAULT_TOKENIZER) {
  return get(name).encode(text, { add_special_tokens: false })
}

export function decode(ids, name = DEFAULT_TOKENIZER) {
  return get(name).decode(ids, DEC)
}

export function countTokens(text, name = DEFAULT_TOKENIZER) {
  return text ? encode(text, name).length : 0
}

/**
 * Cut text into tokens with the text each one stands for.
 * Byte-level BPE can split one character (emoji, accents, CJK) over several tokens; those are
 * grouped into one entry with several ids, so nothing shows up as "�".
 * Each piece is decoded after the two tokens before it, so leading spaces come out right.
 * @returns {{tokens:{ids:number[], text:string}[], count:number, chars:number, words:number, vocab:number|null}}
 */
export function tokenize(text, name = DEFAULT_TOKENIZER) {
  const tk = get(name)
  const ids = text ? encode(text, name) : []
  const tokens = []
  let window = []
  let pendingIds = []
  for (let i = 0; i < ids.length; i++) {
    const group = [...pendingIds, ids[i]]
    const before = window.length ? tk.decode(window, DEC) : ''
    const both = tk.decode([...window, ...group], DEC)
    let piece = both.startsWith(before) ? both.slice(before.length) : tk.decode(group, DEC)
    if (piece.endsWith('�') && i < ids.length - 1) {
      pendingIds = group // half a character: wait for the rest
      continue
    }
    tokens.push({ ids: group, text: piece })
    window = [...window, ...group].slice(-2)
    pendingIds = []
  }
  return {
    tokens,
    count: ids.length,
    chars: [...text].length,
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    vocab: vocabSize(tk),
  }
}

/** Are this tokenizer's files in the browser cache, each saved after it matched its SHA-256?
    Doesn't load Transformers.js. */
export async function isCached(name = DEFAULT_TOKENIZER) {
  const t = TOKENIZERS[name]
  return t ? isPinnedCached(PINNED_HF_FILES, t.repo) : false
}

export async function deleteDownloaded(name = DEFAULT_TOKENIZER) {
  loaded.delete(name)
  try {
    const c = await caches.open('transformers-cache')
    const prefix = `https://huggingface.co/${TOKENIZERS[name].repo}/`
    for (const req of await c.keys()) if (req.url.startsWith(prefix)) await c.delete(req)
  } catch {}
}

export { TOKENIZERS, DEFAULT_TOKENIZER }
