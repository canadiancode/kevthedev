// Embedding Galaxy (kevthedev.site/lab/embedding-galaxy/). A full-screen galaxy you fly through. Type anything and it becomes a star; click any star
// and its light splits into a "spectrum": the 32 numbers that are its meaning. Three modes: Explore, Word maths,
// Your documents (chunking + vector search + the exact prompt a RAG chatbot would send).
import './shared/css-attr.js'
import { createScene } from './scene.js'
import { WORDS, BY_WORD, CLUSTERS, DIALS, LATENT, DIM, embed, tokenId, topDials } from './shared/corpus.js'
import { search, analogy, layouts, placeAmong, norm } from './shared/space.js'
import { DOC, chunk, retrieve, buildPrompt, SAMPLE_QUESTIONS, approxTokens } from './shared/document.js'
import { CONCEPTS, describeScore } from './shared/concepts.js'
import * as P from './paste.js'
import { getLevel, setLevel, onLevel, bindLevelButtons, esc, $, reducedMotion } from './shared/ui.js'

const body = document.body
const S = {
  mode: 'explore',
  layout: 'tsne',
  labelsAll: false,
  sel: null, // { kind: 'word' | 'chunk', i }
  query: null, // { text, vec, tokens, pos, hits }
  ana: { a: 'king', b: 'man', c: 'woman', res: null },
  docs: { strategy: 'paragraph', size: 30, overlap: 6, sentences: 2, k: 3, chunks: [], q: null, hits: [], picked: null,
    source: 'sample', draft: '', text: '', editing: true, busy: null, err: null, pca: null, dropped: 0, gen: 0, embedMs: 0 },
  open: new Set(), // which (i) explainers are expanded
}

const pasteOn = () => S.docs.source === 'paste'
const docText = () => (pasteOn() ? S.docs.text : DOC.text)
const pasteLive = () => pasteOn() && S.docs.text && !S.docs.editing // a pasted text is chunked and searchable
const promptWho = () => (pasteOn() ? 'a helpful assistant' : undefined)

const L0 = layouts(WORDS)
// t-SNE packs each constellation tightly; loosen every cluster around its centre so it reads as a star field.
function loosen(coords, k) {
  const out = coords.map((c) => [...c]), groups = {}
  WORDS.forEach((w, i) => (groups[w.cluster] ??= []).push(i))
  for (const idx of Object.values(groups)) {
    const m = [0, 1, 2].map((a) => idx.reduce((s, i) => s + coords[i][a], 0) / idx.length)
    for (const i of idx) for (let a = 0; a < 3; a++) out[i][a] = m[a] + (coords[i][a] - m[a]) * k
  }
  return out
}
const L = { ...L0, tsne: loosen(L0.tsne, 1.9) }
const coords = () => (S.layout === 'tsne' ? L.tsne : L.pca)
const G = createScene($('stage'))
G.setLayout(WORDS.map(() => { const u = Math.random() * 6.283, v = Math.acos(2 * Math.random() - 1), r = 2.4 + Math.random() * 1.2; return [Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r * 0.5, Math.sin(v) * Math.sin(u) * r] }), { instant: true })
setTimeout(() => G.setLayout(coords()), 300)
const W = (w) => BY_WORD.get(w)
const C = (k) => CLUSTERS[k]

// ---------------------------------------------------------------- labels
const layer = $('labels')
const mk = (cls, html = '') => { const d = document.createElement('div'); d.className = 'lb ' + cls; d.innerHTML = `<span>${html}</span>`; layer.append(d); return d }
const constLabels = Object.entries(CLUSTERS).map(([k, c]) => { const d = mk('lb-const', c.label); d.style.setProperty('--c', c.hex); return { k, d } })
const wordLabels = WORDS.map((w) => ({ d: mk('lb-word', esc(w.word)), variant: '' }))
const chunkLabels = Array.from({ length: 64 }, () => ({ d: mk('lb-word'), variant: '' }))
const qLabel = mk('lb-query')
const hoverLabel = mk('lb-hover')
let hover = null
const hide = (d) => { if (d.style.opacity !== '0') d.style.opacity = '0' }
const place = (d, s, o = 1) => { d.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`; d.style.opacity = String(o) }

function setVariant(lb, variant, html, cls) {
  if (lb.variant === variant) return
  lb.variant = variant
  lb.d.className = 'lb ' + cls
  lb.d.firstChild.innerHTML = html
}

const emph = new Map() // word index → score (for result tags) or null (just emphasised)
const chunkEmph = new Map()
G.onFrame(() => {
  // constellation names
  for (const { k, d } of constLabels) {
    const s = G.screen(G.clusterCentre(k))
    if (!s || S.mode === 'docs') { hide(d); continue }
    const dist = G.camDist(G.clusterCentre(k))
    place(d, s, Math.max(0, Math.min(0.85, (dist - 2.2) / 4)))
  }
  // word labels: emphasised ones, plus the nearest few to the camera (or all, if toggled)
  const near = []
  for (let i = 0; i < WORDS.length; i++) { const p = G.wordPos(i); near.push([G.camDist(p), i]) }
  near.sort((a, b) => a[0] - b[0])
  const auto = new Set(near.slice(0, 22).filter(([d]) => d < 7.5).map(([, i]) => i))
  const quiet = S.mode === 'docs'
  for (let i = 0; i < WORDS.length; i++) {
    const lb = wordLabels[i], s = G.screenOfWord(i)
    if (!s) { hide(lb.d); continue }
    const isSel = S.sel?.kind === 'word' && S.sel.i === i
    if (emph.has(i) || isSel) {
      const sc = emph.get(i)
      const rank1 = sc != null && [...emph.values()].every((v) => v == null || v <= sc)
      if (sc != null) setVariant(lb, 'tag' + sc.toFixed(3) + getLevel(), `${esc(WORDS[i].word)}<small>${esc(scoreTxt(sc))}</small>`, 'lb-tag' + (rank1 ? ' rank1' : ''))
      else setVariant(lb, 'hot', esc(WORDS[i].word), 'lb-word hot')
      place(lb.d, s, 1)
    } else if (!quiet && (S.labelsAll || auto.has(i))) {
      setVariant(lb, 'plain', esc(WORDS[i].word), 'lb-word')
      const d = G.camDist(G.wordPos(i))
      place(lb.d, s, S.labelsAll ? Math.max(0.25, Math.min(0.8, 1.6 - d / 9)) : Math.max(0, Math.min(0.85, (7.5 - d) / 3.5)) * (emph.size ? 0.45 : 1))
    } else hide(lb.d)
  }
  // chunk labels (documents mode)
  for (let i = 0; i < chunkLabels.length; i++) {
    const lb = chunkLabels[i]
    if (S.mode !== 'docs' || i >= S.docs.chunks.length) { hide(lb.d); continue }
    const s = G.screenOfChunk(i)
    if (!s) { hide(lb.d); continue }
    const c = S.docs.chunks[i], sc = chunkEmph.get(i)
    const name = `#${i + 1} ${esc(chunkName(c))}`
    if (sc != null) setVariant(lb, 'tag' + sc.toFixed(3) + getLevel(), `${name}<small>${esc(scoreTxt(sc))}</small>`, 'lb-tag')
    else setVariant(lb, 'plain', name, 'lb-word')
    place(lb.d, s, sc != null ? 1 : S.docs.hits.length ? 0.35 : 0.75)
  }
  // query star label
  const qs = G.screenOfQuery()
  const qText = S.mode === 'docs' ? S.docs.q?.text : S.mode === 'analogy' ? (S.ana.res ? `${S.ana.a} − ${S.ana.b} + ${S.ana.c}` : null) : S.query?.text
  if (qs && qText) { qLabel.firstChild.innerHTML = `<i>${S.mode === 'analogy' ? 'Lands here' : S.mode === 'docs' ? 'Your question' : 'Your star'}</i><b>${esc(qText)}</b>`; place(qLabel, qs, 1) } else hide(qLabel)
  // hover
  if (hover) {
    const s = hover.kind === 'word' ? G.screenOfWord(hover.i) : G.screenOfChunk(hover.i)
    if (s) {
      const html = hover.kind === 'word'
        ? `<i data-css="--c:${C(WORDS[hover.i].cluster).hex}"></i>${esc(WORDS[hover.i].word)}<small>${esc(C(WORDS[hover.i].cluster).label)}</small>`
        : `<i data-css="--c:#cfe0ff"></i>Chunk #${hover.i + 1}<small>${S.docs.chunks[hover.i]?.words ?? ''} words</small>`
      if (hoverLabel.dataset.k !== hover.kind + hover.i) { hoverLabel.firstChild.innerHTML = html; hoverLabel.dataset.k = hover.kind + hover.i }
      place(hoverLabel, s, 1)
    } else hide(hoverLabel)
  } else hide(hoverLabel)
})

