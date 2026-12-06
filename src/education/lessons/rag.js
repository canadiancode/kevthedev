/* Lesson: RAG (Retrieval-Augmented Generation). Ported from Abliterated/webui (education.py ask()/build_index()
   and the RAG part of static/education.js). Every stage runs in the browser:
     1. chunk the spec sheet (plain JS, works with nothing downloaded)
     2. embed every chunk with bge-small (search model, ~133 MB, WASM)
     3. embed the question (with bge's query prefix)  4. rank by cosine similarity, keep the top k
     5. paste the chunks into a fixed template          6. stream the chat model's answer (wllama)
   Example questions play a recorded run when the models aren't loaded. */

import { mountLesson } from '../shell.js'
import { h, esc, stage, notice, slider, remember, modelText, promptBlocked } from '../ui.js'
import { checkPartial, clampInput } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import * as llm from '../ai/llm.js'
import * as embed from '../ai/embed.js'
import { createSession, replayMissing, RECORD_MODE } from '../ai/replay.js'
import { EMBEDDER } from '../ai/models.config.js'
import {
  loadDoc, preferLight, chunk, buildIndex, retrieve, pca2, round, estTokens, docText, clampSettings,
  DEFAULTS, LIMITS, SYSTEM_PROMPT, pipeline, vectorStrip, firstNums, shortSection, renderMarkdown, citedText,
  exampleChips, askRow,
} from './shared-docs.js'

const EXAMPLES = [
  { slug: 'battery-life', q: 'How long does the battery last?' },
  { slug: 'add-ram', q: 'Can I add more RAM later?' },
  { slug: 'fan-noise', q: 'How loud do the fans get?' },
  { slug: 'plane', q: 'Can I take it on a plane?' },
  { slug: 'linux', q: 'Will it work with Linux?' },
  { slug: 'price', q: 'How much does it cost?' },
]
const MAX_TOKENS = 400

const state = {
  doc: '', st: { ...DEFAULTS }, chunks: [],
  index: null, // { size, overlap, vectors, pts, dims, ms, cached }  (live or from a recording)
  proj: null, // live PCA projection for the current index
  embedReady: false, modelReady: false, busy: false, run: null,
}
let R = {} // the run being drawn

const { main, badge } = mountLesson({
  slug: 'rag',
  idea: 'Before the AI answers, the system <b>searches</b> a document for the passages closest to your question, <b>pastes</b> them into the prompt, and only then asks a normal chat model. Every step below runs in your browser, on a made-up laptop spec sheet, so you can see exactly what happens.',
})

await preferLight()

const pipe = pipeline([['index', 'Chunk + embed'], ['query', 'Embed question'], ['retrieve', 'Retrieve'], ['augment', 'Augment'], ['generate', 'Generate'], ['user', 'Answer']])

// Downloads: the search model (for the search stages) and the chat model (for the answer).
const modelCard = consentCard({
  kind: 'model',
  replay: true,
  title: 'Run it live in your browser',
  onReady: (info) => { state.modelReady = true; badge.set('live', info.label); genStage.meta.textContent = info.label },
  onReplay: () => { state.modelReady = false; badge.set('replay') },
  onError: () => { state.modelReady = false; badge.set('replay') },
  onDeleted: () => { state.modelReady = false; badge.set('idle') },
})
const embedCard = consentCard({
  kind: 'embedder',
  title: 'Download the search model',
  onReady: () => { state.embedReady = true; rebuild() },
  onDeleted: () => { state.embedReady = false; state.index = null; drawChunks(); drawMap() },
})
const recordBar = RECORD_MODE ? h('div') : h('div', { hidden: true })

// 0 · The document -----------------------------------------------------------
const docStage = stage({ num: 0, title: 'The source document', explain: "The knowledge the model doesn't have on its own: a made-up, in-depth spec sheet for a laptop called the Norrland Atlas 14 Pro." })
const docBox = h('details', { class: 'd-doc' }, h('summary', { text: 'Read the spec sheet' }))
docStage.body.append(docBox)

