/* Lesson: Agentic RAG. Ported from Abliterated/webui (education.py agentic_ask() and AGENT_SYS, and the
   Agentic RAG part of static/education.js). The model gets a search tool over the spec sheet: each turn it
   replies with one JSON decision ({thought, action: "search", query} or {thought, action: "answer", answer}),
   enforced with a JSON schema. Plain RAG's single search with the raw question is shown next to it. */

import { mountLesson } from '../shell.js'
import { h, esc, stage, notice, slider, remember, button, blockedNotice, promptBlocked } from '../ui.js'
import { checkText, clampInput } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import * as llm from '../ai/llm.js'
import * as embed from '../ai/embed.js'
import { createSession, replayMissing, RECORD_MODE } from '../ai/replay.js'
import { EMBEDDER } from '../ai/models.config.js'
import {
  loadDoc, preferLight, buildIndex, retrieve, DEFAULTS, AG_DEFAULTS, AG_LIMITS, AGENT_SYS, AGENT_SCHEMA,
  pipeline, chip, raw, secs, shortSection, citedText, exampleChips, askRow,
} from './shared-docs.js'

const EXAMPLES = [
  { slug: 'video-editor', q: 'I edit 4K video: which configuration should I get, and how long will its battery last?' },
  { slug: 'two-monitors', q: 'Can I run two 4K monitors and charge the laptop over one cable?' },
  { slug: 'coffee-spill', q: 'If I spill coffee on it next year, am I covered, and what would it cost?' },
  { slug: 'gaming', q: 'Is it good for gaming?' },
  { slug: 'price', q: 'How much does it cost?' },
]
const STEP_MAX_TOKENS = 400
const BUDGET_CHARS = (4096 - STEP_MAX_TOKENS - 200) * 3.5 // everything the agent has seen must fit the model's memory

const state = { doc: '', st: { ...AG_DEFAULTS }, embedReady: false, modelReady: false, busy: false, ctrl: null }

const { main, badge } = mountLesson({
  slug: 'agentic-rag',
  idea: 'Plain RAG searches <b>once</b>, with your question exactly as typed. In agentic RAG the model gets a <b>search tool</b> and runs the search itself: it <b>writes its own queries</b>, reads the results, and decides whether to search again (rephrased, or for another part of the question) before it answers. Same spec sheet, chunks and search model as the RAG lesson.',
})

await preferLight()

const pipe = pipeline([['q', 'Question'], ['think', 'Model thinks'], ['search', 'Writes a search'], ['read', 'Reads results'], ['answer', '…or answers', '↺']])

const modelCard = consentCard({
  kind: 'model',
  replay: true,
  title: 'Run it live in your browser',
  onReady: (info) => { state.modelReady = true; badge.set('live', info.label) },
  onReplay: () => { state.modelReady = false; badge.set('replay') },
  onError: () => { state.modelReady = false; badge.set('replay') },
  onDeleted: () => { state.modelReady = false; badge.set('idle') },
})
const embedCard = consentCard({
  kind: 'embedder',
  title: 'Download the search model',
  onReady: () => { state.embedReady = true },
  onDeleted: () => { state.embedReady = false },
})
const recordBar = RECORD_MODE ? h('div') : h('div', { hidden: true })

