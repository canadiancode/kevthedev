/* Single source of truth for every model the lessons can download.

   Every model file comes straight from its maker's own Hugging Face repository (Qwen/…, BAAI/…),
   never from a third-party conversion. The chat models are the GGUF files the Qwen team publishes
   itself, run in the browser by wllama (llama.cpp compiled to WebAssembly, with WebGPU).

   Why no Gemma: Google's own Gemma 3 1B GGUF (google/gemma-3-1b-it-qat-q4_0-gguf) is gated behind a
   Hugging Face login and licence click, so a visitor's browser can't download it, and Google's
   ungated Gemma 4 files start at 3.4 GB. The Qwen team publishes only 8-bit GGUFs of Qwen3 0.6B and
   1.7B, which is why those downloads are bigger than a 4-bit build would be.

   Every download is pinned to one exact commit (rev), so visitors get exactly the files that were
   checked, even if a repo changes later. To move to a newer upload: check the repo's new commit,
   update rev and bytes here, and re-test.

   Every file also has its SHA-256 fingerprint here. The browser checks each download against it before
   the file is used (sha256.js; llm-worker.js for the chat models, Transformers.js's fetch and cache
   hooks for the search model and tokenizers) and deletes a file that doesn't match. Where the numbers
   come from: the GGUFs and the ONNX model are Git LFS files, whose SHA-256 Hugging Face publishes
   (https://huggingface.co/api/models/<repo>/paths-info/<rev>); the small JSON files are plain Git
   files (Hugging Face publishes their Git blob id, not a SHA-256). Every value below was also checked
   by downloading the file at the pinned commit and running `shasum -a 256` on it (2026-12-06). */

const QWEN = { creator: "Alibaba's Qwen team", owner: "the Qwen team's", license: 'Apache 2.0', licenseUrl: null }

/** One entry per chat model. gguf: the maker's repo, the file, the commit, the exact size in bytes and the SHA-256.
    vramMB: rough memory to run it with a 4,096-token window (weights + memory for the conversation). */
function chat({ label, params, family, gguf, quant, vramMB, thinking = false, fullName, original, maker = QWEN }) {
  const url = `https://huggingface.co/${gguf.repo}/resolve/${gguf.rev}/${gguf.file}`
  return {
    label,
    params,
    family,
    downloadMB: Math.round(gguf.bytes / 1e6),
    vramMB,
    thinking,
    systemRole: true,
    id: `${gguf.repo}/${gguf.file}`,
    rev: gguf.rev,
    url,
    gguf,
    source: {
      what: `${fullName}, ${quant}, by ${maker.creator}`,
      creator: maker.creator,
      license: maker.license,
      licenseUrl: maker.licenseUrl,
      repo: `https://huggingface.co/${gguf.repo}`,
      original: `https://huggingface.co/${original}`,
      buildNote: `Official release: the GGUF file ${maker.owner} own repository publishes, downloaded as-is (no third-party conversion).`,
    },
  }
}

export const CHAT_MODELS = {
  // Light tier, and the thinking lesson's model on light devices.
  'qwen3-0.6b': chat({
    label: 'Qwen3 0.6B', params: '0.6B', family: 'Qwen3', quant: '8-bit', vramMB: 1150, thinking: true,
    fullName: 'Qwen3 0.6B', original: 'Qwen/Qwen3-0.6B',
    gguf: { repo: 'Qwen/Qwen3-0.6B-GGUF', file: 'Qwen3-0.6B-Q8_0.gguf', rev: '23749fefcc72300e3a2ad315e1317431b06b590a', bytes: 639446688,
      sha256: '9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031' },
  }),
  'qwen3-1.7b': chat({
    label: 'Qwen3 1.7B', params: '1.7B', family: 'Qwen3', quant: '8-bit', vramMB: 2400, thinking: true,
    fullName: 'Qwen3 1.7B', original: 'Qwen/Qwen3-1.7B',
    gguf: { repo: 'Qwen/Qwen3-1.7B-GGUF', file: 'Qwen3-1.7B-Q8_0.gguf', rev: '90862c4b9d2787eaed51d12237eafdfe7c5f6077', bytes: 1834426016,
      sha256: '061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a' },
  }),
  'qwen3-4b': chat({
    label: 'Qwen3 4B', params: '4B', family: 'Qwen3', quant: '4-bit (Q4_K_M)', vramMB: 3200, thinking: true,
    fullName: 'Qwen3 4B', original: 'Qwen/Qwen3-4B',
    gguf: { repo: 'Qwen/Qwen3-4B-GGUF', file: 'Qwen3-4B-Q4_K_M.gguf', rev: 'bc640142c66e1fdd12af0bd68f40445458f3869b', bytes: 2497280256,
      sha256: '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5' },
  }),
}