const scoreTxt = (s) => { const lv = getLevel(); return lv === 'engineer' ? s.toFixed(3) : lv === 'basic' ? `${Math.round(Math.max(0, s) * 100)}% match` : s.toFixed(2) }
const chunkName = (c) => (c.text.match(/^([A-Z][\w’'-]*(?: [\w’'-]+){0,3})[.:]/)?.[1] ?? c.text.split(/\s+/).slice(0, 3).join(' ') + '…')

// ---------------------------------------------------------------- focus (spotlight in 3D)
function applyFocus() {
  G.stars.clearFocus(); G.chunks.clearFocus()
  G.dimNebulae(!!(S.query || S.sel || (S.mode === 'analogy' && S.ana.res) || S.mode === 'docs'))
  emph.clear(); chunkEmph.clear()
  if (S.mode === 'explore') {
    if (S.query?.hits) {
      WORDS.forEach((_, i) => G.stars.dim(i, 0.62))
      S.query.hits.forEach((h, r) => { G.stars.highlight(h.item.id, 1 - r * 0.1); G.stars.dim(h.item.id, 0); emph.set(h.item.id, h.score) })
    }
    if (S.sel?.kind === 'word') {
      const i = S.sel.i, nb = neighbours(i)
      if (!S.query) WORDS.forEach((_, j) => G.stars.dim(j, 0.6))
      G.stars.highlight(i, 1); G.stars.dim(i, 0)
      if (!S.query) nb.forEach((h) => { G.stars.highlight(h.item.id, 0.45); G.stars.dim(h.item.id, 0); emph.set(h.item.id, h.score) })
    }
  } else if (S.mode === 'analogy' && S.ana.res) {
    WORDS.forEach((_, i) => G.stars.dim(i, 0.72))
    for (const w of [S.ana.a, S.ana.b, S.ana.c]) { const i = W(w).id; G.stars.highlight(i, 0.7); G.stars.dim(i, 0); emph.set(i, null) }
    const top = S.ana.res.hits[0]; G.stars.highlight(top.item.id, 1); G.stars.dim(top.item.id, 0); emph.set(top.item.id, top.score)
  } else if (S.mode === 'docs') {
    WORDS.forEach((_, i) => G.stars.dim(i, pasteOn() ? 0.94 : 0.82))
    S.docs.hits.forEach((h, r) => { G.chunks.highlight(h.item.idx, 1 - r * 0.15); chunkEmph.set(h.item.idx, h.score) })
    if (S.docs.picked != null) G.chunks.highlight(S.docs.picked, 1)
    if (S.docs.hits.length) S.docs.chunks.forEach((c) => { if (!chunkEmph.has(c.idx) && c.idx !== S.docs.picked) G.chunks.dim(c.idx, 0.5) })
  }
}
const nbCache = new Map()
function neighbours(i, k = 6) { if (!nbCache.has(i)) nbCache.set(i, search(WORDS[i].vec, WORDS, k, { exclude: new Set([i]) })); return nbCache.get(i) }

// ---------------------------------------------------------------- spectrum: a star's light split into its numbers
const hue = (i) => (i < DIALS.length ? 8 + (i / (DIALS.length - 1)) * 262 : 0)
function drawSpectrum(cv, vec) {
  const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight
  cv.width = w * dpr; cv.height = h * dpr
  const g = cv.getContext('2d'); g.scale(dpr, dpr)
  g.fillStyle = '#060508'; g.fillRect(0, 0, w, h)
  const bw = w / DIM
  // faint continuous rainbow underneath, like a real stellar spectrum
  const grad = g.createLinearGradient(0, 0, bw * DIALS.length, 0)
  for (let i = 0; i <= 10; i++) grad.addColorStop(i / 10, `hsl(${8 + i * 26.2} 90% 55% / 0.13)`)
  g.fillStyle = grad; g.fillRect(0, 0, bw * DIALS.length, h)
  g.fillStyle = 'rgb(255 255 255 / 0.04)'; g.fillRect(bw * DIALS.length, 0, bw * LATENT, h)
  const max = Math.max(...vec.map(Math.abs)) || 1
  for (let i = 0; i < DIM; i++) {
    const v = vec[i] / max, x = i * bw + bw / 2
    const col = i < DIALS.length ? `hsl(${hue(i)} 95% 66%` : 'hsl(30 10% 80%'
    if (v > 0.02) {
      // emission line: bright, glowing, width and height by strength
      const lw = Math.max(1.2, bw * 0.55 * Math.sqrt(v))
      const gl = g.createLinearGradient(x - lw * 2.2, 0, x + lw * 2.2, 0)
      gl.addColorStop(0, `${col} / 0)`); gl.addColorStop(0.5, `${col} / ${0.35 + v * 0.65})`); gl.addColorStop(1, `${col} / 0)`)
      g.fillStyle = gl; g.fillRect(x - lw * 2.2, 0, lw * 4.4, h)
      g.fillStyle = `rgb(255 250 240 / ${Math.min(1, v * 1.1)})`; g.fillRect(x - lw * 0.18, h * (1 - (0.25 + v * 0.75)) / 2, lw * 0.36, h * (0.25 + v * 0.75))
    } else if (v < -0.02) {
      // absorption line: a dark notch cut out of the light
      g.fillStyle = `rgb(0 0 0 / ${Math.min(0.9, -v * 1.6)})`; g.fillRect(x - bw * 0.3, 0, bw * 0.6, h)
    }
  }
  g.strokeStyle = 'rgb(255 255 255 / 0.18)'; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(bw * DIALS.length + 0.5, 0); g.lineTo(bw * DIALS.length + 0.5, h); g.stroke()
}
function spectrumHTML(id) {
  return `<div class="spectrum" data-spec="${id}"><canvas aria-hidden="true"></canvas><span class="tip"></span>
    <div class="axis"><span>${getLevel() === 'basic' ? 'Each line is one slider' : '24 named dims'}</span><span>${getLevel() === 'engineer' ? 'latent ×8' : 'unnamed ×8'}</span></div></div>`
}
function wireSpectrum(root, vec) {
  const el = root.querySelector('.spectrum'); if (!el) return
  const cv = el.querySelector('canvas'), tip = el.querySelector('.tip')
  requestAnimationFrame(() => drawSpectrum(cv, vec))
  el.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect(), i = Math.max(0, Math.min(DIM - 1, Math.floor(((e.clientX - r.left) / r.width) * DIM)))
    const name = i < DIALS.length ? DIALS[i].label : `Latent ${i - DIALS.length + 1}`
    tip.textContent = getLevel() === 'basic' ? `${name}: ${level3(vec[i])}` : `d${i} ${name} ${vec[i] >= 0 ? '+' : '−'}${Math.abs(vec[i]).toFixed(3)}`
    tip.style.left = `${Math.max(40, Math.min(r.width - 40, e.clientX - r.left))}px`
  })
}
const level3 = (v) => (v > 0.3 ? 'strong' : v > 0.12 ? 'some' : v > 0.03 ? 'a little' : v < -0.03 ? 'opposite' : 'none')

// ---------------------------------------------------------------- panel building blocks
const panel = $('panel-body')
const lv = () => getLevel()
function explain(key, extra = '') {
  const c = CONCEPTS[key]
  return `<div class="explain" data-explain="${key}" ${S.open.has(key) ? '' : 'hidden'}><b>${c.title}</b>${c[lv()]}${extra}<span class="llm">${c.llm}</span></div>`
}
const secH = (title, key) => `<div class="sec-h"><h3>${title}</h3>${key ? `<button type="button" class="info" data-info="${key}" aria-expanded="${S.open.has(key)}" aria-label="Explain: ${CONCEPTS[key].title}">i</button>` : ''}</div>${key ? explain(key) : ''}`