// 1 · Chunk and embed --------------------------------------------------------
const idxStage = stage({
  num: 1,
  title: 'Chunk and embed the document',
  explain: `<b>Indexing</b> happens once, ahead of time. The spec sheet is cut into small chunks (each stays inside one section), then the search model <code>${esc(EMBEDDER.label)}</code> turns every chunk into ${EMBEDDER.dims} numbers that capture its meaning. Each colored strip is one chunk's numbers: copper is positive, blue is negative. The chunking is plain code, so you can play with it before downloading anything.`,
})
const sizeS = slider({ label: 'Chunk size', min: LIMITS.size[0], max: LIMITS.size[1], step: 50, value: DEFAULTS.size, format: (v) => `${v} characters`, onInput: (v) => { state.st.size = v; onChunkSettings() } })
const overS = slider({ label: 'Overlap', min: LIMITS.overlap[0], max: LIMITS.overlap[1], step: 10, value: DEFAULTS.overlap, format: (v) => `${v} characters`, onInput: (v) => { state.st.overlap = v; onChunkSettings() } })
const chunksBox = h('div')
const idxNote = h('div')
const mapBox = h('div', { class: 'd-map-wrap' })
mapBox.hidden = true
idxStage.body.append(h('div', { class: 'd-controls' }, sizeS.el, overS.el), idxNote, chunksBox, mapBox)

// 2 · Ask ---------------------------------------------------------------------
const askStage = stage({
  num: 2,
  title: 'Ask a question, and embed it',
  explain: `Your question is turned into numbers with the <b>same</b> search model, so it can be compared with the chunks. bge was trained with a label in front of questions (<code>${esc(EMBEDDER.queryPrefix.trim())}</code>) and none on passages, so the question gets that label first.`,
})
const kS = slider({ label: 'Top-k', min: LIMITS.k[0], max: LIMITS.k[1], value: DEFAULTS.k, onInput: (v) => (state.st.k = v) })
const ask = askRow({ placeholder: 'Ask something about the Atlas 14 Pro laptop…', onAsk: (q) => go(q, null), extra: [kS.el] })
const askNote = h('div')
const qOut = h('div')
askStage.body.append(ask.el, exampleChips(EXAMPLES, (ex) => { ask.input.value = ex.q; go(ex.q, ex.slug) }), askNote, qOut)

// 3 · Retrieve ----------------------------------------------------------------
const retStage = stage({
  num: 3,
  title: 'Retrieve: rank every chunk by similarity',
  explain: 'The question\'s numbers are compared with every chunk\'s numbers using <b>cosine similarity</b> (higher means closer in meaning; compare scores with each other, since even unrelated text rarely scores near 0). The top <b>k</b> chunks are kept; the rest are thrown away. Click a row to see the chunk.',
})
const rOut = h('div')
retStage.body.append(rOut)

// 4 · Augment -----------------------------------------------------------------
const augStage = stage({
  num: 4,
  title: 'Augment: paste the chunks into the prompt',
  explain: 'Plain code, not AI. A fixed template wraps the picked chunks and your question into one prompt. This is <b>exactly</b> what the chat model receives. <mark class="d-hl">Highlighted</mark> text came from the search.',
})
const aOut = h('div')
augStage.body.append(aOut)

// 5 · Generate ----------------------------------------------------------------
const genStage = stage({
  num: 5,
  title: "Generate: the model's raw output",
  explain: "A regular chat model reads that prompt and writes an answer. It doesn't know a search happened; it just sees text. The models here are small, so expect them to miss things or mix facts up more than a big model would. That's worth seeing too.",
})
const gOut = h('div')
genStage.body.append(gOut)

// 6 · What the user sees ------------------------------------------------------
const userStage = stage({ num: 6, title: 'What the user sees', explain: 'The final answer as a chat app would show it. The search, the chunks and the prompt are all hidden. Hover or tap a citation to see its source.' })
const uOut = h('div')
userStage.body.append(uOut)

