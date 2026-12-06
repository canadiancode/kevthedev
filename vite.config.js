import { readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = import.meta.dirname

// Every lesson page at education/<slug>/index.html becomes its own entry automatically,
// so adding a lesson never means editing this file.
const lessonInputs = Object.fromEntries(
  readdirSync(resolve(root, 'education'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(resolve(root, 'education', d.name, 'index.html')))
    .map((d) => [`edu-${d.name}`, resolve(root, 'education', d.name, 'index.html')]),
)

// Every HTML page gets its own entry. Its folder becomes its URL on Cloudflare Pages,
// e.g. instructions/local-models/index.html -> /instructions/local-models/
export default defineConfig({
  resolve: {
    alias: [
      // Transformers.js imports ONNX Runtime's WebGPU build, whose .wasm (27 MB) is over Cloudflare
      // Pages' 25 MiB file limit. The embedder runs on WASM anyway, so use the plain WASM build
      // (14 MB, served from public/ort/). See src/education/README.md.
      { find: /^onnxruntime-web\/webgpu$/, replacement: 'onnxruntime-web/wasm' },
    ],
  },
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        instructions: resolve(root, 'instructions/index.html'),
        localModels: resolve(root, 'instructions/local-models/index.html'),
        education: resolve(root, 'education/index.html'),
        ...lessonInputs,
      },
    },
  },
})