function numbersBlock(vec, raw) {
  const L3 = lv()
  if (L3 === 'basic') {
    const top = topDials(vec, 3)
    return `<div class="recipe">${top.map((d) => `<span>${d.label}<small>${level3(d.v)}</small></span>`).join('')}</div>
      <p class="p-lede" data-css="margin-top:12px;font-size:13.5px">Imagine 24 sliders like <b>Animal</b>, <b>Royalty</b> or <b>Sweet</b>. Each one becomes a number. Line the numbers up and you have this star’s address in “meaning space”. The brightest lines in the spectrum above are its strongest sliders.</p>`
  }
  const dials = DIALS.map((d, i) => {
    const v = vec[i], w = Math.min(50, Math.abs(v) * 90)
    return `<div class="dial ${Math.abs(v) > 0.12 ? 'on' : ''}" title="${esc(d.hint)}"><span>${d.label}</span><span class="bar"><i data-css="${v >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`};--c:hsl(${hue(i)} 90% 65%)"></i></span><b>${v.toFixed(2)}</b></div>`
  }).join('')
  let out = `<div class="dials">${dials}</div><p class="mono-dim" data-css="margin-top:10px">+ 8 unnamed dimensions. ${L3 === 'engineer' ? 'Real models have only unnamed ones.' : 'A real model’s dimensions have no names at all.'}</p>`
  if (L3 === 'engineer') {
    out += `<div class="floats" data-css="margin-top:12px">[${vec.map((x, i) => `<span class="${i >= DIALS.length ? 'l' : Math.abs(x) < 0.03 ? 'z' : 'n'}">${x.toFixed(3)}</span>`).join(', ')}]</div>
      <div class="floats-meta"><span>dtype <b>float32</b></span><span>d <b>${DIM}</b></span><span>‖v‖ <b>${norm(vec).toFixed(3)}</b></span>${raw ? `<span>‖raw‖ <b>${norm(raw).toFixed(3)}</b></span>` : ''}<span>bytes <b>${DIM * 4}</b></span></div>`
  }
  return out
}

