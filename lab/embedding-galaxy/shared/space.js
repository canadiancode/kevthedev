// Vector maths for the galaxy: similarity, search, word arithmetic, and squashing 32 dimensions into 3
// so we can draw them. Everything here is what a real vector database does, just at toy scale.
import { DIM, normalize, rng } from './corpus.js'

export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }
export const norm = (a) => Math.sqrt(dot(a, a))
export const cosine = (a, b) => dot(a, b) / ((norm(a) * norm(b)) || 1)
export const angleDeg = (a, b) => Math.acos(Math.max(-1, Math.min(1, cosine(a, b)))) * 180 / Math.PI
export const euclid = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d } return Math.sqrt(s) }
export const add = (a, b) => a.map((x, i) => x + b[i])
export const sub = (a, b) => a.map((x, i) => x - b[i])

// Brute-force k-nearest-neighbour search: score every item, keep the best k. (Real vector DBs use an index
// such as HNSW to skip most comparisons; the answer is the same, give or take a rare near-tie.)
export function search(query, items, k = 5, { exclude = new Set(), metric = 'cosine' } = {}) {
  const out = []
  for (const it of items) {
    if (exclude.has(it.id) || !it.vec) continue
    const s = metric === 'cosine' ? cosine(query, it.vec) : metric === 'dot' ? dot(query, it.vec) : -euclid(query, it.vec)
    out.push({ item: it, score: s })
  }
  out.sort((a, b) => b.score - a.score)
  return out.slice(0, k)
}

// "king − man + woman": the famous analogy. Done in the full 32-D space, then searched.
export function analogy(a, b, c, items, k = 5) {
  const v = normalize(add(sub(a.vec, b.vec), c.vec))
  return { vec: v, hits: search(v, items, k, { exclude: new Set([a.id, b.id, c.id]) }) }
}

// ---------- projection: 32-D → 3-D ----------
// PCA (principal component analysis): the three directions along which the stars spread out the most.
// Honest and linear, but clusters overlap. t-SNE keeps neighbours together, which reads like a galaxy.
export function pca(vecs, dims = 3) {
  const n = vecs.length, d = vecs[0].length
  const mean = new Array(d).fill(0)
  for (const v of vecs) for (let i = 0; i < d; i++) mean[i] += v[i] / n
  const X = vecs.map((v) => v.map((x, i) => x - mean[i]))
  const C = Array.from({ length: d }, () => new Array(d).fill(0))
  for (const x of X) for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) C[i][j] += x[i] * x[j] / n
  const comps = [], variances = []
  const r = rng(7)
  for (let c = 0; c < dims; c++) {
    let v = Array.from({ length: d }, () => r() - 0.5)
    for (let it = 0; it < 200; it++) {
      let w = C.map((row) => dot(row, v))
      for (const p of comps) { const s = dot(w, p); w = w.map((x, i) => x - s * p[i]) }
      v = normalize(w)
    }
    const lambda = dot(v, C.map((row) => dot(row, v)))
    comps.push(v); variances.push(lambda)
  }
  let total = 0; for (let i = 0; i < d; i++) total += C[i][i]
  const project = (v) => comps.map((p) => dot(p, v.map((x, i) => x - mean[i])))
  return { comps, mean, project, coords: vecs.map(project), explained: variances.map((l) => l / total) }
}