main.append(
  pipe.el,
  modelCard.el,
  embedCard.el,
  recordBar,
  docStage.el, idxStage.el, askStage.el, retStage.el, augStage.el, genStage.el, userStage.el,
  remember([
    'RAG = search first, then answer. The model only sees the chunks the search picked.',
    'The search compares meaning (numbers), not exact words, so "battery life" can find "runtime".',
    'If the right chunk isn\'t in the top k, the model can\'t use it. Bad search means a bad answer.',
    'Chunk size matters: too small loses context, too big dilutes the match and costs more tokens.',
  ]),
)

const session = createSession({ slug: 'rag', render, recordBar })
const idleStages = [retStage, augStage, genStage, userStage]
reset(false)

try {
  state.doc = await loadDoc()
  docStage.meta.textContent = `${state.doc.length.toLocaleString()} characters`
  docBox.append(renderMarkdown(state.doc))
  drawChunks()
} catch (e) {
  chunksBox.replaceChildren(notice('error', esc(e.message)))
}

// ---------------------------------------------------------------- chunking and the index

let chunkTimer = null
function onChunkSettings() {
  const st = clampSettings(state.st)
  if (st.overlap !== state.st.overlap) { state.st.overlap = st.overlap; overS.set(st.overlap) }
  state.index = null
  drawChunks()
  drawMap()
  clearTimeout(chunkTimer)
  chunkTimer = setTimeout(rebuild, 350)
}

async function rebuild() {
  if (!state.embedReady || !state.doc || state.busy) return
  const { size, overlap } = state.st
  idxNote.replaceChildren(h('p', { class: 'e-empty', text: 'Embedding every chunk… This takes a few seconds.' }))
  try {
    const idx = await buildIndex(embed.embed, state.doc, size, overlap)
    state.liveIdx = idx
    if (size !== state.st.size || overlap !== state.st.overlap || state.busy) return // the sliders moved, or a run is drawing
    const pca = pca2(idx.vectors)
    state.proj = pca
    setIndex({ size, overlap, vectors: idx.vectors, pts: pca.pts, dims: idx.vectors[0]?.length || 0, ms: idx.ms, cached: idx.cached })
    if (R.picked && R.size === size && R.overlap === overlap) { drawChunks(R.picked); drawMap(R.qpt, R.picked) } // keep the last run's picks
  } catch (e) {
    idxNote.replaceChildren(notice('error', `Embedding failed: ${esc(e.message)}`))
  }
}

function setIndex(idx) {
  state.index = idx
  if (sizeS.value !== idx.size) sizeS.set(idx.size)
  if (overS.value !== idx.overlap) overS.set(idx.overlap)
  state.st.size = idx.size
  state.st.overlap = idx.overlap
  drawChunks()
  drawMap()
  pipe.set('query', ['index'])
}

