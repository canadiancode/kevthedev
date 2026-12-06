/* Live runs and recorded runs go through the same renderer.

   A lesson describes what happens as a stream of events ({ type, ...data }) and draws them in one
   render(ev) function. Live: the lesson calls emit() while the model works. Replay: a recorded file's
   events are fed to the same render() with their original timing.

   Recording: open any lesson with ?record, run an example live, then "Save recording" downloads
   <example>.<model>.json. Put it in public/edu/replays/<lesson>/ and it shows up as a recorded run.

   File format (version 1):
   { "version": 1, "lesson": "tokens", "example": "strawberry", "model": "qwen2.5-0.5b",
     "modelLabel": "Qwen2.5 0.5B", "device": "in the browser" | "on a desktop (LM Studio)",
     "recordedAt": "2026-12-05T18:00:00Z", "input": { ... }, "events": [ { "t": 0, "type": "...", ... } ] }
   t = milliseconds since the run started.

   NEVER write or edit recordings by hand. A replay must be a real model's real output. */

import { h, button, notice } from '../ui.js'
import { CHAT_MODELS } from './models.config.js'

export const RECORD_MODE = new URLSearchParams(location.search).has('record')

/** Model slugs a recording file name can use. 'local' = Kevin's big local model (label comes from the file). */
export const REPLAY_MODELS = ['local', ...Object.keys(CHAT_MODELS)]

const MAX_GAP_MS = 1500 // long waits (model loading, slow devices) are shortened in replays

/**
 * @param {object} o
 * @param {string} o.slug lesson slug (folder under public/edu/replays/)
 * @param {(ev:object, ctx:{mode:'live'|'replay', meta:object})=>void} o.render draws one event
 * @param {HTMLElement} [o.recordBar] where to put the "Save recording" button in ?record mode
 */
export function createSession({ slug, render, recordBar = null }) {
  let rec = null // the live run being recorded
  let playing = null // AbortController of the replay in progress
  const base = `/edu/replays/${slug}/`

  const bar = recordBar || h('div')
  if (RECORD_MODE) bar.classList.add('e-recordbar')

  /**
   * Start a live run. Returns emit(type, data) which renders the event right away (and records it).
   * @param {{example:string, model:string, modelLabel?:string, input?:object}} meta
   */
  function startLive(meta) {
    stop()
    const t0 = performance.now()
    rec = {
      version: 1,
      lesson: slug,
      example: meta.example || 'custom',
      model: meta.model,
      modelLabel: meta.modelLabel || CHAT_MODELS[meta.model]?.label || meta.model,
      device: meta.device || 'in the browser',
      recordedAt: new Date().toISOString(),
      input: meta.input || {},
      events: [],
    }
    const run = rec
    return function emit(type, data = {}) {
      const ev = { t: Math.round(performance.now() - t0), type, ...data }
      run.events.push(ev)
      render(ev, { mode: 'live', meta: run })
      return ev
    }
  }

  /** Finish the live run. In ?record mode, offers the JSON for download. Returns the recording. */
  function endLive() {
    const run = rec
    rec = null
    if (run && RECORD_MODE) offerDownload(run)
    return run
  }

  function offerDownload(run) {
    const name = `${run.example}.${run.model}.json`
    const save = button(`Save recording: ${name}`, {
      small: true,
      onClick: () => {
        const blob = new Blob([JSON.stringify(run, null, 1)], { type: 'application/json' })
        const a = h('a', { href: URL.createObjectURL(blob), download: name })
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      },
    })
    bar.replaceChildren(h('span', { text: `Record mode · ${run.events.length} events · save to public/edu/replays/${run.lesson}/` }), save)
  }

  /** Fetch one recording, or null if it doesn't exist. */
  async function fetchRecording(example, model) {
    try {
      const r = await fetch(`${base}${encodeURIComponent(example)}.${encodeURIComponent(model)}.json`, { cache: 'no-cache' })
      // Missing files can come back as the HTML app shell with status 200, so check the type.
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return null
      const data = await r.json()
      return Array.isArray(data.events) ? data : null
    } catch {
      return null
    }
  }

  /** Which models have a recording for this example? -> [{ model, modelLabel, device }] */
  async function available(example) {
    const found = await Promise.all(REPLAY_MODELS.map((m) => fetchRecording(example, m)))
    return found.filter(Boolean).map((d) => ({ model: d.model, modelLabel: d.modelLabel, device: d.device, recordedAt: d.recordedAt }))
  }

  /**
   * Play a recording through render(). Resolves with the recording's meta, or null if there is none
   * (then show replayMissing() and offer live mode; never make output up). If stop() (or a newer
   * play()) cut it short, resolves with { aborted: true, ... } so callers don't claim it's missing.
   * @param {string} example
   * @param {{model?:string, speed?:number, instant?:boolean}} opts model: which recording (default: first found, browser models before 'local')
   */
  async function play(example, { model, speed = 1, instant = false } = {}) {
    stop()
    const ctrl = (playing = new AbortController())
    let data = null
    if (model) data = await fetchRecording(example, model)
    else for (const m of [...REPLAY_MODELS.slice(1), 'local']) if ((data = await fetchRecording(example, m))) break
    if (ctrl.signal.aborted) return { ...data, events: undefined, aborted: true }
    if (!data) return null
    const meta = { ...data, events: undefined }
    let last = 0
    for (const ev of data.events) {
      if (ctrl.signal.aborted) return { ...meta, aborted: true }
      const gap = Math.min(MAX_GAP_MS, Math.max(0, ev.t - last)) / speed
      last = ev.t
      if (!instant && gap > 4) await new Promise((r) => setTimeout(r, gap))
      if (ctrl.signal.aborted) return { ...meta, aborted: true }
      render(ev, { mode: 'replay', meta })
    }
    if (playing === ctrl) playing = null
    return meta
  }

  /** Stop a replay that's playing. */
  function stop() {
    playing?.abort()
    playing = null
  }

  return { startLive, endLive, play, stop, available, fetchRecording, recordBar: bar, isRecording: RECORD_MODE }
}

/** Standard message when an example has no recording. */
export function replayMissing({ canGoLive = true } = {}) {
  return notice('info', canGoLive
    ? "A recorded run of this example isn't available yet. Run it live in your browser to see what the model does."
    : "A recorded run of this example isn't available yet, and this browser can't run the model live.")
}