// A small, seeded 3-D t-SNE (exact gradients; fine for a few hundred points).
export function tsne(vecs, { perplexity = 12, iters = 700, seed = 3 } = {}) {
  const n = vecs.length
  const D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => { let s = 0; for (let k = 0; k < DIM; k++) { const t = vecs[i][k] - vecs[j][k]; s += t * t } return s }))
  // conditional probabilities with a binary search on sigma per point
  const P = Array.from({ length: n }, () => new Float64Array(n))
  const H = Math.log(perplexity)
  for (let i = 0; i < n; i++) {
    let beta = 1, lo = -Infinity, hi = Infinity
    for (let t = 0; t < 60; t++) {
      let sum = 0, hsum = 0
      for (let j = 0; j < n; j++) { if (j === i) continue; const p = Math.exp(-D[i][j] * beta); P[i][j] = p; sum += p; hsum += D[i][j] * p }
      const h = Math.log(sum || 1e-12) + beta * hsum / (sum || 1e-12)
      for (let j = 0; j < n; j++) P[i][j] /= sum || 1
      if (Math.abs(h - H) < 1e-4) break
      if (h > H) { lo = beta; beta = hi === Infinity ? beta * 2 : (beta + hi) / 2 } else { hi = beta; beta = lo === -Infinity ? beta / 2 : (beta + lo) / 2 }
    }
  }
  const Pj = Array.from({ length: n }, () => new Float64Array(n))
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) Pj[i][j] = Math.max((P[i][j] + P[j][i]) / (2 * n), 1e-12)
  const r = rng(seed)
  const Y = Array.from({ length: n }, () => [r() * 1e-2 - 5e-3, r() * 1e-2 - 5e-3, r() * 1e-2 - 5e-3])
  const G = Array.from({ length: n }, () => [0, 0, 0]), U = Array.from({ length: n }, () => [0, 0, 0]), gains = Array.from({ length: n }, () => [1, 1, 1])
  const Q = Array.from({ length: n }, () => new Float64Array(n))
  for (let it = 0; it < iters; it++) {
    const exag = it < 120 ? 8 : 1
    let qsum = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = Y[i][0] - Y[j][0], dy = Y[i][1] - Y[j][1], dz = Y[i][2] - Y[j][2]
      const q = 1 / (1 + dx * dx + dy * dy + dz * dz); Q[i][j] = Q[j][i] = q; qsum += 2 * q
    }
    for (let i = 0; i < n; i++) {
      let gx = 0, gy = 0, gz = 0
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        const q = Q[i][j], m = 4 * (exag * Pj[i][j] - q / qsum) * q
        gx += m * (Y[i][0] - Y[j][0]); gy += m * (Y[i][1] - Y[j][1]); gz += m * (Y[i][2] - Y[j][2])
      }
      G[i][0] = gx; G[i][1] = gy; G[i][2] = gz
    }
    const mom = it < 250 ? 0.5 : 0.8
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      gains[i][k] = Math.sign(G[i][k]) !== Math.sign(U[i][k]) ? gains[i][k] + 0.2 : Math.max(gains[i][k] * 0.8, 0.01)
      U[i][k] = mom * U[i][k] - 10 * gains[i][k] * G[i][k]
      Y[i][k] += U[i][k]
    }
  }
  return centreScale(Y)
}

// Centre the cloud and scale it to a radius of ~1.
export function centreScale(Y, radius = 1) {
  const n = Y.length, c = [0, 0, 0]
  for (const y of Y) for (let k = 0; k < 3; k++) c[k] += y[k] / n
  let m = 0
  for (const y of Y) { for (let k = 0; k < 3; k++) y[k] -= c[k]; m = Math.max(m, Math.hypot(...y)) }
  // use the 92nd-percentile radius so a single outlier doesn't shrink everything
  const rs = Y.map((y) => Math.hypot(...y)).sort((a, b) => a - b)
  const r92 = rs[Math.floor(rs.length * 0.92)] || m || 1
  return Y.map((y) => y.map((x) => (x / r92) * radius))
}

// Place a new vector (a typed query, a chunk) into an existing 3-D map. t-SNE has no formula for new points,
// so we do what many tools do: put it at the similarity-weighted average of its nearest neighbours' positions.
export function placeAmong(vec, items, positions, k = 6) {
  const hits = search(vec, items, k)
  let wsum = 0; const p = [0, 0, 0]
  for (const h of hits) { const w = Math.pow(Math.max(h.score, 0.001), 6); const q = positions[h.item.id]; for (let a = 0; a < 3; a++) p[a] += q[a] * w; wsum += w }
  if (!wsum) return [0, 0, 0]
  return p.map((x) => x / wsum)
}

// Compute both layouts once per page load (t-SNE on ~140 words takes ~100 ms) and cache them.
const cache = new Map()
export function layouts(items) {
  const key = items.length
  if (cache.has(key)) return cache.get(key)
  const vecs = items.map((w) => w.vec)
  const P = pca(vecs)
  const out = { tsne: tsne(vecs), pca: centreScale(P.coords.map((c) => [...c])), pcaInfo: P }
  cache.set(key, out)
  return out
}