function drawChunks(picked = []) {
  if (!state.doc) return
  state.chunks = chunk(state.doc, state.st.size, state.st.overlap)
  const idx = state.index && state.index.size === state.st.size && state.index.overlap === state.st.overlap ? state.index : null
  idxStage.meta.textContent = idx
    ? `${state.chunks.length} chunks · ${idx.dims} numbers each · ${idx.cached ? 'cached' : `embedded in ${idx.ms} ms`}`
    : `${state.chunks.length} chunks · not embedded yet`
  idxNote.replaceChildren(idx?.vectors || state.embedReady ? '' : notice('info', `These are the real chunks. To see their numbers and search with your own question, download the search model above (about ${EMBEDDER.downloadMB} MB). The example questions also work as recorded runs without it.`))
  const box = h('div', { class: 'd-chunks' })
  state.chunks.forEach((c, i) => {
    const el = h('div', { class: `d-chunk${picked.includes(c.id) ? ' is-picked' : ''}`, id: `rag-chunk-${c.id}`, role: 'button', tabindex: '0', 'aria-expanded': 'false' },
      h('div', { class: 'd-ch-h' }, h('span', { class: 'd-ch-id', text: `#${c.id}` }), h('span', { class: 'd-ch-sec', text: c.section }), h('span', { class: 'd-ch-n', text: `${c.chars} chars · ~${c.tokens} tok` })),
      h('div', { class: 'd-ch-t', text: c.text }))
    const more = h('div', { class: 'd-ch-more' }, h('p', { class: 'd-label', text: 'Exactly what the search model read' }), pre(docText(c)))
    if (idx?.vectors) {
      el.append(vectorStrip(idx.vectors[i]))
      more.append(h('p', { class: 'd-label', text: `What it returned (${idx.vectors[i].length} numbers)` }), pre(firstNums(idx.vectors[i], 10)))
    }
    if (c.overlap_next) more.append(h('p', { class: 'd-muted', text: `The last ${c.overlap_next} characters are repeated at the start of the next chunk (the overlap).` }))
    el.append(more)
    const toggle = () => el.setAttribute('aria-expanded', String(el.classList.toggle('is-open')))
    el.addEventListener('click', toggle)
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() } })
    box.append(el)
  })
  chunksBox.replaceChildren(box, idx?.vectors ? h('div', { class: 'd-legend' },
    h('span', {}, h('span', { class: 'd-sw is-pos' }), 'positive'),
    h('span', {}, h('span', { class: 'd-sw is-neg' }), 'negative'),
    h('span', { text: 'Click a chunk to see its exact input and numbers.' })) : h('p', { class: 'd-legend', text: 'Click a chunk to see exactly what the search model reads.' }))
}