function nbrList(hits, { kind = 'word' } = {}) {
  return `<div class="nbrs">${hits.map((h, r) => {
    if (kind === 'chunk') return `<button type="button" class="nbr" data-chunk="${h.item.idx}"><span class="rk">${r + 1}</span><span class="nm"><b><i data-css="--c:#cfe0ff"></i>Chunk #${h.item.idx + 1} · ${esc(chunkName(h.item))}</b><span class="chunk-text">${esc(h.item.text)}</span><span class="sim"><i data-css="width:${Math.max(0, h.score) * 100}%"></i></span></span><span class="sc ${lv() === 'basic' ? 'txt' : ''}">${esc(lv() === 'basic' ? describeScore(h.score, 'basic') : scoreTxt(h.score))}</span></button>`
    const w = h.item, c = C(w.cluster)
    return `<button type="button" class="nbr" data-word="${w.id}"><span class="rk">${r + 1}</span><span class="nm"><b><i data-css="--c:${c.hex}"></i>${esc(w.word)}</b><span class="sim"><i data-css="width:${Math.max(0, h.score) * 100}%"></i></span></span><span class="sc ${lv() === 'basic' ? 'txt' : ''}">${esc(describeScore(h.score, lv()))}</span></button>`
  }).join('')}</div>`
}

// ---------------------------------------------------------------- panel views
function viewWelcome() {
  const L3 = lv()
  const intro = {
    basic: 'Every star is a word. Words that mean similar things sit close together, which is why the animals cluster in one glowing patch and the foods in another. Nobody placed them by hand: their position comes from <b>numbers</b>.',
    standard: 'Each star is a word’s <b>embedding</b>: a list of 32 numbers. Similar meanings give similar numbers, and similar numbers land close together. The coloured patches are those neighbourhoods.',
    engineer: `129 word vectors in ℝ³², projected to 3-D with ${S.layout === 'tsne' ? 't-SNE (perplexity 12)' : `PCA (${(L.pcaInfo.explained.reduce((a, b) => a + b) * 100).toFixed(0)}% variance kept)`}. Similarity is cosine on the full 32-D vectors, never on the 3-D shadow.`,
  }[L3]
  return `<div class="p-kicker"><span class="pill"><i></i>Explore</span><span class="mono-dim">129 stars · 11 constellations</span></div>
    <h2 class="p-title">Meaning, <em>mapped.</em></h2>
    <p class="p-lede">${intro}</p>
    <section class="sec">${secH('How words become numbers', 'numbers')}
      <ol class="steps">
        ${L3 === 'basic'
          ? '<li><span>Score the word on sliders: <b>how much is it an animal? how royal? how sweet?</b></span></li><li><span>Write the scores in a row. That row of numbers <b>is</b> the embedding.</span></li><li><span>Use the numbers as a position. Similar rows, nearby stars.</span></li>'
          : L3 === 'standard'
            ? '<li><span>A model reads the word and outputs a <b>vector</b> (here 32 numbers, in real models 384 to 3,072).</span></li><li><span>Training pushes words used in similar ways toward similar vectors.</span></li><li><span>We squash 32 dimensions down to the 3 you can see. Close stars are similar; distance is approximate.</span></li>'
            : '<li><span>e(w) = normalise(Σ dial weights + latent), ‖e‖ = 1. Real models: a learned lookup + transformer layers.</span></li><li><span>Similarity: cos(a, b) = a·b for unit vectors. Neighbourhoods are what retrieval exploits.</span></li><li><span>3-D view: t-SNE / PCA. Out-of-sample points placed by kNN interpolation (k = 6).</span></li>'}
      </ol>
    </section>
    <section class="sec">${secH('Try one', 'embedding')}
      <div class="try">${['kitten', 'king', 'rocket', 'chocolate', 'lonely', 'database'].map((w) => `<button type="button" data-word="${W(w).id}">${w}</button>`).join('')}</div>
      <p class="mono-dim" data-css="margin-top:12px">…or type a whole sentence in the bar below. It becomes a star too.</p>
    </section>
    <section class="sec">${secH(L3 === 'basic' ? 'How does it know?' : 'Where do the numbers come from?', null)}
      <p class="p-lede" data-css="font-size:13.5px">${L3 === 'basic' ? 'How does it know dog and cat are alike? Nobody told it. It counted which words show up near each other in lots of sentences.' : L3 === 'standard' ? 'Nobody labels dog and cat as similar. The numbers come from counting which words appear near each other, then squashing that table down.' : 'Distributional semantics, built live: co-occurrence counts → PPMI → truncated SVD → cosine.'}</p>
      <a class="count-link" href="./counting/">${L3 === 'engineer' ? 'Build the vectors from scratch' : 'See where the numbers come from'} <span aria-hidden="true">→</span></a>
    </section>
    <section class="sec">${secH('The map is a shadow', 'projection')}
      <p class="p-lede" data-css="font-size:13.5px">${L3 === 'basic' ? 'The real galaxy has 32 directions, and we can only draw 3. Close stars really are similar; trust the match score more than the picture.' : 'Switch the map between t-SNE (tidy clusters) and PCA (honest straight-line projection) to see how much the 3-D picture depends on the squashing method.'}</p>
      <div class="row" data-css="margin-top:12px"><div class="seg" role="group" aria-label="Map projection"><button type="button" data-layout="tsne" aria-pressed="${S.layout === 'tsne'}">t-SNE</button><button type="button" data-layout="pca" aria-pressed="${S.layout === 'pca'}">PCA</button></div></div>
    </section>`
}

function viewStar(i) {
  const w = WORDS[i], c = C(w.cluster), nb = neighbours(i)
  const L3 = lv()
  const why = topDials(w.vec, 3).map((d) => d.label.toLowerCase())
  const lede = {
    basic: `“${w.word}” lives in the <b>${c.label}</b> patch because its strongest sliders are <b>${why.join(', ')}</b>. Its closest neighbour is “${nb[0].item.word}”.`,
    standard: `Its vector is dominated by ${why.map((x) => `<b>${x}</b>`).join(', ')}, so it sits in the ${c.label.toLowerCase()} neighbourhood. Nearest: “${nb[0].item.word}” at ${nb[0].score.toFixed(2)}.`,
    engineer: `argmax dims: ${topDials(w.vec, 3).map((d) => `${d.key}=${d.v.toFixed(2)}`).join(', ')}. NN₁ = ${nb[0].item.word} (cos ${nb[0].score.toFixed(3)}).`,
  }[L3]
  return `<div class="p-kicker"><span class="pill" data-css="--c:${c.hex}"><i></i>${c.label}</span><span class="mono-dim">${L3 === 'engineer' ? `id ${w.id} · token ${tokenId({ kind: 'word', ref: w })}` : 'word star'}</span></div>
    <h2 class="p-title">${esc(w.word)}</h2>
    <p class="p-lede">${lede}</p>
    <section class="sec">${secH(L3 === 'basic' ? 'Its light, split into numbers' : 'Spectrum · its 32 numbers', 'numbers')}${spectrumHTML('w')}</section>
    <section class="sec">${secH(L3 === 'basic' ? 'What it’s made of' : L3 === 'standard' ? 'The named dimensions' : 'Vector', 'dimension')}${numbersBlock(w.vec)}</section>
    <section class="sec">${secH(L3 === 'basic' ? 'Closest meanings' : 'Nearest neighbours', 'similarity')}${nbrList(nb)}</section>
    <div class="row"><button type="button" class="ghost-btn" data-act="clear"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>Clear</button><button type="button" class="ghost-btn" data-act="ana-from" data-w="${esc(w.word)}"><svg viewBox="0 0 24 24"><path d="M4 18 18 6"/><path d="M11 6h7v7"/></svg>Do word maths with it</button></div>`
}

function viewQuery() {
  const q = S.query, L3 = lv()
  if (!q.vec) return `<div class="p-kicker"><span class="pill gold"><i></i>Your star</span></div><h2 class="p-title q">“${esc(q.text)}”</h2>
    <div class="warn">${L3 === 'basic' ? 'Only filler words there, so there’s no meaning to place. Try a word like “ocean” or “pizza”.' : 'Every token was a stopword, so mean-pooling has nothing to average. Real models would still return a (fairly meaningless) vector.'}</div>`
  const known = q.tokens.filter((t) => t.kind === 'word'), unk = q.tokens.filter((t) => t.kind === 'unknown')
  const toks = q.tokens.map((t) => {
    const c = t.kind === 'word' ? C(t.ref.cluster).hex : '#888'
    const sub = L3 === 'engineer' ? `<small>${tokenId(t)}${t.kind === 'word' && t.lemma !== t.t ? ' → ' + t.lemma : ''}</small>` : t.kind === 'stop' ? '<small>skipped</small>' : t.kind === 'unknown' ? '<small>unknown</small>' : t.lemma !== t.t ? `<small>→ ${esc(t.lemma)}</small>` : ''
    return `<span class="tok ${t.kind}" data-css="--c:${c}">${esc(t.raw)}${sub}</span>`
  }).join('')
  const steps = {
    basic: [`Cut the text into words.`, `Skip little filler words like “the” and “is”.`, `Look up the numbers for each remaining word (${known.length} found).`, `Average them into one list of numbers.`, `That list places your star. It lands next to the words it means most.`],
    standard: [`<b>Tokenise</b>: ${q.tokens.length} tokens.`, `Drop ${q.tokens.filter((t) => t.kind === 'stop').length} stopwords (real models keep them and learn to down-weight them).`, `Look up ${known.length} word vector${known.length === 1 ? '' : 's'}${unk.length ? `; ${unk.length} unknown word${unk.length === 1 ? '' : 's'} get a small random-ish vector` : ''}.`, `<b>Mean-pool</b> them into one vector, then normalise to length 1.`, `Search: score every star by cosine similarity, keep the top 5.`],
    engineer: [`tokenize → ids [${q.tokens.map(tokenId).join(', ')}]`, `mask stopwords; unknown → hashed vec × 0.35 weight`, `v = Σ wᵢ eᵢ / Σ wᵢ over ${known.length + unk.length} tokens; ‖v_raw‖ = ${norm(q.raw).toFixed(3)}`, `v̂ = v / ‖v‖ (unit length, so cos = dot)`, `top-5 by cos over N = 129, brute force O(N·d) = ${129 * DIM} mult-adds`],
  }[L3]
  return `<div class="p-kicker"><span class="pill gold"><i></i>Your star</span><span class="mono-dim">${known.length} known · ${unk.length} unknown · ${q.tokens.length - known.length - unk.length} skipped</span></div>
    <h2 class="p-title q">“${esc(q.text)}”</h2>
    <p class="p-lede">${L3 === 'basic' ? `Your text became a star. It landed closest to <b>${q.hits.slice(0, 2).map((h) => h.item.word).join('</b> and <b>')}</b>, because it shares their meaning.` : `Closest match: <b>${q.hits[0].item.word}</b> (${describeScore(q.hits[0].score, L3)}).`}</p>
    <section class="sec">${secH(L3 === 'basic' ? 'Step 1 · cut into words' : 'Tokens', 'tokens')}<div class="toks">${toks}</div></section>
    <section class="sec">${secH(L3 === 'basic' ? 'How it became a star' : 'Pipeline', 'pooling')}<ol class="steps">${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol></section>
    <section class="sec">${secH(L3 === 'basic' ? 'Its numbers' : 'Pooled vector · spectrum', 'numbers')}${spectrumHTML('q')}${L3 === 'engineer' ? numbersBlock(q.vec, q.raw) : ''}</section>
    <section class="sec">${secH(L3 === 'basic' ? 'Closest stars' : 'Top 5 · cosine', 'neighbours')}${nbrList(q.hits)}</section>
    <div class="row"><button type="button" class="ghost-btn" data-act="clear"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>Clear</button></div>`
}

const ANA_PRESETS = [['king', 'man', 'woman'], ['puppy', 'dog', 'cat'], ['boy', 'man', 'woman'], ['prince', 'boy', 'girl'], ['airplane', 'sky', 'water']]
function viewAnalogy() {
  const a = S.ana, L3 = lv(), res = a.res
  const opts = (sel) => [...WORDS].sort((x, y) => x.word.localeCompare(y.word)).map((w) => `<option ${w.word === sel ? 'selected' : ''}>${esc(w.word)}</option>`).join('')
  let result = ''
  if (res) {
    const top = res.hits[0], dir = res.dir
    const lede = {
      basic: `Going from <b>${a.b}</b> to <b>${a.a}</b> is a step in the <b>${dir.label.toLowerCase()}</b> direction. Take that same step from <b>${a.c}</b>, and you land next to <b>${top.item.word}</b>.`,
      standard: `The difference ${a.a} − ${a.b} is mostly <b>+${dir.label}</b>${dir.neg ? ` and <b>−${dir.neg.label}</b>` : ''}. Adding it to ${a.c} gives a new vector whose nearest word is <b>${top.item.word}</b> (${top.score.toFixed(2)}).`,
      engineer: `Δ = e(${a.a}) − e(${a.b}); argmax Δ = ${dir.key} (${dir.v.toFixed(3)}). v = normalise(e(${a.c}) + Δ). argmax cos over V∖{inputs} = ${top.item.word} @ ${top.score.toFixed(3)}. Note: the 3-D arrows are a projection, so they won’t be perfectly parallel.`,
    }[L3]
    result = `<div class="eq-result"><span class="eqs">=</span><div><b>${esc(top.item.word)}</b><small>${esc(describeScore(top.score, L3))}</small></div></div>
      <p class="p-lede" data-css="margin-top:14px">${lede}</p>
      <section class="sec">${secH(L3 === 'basic' ? 'Next closest' : 'Top 5 for the result vector', 'neighbours')}${nbrList(res.hits)}</section>`
  }
  return `<div class="p-kicker"><span class="pill"><i></i>Word maths</span><span class="mono-dim">${L3 === 'engineer' ? 'vector arithmetic in ℝ³²' : 'meaning has directions'}</span></div>
    <h2 class="p-title">Add and subtract <em>meaning.</em></h2>
    <p class="p-lede">${L3 === 'basic' ? 'Because words are numbers, you can do maths with them. Take away “man” from “king”, add “woman”… and see where you land.' : 'Relationships between words become directions in the space. Subtract one embedding from another to get the direction, then apply it somewhere else.'}</p>
    <section class="sec">${secH('Build an equation', 'analogy')}
      <div class="eq"><select id="ana-a" aria-label="Start word">${opts(a.a)}</select><span class="op">−</span><select id="ana-b" aria-label="Subtract">${opts(a.b)}</select><span class="op">+</span><select id="ana-c" aria-label="Add">${opts(a.c)}</select></div>
      <div class="try" data-css="margin-top:12px">${ANA_PRESETS.map((p) => `<button type="button" data-preset="${p.join(',')}">${p[0]} − ${p[1]} + ${p[2]}</button>`).join('')}</div>
      ${result}
    </section>`
}

function viewDocs() {
  const d = S.docs, L3 = lv()
  const cs = d.chunks
  const avgW = Math.round(cs.reduce((s, c) => s + c.words, 0) / (cs.length || 1))
  const stored = cs.reduce((s, c) => s + c.words, 0), docWords = docText().split(/\s+/).length
  // document with chunk highlights
  let html = '', at = 0
  const hitIdx = new Set(d.hits.map((h) => h.item.idx))
  // overlapping fixed chunks: mark each chunk's start..(next start) so marks don't nest; overlap shown as red underline
  cs.forEach((c, i) => {
    const end = i < cs.length - 1 ? Math.min(c.end, cs[i + 1].start) : c.end
    const start = Math.max(c.start, at)
    if (start > at) html += esc(docText().slice(at, start))
    if (end > start) html += `<mark data-chunk="${i}" class="${i % 2 ? 'alt' : ''} ${hitIdx.has(i) ? 'hit' : ''}" data-css="--mc:${i % 2 ? '#9cc2ff' : '#ffb980'}" title="Chunk #${i + 1}">${esc(docText().slice(start, end))}</mark>`
    if (i < cs.length - 1 && c.end > cs[i + 1].start) html += `<mark data-chunk="${i}" class="ov ${hitIdx.has(i) || hitIdx.has(i + 1) ? 'hit' : ''}" data-css="--mc:#ff8a7a" title="Overlap: in chunk #${i + 1} and #${i + 2}">${esc(docText().slice(cs[i + 1].start, c.end))}</mark>`
    at = Math.max(at, c.end)
  })
  html += esc(docText().slice(at))
  const strat = `<div class="seg" role="group" aria-label="Chunking strategy">${[['paragraph', 'Paragraphs'], ['sentence', 'Sentences'], ['fixed', 'Fixed size']].map(([k, l]) => `<button type="button" data-strat="${k}" aria-pressed="${d.strategy === k}">${l}</button>`).join('')}</div>`
  const sliders = d.strategy === 'fixed'
    ? `<label class="slider"><span>Chunk size</span><input type="range" id="ch-size" min="8" max="80" step="1" value="${d.size}" /><output>${d.size} w</output></label>
       <label class="slider no-basic"><span>Overlap</span><input type="range" id="ch-ov" min="0" max="20" step="1" value="${d.overlap}" /><output>${d.overlap} w</output></label>`
    : d.strategy === 'sentence' ? `<label class="slider"><span>Sentences</span><input type="range" id="ch-sent" min="1" max="5" step="1" value="${d.sentences}" /><output>${d.sentences} / chunk</output></label>` : ''
  const flowOn = d.hits.length ? 4 : 2
  let results = ''
  if (d.q) {
    const top = d.hits[0]
    const bad = top && top.item.cut && d.strategy === 'fixed'
    results = `<section class="sec">${secH(L3 === 'basic' ? 'Closest pieces' : `Top-${d.k} chunks`, 'topk')}
        <label class="slider" data-css="margin:0 0 10px"><span>${L3 === 'basic' ? 'How many' : 'k'}</span><input type="range" id="ch-k" min="1" max="6" step="1" value="${d.k}" /><output>${d.k}</output></label>
        ${d.q.vec ? nbrList(d.hits, { kind: 'chunk' }) : '<div class="warn">No meaningful words in that question.</div>'}
        ${bad ? `<div class="warn" data-css="margin-top:10px">${L3 === 'basic' ? 'Notice: the best match was cut off in the middle. Fixed-size pieces can chop an idea in half, so the chatbot might read the wrong half. Try “Paragraphs”.' : 'The top chunk was cut mid-passage by the fixed-size splitter. Context that answers the question may sit in a neighbouring chunk. Compare with paragraph chunking.'}</div>` : ''}
      </section>
      <section class="sec">${secH(L3 === 'basic' ? 'What the chatbot reads' : 'Prompt sent to the LLM', 'rag')}
        <p class="p-lede" data-css="font-size:13px;margin-bottom:10px">${L3 === 'basic' ? 'The chatbot never searched anything itself. We found the pieces and pasted them in front of your question, like handing it an open book.' : 'This is the entire trick: retrieval decides what the model gets to see. The LLM is unchanged.'}</p>
        <div class="prompt">${promptHTML(d.q.text, d.hits)}</div>
        ${L3 === 'engineer' ? `<div class="floats-meta"><span>prompt ≈ <b>${approxTokens(buildPrompt(d.q.text, d.hits, promptWho()))}</b> tokens</span><span>chunks <b>${d.hits.length}</b></span><span>retrieval <b>brute-force cos${pasteOn() ? ` · ${P.MODEL.dims}-d` : ''}</b></span>${pasteOn() && d.q.ms != null ? `<span>query embed <b>${d.q.ms} ms</b></span>` : ''}</div>` : ''}
      </section>`
  }
  const src = `<div class="seg src-seg" role="group" aria-label="Which text">${[['sample', 'Sample handbook'], ['paste', 'Paste your own']].map(([k, l]) => `<button type="button" data-src="${k}" aria-pressed="${d.source === k}">${l}</button>`).join('')}</div>`
  const lede = pasteOn()
    ? (L3 === 'basic' ? 'Paste any text: notes, an article, a policy. A real AI model, running on your own device, turns each piece into 384 numbers. Then ask it something in your own words.'
      : L3 === 'standard' ? `This uses ${P.MODEL.label}, a real embedding model trained on millions of sentence pairs, running in your browser. Each chunk becomes ${P.MODEL.dims} numbers. We squash them to 3-D so you can see them; the search itself uses all ${P.MODEL.dims}.`
        : `${P.MODEL.label} (${P.MODEL.by}, ONNX fp32 on WASM via Transformers.js). Passages: CLS-pooled, L2-normalised, ${P.MODEL.dims}-d. Queries get BGE's retrieval prefix. Layout = PCA(3) of the chunk vectors; ranking = brute-force cosine in ${P.MODEL.dims}-d.`)
    : (L3 === 'basic' ? 'Here’s a made-up visitor handbook that no chatbot has ever seen. We cut it into pieces, turn each piece into a star, and then your question finds the closest pieces.' : L3 === 'standard' ? 'A fictional handbook, so an LLM can only answer from what we retrieve. Each chunk becomes a ringed star; your question becomes a gold one, and the nearest chunks get pasted into the prompt.' : 'Ingest → chunk → embed (mean-pool) → upsert. Query → embed → top-k cos → prompt assembly. Toy-sized, same shape as production RAG.')
  const head = `<div class="p-kicker"><span class="pill" data-css="--c:#cfe0ff"><i></i>Your documents</span><span class="mono-dim">${pasteOn() ? `${P.MODEL.label} · ${P.MODEL.dims}-d` : esc(DOC.source)}</span></div>
    <h2 class="p-title">Chunk it. Embed it. <em>Ask it.</em></h2>
    ${src}
    <p class="p-lede" data-css="margin-top:12px">${lede}</p>`
  if (pasteOn() && (!d.text || d.editing)) return head + pasteView()
  const busy = d.busy ? `<div class="paste-busy" role="status"><span class="e-spinner" aria-hidden="true"></span>${esc(d.busy)}</div>` : ''
  return `${head}
    <div class="flow" aria-label="Pipeline">${['Chunk', 'Embed', 'Search', 'Prompt'].map((s, i) => `<div class="${i < flowOn ? 'on' : ''}"><b>0${i + 1}</b>${s}</div>`).join('')}</div>
    <section class="sec">${secH(L3 === 'basic' ? 'Step 1 · cut it into pieces' : 'Chunking', 'chunking')}
      ${strat}${sliders}
      <div class="doc" data-css="margin-top:12px">${html}</div>
      <div class="doc-meta"><span><b>${cs.length}</b> chunks</span><span>avg <b>${avgW}</b> words</span><span class="no-basic">≈ <b>${Math.round(avgW / 0.75)}</b> tokens each</span>${d.strategy === 'fixed' && d.overlap ? `<span class="no-basic">stored <b>${stored}</b> / ${docWords} words (+${Math.round((stored / docWords - 1) * 100)}% from overlap)</span>` : ''}${pasteOn() && d.embedMs && L3 === 'engineer' ? `<span>embedded in <b>${d.embedMs} ms</b></span>` : ''}</div>
      ${d.dropped ? `<div class="warn" data-css="margin-top:10px">That made ${cs.length + d.dropped} pieces; only the first ${cs.length} are used here. Try bigger chunks.</div>` : ''}
      ${pasteOn() ? `<div class="try" data-css="margin-top:10px"><button type="button" data-act="paste-edit">Edit text</button></div>` : ''}
      ${busy}${d.err ? `<div class="warn" data-css="margin-top:10px">${esc(d.err)}</div>` : ''}
      ${d.strategy === 'fixed' && L3 !== 'basic' ? explainInline('overlap') : ''}
    </section>
    ${results || `<section class="sec">${secH(L3 === 'basic' ? 'Step 2 · ask a question' : 'Query', 'vectordb')}<p class="p-lede" data-css="font-size:13.5px">${pasteOn() ? 'Type a question about your text in the bar below. Try words that <em>aren’t</em> in it: meaning still matches.' : 'Use the bar below, or pick one:'}</p>${pasteOn() ? '' : `<div class="try" data-css="margin-top:10px">${SAMPLE_QUESTIONS.slice(0, 5).map((q) => `<button type="button" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>`}</section>`}`
}

// Paste mode, before the text is chunked: the model card, the text box.
function pasteView() {
  const d = S.docs, L3 = lv(), ready = P.isReady()
  const n = d.draft.length
  return `<section class="sec">${secH(L3 === 'basic' ? 'Step 1 · get the model' : 'Embedding model', null)}
      <p class="p-lede" data-css="font-size:13px;margin-bottom:12px">${L3 === 'basic'
        ? 'The handbook used our small hand-made dictionary. Your text could be about anything, so it needs a real model that learned meaning from millions of sentences. It downloads once and stays in your browser.'
        : 'The toy dials only know ~150 words, so pasted text would land almost at random. A real model has a vocabulary of 30,000 word pieces and was trained on sentence pairs to put similar meanings close together.'}</p>
      <div class="paste-model" id="model-slot"></div>
    </section>
    <section class="sec">${secH(L3 === 'basic' ? 'Step 2 · paste your text' : 'Your text', null)}
      <textarea id="paste-ta" class="paste-ta" maxlength="${P.MAX_CHARS}" spellcheck="false" placeholder="Paste notes, an article, a policy… Blank lines between paragraphs help the paragraph chunker.">${esc(d.draft)}</textarea>
      <div class="paste-row">
        <span class="mono-dim" id="paste-count">${n.toLocaleString()} / ${P.MAX_CHARS.toLocaleString()} characters</span>
        <span class="paste-actions">
          <button type="button" class="paste-link" data-act="paste-example">Use an example</button>
          <button type="button" class="paste-go" data-act="paste-use" ${ready && d.draft.trim() ? '' : 'disabled'}>Chunk &amp; embed</button>
        </span>
      </div>
      <p class="mono-dim paste-note" id="paste-note">${ready ? 'Your text stays on this device: the model runs in your browser and nothing is uploaded.' : 'Download the model above first. Your text stays on this device either way.'}</p>
    </section>`
}

const explainInline = (key) => `<p class="mono-dim" data-css="margin-top:10px;line-height:1.6;font-family:var(--sans);font-size:12.5px">${CONCEPTS[key][lv()]}</p>`
function promptHTML(question, hits) {
  const p = esc(buildPrompt(question, hits, promptWho()))
  return p.replace(/^(You are[^\n]*)/, '<span class="sys">$1</span>').replace(/(\[\d\][^\n]*)/g, '<span class="src">$1</span>').replace(/(Question: [^\n]*)$/, '<span class="qq">$1</span>')
}

function render() {
  let html
  if (S.mode === 'analogy') html = viewAnalogy()
  else if (S.mode === 'docs') html = viewDocs()
  else if (S.sel?.kind === 'word' && !S.query) html = viewStar(S.sel.i)
  else if (S.query) html = viewQuery()
  else html = viewWelcome()
  const keep = panel.scrollTop
  panel.innerHTML = html
  panel.scrollTop = S._keepScroll ? keep : 0
  S._keepScroll = false
  if (S.mode === 'explore' && S.sel?.kind === 'word' && !S.query) wireSpectrum(panel, WORDS[S.sel.i].vec)
  if (S.mode === 'explore' && S.query?.vec) wireSpectrum(panel, S.query.vec)
  for (const r of panel.querySelectorAll('input[type=range]')) paintRange(r)
  const slot = panel.querySelector('#model-slot')
  if (slot) P.modelCard(onModel).then((el) => { if (slot.isConnected) slot.append(el) })
  applyFocus()
}
// the model finished loading (or was deleted): refresh the paste view's button and note
function onModel() {
  if (S.mode !== 'docs' || !pasteOn()) return
  const ready = P.isReady(), go = panel.querySelector('[data-act="paste-use"]'), note = panel.querySelector('#paste-note')
  if (go) go.disabled = !(ready && S.docs.draft.trim())
  if (note) note.textContent = ready ? 'Your text stays on this device: the model runs in your browser and nothing is uploaded.' : 'Download the model above first. Your text stays on this device either way.'
  if (!ready && S.docs.text && !S.docs.editing) { S.docs.editing = true; G.setChunks([]); G.setQuery(null); G.clearBeams(); render() }
}
const paintRange = (r) => r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`)

