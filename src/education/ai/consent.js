/* The ask-before-download card. Nothing downloads until the visitor clicks.
   One card handles the chat model, the search model and tokenizers, so every lesson asks the same way.

   const card = consentCard({ kind: 'model', replay: true, onReady: (info) => ..., onReplay: () => ... })
   main.append(card.el)

   States: ask -> downloading (progress + cancel) -> ready (status line + delete button)
           ask -> replay (visitor chose the recorded run)       error -> message + retry / replay */

import { h, button, progressBar, spinner } from '../ui.js'
import { detect, setTierOverride } from './capabilities.js'
import { TIERS, TIER_ORDER, EMBEDDER, TOKENIZERS, DEFAULT_TOKENIZER, resolveChatModel, formatMB, sourceInfo } from './models.config.js'
import * as llm from './llm.js'
import * as embed from './embed.js'
import * as tok from './tokenizer.js'
import './downloads.css'

export const PRIVACY_LINE =
  'Your text stays on your device. The model files come from Hugging Face, so they see that you downloaded them.'

/**
 * @param {object} o
 * @param {'model'|'embedder'|'tokenizer'} o.kind what to load
 * @param {string} [o.target='auto'] model only: 'auto' (device tier) or a model key like 'qwen3-0.6b'
 * @param {string} [o.lightModel] model only, with target 'auto': model key to use instead of the Light tier's model
 *   (for a lesson the Light model can't do, e.g. tool calling in Qwen's format)
 * @param {string} [o.tokenizer] tokenizer only: key of TOKENIZERS
 * @param {number} [o.contextWindow] model only
 * @param {boolean} [o.replay=false] does this lesson have recorded runs? Shows "Use recorded run instead".
 * @param {boolean} [o.autoLoadCached] load straight away if already downloaded (default: true, except chat models)
 * @param {string} [o.title] heading on the card
 * @param {(info:object)=>void} [o.onReady] loaded and ready to use
 * @param {()=>void} [o.onReplay] visitor chose the recorded run (or live isn't possible)
 * @param {(err:Error)=>void} [o.onError] load failed (err.kind: 'oom' | 'device-lost' | 'no-webgpu' | ...)
 * @param {()=>void} [o.onDeleted] downloaded files were deleted
 * @returns {{el:HTMLElement, start:()=>Promise<void>, info:()=>object|null}}
 */
