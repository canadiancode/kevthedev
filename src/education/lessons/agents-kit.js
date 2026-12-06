/* Small helpers shared by the four Agents lessons (agent-loop, team-of-agents, memory, skills).
   Live runs, recorded runs and the "run your own text" rules work the same way in all four. */

import { h, notice, esc } from '../ui.js'
import { checkPartial } from '../ai/output-filter.js'
import { consentCard } from '../ai/consent.js'
import { detect } from '../ai/capabilities.js'
import { replayMissing } from '../ai/replay.js'
import * as llm from '../ai/llm.js'
import './agents.css'

/** Rough token count (English is about 4 characters a token). Shown with "about". */
export const estTokens = (s) => Math.max(1, Math.round(String(s || '').length / 4))

/** 1234 -> "1.2 s" */
export const secs = (ms) => (ms == null ? '' : `${(ms / 1000).toFixed(1)} s`)

/** Errors after which the model is gone and only recorded runs are left. */
const FATAL = ['oom', 'device-lost', 'crashed']

/**
 * The consent card plus the lesson's live/replay state.
 * @returns {{el:HTMLElement, live:boolean, info:object|null, fail(err:Error):void, note(node:Node|null):void, canGoLive():Promise<boolean>}}
 */
export function modelControl({ badge, onChange } = {}) {
  const msg = h('div', { class: 'ag-note' })
  const st = {
    live: false,
    info: null,
    el: null,
    note(node) { msg.replaceChildren(...(node ? [node] : [])) },
    fail(err) {
      if (err?.kind === 'aborted') return
      if (FATAL.includes(err?.kind)) {
        st.live = false
        badge.set('idle')
        onChange?.()
      }
      const text = llm.ERROR_TEXT[err?.kind] || `Something went wrong: ${err?.message || err}`
      st.note(notice('error', esc(FATAL.includes(err?.kind) ? text.replace(/,? so here is a recorded run instead\.?/, '. Pick an example to watch its recorded run.') : text)))
    },
    async canGoLive() {
      return (await detect()).webgpu
    },
  }
  const card = consentCard({
    kind: 'model',
    replay: true,
    onReady: (info) => {
      st.live = true
      st.info = info
      badge.set('live', info.name)
      st.note(null)
      onChange?.()
    },
    onReplay: () => {
      st.live = false
      badge.set('replay')
      onChange?.()
    },
    onError: () => {
      st.live = false
      onChange?.()
    },
    onDeleted: () => {
      st.live = false
      st.info = null
      badge.set('idle')
      onChange?.()
    },
  })
  st.el = h('div', { class: 'ag-model' }, card.el, msg)
  return st
}

/**
 * Run the lesson: live if the model is loaded, otherwise the example's recorded run.
 * Returns 'live' | 'replay' | null (nothing ran).
 */
export async function runOrReplay({ ctl, session, badge, example, runLive, replayLine }) {
  ctl.note(null)
  if (ctl.live) {
    try {
      await runLive()
    } catch (err) {
      ctl.fail(err)
    } finally {
      session.endLive()
    }
    return 'live'
  }
  if (!example) {
    ctl.note(notice('info', 'Load the model above to run your own text. Recorded runs only exist for the example buttons.'))
    return null
  }
  const meta = await session.play(example)
  if (!meta) {
    ctl.note(replayMissing({ canGoLive: await ctl.canGoLive() }))
    return null
  }
  if (meta.aborted) return 'replay'
  badge.set('replay', meta.modelLabel)
  replayLine?.(meta)
  return 'replay'
}

/**
 * Streamed text, sent on as one event every ~150 ms instead of one per token (smaller recordings, same text).
 * The text so far runs through the output filter: once it trips, nothing more is emitted and
 * `controller` (whose signal went to llm.chat) is aborted so the model stops writing.
 * @returns {{onToken:(delta:string)=>void, flush:()=>void, blocked:string|null}}
 */
export function tokenBatcher(emit, type, ms = 150, { controller = null } = {}) {
  let buf = ''
  let last = 0
  let soFar = ''
  const b = {
    blocked: null,
    onToken(d) {
      if (b.blocked) return
      soFar += d
      const r = checkPartial(soFar)
      if (!r.ok) {
        b.blocked = r.category
        buf = ''
        try { controller?.abort() } catch { /* already stopped */ }
        return
      }
      buf += d
      if (performance.now() - last >= ms) b.flush()
    },
    flush() {
      if (buf && !b.blocked) emit(type, { text: buf })
      buf = ''
      last = performance.now()
    },
  }
  return b
}

/** "Recorded run · Qwen2.5 0.5B · in the browser · 5 Dec 2026" */
export function replayText(meta) {
  const when = meta.recordedAt ? new Date(meta.recordedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  return ['Recorded run', meta.modelLabel, meta.device, when].filter(Boolean).join(' · ')
}

/** Status line shown above a run: who is running it. */
export function runLine(badge) {
  const el = h('p', { class: 'ag-runline' })
  return {
    el,
    live(info) { el.textContent = `Running live on your device · ${info?.name || info?.label || ''}`; el.className = 'ag-runline is-live' },
    replay(meta) {
      el.textContent = replayText(meta)
      el.className = 'ag-runline is-replay'
      badge?.set('replay', meta.modelLabel)
    },
    clear() { el.textContent = ''; el.className = 'ag-runline' },
  }
}

/** A text input plus its examples: remembers which example (if any) is in the box. */
export function exampleState(input) {
  const st = { id: null, text: '' }
  input.addEventListener('input', () => {
    if (input.value !== st.text) st.id = null
  })
  return {
    pick(ex) {
      input.value = st.text = ex.value
      st.id = ex.id
    },
    get id() { return input.value === st.text ? st.id : null },
  }
}