// ---------------------------------------------------------------- actions
function selectWord(i, { fly = true } = {}) {
  S.mode === 'explore' || setMode('explore', { silent: true })
  S.query = null; G.setQuery(null); G.clearBeams()
  S.sel = { kind: 'word', i }
  const nb = neighbours(i)
  G.setBeams(nb.slice(0, 5).map((h, r) => ({ from: i, to: h.item.id, color: C(WORDS[i].cluster).hex, width: 0.014 + h.score * 0.014, delay: r * 0.07 })))
  if (fly) G.flyTo(G.wordTarget(i), 3.4)
  render(); openSheet()
  say(`${WORDS[i].word}. ${C(WORDS[i].cluster).label}. Closest: ${nb.slice(0, 3).map((h) => h.item.word).join(', ')}.`)
}

function launch(text) {
  text = text.trim(); if (!text) return
  if (S.mode === 'docs') return ask(text)
  if (S.mode !== 'explore') setMode('explore', { silent: true })
  // a single dictionary word just selects that star
  const solo = embed(text)
  if (solo.tokens.length === 1 && solo.tokens[0].kind === 'word' && solo.tokens[0].lemma === text.toLowerCase()) { selectWord(solo.tokens[0].ref.id); return }
  S.sel = null
  const e = solo
  S.query = { text, ...e, hits: e.vec ? search(e.vec, WORDS, 5) : null }
  if (e.vec) {
    const pos = placeAmong(e.vec, WORDS, coords())
    S.query.pos = pos
    G.setQuery(pos)
    G.setBeams(S.query.hits.map((h, r) => ({ from: 'query', to: h.item.id, color: '#ffd9a0', width: 0.014 + Math.max(0, h.score) * 0.022, delay: r * 0.09 })))
    const target = G.vec3(pos[0] * 5, pos[1] * 5, pos[2] * 5)
    G.frame([target, ...S.query.hits.slice(0, 4).map((h) => G.wordTarget(h.item.id))], { min: 3.6, pad: 2.6, dur: 1.8 })
  } else { G.setQuery(null); G.clearBeams() }
  render(); openSheet()
  say(e.vec ? `Your text became a star near ${S.query.hits.slice(0, 3).map((h) => h.item.word).join(', ')}.` : 'No meaningful words found.')
}