export function consentCard(o) {
  const opts = { target: 'auto', replay: false, autoLoadCached: o.kind !== 'model', ...o }
  const el = h('section', { class: 'e-consent', 'aria-live': 'polite' })
  const set = (...kids) => el.replaceChildren(...kids.filter(Boolean)) // skip optional (null) parts
  let info = null
  let ctrl = null
  let caps = null
  let target = opts.target
  // What actually loads: the tier, or the lesson's own pick for the Light tier.
  const eff = () => (target === 'auto' && opts.lightModel && caps?.tier === 'light' ? opts.lightModel : target)
  const tierModel = (t) => (t === 'light' && opts.lightModel ? opts.lightModel : t)

  const what = () => {
    if (opts.kind === 'embedder') return { name: EMBEDDER.label, mb: EMBEDDER.downloadMB, kindText: 'search model' }
    if (opts.kind === 'tokenizer') {
      const t = TOKENIZERS[opts.tokenizer || DEFAULT_TOKENIZER]
      return { name: t.label, mb: t.downloadMB, kindText: 'tokenizer' }
    }
    const m = resolveChatModel(eff() === 'auto' ? caps.tier : eff(), { f16: caps.f16 })
    return { name: m.label, mb: m.downloadMB, kindText: 'AI model', model: m }
  }
  const src = () => (opts.kind === 'model' ? sourceInfo('model', what().model) : sourceInfo(opts.kind, opts.tokenizer))
  // 'checked' (downloaded and its fingerprint matched), 'unchecked' (a chat model that's downloaded but
  // whose fingerprint gets checked on first load, no new download) or false (not downloaded).
  const isCached = async () =>
    opts.kind === 'embedder' ? (await embed.isCached()) && 'checked'
      : opts.kind === 'tokenizer' ? (await tok.isCached(opts.tokenizer)) && 'checked'
        : ((s) => (s === 'none' ? false : s))(await llm.downloadState(eff()))

  async function init() {
    showChecking()
    caps = await detect()
    if (opts.kind === 'model' && !caps.webgpu) return showNoGpu()
    const cached = await isCached()
    if (cached === 'checked' && opts.autoLoadCached) return start()
    showAsk(cached)
  }

  // Shown at once, so the card never sits empty while the device and the browser storage are checked.
  function showChecking() {
    el.className = 'e-consent is-checking'
    set(h('p', { class: 'e-consent-line' }, spinner(), opts.kind === 'model' ? 'Checking what this device can run…' : 'Checking this browser…'))
  }

  function replayBtn(label = 'Use the recorded run instead') {
    return opts.replay && opts.onReplay ? button(label, { variant: 'ghost', onClick: () => { showReplay(); opts.onReplay() } }) : null
  }

  function showNoGpu() {
    el.className = 'e-consent is-muted'
    set(
      h('h3', { text: "Live mode isn't available here" }),
      h('p', { text: `${caps.reason} Recent Chrome, Edge, Safari or Firefox on a laptop or desktop can usually run it.` }),
      opts.replay ? null : h('p', { class: 'e-consent-small', text: "A recorded run isn't available for this lesson yet." }),
      h('div', { class: 'e-consent-actions' }, replayBtn('Watch the recorded run')),
    )
    if (opts.replay) opts.onReplay?.()
  }

  function showAsk(cached) {
    const w = what()
    el.className = 'e-consent'
    const tierSelect = opts.kind === 'model' && target === 'auto' ? tierPicker() : null
    set(
      h('h3', { text: opts.title || (opts.kind === 'model' ? 'Run it live in your browser' : `Download the ${w.kindText}`) }),
      h('p', { class: 'e-consent-what' },
        h('b', { text: w.name }),
        cached === 'unchecked'
          ? ' is already downloaded. Before its first load, the file is checked against its published fingerprint, which takes a little longer. Nothing is downloaded again.'
          : cached ? ' is already downloaded. It loads from your browser in a few seconds.' : ` · about ${formatMB(w.mb)}, downloaded once. It stays in your browser and works offline afterwards.`),
      tierSelect,
      sourceBlock(src()),
      h('p', { class: 'e-consent-small', text: PRIVACY_LINE }),
      h('div', { class: 'e-consent-actions' },
        button(cached ? 'Load it' : `Download ${formatMB(w.mb)}`, { onClick: start }),
        replayBtn(),
        cached ? deleteBtn() : null),
    )
  }

  function tierPicker() {
    const sel = h('select', { class: 'e-select', 'aria-label': 'Model size' })
    for (const t of TIER_ORDER) {
      const m = resolveChatModel(tierModel(t), { f16: caps.f16 })
      const o = h('option', { value: t, text: `${TIERS[t].label}: ${m.label}, ${formatMB(m.downloadMB)}${t === 'light' ? ' (default)' : t === caps.autoTier ? ' (this device can handle it)' : ''}` })
      if (t === caps.tier) o.selected = true
      sel.append(o)
    }
    sel.addEventListener('change', async () => {
      setTierOverride(sel.value === 'light' ? null : sel.value)
      showAsk(await isCached())
    })
    return h('label', { class: 'e-consent-tier' }, h('span', { text: 'Model size' }), sel)
  }

  async function start() {
    const w = what()
    ctrl = new AbortController()
    const bar = progressBar()
    bar.busy(true) // until the first real number arrives
    const status = h('span', { text: opts.kind === 'model' ? 'Starting the AI engine…' : 'Starting…' })
    const clock = h('span', { class: 'e-consent-clock' })
    const hint = h('p', { class: 'e-consent-small e-consent-hint', hidden: true,
      text: opts.kind === 'model'
        ? "Still working, nothing is stuck. The first load can take a minute while your graphics chip gets the model ready."
        : 'Still working, nothing is stuck.' })
    el.className = 'e-consent is-busy'
    set(
      h('h3', { class: 'e-consent-loading' }, spinner(), `Loading ${w.name}`),
      bar.el,
      h('p', { class: 'e-consent-small e-consent-status' }, status, clock),
      hint,
      h('div', { class: 'e-consent-actions' }, button('Cancel', { variant: 'ghost', onClick: () => ctrl.abort() })),
    )
    // A ticking clock and, after a while, a reassuring line: the page is visibly alive even when the
    // download hasn't reported anything yet (the runtime starting) or is done but the GPU is still compiling.
    const t0 = performance.now()
    const tick = setInterval(() => {
      const s = Math.round((performance.now() - t0) / 1000)
      clock.textContent = s >= 2 ? ` · ${s} s` : ''
      if (s >= 8) hint.hidden = false
    }, 500)
    const onProgress = (p) => {
      const frac = p.progress || 0
      bar.set(frac)
      if (p.phase === 'verify') {
        // The whole file is hashed and compared with its published SHA-256 before it's loaded.
        bar.busy(frac >= 1)
        status.textContent = frac >= 1
          ? 'Fingerprint matched. Getting your graphics chip ready…'
          : p.text || `Checking file fingerprint… ${Math.floor(frac * 100)}%`
        return
      }
      bar.busy(frac <= 0 || frac >= 1)
      if (p.total) status.textContent = `${formatMB(p.loaded / 1e6)} of ${formatMB(p.total / 1e6)}`
      else if (frac >= 1 && opts.kind === 'model') status.textContent = 'Getting your graphics chip ready…'
      else if (p.text) status.textContent = p.text.replace(/\[.*?\]\s*/g, '').replace(/,?\s*\d+ secs? elapsed\.?/i, '').slice(0, 140)
    }
    try {
      if (opts.kind === 'embedder') info = await embed.load({ onProgress, signal: ctrl.signal })
      else if (opts.kind === 'tokenizer') info = await tok.load(opts.tokenizer, { onProgress, signal: ctrl.signal })
      else info = await llm.load(eff(), { onProgress, signal: ctrl.signal, contextWindow: opts.contextWindow })
      info = { ...info, name: w.name, kind: opts.kind }
      await showReady()
      opts.onReady?.(info)
    } catch (err) {
      if (err.kind === 'aborted') return showAsk(false)
      showError(err)
      opts.onError?.(err)
    } finally {
      clearInterval(tick)
    }
  }

  async function showReady() {
    el.className = 'e-consent is-ready'
    const used = await storageUsed()
    set(
      h('p', { class: 'e-consent-line' },
        h('span', { class: 'e-consent-ok', 'aria-hidden': 'true', text: '✓' }),
        h('b', { text: info.name }),
        info.fromCache ? ' loaded from your browser.' : ' downloaded and ready. It runs on your device.',
        h('span', { class: 'e-consent-small', text: ' Every file matched its published SHA-256 fingerprint.' }),
        used ? h('span', { class: 'e-consent-small', text: ` Browser storage used by this site: ${used}.` }) : null,
        h('span', { class: 'e-consent-small' }, ' Source: ', link(src().links[0].label.replace(/ \(.*$/, ''), src().links[0].href))),
      h('div', { class: 'e-consent-actions' }, deleteBtn()),
    )
  }

  function showReplay() {
    el.className = 'e-consent is-muted'
    set(
      h('p', { class: 'e-consent-line', text: 'Showing recorded runs. Nothing was downloaded.' }),
      h('div', { class: 'e-consent-actions' }, button('Run it live instead', { variant: 'ghost', small: true, onClick: init })),
    )
  }

  function showError(err) {
    el.className = 'e-consent is-error'
    const text = err.kind === 'integrity'
      ? (opts.kind === 'model' ? llm.ERROR_TEXT.integrity : "A downloaded file didn't match the fingerprint its maker published, so it was deleted and not used. Try again.")
      : (opts.kind === 'model' && llm.ERROR_TEXT[err.kind]) || 'Loading failed.'
    set(
      h('h3', { text: "That didn't work" }),
      h('p', { text: opts.replay ? text : text.replace(/,? so here is a recorded run instead\.?/, '.') }),
      h('details', { class: 'e-details' }, h('summary', { text: 'Details' }), h('pre', { class: 'e-code-pre', text: `${err.name || 'Error'}: ${err.message}` })),
      h('div', { class: 'e-consent-actions' }, button('Try again', { onClick: start }), replayBtn('Watch the recorded run'), deleteBtn()),
    )
  }

  function deleteBtn() {
    const label = opts.kind === 'model' ? 'Delete downloaded models' : `Delete downloaded ${what().kindText}`
    return button(label, {
      variant: 'quiet',
      small: true,
      onClick: async () => {
        if (opts.kind === 'embedder') await embed.deleteDownloaded()
        else if (opts.kind === 'tokenizer') await tok.deleteDownloaded(opts.tokenizer)
        else await llm.deleteDownloaded()
        info = null
        opts.onDeleted?.()
        showAsk(false)
      },
    })
  }

  // A crash or out-of-memory drops the model: put the card back to "load it" instead of "ready".
  if (opts.kind === 'model') {
    llm.events.addEventListener('unloaded', async () => {
      if (!info || !el.isConnected) return
      info = null
      showAsk(await isCached())
    })
  }

  init()
  return { el, start, info: () => info, stop: () => ctrl?.abort() }
}

const link = (label, href) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', text: label })

/** Where the files come from: what it is, the exact repo, the original, the license, and every file. */
function sourceBlock(src) {
  const lines = [
    h('p', { class: 'e-consent-src' },
      h('b', { text: 'What this is: ' }), src.what, '. ', src.note, ' License: ', src.licenseUrl ? link(src.license, src.licenseUrl) : src.license, '.'),
    h('p', { class: 'e-consent-src' },
      h('b', { text: 'Source: ' }),
      ...src.links.flatMap((l, i) => [i ? ' · ' : '', link(l.label, l.href)])),
    src.pinned ? h('p', { class: 'e-consent-src' },
      h('b', { text: 'Locked version: ' }), 'everyone downloads the files exactly as they were at commit ',
      link(src.pinned.short, src.pinned.href), ', which was checked before it went on this site. A later change to the repository does not reach you.') : null,
  ].filter(Boolean)
  const r = src.runtime
  const more = h('details', { class: 'e-details e-consent-files' },
    h('summary', { text: 'Exactly what gets downloaded' }),
    h('ul', {},
      ...src.files.map((f) => h('li', { text: f })),
      h('li', {}, `${r.what}: ${r.from} (`, link(r.project.replace('https://', ''), r.project),
        r.files ? ', ' : '', r.files ? link(r.files.replace('https://', ''), r.files) : '', `). License: ${r.license}. Served from ${r.servedFrom}.`),
      h('li', { text: `Servers contacted for the download: ${src.hosts}, plus this site. Nothing you type is sent to any of them.` })))
  return h('div', { class: 'e-consent-source' }, ...lines, more, fingerprintBlock(src.fingerprints))
}

/** Each file's SHA-256 (short, with the full value one click away), as published by its maker. */
function fingerprintBlock(list) {
  if (!list?.length) return null
  return h('details', { class: 'e-details e-consent-files e-fp' },
    h('summary', { text: `File fingerprints (SHA-256), checked in your browser` }),
    h('p', { class: 'e-fp-note', text: "Before a file is used, your browser computes its SHA-256 and compares it with the value below, which is the one the maker's repository publishes for that commit. A file that doesn't match is deleted, never used." }),
    h('ul', { class: 'e-fp-files' },
      ...list.map((f) => h('li', {},
        h('span', { class: 'e-fp-file' }, link(f.file, f.href), ` · ${formatBytes(f.bytes)}`),
        h('details', { class: 'e-fp-hash' },
          h('summary', {}, h('code', { text: `${f.sha256.slice(0, 12)}…${f.sha256.slice(-8)}` }), h('span', { class: 'e-fp-more', text: ' show full' })),
          h('code', { class: 'e-fp-full', text: f.sha256 }))))))
}

const formatBytes = (n) => (n >= 1e6 ? formatMB(n / 1e6) : n >= 1000 ? `${Math.round(n / 1000)} KB` : `${n} bytes`)

async function storageUsed() {
  try {
    const { usage } = await navigator.storage.estimate()
    return usage ? formatMB(usage / 1e6) : ''
  } catch {
    return ''
  }
}

