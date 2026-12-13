import { readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import {
  FREE, LESSON_RESOURCES, SITE,
  educationHubSchema, graph, guideSchema, instructionsHubSchema, lessonSchema, webApiSchema,
} from './src/catalog.js'

const root = import.meta.dirname

// Every lesson page at education/<slug>/index.html becomes its own entry automatically,
// so adding a lesson never means editing this file.
const lessonInputs = Object.fromEntries(
  readdirSync(resolve(root, 'education'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(resolve(root, 'education', d.name, 'index.html')))
    .map((d) => [`edu-${d.name}`, resolve(root, 'education', d.name, 'index.html')]),
)

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const ldScript = (json) => `<script type="application/ld+json">\n${json}\n    </script>`

// SEO / AEO for every page, written at build (and dev) time from src/catalog.js so crawlers that don't
// run JavaScript still see it: schema.org JSON-LD (every guide and lesson marked free), an llms.txt link,
// missing social tags, and on lesson pages a plain-HTML summary in <noscript> (their body is built by JS).
function seo() {
  return {
    name: 'kevthedev-seo',
    transformIndexHtml(html, ctx) {
      const path = ctx.path.replace(/index\.html$/, '')
      const lessonSlug = path.match(/^\/education\/([^/]+)\/$/)?.[1]
      const guideSlug = path.match(/^\/instructions\/([^/]+)\/$/)?.[1]
      let nodes = null
      if (path === '/') nodes = [] // the home page has its own hand-written graph; add the WebMCP node
      else if (path === '/education/') nodes = educationHubSchema()
      else if (path === '/instructions/') nodes = instructionsHubSchema()
      else if (lessonSlug) nodes = lessonSchema(lessonSlug)
      else if (guideSlug) nodes = guideSchema(guideSlug)
      if (!nodes) return html

      const head = []
      head.push(ldScript(path === '/' ? JSON.stringify({ '@context': 'https://schema.org', ...webApiSchema() }, null, 2) : graph(nodes)))
      if (!html.includes('href="/llms.txt"')) head.push('<link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt" />')
      if (!html.includes('og:locale')) head.push('<meta property="og:locale" content="en_CA" />')
      const og = (prop) => html.match(new RegExp(`property="og:${prop}" content="([^"]*)"`))?.[1]
      if (!html.includes('twitter:title') && og('title')) head.push(`<meta name="twitter:title" content="${og('title')}" />`)
      if (!html.includes('twitter:description') && og('description')) head.push(`<meta name="twitter:description" content="${og('description')}" />`)
      if (!html.includes('twitter:image')) head.push(`<meta name="twitter:image" content="${SITE}/img/og.jpg" />`)
      html = html.replace('</head>', `    ${head.join('\n    ')}\n  </head>`)

      if (lessonSlug) {
        const l = LESSON_RESOURCES.find((r) => r.slug === lessonSlug)
        const i = LESSON_RESOURCES.indexOf(l)
        const near = [LESSON_RESOURCES[i - 1], LESSON_RESOURCES[i + 1]].filter(Boolean)
        const summary = `<noscript>
      <main>
        <p><a href="/">KevTheDev</a> / <a href="/education/">Education</a> / ${esc(l.topic)}</p>
        <h1>${esc(l.title)}</h1>
        <p>${esc(l.description)}</p>
        <p>A free interactive lesson by Kevin that runs in your own browser. ${esc(l.download)} ${esc(FREE.summary)}</p>
        <p>This lesson needs JavaScript to run.</p>
        <p>More free lessons: ${near.map((n) => `<a href="${new URL(n.url).pathname}">${esc(n.title)}</a>`).join(', ')}, or <a href="/education/">all ${LESSON_RESOURCES.length} lessons</a>.</p>
      </main>
    </noscript>`
        html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, summary)
      }
      return html
    },
  }
}

// Every HTML page gets its own entry. Its folder becomes its URL on Cloudflare Pages,
// e.g. instructions/local-models/index.html -> /instructions/local-models/
export default defineConfig({
  plugins: [seo()],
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
        securityEssentials: resolve(root, 'instructions/security-essentials/index.html'),
        education: resolve(root, 'education/index.html'),
        labHardwareGarage: resolve(root, 'lab/hardware-garage/index.html'),
        labFollowAPacket: resolve(root, 'lab/follow-a-packet/index.html'),
        labOfficeNetwork: resolve(root, 'lab/office-network/index.html'),
        labEmbeddingGalaxy: resolve(root, 'lab/embedding-galaxy/index.html'),
        labEmbeddingGalaxyCounting: resolve(root, 'lab/embedding-galaxy/counting/index.html'),
        ...lessonInputs,
      },
    },
  },
})
