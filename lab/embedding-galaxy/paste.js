// "Paste your own text": the documents mode with a real embedding model instead of the toy dials.
// The model is the one the Education lessons already use: BAAI's bge-small-en-v1.5, downloaded only after the
// visitor clicks, straight from BAAI's own Hugging Face repo, every file checked against its pinned SHA-256
// (src/education/ai/embed.js + consent.js). Both are imported only when this mode is opened, so the galaxy
// itself never loads any of it. Lessons and this page share one cached copy of the model.
//
// The model gives 384 numbers per chunk. Search uses all 384; for the picture we squash them to 3-D with PCA.

export const MAX_CHARS = 20000
export const MAX_CHUNKS = 64 // the scene has room for 64 chunk stars
export const MODEL = { label: 'bge-small-en-v1.5', by: 'BAAI', dims: 384, href: 'https://huggingface.co/BAAI/bge-small-en-v1.5' }

const R = { ready: false, card: null, cache: new Map(), mod: null }
export const isReady = () => R.ready

const mod = async () => (R.mod ??= await import('../../src/education/ai/embed.js'))

/** The Education "ask before download" card, created once and re-attached after every panel render. */
export async function modelCard(onChange) {
  if (R.card) return R.card.el
  const { consentCard } = await import('../../src/education/ai/consent.js')
  if (R.card) return R.card.el
  R.card = consentCard({
    kind: 'embedder',
    title: 'Download a real embedding model',
    onReady: () => { R.ready = true; onChange() },
    onDeleted: () => { R.ready = false; R.cache.clear(); onChange() },
  })
  return R.card.el
}

/** Embed passages (no query prefix), 8 at a time, reusing vectors for any chunk text seen before. */
export async function embedPassages(texts, onProgress) {
  const m = await mod()
  const need = [...new Set(texts.filter((t) => !R.cache.has(t)))]
  const t0 = performance.now()
  for (let i = 0; i < need.length; i += 8) {
    const part = need.slice(i, i + 8)
    const vs = await m.embed(part)
    part.forEach((t, j) => R.cache.set(t, vs[j]))
    onProgress?.(Math.min(need.length, i + 8), need.length)
  }
  return { vecs: texts.map((t) => R.cache.get(t)), fresh: need.length, ms: Math.round(performance.now() - t0) }
}

/** Embed a question. bge wants its retrieval prefix on queries only (embed.js adds it). */
export async function embedQuery(text) {
  const m = await mod()
  const t0 = performance.now()
  const [vec] = await m.embed([text], { query: true })
  return { vec, ms: Math.round(performance.now() - t0) }
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }

/** PCA to 3-D: the three directions in which the chunks differ most. Returns chunk positions (90th-percentile
    radius = `radius`, in the galaxy's layout units) and project(v) to place a question in the same picture. */
export function pca3(vecs, radius = 0.85) {
  const n = vecs.length, D = vecs[0].length
  const mean = new Array(D).fill(0)
  for (const v of vecs) for (let i = 0; i < D; i++) mean[i] += v[i] / n
  const X = vecs.map((v) => v.map((x, i) => x - mean[i]))
  const axes = []
  for (let a = 0; a < 3; a++) {
    let u = Array.from({ length: D }, (_, i) => Math.sin(i * 1.7 + a * 3.1 + 0.3)) // fixed start: same text, same picture
    for (let it = 0; it < 80; it++) {
      const xu = X.map((r) => dot(r, u)), w = new Array(D).fill(0)
      X.forEach((r, k) => { for (let i = 0; i < D; i++) w[i] += r[i] * xu[k] })
      for (const b of axes) { const p = dot(w, b); for (let i = 0; i < D; i++) w[i] -= p * b[i] }
      const len = Math.hypot(...w)
      if (!len) { u = new Array(D).fill(0); break }
      u = w.map((x) => x / len)
    }
    // keep the sign stable: the chunk that projects furthest sits on the positive side
    const pr = X.map((r) => dot(r, u)), far = pr.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0)
    if (far < 0) u = u.map((x) => -x)
    axes.push(u)
  }
  const raw = X.map((r) => axes.map((ax) => dot(r, ax)))
  const rs = raw.map((p) => Math.hypot(...p)).sort((a, b) => a - b)
  const k = radius / (rs[Math.floor((rs.length - 1) * 0.9)] || 1)
  const flat = (p) => [p[0] * k, p[1] * k * 0.8, p[2] * k] // a little flatter, like the galaxy
  const project = (v) => {
    const p = flat(axes.map((ax) => { let s = 0; for (let i = 0; i < D; i++) s += (v[i] - mean[i]) * ax[i]; return s }))
    const r = Math.hypot(...p), max = radius * 1.3
    return r > max ? p.map((x) => (x / r) * max) : p
  }
  return { pos: raw.map(flat), project }
}

export const EXAMPLE = `Remote work policy

Who can work remotely. Any employee who has finished their first three months can work from home up to three days a week. Your manager must agree to the schedule, and it should be written in the team calendar.

Equipment. The company provides a laptop, a monitor and a headset. You can claim up to 300 dollars once a year for a desk or chair. Keep your receipts and submit them through the expenses tool within thirty days.

Working hours. Core hours are 10am to 3pm in your local time zone. Outside those hours you can organise your day as you like, as long as you reply to messages within one working day.

Security. Always use the company VPN on public wifi. Never store customer data on personal devices or in personal cloud storage. Lock your screen whenever you step away, even at home.

Travel and meetings. Each team meets in person once a quarter. The company pays for travel and one night in a hotel. Book through the travel portal at least two weeks before the trip.

Leaving the policy. If remote work is not working for you or your team, your manager can ask you to come back to the office with four weeks of notice.`