// 1 · Ask ----------------------------------------------------------------------
const askStage = stage({
  num: 1,
  title: 'Ask a question',
  explain: 'Agentic RAG shines on questions with several parts, vague wording, or wording far from the document\'s. Compare its searches with plain RAG\'s single search below. The models here are small, so expect clumsier searches than a big model would write. That\'s part of the lesson.',
})
const kS = slider({ label: 'Results per search', min: AG_LIMITS.k[0], max: AG_LIMITS.k[1], value: state.st.k, onInput: (v) => (state.st.k = v) })
const maxS = slider({ label: 'Max searches', min: AG_LIMITS.max_searches[0], max: AG_LIMITS.max_searches[1], value: state.st.max_searches, onInput: (v) => (state.st.max_searches = v) })
const stopBtn = button('Stop', { variant: 'ghost', onClick: () => state.ctrl?.abort() })
stopBtn.hidden = true
const ask = askRow({ placeholder: 'Ask something about the Atlas 14 Pro laptop…', onAsk: (q) => go(q, null), extra: [stopBtn] })
const askNote = h('div')
askStage.body.append(h('div', { class: 'd-controls' }, kS.el, maxS.el), ask.el,
  exampleChips(EXAMPLES, (ex) => { ask.input.value = ex.q; go(ex.q, ex.slug) }),
  askNote, raw("The agent's instructions (system prompt)", AGENT_SYS))

// 2 · Plain RAG ----------------------------------------------------------------
const baseStage = stage({ num: 2, title: 'Plain RAG, for comparison', explain: 'One search with your question exactly as typed. Whatever this finds is all a plain RAG model would get.' })
const baseOut = h('div')
baseStage.body.append(baseOut)

// 3 · The agent ----------------------------------------------------------------
const loopStage = stage({
  num: 3,
  title: 'The agent at work',
  explain: 'Each step, the model replies with a small JSON decision: a <b>thought</b>, then either a <b>search</b> (with the query it wrote) or an <b>answer</b>. The search results go back to it, and it decides again.',
})
const agLog = h('div')
loopStage.body.append(agLog)

// 4 · What the user sees ------------------------------------------------------
const userStage = stage({ num: 4, title: 'What the user sees', explain: 'The final answer. Hover or tap a citation to see the chunk it came from.' })
const uOut = h('div')
userStage.body.append(uOut)

main.append(
  pipe.el, modelCard.el, embedCard.el, recordBar, askStage.el, baseStage.el, loopStage.el, userStage.el,
  remember([
    'Agentic RAG = the model writes its own searches and decides when it knows enough.',
    'It can split a question into parts and rephrase a search that found nothing useful.',
    'The price: several model calls instead of one, and it is only as good as the searches it writes.',
    'Small models write weaker searches and may stop too early. Bigger models are much better at this.',
  ]),
)

const session = createSession({ slug: 'agentic-rag', render, recordBar })
resetRun(false)
loadDoc().then((d) => (state.doc = d)).catch((e) => askNote.replaceChildren(notice('error', esc(e.message))))

// ---------------------------------------------------------------- running a question

function resetRun(running = true) {
  baseStage.setIdle(!running)
  loopStage.setIdle(!running)
  userStage.setIdle(true)
  baseStage.meta.textContent = loopStage.meta.textContent = ''
  baseOut.replaceChildren(h('p', { class: 'e-empty', text: running ? 'Searching…' : 'Nothing yet.' }))
  agLog.replaceChildren(running ? '' : h('p', { class: 'e-empty', text: 'Ask a question to start.' }))
  uOut.replaceChildren(h('p', { class: 'e-empty', text: running ? 'Waiting…' : 'Nothing yet.' }))
  askNote.replaceChildren()
  pipe.set(null)
}

function setBusy(on) {
  state.busy = on
  ask.go.disabled = on
  stopBtn.hidden = !on || !state.ctrl
}

async function go(q, slug) {
  if (!q || state.busy) return
  q = clampInput(q)
  const bad = promptBlocked(q)
  if (bad) { askNote.replaceChildren(bad); return }
  session.stop()
  if (state.modelReady && state.embedReady && state.doc) return runLive(q, slug)
  if (!slug) {
    const need = [!state.modelReady && 'the chat model', !state.embedReady && `the search model (about ${EMBEDDER.downloadMB} MB)`].filter(Boolean).join(' and ')
    askNote.replaceChildren(notice('info', `To ask your own question, load ${need} above. Or pick an example question to see a recorded run.`))
    return
  }
  setBusy(true)
  resetRun(true)
  try {
    const meta = await session.play(slug)
    if (!meta) {
      resetRun(false)
      askNote.replaceChildren(replayMissing({ canGoLive: true }))
      if (state.modelReady && !state.embedReady) askNote.append(notice('info', 'The chat model is ready. Download the search model above too, and the agent can run live.'))
    }
  } finally {
    setBusy(false)
  }
}

