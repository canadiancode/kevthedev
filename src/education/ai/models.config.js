/* Single source of truth for every model the lessons can download.
   Chat model IDs were checked against prebuiltAppConfig.model_list of @mlc-ai/web-llm 0.2.89
   (modelVersion v0_2_87/base). Download sizes are the sum of the files in each Hugging Face repo.
   If you upgrade web-llm: re-check the IDs, and re-copy the model libraries into public/webllm/
   from https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/<modelVersion>/

   Every Hugging Face download is pinned to one exact commit (rev), so visitors get exactly the files
   that were checked, even if a repo changes later. To move to a newer upload: check the repo's new
   commit, update rev here, and re-test.

   Every chat model's compiled WebGPU library (model_lib) is served from this site (public/webllm/),
   so GitHub never needs to be in the CSP. The weights come from Hugging Face. */

const HF = 'https://huggingface.co/mlc-ai/'
const LIB = '/webllm/'

/** One entry per chat model. f16 = needs the GPU feature 'shader-f16'.
    source: where the files come from, shown in the consent card (see sourceInfo()). Every download
    the lessons offer must have one. Be precise: mlc-ai's repos are the official WebLLM builds of the
    model (made by the MLC team), not the creator's own upload; the creator's repo is `original`. */
const QWEN = { creator: "Alibaba's Qwen team", owner: "Qwen's", license: 'Apache 2.0' }
const GEMMA = { creator: 'Google DeepMind', owner: "Google's", license: 'Gemma Terms of Use', licenseUrl: 'https://ai.google.dev/gemma/terms' }

function chat(base, { label, params, family, downloadMB, vramMB, lib, thinking = false, fullName, original, revs, maker = QWEN,
  chunk = 'cs1k', systemRole = true, fallback = null }) {
  const build = (q, i) => revs[i] && { id: `${base}-${q}-MLC`, rev: revs[i], lib: `${LIB}${lib}-${q}_${chunk}-webgpu.wasm`, vramMB: vramMB[i] }
  return {
    label,
    params,
    family,
    downloadMB,
    thinking,
    // false: the model's chat format has no "system" role (Gemma). llm.js folds system text into the first user turn.
    systemRole,
    // Model key to use on GPUs without 'shader-f16' when this model has no f32 build.
    fallback,
    source: {
      what: `${fullName}, 4-bit, by ${maker.creator}`,
      creator: maker.creator,
      license: maker.license,
      licenseUrl: maker.licenseUrl || null,
      original: `https://huggingface.co/${original}`,
      buildBy: 'the MLC team (mlc-ai), the makers of WebLLM',
      buildNote: `Official WebLLM build of ${maker.owner} original release, converted and 4-bit quantized by the MLC team.`,
    },
    builds: { f16: build('q4f16_1', 0), ...(revs[1] ? { f32: build('q4f32_1', 1) } : {}) },
  }
}

export const CHAT_MODELS = {
  // Light tier. Only a 16-bit GPU build exists, so GPUs without 'shader-f16' get Qwen2.5 0.5B instead.
  'gemma3-1b': chat('gemma3-1b-it', {
    label: 'Gemma 3 1B', params: '1B', family: 'Gemma 3', downloadMB: 602, vramMB: [711], lib: 'gemma3-1b-it', chunk: 'cs512',
    fullName: 'Gemma 3 1B Instruct', original: 'google/gemma-3-1b-it', maker: GEMMA, systemRole: false, fallback: 'qwen2.5-0.5b',
    revs: ['0f6103ed635931ff91a95db543365f0a77cbfb7d'],
  }),
  'qwen2.5-0.5b': chat('Qwen2.5-0.5B-Instruct', {
    label: 'Qwen2.5 0.5B', params: '0.5B', family: 'Qwen2.5', downloadMB: 290, vramMB: [945, 1060], lib: 'Qwen2-0.5B-Instruct',
    fullName: 'Qwen2.5 0.5B Instruct', original: 'Qwen/Qwen2.5-0.5B-Instruct',
    revs: ['32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad', '8e6ec5f417c7d0e1414703ef619b8a24686e3ab0'],
  }),
  'qwen3-0.6b': chat('Qwen3-0.6B', {
    label: 'Qwen3 0.6B', params: '0.6B', family: 'Qwen3', downloadMB: 352, vramMB: [1403, 1925], lib: 'Qwen3-0.6B', thinking: true,
    fullName: 'Qwen3 0.6B', original: 'Qwen/Qwen3-0.6B',
    revs: ['8c14ce481d4c692769976ad52afea453a102df19', '9b4f0b05b08c692ea86fe151ea878406ad22f428'],
  }),
  'qwen3-1.7b': chat('Qwen3-1.7B', {
    label: 'Qwen3 1.7B', params: '1.7B', family: 'Qwen3', downloadMB: 984, vramMB: [2037, 2635], lib: 'Qwen3-1.7B', thinking: true,
    fullName: 'Qwen3 1.7B', original: 'Qwen/Qwen3-1.7B',
    revs: ['80b3abcec6c3b3f5355dc0cc99cc4fb578f192bc', 'bddd4d584cabe19113f7e4ff46fd9e73b4d3dc89'],
  }),
  'qwen3-4b': chat('Qwen3-4B', {
    label: 'Qwen3 4B', params: '4B', family: 'Qwen3', downloadMB: 2279, vramMB: [3432, 4328], lib: 'Qwen3-4B', thinking: true,
    fullName: 'Qwen3 4B', original: 'Qwen/Qwen3-4B',
    revs: ['a5c9fab855e3ccbdfed2e7e69683d75f30332161', 'b7e4eb1ba80728187fb5df44055cc1a7c32310e0'],
  }),
}