function drawMap(qpt = null, picked = []) {
  const idx = state.index
  if (!idx || idx.size !== state.st.size || idx.overlap !== state.st.overlap || !idx.pts) { mapBox.hidden = true; return }
  mapBox.hidden = false
  const W = 640, H = 380, pad = 34
  const pts = idx.pts
  const all = qpt ? pts.concat([qpt]) : pts
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const sx = (x) => (pad + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * pad)).toFixed(1)
  const sy = (y) => (pad + ((y - y0) / (y1 - y0 || 1)) * (H - 2 * pad)).toFixed(1)
  const secs = [...new Set(state.chunks.map((c) => c.section))]
  const hue = (s) => Math.round((secs.indexOf(s) / secs.length) * 330)
  // Built with DOM calls (createElementNS), not an SVG string: no HTML sinks involved.
  const NS = 'http://www.w3.org/2000/svg'
  const svgEl = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v))
    if (text != null) el.textContent = text
    return el
  }
  const svg = svgEl('svg', { class: 'd-map', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Meaning map of the chunks' })
  if (qpt) picked.forEach((id) => { const p = pts[id - 1]; if (p) svg.append(svgEl('line', { x1: sx(qpt[0]), y1: sy(qpt[1]), x2: sx(p[0]), y2: sy(p[1]), stroke: '#d29a6c', 'stroke-width': '1.5', 'stroke-dasharray': '4 3' })) })
  state.chunks.forEach((c, i) => {
    const p = pts[i]
    if (!p) return
    const on = picked.includes(c.id)
    const g = svgEl('g')
    g.append(
      svgEl('title', {}, `#${c.id} ${c.section}`),
      svgEl('circle', { cx: sx(p[0]), cy: sy(p[1]), r: on ? 9 : 7, fill: `hsl(${hue(c.section)} 60% 62%)`, stroke: on ? '#d29a6c' : null, 'stroke-width': on ? '3' : null, opacity: qpt && !on ? 0.4 : 1 }),
      svgEl('text', { x: (+sx(p[0]) + 11).toFixed(1), y: (+sy(p[1]) + 4).toFixed(1), class: on ? 'is-on' : null }, `#${c.id}${!qpt || on ? ' ' + shortSection(c.section).slice(0, 24) : ''}`))
    svg.append(g)
  })
  if (qpt) svg.append(svgEl('text', { class: 'd-star', x: sx(qpt[0]), y: (+sy(qpt[1]) + 8).toFixed(1), 'text-anchor': 'middle' }, '★'))
  const map = h('div', {}, svg)
  mapBox.replaceChildren(map, h('div', { class: 'd-map-note', html: `<b>The meaning map.</b> Each dot is a chunk. Its ${idx.dims} numbers are squashed down to 2 so it fits on a page (PCA), so distances are only approximate. Chunks about similar things land near each other. After you ask a question, it shows up as a <b class="d-star-k">★</b>, with lines to the chunks it picked.` }))
}

function pre(text, cls = '') {
  const p = h('pre', { class: `d-pre${cls ? ' ' + cls : ''}` })
  p.textContent = text
  return p
}

// ---------------------------------------------------------------- running a question

function reset(running = true) {
  idleStages.forEach((s) => s.setIdle(true))
  askStage.setIdle(false)
  const wait = (t) => h('p', { class: 'e-empty', text: t })
  qOut.replaceChildren(running ? wait('Embedding your question…') : '')
  rOut.replaceChildren(wait(running ? 'Waiting…' : 'Ask a question to see the ranking.'))
  aOut.replaceChildren(wait(running ? 'Waiting…' : 'Nothing yet.'))
  gOut.replaceChildren(wait(running ? 'Waiting…' : 'Nothing yet.'))
  uOut.replaceChildren(wait(running ? 'Waiting…' : 'Nothing yet.'))
  askNote.replaceChildren()
  ;[askStage, retStage, augStage].forEach((s) => (s.meta.textContent = ''))
  if (!state.modelReady) genStage.meta.textContent = ''
  pipe.set(state.index ? 'query' : 'index', state.index ? ['index'] : [])
}

async function go(q, slug) {
  if (!q || state.busy) return
  if (!state.doc) return
  q = clampInput(q)
  const bad = promptBlocked(q)
  if (bad) { askNote.replaceChildren(bad); return }
  session.stop()
  const live = state.embedReady
  if (state.modelReady && !state.embedReady) {
    askNote.replaceChildren(notice('info', 'The chat model is ready. Download the search model above too, so the search can run live.'))
  }
  if (!live) {
    // No search model: show a recorded run of an example, if there is one.
    if (!slug) {
      askNote.replaceChildren(notice('info', `To search with your own question, download the search model above (about ${EMBEDDER.downloadMB} MB, no chat model needed). Or pick one of the example questions to see a recorded run.`))
      return
    }
    return playRecorded(slug, q)
  }
  if (!state.modelReady && slug && (await session.available(slug)).length) return playRecorded(slug, q)
  return runLive(q, slug)
}

async function playRecorded(slug, q) {
  state.busy = true
  ask.go.disabled = true
  reset(true)
  state.run = { q, mode: 'replay' }
  try {
    const meta = await session.play(slug)
    if (!meta) {
      reset(false)
      askNote.replaceChildren(replayMissing({ canGoLive: true }))
      if (state.embedReady) await runLive(q, slug)
    }
  } finally {
    state.busy = false
    ask.go.disabled = false
  }
}

async function runLive(q, slug) {
  state.busy = true
  ask.go.disabled = true
  reset(true)
  const { size, overlap, k } = clampSettings(state.st)
  const model = state.modelReady ? llm.current() : null
  state.run = { q, mode: 'live' }
  const emit = session.startLive({ example: slug || 'custom', model: model?.key || 'none', input: { question: q, k, size, overlap } })
  try {
    // 1. the index (the map's 2D points go into the recording; the full vectors stay on this device)
    const idx = await buildIndex(embed.embed, state.doc, size, overlap)
    state.liveIdx = idx
    if (!state.proj || state.index?.size !== size || state.index?.overlap !== overlap) state.proj = pca2(idx.vectors)
    emit('index', { size, overlap, dims: idx.vectors[0].length, ms: idx.ms, cached: idx.cached, pts: state.proj.pts.map((p) => round(p, 4)) })
    // 2. embed the question
    const t = performance.now()
    const [qvec] = await embed.embed([q], { query: true })
    emit('query', { embedded_text: EMBEDDER.queryPrefix + q, vector: round(qvec, 4), ms: Math.round(performance.now() - t), dims: qvec.length, qpt: round(state.proj.project(qvec), 4) })
    // 3. retrieve
    const t2 = performance.now()
    const ranked = retrieve(idx.chunks, idx.vectors, qvec, k)
    emit('retrieve', { ranked, k, ms: Math.round((performance.now() - t2) * 100) / 100 })
    // 4. augment (trimmed to fit the model's memory)
    const byId = Object.fromEntries(idx.chunks.map((c) => [c.id, c]))
    let picked = ranked.filter((r) => r.picked).map((r) => byId[r.id])
    const budget = ((model?.contextWindow || 4096) - MAX_TOKENS - 150) * 3.5
    let dropped = 0
    while (picked.length > 1 && augment(q, picked).reduce((s, m) => s + m.content.length, 0) > budget) { picked = picked.slice(0, -1); dropped++ }
    const msgs = augment(q, picked)
    emit('augment', { messages: msgs, chunk_ids: picked.map((c) => c.id), tokens: msgs.reduce((s, m) => s + estTokens(m.content), 0), dropped })
    // 5. generate
    if (!model) {
      emit('no_model', {})
      return
    }
    emit('generate_start', { model: model.label })
    const t0 = performance.now()
    let first = null
    // Output filter: once the text so far trips it, stop the model (render() hides the text too).
    const ctrl = new AbortController()
    let soFar = ''
    const r = await llm.chat(msgs, {
      max_tokens: MAX_TOKENS,
      temperature: 0.2,
      signal: ctrl.signal,
      onToken: (d) => {
        if (ctrl.signal.aborted) return
        if (first == null) first = performance.now()
        soFar += d
        if (!checkPartial(soFar).ok) ctrl.abort()
        emit('token', { text: d })
      },
    })
    emit('done', {
      answer: (r.answer || '').trim(), thinking: r.thinking || '', finish: r.finish_reason,
      prompt_tokens: r.usage?.prompt_tokens, completion_tokens: r.usage?.completion_tokens,
      ttft_s: first ? Math.round(first - t0) / 1000 : null, total_s: Math.round(performance.now() - t0) / 1000,
    })
  } catch (e) {
    emit('error', { error: e.message, kind: e.kind || '' })
    if (['oom', 'device-lost', 'crashed'].includes(e.kind)) { state.modelReady = false; badge.set('replay') }
  } finally {
    session.endLive()
    state.busy = false
    ask.go.disabled = false
  }
}

function augment(question, picked) {
  const ctx = picked.map((c, i) => `[${i + 1}] (Section: ${c.section})\n${c.text}`).join('\n\n')
  return [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: `Context:\n\n${ctx}\n\nQuestion: ${question}` }]
}