async function search(idx, query, k) {
  const t = performance.now()
  const [qvec] = await embed.embed([query], { query: true })
  const ranked = retrieve(idx.chunks, idx.vectors, qvec, k)
  const byId = Object.fromEntries(idx.chunks.map((c) => [c.id, c]))
  const top = ranked.filter((r) => r.picked).map((r) => ({ ...r, text: byId[r.id].text }))
  return { embedded_text: EMBEDDER.queryPrefix + query, results: top, ms: Math.round(performance.now() - t) }
}

async function runLive(question, slug) {
  const q = question.split(/\s+/).filter(Boolean).join(' ').slice(0, 500)
  const k = state.st.k
  const maxSearches = state.st.max_searches
  state.ctrl = new AbortController()
  const signal = state.ctrl.signal
  setBusy(true)
  resetRun(true)
  const model = llm.current()
  const emit = session.startLive({ example: slug || 'custom', model: model.key, input: { question: q, k, max_searches: maxSearches } })
  const t0 = performance.now()
  try {
    const idx = await buildIndex(embed.embed, state.doc, DEFAULTS.size, DEFAULTS.overlap)
    // What plain RAG would do: one search with the question exactly as typed.
    const base = await search(idx, q, k)
    emit('baseline', { ...base, k, question: q })
    const msgs = [{ role: 'system', content: AGENT_SYS }, { role: 'user', content: `Question: ${q}` }]
    let searches = 0
    const seen = new Set()
    for (let step = 1; step <= maxSearches + 1; step++) {
      if (signal.aborted) throw stopped()
      const full = msgs.reduce((s, m) => s + m.content.length, 0) > BUDGET_CHARS
      const force = searches >= maxSearches || full
      if (force) msgs.push({ role: 'user', content: full ? "There's no room for more search results. Answer now from what you found." : "You've used all your searches. Answer now from what you found." })
      emit('think', { step })
      const r = await llm.json(msgs, AGENT_SCHEMA, { max_tokens: STEP_MAX_TOKENS, temperature: 0.2, signal })
      if (r.aborted) throw stopped()
      // Output filter: a step that trips it is hidden (in render) and ends the run.
      const bad = checkText(r.content)
      if (!bad.ok) {
        emit('blocked', { step, category: bad.category })
        break
      }
      let d = r.data && typeof r.data === 'object' ? { ...r.data } : { thought: "(reply wasn't valid JSON, so it's treated as the answer)", action: 'answer', answer: r.content }
      if (force || !['search', 'answer'].includes(d.action) || (d.action === 'search' && !String(d.query || '').trim())) {
        if (d.action !== 'answer') d = { ...d, action: 'answer', answer: d.answer || d.thought || '' }
      }
      emit('step', { step, raw: r.content, decision: d, seconds: r.ms / 1000, prompt_tokens: r.usage?.prompt_tokens, forced: force })
      msgs.push({ role: 'assistant', content: r.content })
      if (d.action === 'answer') {
        emit('done', { answer: String(d.answer || d.thought || '').trim(), searches, steps: step, found: [...seen].sort((a, b) => a - b), seconds: Math.round((performance.now() - t0) / 100) / 10 })
        break
      }
      searches++
      const query = String(d.query).slice(0, 300)
      const res = await search(idx, query, k)
      res.results.forEach((x) => seen.add(x.id))
      emit('search', { step, n: searches, query, ...res })
      const text = res.results.map((x) => `[#${x.id}] (similarity ${x.score.toFixed(3)}, section: ${x.section})\n${x.text}`).join('\n\n')
      msgs.push({ role: 'user', content: `SEARCH RESULTS for "${query}" (search ${searches} of ${maxSearches}):\n\n${text}` })
    }
  } catch (e) {
    emit('error', { error: e.kind === 'aborted' ? 'Stopped.' : e.message, kind: e.kind || '' })
    if (['oom', 'device-lost', 'crashed'].includes(e.kind)) { state.modelReady = false; badge.set('replay') }
  } finally {
    session.endLive()
    state.ctrl = null
    setBusy(false)
  }
}