/** Device tiers. Every lesson uses the same model for a tier, so one download serves all of them. */
export const TIERS = {
  full: { label: 'Full', who: 'Desktops and laptops with a strong GPU', model: 'qwen3-4b' },
  standard: { label: 'Standard', who: 'Most laptops', model: 'qwen3-1.7b' },
  light: { label: 'Light', who: 'Phones, tablets and low-memory devices', model: 'gemma3-1b' },
}
export const TIER_ORDER = ['light', 'standard', 'full']

/** For lessons that need a model that can think (Qwen3) even on the Light tier. */
export const THINKING_LIGHT_MODEL = 'qwen3-0.6b'

/** Default context window set at load time. Higher costs GPU memory. */
export const DEFAULT_CONTEXT_WINDOW = 4096

/** Search model (Transformers.js, runs on WASM everywhere). bge: CLS pooling, normalized,
    query prefix on questions only. */
export const EMBEDDER = {
  repo: 'Xenova/bge-small-en-v1.5',
  revision: 'ea104dacec62c0de699686887e3f920caeb4f3e3',
  label: 'bge-small-en-v1.5',
  dtype: 'q8',
  downloadMB: 34,
  dims: 384,
  pooling: 'cls',
  queryPrefix: 'Represent this sentence for searching relevant passages: ',
  source: {
    what: 'bge-small-en-v1.5 embedding model by BAAI (Beijing Academy of Artificial Intelligence), 8-bit',
    creator: 'BAAI',
    license: 'MIT',
    repo: 'https://huggingface.co/Xenova/bge-small-en-v1.5',
    original: 'https://huggingface.co/BAAI/bge-small-en-v1.5',
    buildBy: 'Xenova (Joshua Lochner, who maintains Transformers.js at Hugging Face)',
    buildNote: "ONNX conversion of BAAI's original model, made for Transformers.js. Not BAAI's own upload.",
    files: 'onnx/model_quantized.onnx (the model, about 34 MB), tokenizer.json, tokenizer_config.json, config.json',
  },
}

/** Tokenizers (Transformers.js AutoTokenizer). 'qwen' is the tokenizer of the lesson chat models. */
export const TOKENIZERS = {
  qwen: {
    repo: 'Qwen/Qwen2.5-0.5B-Instruct',
    revision: '7ae557604adf67be50417f59c2c2f167def9a775',
    label: 'Qwen2.5 tokenizer',
    downloadMB: 7,
    source: {
      what: "The tokenizer of Qwen2.5 by Alibaba's Qwen team (no model, just its word list and rules)",
      creator: "Alibaba's Qwen team",
      license: 'Apache 2.0',
      repo: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct',
      buildNote: "Official release: downloaded straight from the Qwen team's own repository.",
      files: 'tokenizer.json (about 7 MB) and tokenizer_config.json',
    },
  },
}
export const DEFAULT_TOKENIZER = 'qwen'

/** Runtime files served from this site (not from Hugging Face), from official releases: the .wasm files are byte-for-byte copies; the JavaScript is bundled by this site. */
export const RUNTIMES = {
  webllm: {
    what: 'WebLLM model library (compiled GPU code for this model) and the WebLLM JavaScript library (about 6 MB)',
    from: 'From the official WebLLM release by the MLC team: the GPU library is an unmodified copy, the JavaScript is bundled by this site',
    project: 'https://github.com/mlc-ai/web-llm',
    files: 'https://github.com/mlc-ai/binary-mlc-llm-libs',
    license: 'Apache 2.0',
    servedFrom: '/webllm/ on this site',
  },
  ort: {
    what: 'ONNX Runtime Web (runs the search model on your processor, about 14 MB) and the Transformers.js library',
    from: "From Microsoft's official onnxruntime-web package (unmodified .wasm copy) and Hugging Face's Transformers.js (bundled by this site)",
    project: 'https://github.com/microsoft/onnxruntime',
    files: 'https://www.npmjs.com/package/onnxruntime-web',
    license: 'MIT (ONNX Runtime), Apache 2.0 (Transformers.js)',
    servedFrom: '/ort/ on this site',
  },
  transformers: {
    what: 'Transformers.js library code (about 0.5 MB), which reads the tokenizer',
    from: "From Hugging Face's official Transformers.js release, bundled by this site",
    project: 'https://github.com/huggingface/transformers.js',
    license: 'Apache 2.0',
    servedFrom: 'this site',
  },
}