// ---------------------------------------------------------------- the renderer (live and replay)

function render(ev, { mode, meta }) {
  if (ev.type === 'index') {
    R = { q: state.run?.q || meta.input?.question || '', raw: '', size: ev.size, overlap: ev.overlap }
    if (mode === 'replay') {
      badge.set('replay', meta.modelLabel)
      if (meta.input?.question) ask.input.value = meta.input.question
      if (meta.input?.k) { kS.set(meta.input.k); state.st.k = meta.input.k }
      askNote.replaceChildren(h('div', { class: 'e-notice is-info', role: 'status' }, 'Recorded run: ', h('b', { text: String(meta.modelLabel || '') }), ` ${meta.device || ''}${meta.recordedAt ? `, ${String(meta.recordedAt).slice(0, 10)}` : ''}. It shows what that model really wrote. Load the models above to run it yourself.`))
    }
    const live = state.liveIdx && state.liveIdx.size === ev.size && state.liveIdx.overlap === ev.overlap
    setIndex({ size: ev.size, overlap: ev.overlap, vectors: live ? state.liveIdx.vectors : null, pts: ev.pts, dims: ev.dims, ms: ev.ms, cached: ev.cached })
  } else if (ev.type === 'query') {
    R.qpt = ev.qpt
    askStage.meta.textContent = `${ev.dims} numbers · ${ev.ms} ms`
    qOut.replaceChildren(
      h('p', { class: 'd-label', text: 'Exactly what the search model read' }), pre(ev.embedded_text),
      h('p', { class: 'd-label', text: 'What it returned' }), pre(firstNums(ev.vector, 10)), vectorStrip(ev.vector))
    pipe.set('retrieve', ['index', 'query'])
  } else if (ev.type === 'retrieve') {
    retStage.setIdle(false)
    R.picked = ev.ranked.filter((r) => r.picked).map((r) => r.id)
    retStage.meta.textContent = `${ev.ranked.length} chunks compared in ${ev.ms} ms · kept top ${ev.k}`
    const scores = ev.ranked.map((r) => r.score)
    const max = Math.max(...scores), min = Math.min(...scores)
    const pct = (sc) => 8 + 92 * ((sc - min) / (max - min || 1)) // spread bars between the lowest and highest score
    const list = h('div', { class: 'd-rank' })
    ev.ranked.forEach((r, i) => {
      if (i === ev.k) list.append(h('div', { class: 'd-cut' }, h('span', { text: `top-k cutoff (k = ${ev.k})` })))
      const fill = h('i')
      fill.style.width = `${pct(r.score).toFixed(1)}%`
      list.append(h('button', { type: 'button', class: `d-r${r.picked ? ' is-picked' : ''}`, onclick: () => showChunk(r.id) },
        h('span', { class: 'd-r-sc', text: `${r.rank}.` }), h('span', { text: `#${r.id}` }),
        h('span', {}, h('span', { class: 'd-r-sec', text: shortSection(r.section) }), h('span', { class: 'd-r-bar' }, fill)),
        h('span', { class: 'd-r-sc', text: r.score.toFixed(3) })))
    })
    rOut.replaceChildren(list)
    drawChunks(R.picked)
    drawMap(R.qpt, R.picked)
    pipe.set('augment', ['index', 'query', 'retrieve'])
  } else if (ev.type === 'augment') {
    augStage.setIdle(false)
    R.used = ev.chunk_ids
    augStage.meta.textContent = `${ev.messages.length} messages · ~${ev.tokens} tokens`
    const byId = Object.fromEntries(state.chunks.map((c) => [c.id, c]))
    const texts = ev.chunk_ids.map((id) => byId[id]?.text).filter(Boolean)
    aOut.replaceChildren(...ev.messages.flatMap((m) => [
      h('p', { class: 'd-label', text: m.role === 'system' ? 'system (fixed instructions)' : 'user (built by the template)' }),
      h('pre', { class: 'd-pre' }, highlight(m.content, texts))]),
    ev.dropped ? notice('warn', `${ev.dropped} of the top ${ev.chunk_ids.length + ev.dropped} chunks were left out so the prompt fits the model's memory (4,096 tokens, including the answer).`) : '')
    pipe.set('generate', ['index', 'query', 'retrieve', 'augment'])
  } else if (ev.type === 'no_model') {
    genStage.setIdle(false)
    gOut.replaceChildren(notice('info', 'That\'s the search done, live in your browser. To have a chat model write the answer from this prompt, load the model in the "Run it live" card at the top.'))
  } else if (ev.type === 'generate_start') {
    genStage.setIdle(false)
    genStage.meta.textContent = ev.model
    R.rawEl = pre('', 'is-caret')
    gOut.replaceChildren(h('p', { class: 'd-label', text: 'Answer text, as it streams' }), R.rawEl)
  } else if (ev.type === 'token') {
    R.raw += ev.text
    if (R.rawEl && !R.blocked && !modelText(R.rawEl, R.raw, { partial: true }).ok) R.blocked = true
  } else if (ev.type === 'done') {
    if (R.rawEl) {
      if (!R.blocked && !modelText(R.rawEl, R.raw || ev.answer).ok) R.blocked = true
      R.rawEl.classList.remove('is-caret')
    }
    if (ev.thinking && !R.blocked) { const t = pre(''); if (modelText(t, ev.thinking).ok) gOut.prepend(h('details', { class: 'e-details' }, h('summary', { text: "Model's thinking" }), t)) }
    genStage.meta.textContent += ` · ${ev.prompt_tokens ?? '?'} tokens in, ${ev.completion_tokens ?? '?'} out · first token ${ev.ttft_s ?? '?'} s · total ${ev.total_s} s`
    if (ev.finish === 'length') gOut.append(notice('warn', `The answer hit the ${MAX_TOKENS}-token limit and was cut off.`))
    showUser(R.q || ask.input.value, ev.answer, R.used || R.picked || [])
    pipe.set(null, ['index', 'query', 'retrieve', 'augment', 'generate', 'user'])
  } else if (ev.type === 'error') {
    const text = (ev.kind && llm.ERROR_TEXT[ev.kind]) ? `${ev.error} ${llm.ERROR_TEXT[ev.kind]}` : ev.error
    ;(R.rawEl ? gOut : qOut).append(notice('error', esc(text)))
  }
}