function runAnalogy() {
  const a = W(S.ana.a), b = W(S.ana.b), c = W(S.ana.c)
  if (!a || !b || !c) return
  const r = analogy(a, b, c, WORDS, 5)
  // which dial does the a − b step mostly change? (named dims only)
  const diff = a.vec.map((x, i) => x - b.vec[i]).slice(0, DIALS.length)
  const order = diff.map((v, i) => ({ ...DIALS[i], v })).sort((x, y) => y.v - x.v)
  const neg = order[order.length - 1]
  r.dir = { ...order[0], neg: neg.v < -0.1 ? neg : null }
  S.ana.res = r
  const pos = placeAmong(r.vec, WORDS, coords())
  G.setQuery(pos, { fromCamera: false })
  const top = r.hits[0].item.id
  G.setBeams([
    { from: b.id, to: a.id, color: '#ff9a6a', width: 0.024, arrow: true, delay: 0 },
    { from: c.id, to: 'query', color: '#ffd27a', width: 0.024, arrow: true, delay: 0.5 },
    { from: 'query', to: top, color: '#ffffff', width: 0.012, delay: 1.1 },
  ])
  G.frame([a.id, b.id, c.id, top].map((i) => G.wordTarget(i)), { min: 3, pad: 2.4 })
  render()
  say(`${S.ana.a} minus ${S.ana.b} plus ${S.ana.c} lands nearest ${r.hits[0].item.word}.`)
}