/** Device tiers. Every lesson uses the same model for a tier, so one download serves all of them. */
export const TIERS = {
  full: { label: 'Full', who: 'Desktops and laptops with a strong GPU', model: 'qwen3-4b' },
  standard: { label: 'Standard', who: 'Most laptops', model: 'qwen3-1.7b' },
  light: { label: 'Light', who: 'Phones, tablets and low-memory devices', model: 'qwen3-0.6b' },
}
export const TIER_ORDER = ['light', 'standard', 'full']

/** For lessons that need a model that can think (Qwen3) even on the Light tier (Light is Qwen3 already). */
export const THINKING_LIGHT_MODEL = 'qwen3-0.6b'

/** Default context window set at load time. Higher costs GPU memory. */
export const DEFAULT_CONTEXT_WINDOW = 4096

/** Search model (Transformers.js, runs on WASM everywhere). bge: CLS pooling, normalized,
    query prefix on questions only. Downloaded from BAAI's own repository (its official ONNX export),
    not a third-party conversion, so it's the full-precision file (no 8-bit version is published there). */
export const EMBEDDER = {
  repo: 'BAAI/bge-small-en-v1.5',
  revision: '5c38ec7c405ec4b44b94cc5a9bb96e735b38267a',
  label: 'bge-small-en-v1.5',
  dtype: 'fp32',
  file: 'onnx/model.onnx',
  // Exactly the files Transformers.js fetches for this pipeline (checked by logging its requests).
  files: {
    'config.json': { bytes: 743, sha256: '094f8e891b932f2000c92cfc663bac4c62069f5d8af5b5278c4306aef3084750' },
    'tokenizer.json': { bytes: 711396, sha256: 'd241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66' },
    'tokenizer_config.json': { bytes: 366, sha256: '9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3' },
    'onnx/model.onnx': { bytes: 133093490, sha256: '828e1496d7fabb79cfa4dcd84fa38625c0d3d21da474a00f08db0f559940cf35' },
  },
  downloadMB: 133,
  dims: 384,
  pooling: 'cls',
  queryPrefix: 'Represent this sentence for searching relevant passages: ',
  source: {
    what: 'bge-small-en-v1.5 embedding model by BAAI (Beijing Academy of Artificial Intelligence)',
    creator: 'BAAI',
    license: 'MIT',
    repo: 'https://huggingface.co/BAAI/bge-small-en-v1.5',
    original: 'https://huggingface.co/BAAI/bge-small-en-v1.5',
    buildBy: 'BAAI',
    buildNote: "Official release: downloaded straight from BAAI's own repository (its ONNX export of the model).",
    files: 'onnx/model.onnx (the model, about 133 MB), tokenizer.json, tokenizer_config.json, config.json',
  },
}