/** Hosts the downloads contact. */
export const DOWNLOAD_HOSTS =
  "huggingface.co, which hands the larger files to Hugging Face's own storage servers (addresses ending in .hf.co)"

/**
 * Everything the consent card shows about a download, in one shape.
 * @param {'model'|'embedder'|'tokenizer'} kind
 * @param {object} [m] for 'model': the result of resolveChatModel()
 * @returns {{what:string, license:string, links:{label:string,href:string}[], note:string, files:string[], runtime:object, hosts:string}}
 */
export function sourceInfo(kind, m) {
  if (kind === 'model') {
    const repo = `https://huggingface.co/mlc-ai/${m.id}`
    return {
      pinned: pinned(repo, m.rev),
      what: m.source.what,
      license: m.source.license,
      licenseUrl: m.source.licenseUrl,
      note: m.source.buildNote,
      links: [
        { label: `mlc-ai/${m.id} (the exact files)`, href: repo },
        { label: `${m.source.original.replace('https://huggingface.co/', '')} (original model by ${m.source.creator})`, href: m.source.original },
      ],
      files: [
        `From ${repo}: mlc-chat-config.json, tokenizer.json, tensor-cache.json and the weight files params_shard_*.bin (about ${formatMB(m.downloadMB)} in all)`,
        `From this site: ${m.lib.split('/').pop()} (the model library) and the WebLLM code`,
      ],
      runtime: RUNTIMES.webllm,
      hosts: DOWNLOAD_HOSTS,
    }
  }
  if (kind === 'embedder') {
    const src = EMBEDDER.source
    return {
      pinned: pinned(src.repo, EMBEDDER.revision),
      what: src.what,
      license: src.license,
      note: src.buildNote,
      links: [
        { label: `${EMBEDDER.repo} (the exact files)`, href: src.repo },
        { label: `BAAI/bge-small-en-v1.5 (original model by ${src.creator})`, href: src.original },
      ],
      files: [`From ${src.repo}: ${src.files}`, 'From this site: ort-wasm-simd-threaded.wasm (ONNX Runtime) and the Transformers.js code'],
      runtime: RUNTIMES.ort,
      hosts: DOWNLOAD_HOSTS,
    }
  }
  const t = TOKENIZERS[m || DEFAULT_TOKENIZER]
  return {
    pinned: pinned(t.source.repo, t.revision),
    what: t.source.what,
    license: t.source.license,
    note: t.source.buildNote,
    links: [{ label: `${t.repo} (the exact files, the Qwen team's own repository)`, href: t.source.repo }],
    files: [`From ${t.source.repo}: ${t.source.files}`, 'From this site: the Transformers.js code'],
    runtime: RUNTIMES.transformers,
    hosts: DOWNLOAD_HOSTS,
  }
}

/** The exact commit every visitor downloads: short id for display, link to the files at that commit. */
function pinned(repo, rev) {
  return { short: rev.slice(0, 7), href: `${repo}/tree/${rev}` }
}

/** Base URL WebLLM downloads a chat model's files from, locked to its pinned commit. */
export const chatModelBase = (m) => `${HF}${m.id}/resolve/${m.rev}/`

/** Resolve a model key ('qwen3-1.7b') or tier ('light') to the concrete build for this GPU. */
export function resolveChatModel(keyOrTier, { f16 = true } = {}) {
  const key = TIERS[keyOrTier]?.model || keyOrTier
  const m = CHAT_MODELS[key]
  if (!m) {
    // Also accept a full WebLLM model id.
    for (const [k, v] of Object.entries(CHAT_MODELS)) {
      for (const b of Object.values(v.builds)) if (b.id === keyOrTier) return { key: k, ...v, ...b, f16: b === v.builds.f16 }
    }
    throw new Error(`Unknown model or tier: ${keyOrTier}`)
  }
  if (!f16 && !m.builds.f32) return resolveChatModel(m.fallback, { f16 })
  const b = f16 ? m.builds.f16 : m.builds.f32
  return { key, ...m, ...b, f16 }
}

/** Short label used in badges and replay file names, e.g. "qwen2.5-0.5b". */
export function modelSlug(keyOrId) {
  if (CHAT_MODELS[keyOrId]) return keyOrId
  try { return resolveChatModel(keyOrId).key } catch { return String(keyOrId) }
}

export function formatMB(mb) {
  return mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`
}