function rechunk() {
  const d = S.docs
  if (pasteOn()) { if (pasteLive()) rechunkPasted(); else render(); return }
  d.dropped = 0; d.err = null; d.busy = null
  d.chunks = chunk(DOC.text, { strategy: d.strategy, size: d.strategy === 'sentence' ? d.sentences : d.size, overlap: d.overlap })
  const cc = coords()
  d.chunks.forEach((c) => { c.pos = c.vec ? placeAmong(c.vec, WORDS, cc) : [0, 0, 0] })
  // nudge chunks slightly outward so they don't sit exactly on a word star
  d.chunks.forEach((c, i) => { const k = 1.12 + (i % 3) * 0.03; c.pos = c.pos.map((x) => x * k) })
  G.setChunks(d.chunks)
  d.picked = null
  if (d.q) ask(d.q.text, { keepCam: true }); else render()
}
// Pasted text: chunk it, embed every chunk with the real model, lay the chunks out by PCA.
async function rechunkPasted() {
  const d = S.docs, gen = ++d.gen
  d.picked = null; d.err = null
  let cs = chunk(d.text, { strategy: d.strategy, size: d.strategy === 'sentence' ? d.sentences : d.size, overlap: d.overlap })
  d.dropped = Math.max(0, cs.length - P.MAX_CHUNKS)
  cs = cs.slice(0, P.MAX_CHUNKS)
  cs.forEach((c) => { c.vec = null }) // the toy vectors chunk() made don't apply here
  d.chunks = cs; d.hits = []
  G.setChunks([]); G.setQuery(null); G.clearBeams()
  d.busy = `Embedding ${cs.length} chunk${cs.length === 1 ? '' : 's'}…`
  render()
  try {
    const r = await P.embedPassages(cs.map((c) => c.text), (done, all) => {
      if (gen !== d.gen) return
      const el = panel.querySelector('.paste-busy'); if (el) el.lastChild.textContent = `Embedding chunks… ${done} / ${all}`
    })
    if (gen !== d.gen) return
    cs.forEach((c, i) => { c.vec = r.vecs[i] })
    if (r.fresh) d.embedMs = r.ms
    d.pca = P.pca3(r.vecs)
    cs.forEach((c, i) => { c.pos = d.pca.pos[i] })
    G.setChunks(cs)
    d.busy = null
    if (d.q) ask(d.q.text, { keepCam: true })
    else { S._keepScroll = true; render(); G.frame(cs.map((c, i) => G.chunkPos(i)), { min: 5, pad: 2.2, dur: 1.6 }) }
    say(`${cs.length} chunks embedded. Ask a question about your text.`)
  } catch (e) {
    if (gen !== d.gen) return
    d.busy = null; d.err = `Couldn't embed the text: ${e.message}`
    render()
  }
}
async function askPasted(text, { keepCam = false } = {}) {
  const d = S.docs, gen = d.gen
  if (!d.chunks.length || !d.pca) return
  d.q = { text, vec: null }; d.hits = []
  d.busy = 'Embedding your question…'
  S._keepScroll = true; render()
  let q
  try { q = await P.embedQuery(text) } catch (e) { d.busy = null; d.err = `Couldn't embed the question: ${e.message}`; render(); return }
  if (gen !== d.gen || d.q?.text !== text) return
  d.busy = null
  const hits = search(q.vec, d.chunks, d.k)
  d.q = { text, vec: q.vec, ms: q.ms }
  d.hits = hits
  const pos = d.pca.project(q.vec)
  G.setQuery(pos, { fromCamera: !keepCam })
  G.setBeams(hits.map((h, r) => ({ from: 'query', to: 'c' + h.item.idx, color: r === 0 ? '#ffd27a' : '#cfe0ff', width: 0.016 + Math.max(0, h.score) * 0.022, delay: r * 0.12 })))
  if (!keepCam) G.frame([G.vec3(pos[0] * 5, pos[1] * 5, pos[2] * 5), ...hits.map((h) => G.chunkPos(h.item.idx))], { min: 4, pad: 2.6, dur: 1.8 })
  S._keepScroll = keepCam
  render(); openSheet()
  if (!keepCam) { const sec = panel.querySelector('[data-info="topk"]')?.closest('.sec'); if (sec) panel.scrollTo({ top: sec.offsetTop - 12, behavior: reducedMotion ? 'auto' : 'smooth' }) }
  if (hits[0]) say(`Best match: chunk ${hits[0].item.idx + 1}, ${chunkName(hits[0].item)}.`)
}

function ask(text, { keepCam = false } = {}) {
  const d = S.docs
  if (pasteOn()) return askPasted(text, { keepCam })
  const { q, hits } = retrieve(text, d.chunks, d.k)
  d.q = { text, ...q }
  d.hits = hits
  if (q.vec) {
    const pos = placeAmong(q.vec, WORDS, coords()).map((x) => x * 1.12)
    G.setQuery(pos, { fromCamera: !keepCam })
    G.setBeams(hits.map((h, r) => ({ from: 'query', to: 'c' + h.item.idx, color: r === 0 ? '#ffd27a' : '#cfe0ff', width: 0.016 + Math.max(0, h.score) * 0.022, delay: r * 0.12 })))
    if (!keepCam) G.frame([G.vec3(pos[0] * 5, pos[1] * 5, pos[2] * 5), ...hits.map((h) => G.chunkPos(h.item.idx))], { min: 4, pad: 2.6, dur: 1.8 })
  } else { G.setQuery(null); G.clearBeams() }
  S._keepScroll = keepCam
  render(); openSheet()
  if (!keepCam) { const sec = panel.querySelector('[data-info="topk"]')?.closest('.sec'); if (sec) panel.scrollTo({ top: sec.offsetTop - 12, behavior: reducedMotion ? 'auto' : 'smooth' }) }
  if (hits[0]) say(`Best match: chunk ${hits[0].item.idx + 1}, ${chunkName(hits[0].item)}.`)
}

function clearAll() {
  S.sel = null; S.query = null
  if (S.mode === 'docs') { S.docs.q = null; S.docs.hits = []; S.docs.picked = null }
  if (S.mode === 'analogy') S.ana.res = null
  G.setQuery(null); G.clearBeams()
  render()
}

function setMode(m, { silent = false } = {}) {
  if (S.mode === m && !silent) return
  S.mode = m
  body.dataset.mode = m
  for (const b of document.querySelectorAll('.modes [data-mode]')) b.setAttribute('aria-selected', String(b.dataset.mode === m))
  G.setQuery(null); G.clearBeams()
  G.showChunks(m === 'docs')
  if (m === 'docs') {
    if (!S.docs.chunks.length) rechunk()
    if (S.docs.q) { ask(S.docs.q.text) }
    G.flyTo(G.vec3(0, 0, 0), 11, { dur: 1.6 })
  } else if (m === 'analogy') { S.sel = null; S.query = null; if (!silent) runAnalogy() }
  else if (!silent) { G.flyTo(G.vec3(0, 0, 0), 10.5, { dur: 1.4 }) }
  syncDock()
  if (!silent) render()
}
function syncDock() {
  const m = S.mode
  $('q').placeholder = m === 'docs' ? (pasteOn() ? 'Ask your text a question…' : 'Ask the handbook a question…') : 'Type any word or sentence to make it a star…'
  $('map-hint-txt').textContent = m === 'docs' ? (pasteOn() ? 'Ringed stars are chunks of your text' : 'Ringed stars are chunks of the handbook') : m === 'analogy' ? 'Arrows show the direction of meaning' : 'Click any star to see its numbers'
  renderChips()
}

function setSource(k) {
  const d = S.docs
  if (d.source === k) return
  d.source = k; d.gen++
  d.q = null; d.hits = []; d.picked = null; d.busy = null; d.err = null; d.chunks = []; d.pca = null
  G.setQuery(null); G.clearBeams(); G.setChunks([])
  $('q').value = ''
  syncDock(); render()
  if (k === 'sample' || (d.text && !d.editing)) rechunk()
}
function usePasted() {
  const d = S.docs, text = d.draft.replace(/\r\n?/g, '\n').trim()
  if (!text || !P.isReady()) return
  d.text = text; d.editing = false; d.q = null; d.hits = []
  if (d.strategy === 'paragraph' && !/\n\s*\n/.test(text) && text.split(/\s+/).length > 120) d.strategy = 'sentence' // one big block: paragraphs would give a single chunk
  rechunk()
}

// ---------------------------------------------------------------- chips, legend
function renderChips() {
  const list = S.mode === 'docs' ? (pasteOn() ? [] : SAMPLE_QUESTIONS.slice(0, 4)) : ['kitten', 'my puppy plays at the beach', 'chocolate cake', 'a storm at sea', 'I feel lonely', 'robot writes code']
  $('chips').innerHTML = S.mode === 'analogy' ? '' : list.map((t) => `<button type="button" class="chip ${t.includes(' ') ? 'q' : ''}" data-chip="${esc(t)}">${esc(t)}</button>`).join('')
  $('dock').hidden = S.mode === 'analogy'
}
// Hover explanations for the two ways of squashing 32 numbers into a 3-D picture.
const LAYOUT_TIP = {
  tsne: {
    name: 't-SNE', title: 't-SNE · keep neighbours together',
    basic: 'Puts words that are close in meaning right next to each other. Groups look tidy, but the gaps between groups aren’t to scale.',
    standard: 'Keeps each word’s nearest neighbours close, so clusters pop out. Distances between clusters are not meaningful.',
    engineer: 't-distributed stochastic neighbour embedding: non-linear, preserves local neighbourhoods; global distances and cluster sizes are distorted.',
  },
  pca: {
    name: 'PCA', title: 'PCA · flatten along the biggest differences',
    basic: 'Looks at the numbers from the 3 angles where words differ most. Messier, but far apart really means far apart.',
    standard: 'Principal component analysis: a straight projection onto the 3 directions with the most spread. Honest overall distances; clusters overlap.',
    engineer: 'Linear projection onto the top-3 principal components (max variance). Preserves global geometry; the variance in the other dimensions is dropped.',
  },
}
function renderLegend() {
  $('legend').innerHTML = `<button type="button" class="lg-h" id="lg-toggle" aria-expanded="true"><span>Constellations</span><span>−</span></button>` +
    Object.entries(CLUSTERS).map(([k, c]) => `<button type="button" data-cluster="${k}" data-css="--c:${c.hex}"><i></i>${c.label}</button>`).join('') +
    `<div class="lg-tools"><button type="button" id="lg-labels" aria-pressed="${S.labelsAll}">All labels</button>${['tsne', 'pca'].map((k) => `<button type="button" data-layout="${k}" aria-pressed="${S.layout === k}" aria-label="${LAYOUT_TIP[k].name}" aria-describedby="tip-${k}">${LAYOUT_TIP[k].name}<span class="lg-tip" role="tooltip" id="tip-${k}"><b>${LAYOUT_TIP[k].title}</b>${LAYOUT_TIP[k][lv()]}</span></button>`).join('')}</div>`
}
function setLayout(k) {
  if (S.layout === k) return
  S.layout = k
  G.setLayout(coords())
  if (S.query?.vec) { S.query.pos = placeAmong(S.query.vec, WORDS, coords()); G.setQuery(S.query.pos, { fromCamera: false }) }
  if (S.docs.chunks.length) rechunk()
  if (S.mode === 'analogy' && S.ana.res) setTimeout(runAnalogy, 50)
  renderLegend(); render()
}