const stopped = () => Object.assign(new Error('Stopped.'), { kind: 'aborted' })

// ---------------------------------------------------------------- the renderer (live and replay)

function hits(list) {
  return h('div', { class: 'd-hits' }, ...list.map((r) => h('details', { class: 'd-hit' },
    h('summary', {}, h('span', { class: 'd-sc', text: r.score.toFixed(3) }), ' ', h('b', { text: `#${r.id}` }), ' ', h('span', { class: 'd-muted', text: shortSection(r.section) })),
    h('p', { text: r.text }))))
}

let R = {}
function render(ev, { mode, meta }) {
  if (ev.type === 'baseline') {
    R = { question: ev.question || meta.input?.question || ask.input.value, seen: {}, base: ev.results.map((r) => r.id), found: [], steps: {} }
    ev.results.forEach((r) => (R.seen[r.id] = r))
    if (mode === 'replay') {
      badge.set('replay', meta.modelLabel)
      if (R.question) ask.input.value = R.question
      if (meta.input?.k) { kS.set(meta.input.k); state.st.k = meta.input.k }
      if (meta.input?.max_searches) { maxS.set(meta.input.max_searches); state.st.max_searches = meta.input.max_searches }
      askNote.replaceChildren(h('div', { class: 'e-notice is-info', role: 'status' }, 'Recorded run: ', h('b', { text: String(meta.modelLabel || '') }), ` ${meta.device || ''}${meta.recordedAt ? `, ${String(meta.recordedAt).slice(0, 10)}` : ''}. It shows what that model really wrote. Load the models above to ask your own question.`))
    }
    baseStage.setIdle(false)
    loopStage.setIdle(false)
    baseStage.meta.textContent = `1 search · top ${ev.k}`
    baseOut.replaceChildren(h('p', { class: 'd-label', text: 'What the search model read' }), pre(ev.embedded_text), hits(ev.results))
    pipe.set('think', ['q'])
  } else if (ev.type === 'think') {
    const st = h('span', {}, chip('now', 'thinking…'))
    const body = h('div', { class: 'd-pc-b' })
    R.steps[ev.step] = { st, body }
    agLog.append(h('div', { class: 'd-pc' }, h('div', { class: 'd-pc-h' }, h('b', { text: `Step ${ev.step}` }), st), body))
    pipe.set('think', ['q'])
  } else if (ev.type === 'step') {
    const d = ev.decision
    const srch = d.action === 'search'
    const s = R.steps[ev.step]
    if (!s) return
    const check = checkText([d.thought, d.query, d.answer, ev.raw].filter(Boolean).join('\n'))
    if (!check.ok) {
      s.st.replaceChildren(chip('bad', 'HIDDEN'))
      s.body.replaceChildren(blockedNotice(check.category))
      return
    }
    s.st.replaceChildren(chip(srch ? 'now' : 'ok', srch ? 'SEARCH' : 'ANSWER'))
    s.body.replaceChildren(
      h('div', { class: 'd-who' }, 'Thought ', h('span', { text: `· ${secs(ev.seconds)} · ${ev.prompt_tokens ?? '?'} tokens in` })),
      h('p', { text: String(d.thought || '') }),
      srch ? h('div', { class: 'd-who', text: 'Search it wrote' }) : '',
      srch ? h('p', { class: 'd-query', text: `"${d.query}"` }) : '',
      ev.forced && !srch ? h('p', { class: 'd-muted', text: 'Out of searches (or room), so it was told to answer now.' }) : '',
      raw('Raw reply (JSON)', ev.raw))
    pipe.set(srch ? 'search' : 'answer', ['q', 'think'])
  } else if (ev.type === 'blocked') {
    const s = R.steps[ev.step]
    if (s) { s.st.replaceChildren(chip('bad', 'HIDDEN')); s.body.replaceChildren(blockedNotice(ev.category)) }
    loopStage.meta.textContent = 'Stopped: the reply was hidden by the output filter.'
  } else if (ev.type === 'search') {
    ev.results.forEach((r) => (R.seen[r.id] = r))
    R.found = [...new Set([...R.found, ...ev.results.map((r) => r.id)])]
    R.steps[ev.step]?.body.append(h('div', { class: 'd-who' }, 'Results ', h('span', { text: `· search ${ev.n} · ${ev.ms} ms` })), hits(ev.results))
    pipe.set('read', ['q', 'think', 'search'])
  } else if (ev.type === 'done') {
    loopStage.meta.textContent = `${ev.searches} search${ev.searches === 1 ? '' : 'es'} · ${ev.steps} model call${ev.steps === 1 ? '' : 's'} · ${secs(ev.seconds)}`
    userStage.setIdle(false)
    const answer = ev.answer || '(no answer)'
    const body = citedText(answer, /\[#(\d+)\]/g, (n) => {
      const c = R.seen[+n]
      return c ? { title: `#${c.id} · ${c.section}\n\n${c.text}` } : null
    }, (n) => `#${n}`)
    const found = R.found
    const base = R.base
    const extra = found.filter((id) => !base.includes(id))
    const missed = base.filter((id) => !found.includes(id))
    const tag = (id, cls = '') => h('span', { class: cls, text: `#${id} ${shortSection(R.seen[id]?.section)}` })
    uOut.replaceChildren(
      h('div', { class: 'd-chat' },
        h('div', { class: 'e-bubble is-user' }, h('div', { class: 'e-bubble-head' }, h('b', { text: 'You' })), h('div', { class: 'e-bubble-text', text: R.question })),
        h('div', { class: 'e-bubble is-assistant' }, h('div', { class: 'e-bubble-head' }, h('b', { text: 'AI' })), body)),
      h('div', { class: 'd-cmp' },
        h('div', {}, h('p', { class: 'd-label', text: 'Plain RAG found' }), h('div', { class: 'd-sources' }, ...(base.length ? base.map((id) => tag(id)) : ['—']))),
        h('div', {}, h('p', { class: 'd-label', text: 'The agent found' }), h('div', { class: 'd-sources' }, ...(found.length ? found.map((id) => tag(id, extra.includes(id) ? 'is-cited' : '')) : ['— (answered without searching)'])))),
      h('p', { class: 'd-muted', text: `${extra.length ? `The agent found ${extra.length} chunk${extra.length === 1 ? '' : 's'} plain RAG missed (outlined). ` : 'The agent found nothing plain RAG missed this time. '}${missed.length ? `It skipped ${missed.length} that plain RAG picked. ` : ''}The cost: ${ev.steps} model call${ev.steps === 1 ? '' : 's'} instead of 1.` }))
    pipe.set(null, ['q', 'think', 'search', 'read', 'answer'])
  } else if (ev.type === 'error') {
    const text = ev.kind && ev.kind !== 'aborted' && llm.ERROR_TEXT[ev.kind] ? `${ev.error} ${llm.ERROR_TEXT[ev.kind]}` : ev.error
    agLog.append(notice(ev.kind === 'aborted' ? 'info' : 'error', esc(text)))
  }
}

function pre(text) {
  const p = h('pre', { class: 'd-pre' })
  p.textContent = text
  return p
}