/** The prompt as nodes: chunk texts wrapped in <mark>, the question in <span class="d-q">. Text nodes only. */
function highlight(text, texts) {
  const marks = (str) => {
    let parts = [str]
    for (const t of texts.filter(Boolean)) {
      parts = parts.flatMap((p) => {
        if (typeof p !== 'string') return [p]
        const bits = p.split(t)
        return bits.flatMap((b, i) => (i ? [h('mark', { text: t }), b] : [b]))
      })
    }
    return parts.filter((p) => p !== '')
  }
  const m = text.match(/^([\s\S]*?Question: )([\s\S]*)$/)
  if (!m) return marks(text)
  return [...marks(m[1]), h('span', { class: 'd-q' }, marks(m[2]))]
}

function showChunk(id) {
  const el = document.getElementById(`rag-chunk-${id}`)
  if (!el) return
  el.classList.add('is-open')
  el.setAttribute('aria-expanded', 'true')
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function showUser(q, answer, used) {
  userStage.setIdle(false)
  const byId = Object.fromEntries(state.chunks.map((c) => [c.id, c]))
  const text = answer || '(no answer)'
  const body = citedText(text, /\[(\d+)\]/g, (n) => {
    const c = byId[used[+n - 1]]
    return c ? { title: `#${c.id} · ${c.section}\n\n${c.text}` } : null
  })
  const bubbleA = h('div', { class: 'e-bubble is-assistant' }, h('div', { class: 'e-bubble-head' }, h('b', { text: 'AI' })), body)
  const sources = h('div', { class: 'd-sources' }, ...used.map((id, i) => {
    const cited = new RegExp(`\\[${i + 1}\\]`).test(text)
    return h('span', { class: cited ? 'is-cited' : '', title: cited ? 'Cited in the answer' : 'Sent to the model, not cited', text: `[${i + 1}] ${shortSection(byId[id]?.section)}` })
  }))
  uOut.replaceChildren(h('div', { class: 'd-chat' },
    h('div', { class: 'e-bubble is-user' }, h('div', { class: 'e-bubble-head' }, h('b', { text: 'You' })), h('div', { class: 'e-bubble-text', text: q })),
    bubbleA, sources))
}