// ---------------------------------------------------------------- events
$('go').addEventListener('click', start)
function start() {
  if (!body.classList.contains('pre')) return
  body.classList.remove('pre')
  G.controls.autoRotateSpeed = 0.1
  G.flyTo(G.vec3(0, 0, 0), 10.5, { dir: G.vec3(0.18, 0.22, 1), dur: 2.6 })
  render()
  setTimeout(() => body.classList.add('hint-off'), 9000)
}

$('search').addEventListener('submit', (e) => { e.preventDefault(); const v = $('q').value; launch(v); $('q').blur() })
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, mark'); if (!t) return
  if (t.dataset.chip) { $('q').value = t.dataset.chip; launch(t.dataset.chip) }
  else if (t.dataset.mode && t.closest('.modes')) setMode(t.dataset.mode)
  else if (t.dataset.word != null && t.classList.contains('nbr') || t.dataset.word != null && t.closest('.try')) selectWord(+t.dataset.word)
  else if (t.dataset.chunk != null) { S.docs.picked = +t.dataset.chunk; G.flyTo(G.chunkPos(+t.dataset.chunk), 3, { dur: 1.2 }); applyFocus() }
  else if (t.dataset.cluster) { G.flyTo(G.clusterCentre(t.dataset.cluster), 4.6) }
  else if (t.dataset.layout) setLayout(t.dataset.layout)
  else if (t.id === 'lg-labels') { S.labelsAll = !S.labelsAll; t.setAttribute('aria-pressed', String(S.labelsAll)) }
  else if (t.id === 'lg-toggle') { $('legend').classList.toggle('collapsed'); t.lastElementChild.textContent = $('legend').classList.contains('collapsed') ? '+' : '−' }
  else if (t.dataset.info) { const k = t.dataset.info; S.open.has(k) ? S.open.delete(k) : S.open.add(k); for (const el of panel.querySelectorAll(`[data-explain="${k}"]`)) el.hidden = !S.open.has(k); for (const b of panel.querySelectorAll(`[data-info="${k}"]`)) b.setAttribute('aria-expanded', String(S.open.has(k))) }
  else if (t.dataset.act === 'clear') clearAll()
  else if (t.dataset.act === 'ana-from') { const w = t.dataset.w; S.ana = { a: w, b: WORDS[(W(w).id + 7) % WORDS.length].word, c: 'woman', res: null }; const pair = { king: ['man', 'woman'], queen: ['woman', 'man'], puppy: ['dog', 'cat'], kitten: ['cat', 'dog'] }[w]; if (pair) { S.ana.b = pair[0]; S.ana.c = pair[1] } else { S.ana.b = 'man'; S.ana.c = 'woman' } setMode('analogy') }
  else if (t.dataset.preset) { const [a, b, c] = t.dataset.preset.split(','); S.ana = { a, b, c, res: null }; runAnalogy() }
  else if (t.dataset.strat) { S.docs.strategy = t.dataset.strat; rechunk() }
  else if (t.dataset.src) setSource(t.dataset.src)
  else if (t.dataset.act === 'paste-example') { S.docs.draft = P.EXAMPLE; const ta = panel.querySelector('#paste-ta'); if (ta) { ta.value = P.EXAMPLE; ta.dispatchEvent(new Event('input', { bubbles: true })) } }
  else if (t.dataset.act === 'paste-use') usePasted()
  else if (t.dataset.act === 'paste-edit') { S.docs.editing = true; S.docs.gen++; S.docs.q = null; S.docs.hits = []; G.setChunks([]); G.setQuery(null); G.clearBeams(); $('q').value = ''; render() }
  else if (t.dataset.ask) { $('q').value = t.dataset.ask; ask(t.dataset.ask) }
})
panel.addEventListener('change', (e) => {
  if (['ana-a', 'ana-b', 'ana-c'].includes(e.target.id)) { S.ana[e.target.id.slice(-1)] = e.target.value; runAnalogy() }
})
let rechunkT
panel.addEventListener('input', (e) => {
  const r = e.target
  if (r.id === 'paste-ta') {
    S.docs.draft = r.value
    $('paste-count').textContent = `${r.value.length.toLocaleString()} / ${P.MAX_CHARS.toLocaleString()} characters`
    const go = panel.querySelector('[data-act="paste-use"]'); if (go) go.disabled = !(P.isReady() && r.value.trim())
    return
  }
  if (r.type !== 'range') return
  paintRange(r)
  const out = r.parentElement.querySelector('output')
  if (r.id === 'ch-size') { S.docs.size = +r.value; out.textContent = `${r.value} w` }
  if (r.id === 'ch-ov') { S.docs.overlap = +r.value; out.textContent = `${r.value} w` }
  if (r.id === 'ch-sent') { S.docs.sentences = +r.value; out.textContent = `${r.value} / chunk` }
  if (r.id === 'ch-k') { S.docs.k = +r.value; out.textContent = r.value }
  clearTimeout(rechunkT)
  rechunkT = setTimeout(() => {
    S._keepScroll = true
    if (r.id === 'ch-k') { if (S.docs.q) ask(S.docs.q.text, { keepCam: true }) } else rechunk()
    const again = panel.querySelector('#' + r.id); if (again) again.focus()
  }, 120)
})

// hover + click on stars (ignore drags)
const canvas = G.renderer.domElement
let down = null
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; G.controls.autoRotate = false })
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return
  const h = G.pick(e.clientX, e.clientY)
  hover = h
  body.classList.toggle('hovering', !!h)
})
canvas.addEventListener('pointerleave', () => { hover = null; body.classList.remove('hovering') })
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
  if (body.classList.contains('pre')) { start(); return }
  const h = G.pick(e.clientX, e.clientY)
  if (!h) return
  if (h.kind === 'word') {
    if (S.mode === 'docs') { $('q').value = WORDS[h.i].word; ask(WORDS[h.i].word) }
    else if (S.mode === 'analogy') { selectWord(h.i) }
    else selectWord(h.i)
  } else { S.docs.picked = h.i; applyFocus(); G.flyTo(G.chunkPos(h.i), 3, { dur: 1.2 }); const m = panel.querySelector(`mark[data-chunk="${h.i}"]`); if (m) m.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' }) }
})

addEventListener('keydown', (e) => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)
  if (e.key === 'Escape') { if (typing) document.activeElement.blur(); clearAll(); return }
  if (typing) return
  if (e.key === '/') { e.preventDefault(); if (body.classList.contains('pre')) start(); $('q').focus(); return }
  if (e.key === 'Enter' && body.classList.contains('pre')) { start(); return }
  const k = e.key.toLowerCase()
  if (k === 'b') setLevel('basic'); else if (k === 's') setLevel('standard'); else if (k === 'e') setLevel('engineer')
  else if (k === '1') setMode('explore'); else if (k === '2') setMode('analogy'); else if (k === '3') setMode('docs')
})

// mobile bottom sheet
const sheet = $('panel')
function openSheet() { if (matchMedia('(max-width: 860px)').matches) { sheet.classList.add('open'); $('sheet-handle').setAttribute('aria-expanded', 'true') } }
$('sheet-handle').addEventListener('click', () => { const o = sheet.classList.toggle('open'); $('sheet-handle').setAttribute('aria-expanded', String(o)) })

const say = (t) => { $('sr').textContent = t }

onLevel(() => { renderLegend(); if (!body.classList.contains('pre')) { S._keepScroll = true; render() } })
bindLevelButtons()
renderChips(); renderLegend(); render()
