// WebMCP tools for the free guides and lessons, registered on every page of the site
// (home, /instructions/ and /education/). The data comes from src/catalog.js, the same list
// the build uses for JSON-LD, so agents and crawlers see the same resources.
// Spec: https://webmachinelearning.github.io/webmcp/ (document.modelContext; Chrome's early preview: navigator.modelContext).
import { ALL_RESOURCES, FREE, HUBS } from './catalog.js'

const json = (value) => JSON.stringify(value, null, 2)
const KINDS = ['guide', 'lesson', 'lab']
const TOPICS = [...new Set(ALL_RESOURCES.map((r) => r.topic).filter(Boolean))]

const brief = (r) => ({ slug: r.slug, kind: r.kind, title: r.title, url: r.url, description: r.description, ...(r.topic && { topic: r.topic }), price: 'Free' })
const full = (r) => ({ ...r, price: FREE.price, currency: FREE.currency, isFree: true, access: FREE.summary })
const find = (slug) => ALL_RESOURCES.find((r) => r.slug === String(slug ?? '').trim().toLowerCase())

export const resourceTools = [
  {
    name: 'list_free_resources',
    title: 'List free resources',
    description:
      "List every free resource on kevthedev.site: copy-paste guides (like running your own AI model locally), interactive lessons that run real AI models in the browser, and Lab sandboxes (like a 3D local-AI PC builder). Everything is free, with no sign-up. Filter by kind or lesson topic.",
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: KINDS, description: 'Only guides, only lessons, or only Lab sandboxes.' },
        topic: { type: 'string', enum: TOPICS, description: 'Only lessons in this topic.' },
      },
    },
    annotations: { readOnlyHint: true },
    execute: async ({ kind, topic } = {}) => {
      const items = ALL_RESOURCES.filter((r) => (!kind || r.kind === kind) && (!topic || r.topic === topic))
      return json({ price: 'Free', access: FREE.summary, hubs: [HUBS.instructions.url, HUBS.education.url], count: items.length, items: items.map(brief) })
    },
  },
  {
    name: 'search_free_resources',
    title: 'Search free resources',
    description:
      'Search the free guides and AI lessons by keyword, for example "RAG", "prompt injection", "Ollama", "tokens" or "agents". Returns the best matches with links. All results are free.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', minLength: 1, maxLength: 200, description: 'Words to look for.' } },
      required: ['query'],
    },
    annotations: { readOnlyHint: true },
    execute: async ({ query } = {}) => {
      const words = String(query ?? '').toLowerCase().split(/\W+/).filter((w) => w.length > 1)
      if (!words.length) return 'Give a word or two to search for.'
      const scored = ALL_RESOURCES.map((r) => {
        const title = r.title.toLowerCase()
        const body = [r.slug, r.description, r.topic, ...(r.topics ?? [])].join(' ').toLowerCase()
        const score = words.reduce((s, w) => s + (title.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0), 0)
        return { r, score }
      })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
      if (!scored.length) return json({ count: 0, note: 'No match. Call list_free_resources to see everything.', items: [] })
      return json({ count: scored.length, price: 'Free', items: scored.map((x) => brief(x.r)) })
    },
  },
  {
    name: 'get_free_resource',
    title: 'Get a free resource',
    description: 'Details of one free guide or lesson by its slug (from list_free_resources): description, topic, what it downloads, steps, price (free) and link.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', enum: ALL_RESOURCES.map((r) => r.slug), description: 'The resource slug.' } },
      required: ['slug'],
    },
    annotations: { readOnlyHint: true },
    execute: async ({ slug } = {}) => {
      const r = find(slug)
      return r ? json(full(r)) : `No resource "${slug}". Call list_free_resources for the slugs.`
    },
  },
  {
    name: 'open_free_resource',
    title: 'Open a free resource',
    description: 'Open a free guide or lesson on this site in the current tab so the visitor can use it. Use the slug from list_free_resources.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', enum: ALL_RESOURCES.map((r) => r.slug), description: 'The resource slug.' } },
      required: ['slug'],
    },
    annotations: { readOnlyHint: true },
    execute: async ({ slug } = {}) => {
      const r = find(slug)
      if (!r) return `No resource "${slug}". Call list_free_resources for the slugs.`
      const path = new URL(r.url).pathname
      setTimeout(() => location.assign(path), 50)
      return `Opening "${r.title}" (free) at ${r.url}.`
    },
  },
]

export function registerTools(tools) {
  const modelContext = document.modelContext ?? navigator.modelContext
  if (!modelContext?.registerTool) return
  for (const tool of tools) {
    try {
      Promise.resolve(modelContext.registerTool(tool)).catch((err) => console.warn('WebMCP:', tool.name, err))
    } catch (err) {
      console.warn('WebMCP:', tool.name, err)
    }
  }
}

export function initResourceWebMCP() {
  registerTools(resourceTools)
}
