// Copies the WebAssembly runtimes the education lessons load from node_modules into public/, so they
// are served from this site (never from a CDN) and always match the installed library versions.
// Runs before `npm run dev` and `npm run build` (predev / prebuild). Only writes a file when it differs.
//
//   public/wllama/wllama.wasm                  @wllama/wllama         (llm-worker.js: WASM.default)
//   public/wllama/compat/wllama.wasm           @wllama/wllama-compat  (llm-worker.js: setCompat, Safari)
//   public/ort/ort-wasm-simd-threaded.wasm     onnxruntime-web        (embed-worker.js: wasmPaths.wasm)
//
// ONNX Runtime's .mjs glue isn't copied: Vite bundles it (the onnxruntime-web/wasm alias in
// vite.config.js points at ort.wasm.bundle.min.mjs, which has it inline), and wasmPaths sets only .wasm.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const nm = (p) => join(root, 'node_modules', p)
const pkgVersion = (name) => {
  try {
    return JSON.parse(readFileSync(nm(`${name}/package.json`), 'utf8')).version
  } catch {
    return null
  }
}
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const MiB = 2 ** 20
const CLOUDFLARE_LIMIT = 25 * MiB

const FILES = [
  { pkg: '@wllama/wllama', from: '@wllama/wllama/esm/wasm/wllama.wasm', to: 'public/wllama/wllama.wasm' },
  // Optional at install time only so a checkout without `npm install` still runs: the committed copy is kept.
  { pkg: '@wllama/wllama-compat', from: '@wllama/wllama-compat/wasm/wllama.wasm', to: 'public/wllama/compat/wllama.wasm', keepIfMissing: true },
  { pkg: 'onnxruntime-web', from: 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'public/ort/ort-wasm-simd-threaded.wasm' },
]

const problems = []
const lines = []

// wllama checks at run time that its .wasm matches the JavaScript; the compat build must be the same release.
const wv = pkgVersion('@wllama/wllama')
const cv = pkgVersion('@wllama/wllama-compat')
if (wv && cv && wv !== cv) problems.push(`@wllama/wllama-compat ${cv} doesn't match @wllama/wllama ${wv}; install the same version of both.`)

// Transformers.js pins the onnxruntime-web build it was made for.
const tf = (() => {
  try {
    return JSON.parse(readFileSync(nm('@huggingface/transformers/package.json'), 'utf8'))
  } catch {
    return null
  }
})()
const ortWanted = tf?.dependencies?.['onnxruntime-web']
const ortHave = pkgVersion('onnxruntime-web')
if (ortWanted && ortHave && ortWanted !== ortHave) problems.push(`onnxruntime-web ${ortHave} is installed but Transformers.js ${tf.version} wants ${ortWanted}.`)

for (const f of FILES) {
  const src = nm(f.from)
  const dest = join(root, f.to)
  const version = pkgVersion(f.pkg)
  if (!existsSync(src)) {
    if (f.keepIfMissing && existsSync(dest)) {
      lines.push(`kept     ${f.to}  (${f.pkg} isn't installed; run npm install) sha256 ${sha(dest)}`)
      console.warn(`copy-runtime: ${f.pkg} isn't in node_modules. Keeping the existing ${f.to}; run \`npm install\` to check it.`)
      continue
    }
    problems.push(`${f.from} is missing: run \`npm install\`.`)
    continue
  }
  const size = statSync(src).size
  if (size > CLOUDFLARE_LIMIT) problems.push(`${f.from} is ${(size / MiB).toFixed(1)} MiB, over Cloudflare Pages' 25 MiB file limit.`)
  const want = sha(src)
  const have = existsSync(dest) ? sha(dest) : null
  if (have === want) {
    lines.push(`same     ${f.to}  ${f.pkg}@${version}  sha256 ${want}`)
    continue
  }
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(src, dest)
  lines.push(`${have ? 'updated' : 'copied '}  ${f.to}  ${f.pkg}@${version}  sha256 ${want}${have ? ` (was ${have})` : ''}`)
}

console.log(`copy-runtime (${relative(process.cwd(), root) || '.'}):\n  ${lines.join('\n  ')}`)
if (problems.length) {
  for (const p of problems) console.error(`copy-runtime: ${p}`)
  process.exit(1)
}