/** Tokenizers (Transformers.js AutoTokenizer). 'qwen' is the tokenizer of the lesson chat models. */
export const TOKENIZERS = {
  qwen: {
    repo: 'Qwen/Qwen2.5-0.5B-Instruct',
    revision: '7ae557604adf67be50417f59c2c2f167def9a775',
    label: 'Qwen2.5 tokenizer',
    files: {
      'tokenizer.json': { bytes: 7031645, sha256: 'c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539' },
      'tokenizer_config.json': { bytes: 7305, sha256: '5b5d4f65d0acd3b2d56a35b56d374a36cbc1c8fa5cf3b3febbbfabf22f359583' },
    },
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

/** Every Hugging Face file Transformers.js may use, by repository: the pinned commit and each file's
    SHA-256 and size. Anything else from Hugging Face is refused (see pinTransformersDownloads in sha256.js). */
export const PINNED_HF_FILES = Object.fromEntries(
  [EMBEDDER, ...Object.values(TOKENIZERS)].map((x) => [x.repo, { rev: x.revision, files: x.files }]),
)

/** Runtime files served from this site (not from Hugging Face), from official releases: the .wasm files are byte-for-byte copies; the JavaScript is bundled by this site. */
export const RUNTIMES = {
  wllama: {
    what: 'wllama (llama.cpp compiled to WebAssembly, runs the model on your graphics chip with WebGPU): about 11 MB, or its 18 MB compatibility build on browsers that need it (Safari)',
    from: 'From the official wllama release on npm (unmodified .wasm copies of @wllama/wllama and @wllama/wllama-compat, JavaScript bundled by this site)',
    project: 'https://github.com/ngxson/wllama',
    files: 'https://www.npmjs.com/package/@wllama/wllama',
    license: 'MIT',
    servedFrom: '/wllama/ on this site',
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
 * @returns {{what:string, license:string, links:{label:string,href:string}[], note:string, files:string[],
 *   fingerprints:{file:string, bytes:number, sha256:string, href:string}[], runtime:object, hosts:string}}
 */
export function sourceInfo(kind, m) {
  if (kind === 'model') {
    return {
      pinned: pinned(m.source.repo, m.rev),
      what: m.source.what,
      license: m.source.license,
      licenseUrl: m.source.licenseUrl,
      note: m.source.buildNote,
      links: [
        { label: `${m.gguf.repo} (the exact file, from the maker's own repository)`, href: m.source.repo },
        { label: `${m.source.original.replace('https://huggingface.co/', '')} (the original model)`, href: m.source.original },
      ],
      files: [
        `From ${m.source.repo}: ${m.gguf.file} (the whole model in one file, about ${formatMB(m.downloadMB)})`,
        'From this site: wllama.wasm (the runtime) and the wllama code',
      ],
      fingerprints: [fingerprint(m.gguf.repo, m.rev, m.gguf.file, m.gguf)],
      runtime: RUNTIMES.wllama,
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
      links: [{ label: `${EMBEDDER.repo} (the exact files, BAAI's own repository)`, href: src.repo }],
      files: [`From ${src.repo}: ${src.files}`, 'From this site: ort-wasm-simd-threaded.wasm (ONNX Runtime) and the Transformers.js code'],
      fingerprints: fingerprints(EMBEDDER),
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
    fingerprints: fingerprints(t),
    runtime: RUNTIMES.transformers,
    hosts: DOWNLOAD_HOSTS,
  }
}

/** One file's fingerprint for the source panel: name, size, SHA-256 and a link to the file at the pinned commit. */
function fingerprint(repo, rev, file, f) {
  return { file, bytes: f.bytes, sha256: f.sha256, href: `https://huggingface.co/${repo}/blob/${rev}/${file}` }
}
const fingerprints = (x) => Object.entries(x.files).map(([file, f]) => fingerprint(x.repo, x.revision, file, f))

/** The exact commit every visitor downloads: short id for display, link to the files at that commit. */
function pinned(repo, rev) {
  return { short: rev.slice(0, 7), href: `${repo}/tree/${rev}` }
}

/** Resolve a model key ('qwen3-1.7b') or tier ('light') to its model record. f16 is accepted for
    compatibility and ignored: llama.cpp picks the GPU maths itself. */
export function resolveChatModel(keyOrTier) {
  const key = TIERS[keyOrTier]?.model || keyOrTier
  if (CHAT_MODELS[key]) return { key, ...CHAT_MODELS[key] }
  for (const [k, v] of Object.entries(CHAT_MODELS)) if (v.id === keyOrTier) return { key: k, ...v }
  throw new Error(`Unknown model or tier: ${keyOrTier}`)
}

/** Short label used in badges and replay file names, e.g. "qwen3-0.6b". */
export function modelSlug(keyOrId) {
  if (CHAT_MODELS[keyOrId]) return keyOrId
  try { return resolveChatModel(keyOrId).key } catch { return String(keyOrId) }
}

export function formatMB(mb) {
  return mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`
}
