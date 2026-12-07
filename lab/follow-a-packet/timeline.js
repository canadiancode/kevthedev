// The dock: transport buttons, a story track (one segment per step, grouped by chapter) that scrubs,
// and below it the real clock: 0 → TOTAL_MS with each step's slice of time, markers and a playhead.
import { STEPS, TOTAL_MS } from './shared/journey.js'
import { chapterColor, esc, applyInlineStyles } from './theme.js'

const N = STEPS.length
const ICON = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14M18 6l-8 6 8 6z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5v14M6 6l8 6-8 6z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z"/></svg>',
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.1-5"/><path d="M5 4v4h4"/></svg>',
}

export function createTimeline(root, { onSeek, onStep, onPrev, onNext, onPlay, onSpeed, onScrub }) {
  // chapter runs
  const runs = []
  STEPS.forEach((s, i) => {
    const last = runs[runs.length - 1]
    if (last && last.chapter === s.chapter) last.len++
    else runs.push({ chapter: s.chapter, start: i, len: 1 })
  })
  const pct = (ms) => `${(ms / TOTAL_MS) * 100}%`
  let ticks = ''
  for (let ms = 0; ms <= TOTAL_MS; ms += 10) ticks += `<span class="tick" data-css="left:${pct(ms)}"><i>${ms}</i></span>`
  ticks += `<span class="tick end" data-css="left:100%"><i>${TOTAL_MS} ms</i></span>`

  root.innerHTML = `
    <div class="transport">
      <button type="button" class="ic" id="t-prev" aria-label="Previous step" title="Previous step (←)">${ICON.prev}</button>
      <button type="button" class="ic play" id="t-play" aria-label="Play" title="Play / pause (space)">${ICON.play}</button>
      <button type="button" class="ic" id="t-next" aria-label="Next step" title="Next step (→)">${ICON.next}</button>
    </div>
    <div class="tracks">
      <div class="chapters" aria-hidden="true">${runs.map((r) => `<span data-css="--n:${r.len};--c:${chapterColor(r.chapter)}" title="${esc(r.chapter)}"><i>${esc(r.chapter)}</i></span>`).join('')}</div>
      <div class="story" role="slider" tabindex="0" aria-label="Journey position" aria-valuemin="1" aria-valuemax="${N}" aria-valuenow="1">
        ${STEPS.map((s, i) => `<div class="seg" data-i="${i}" data-css="--c:${chapterColor(s.chapter)}" title="${esc(s.title)}"><span class="fill"></span></div>`).join('')}
      </div>
      <div class="ruler" aria-hidden="true">
        <div class="rail"></div>
        <div class="bands">${STEPS.map((s, i) => `<span data-i="${i}" data-css="left:${pct(s.t)};width:max(2px, ${pct(s.dur)});--c:${chapterColor(s.chapter)}"></span>`).join('')}</div>
        <div class="ticks">${ticks}</div>
        <div class="marks">${STEPS.map((s, i) => `<span data-i="${i}" data-css="left:${pct(s.t)};--c:${chapterColor(s.chapter)}"></span>`).join('')}</div>
        <div class="head"><span></span></div>
        <div class="tip" hidden></div>
      </div>
    </div>
    <div class="clock">
      <div class="ms"><b id="t-ms" class="mono">0.0</b><span>ms</span></div>
      <div class="of mono">of ${TOTAL_MS} ms real time</div>
      <div class="row">
        <span class="slow mono" id="t-slow"></span>
        <button type="button" class="chip-btn" id="t-speed" aria-label="Playback speed">1×</button>
      </div>
    </div>`
  applyInlineStyles(root)

  const $ = (sel) => root.querySelector(sel)
  const segs = [...root.querySelectorAll('.seg')]
  const fills = segs.map((s) => s.querySelector('.fill'))
  const bands = [...root.querySelectorAll('.bands span')]
  const marks = [...root.querySelectorAll('.marks span')]
  const story = $('.story'), ruler = $('.ruler'), head = $('.head'), tip = $('.tip')
  const msEl = $('#t-ms'), play = $('#t-play')
  const chapEls = [...root.querySelectorAll('.chapters span')]
  const chapOf = STEPS.map((_, i) => runs.findIndex((r) => i >= r.start && i < r.start + r.len))

  // A chapter label shows only when the whole word fits over its run; otherwise the run keeps its
  // colour cap and the label appears on hover. The current chapter always wins room by overlaying.
  const tracksEl = $('.tracks')
  function fitLabels() {
    for (const el of chapEls) {
      el.classList.remove('tight')
      const label = el.firstElementChild
      el.classList.toggle('tight', label.scrollWidth > el.clientWidth - 14)
    }
    maskUnderChip()
    tracksEl.classList.toggle('narrow', tracksEl.clientWidth < 560)
    tracksEl.classList.toggle('tiny', tracksEl.clientWidth < 360)
  }
  // labels the floating current-chapter chip would cover step aside
  function maskUnderChip() {
    chapEls.forEach((c) => c.classList.remove('masked'))
    const cur = chapEls.find((c) => c.classList.contains('cur'))
    if (!cur || !cur.classList.contains('tight')) return
    const right = cur.firstElementChild.getBoundingClientRect().right + 10
    for (const c of chapEls) if (c !== cur && c.getBoundingClientRect().left < right && c.getBoundingClientRect().right > cur.getBoundingClientRect().left) c.classList.add('masked')
  }
  new ResizeObserver(fitLabels).observe(tracksEl)
  document.fonts?.ready.then(fitLabels)

  $('#t-prev').addEventListener('click', onPrev)
  $('#t-next').addEventListener('click', onNext)
  play.addEventListener('click', onPlay)
  $('#t-speed').addEventListener('click', onSpeed)

  // scrub on the story track
  let dragging = false
  const posFromEvent = (e) => {
    const r = story.getBoundingClientRect()
    return Math.min(N - 0.0001, Math.max(0, ((e.clientX - r.left) / r.width) * N))
  }
  story.addEventListener('pointerdown', (e) => {
    dragging = true
    story.setPointerCapture(e.pointerId)
    onScrub(true)
    onSeek(posFromEvent(e))
  })
  story.addEventListener('pointermove', (e) => { if (dragging) onSeek(posFromEvent(e)) })
  const end = () => { if (dragging) { dragging = false; onScrub(false) } }
  story.addEventListener('pointerup', end)
  story.addEventListener('pointercancel', end)
  story.addEventListener('keydown', (e) => {
    if (e.key === 'Home') { e.preventDefault(); onStep(0) }
    if (e.key === 'End') { e.preventDefault(); onStep(N - 1) }
  })

  // real-time ruler: hover names the step at that moment, click jumps to it
  const stepAtMs = (ms) => {
    let best = 0
    STEPS.forEach((s, i) => { if (s.t <= ms) best = i })
    return best
  }
  const msFromEvent = (e) => {
    const r = ruler.getBoundingClientRect()
    return Math.min(TOTAL_MS, Math.max(0, ((e.clientX - r.left) / r.width) * TOTAL_MS))
  }
  ruler.addEventListener('pointermove', (e) => {
    const ms = msFromEvent(e)
    const i = stepAtMs(ms)
    const s = STEPS[i]
    tip.hidden = false
    tip.innerHTML = `<b>${esc(s.title)}</b><span class="mono">${s.t}–${s.t + s.dur} ms</span>`
    const rw = ruler.clientWidth, x = (ms / TOTAL_MS) * rw
    tip.style.left = '0px'
    const tw = tip.offsetWidth
    const lo = -ruler.getBoundingClientRect().left + 8, hi = innerWidth - ruler.getBoundingClientRect().left - 8
    tip.style.left = `${Math.min(hi - tw / 2, Math.max(lo + tw / 2, x))}px`
    tip.innerHTML = `<b>${esc(s.title)}</b><span class="mono">${s.t}–${s.t + s.dur} ms</span>`
    bands.forEach((b, j) => b.classList.toggle('hover', j === i))
  })
  ruler.addEventListener('pointerleave', () => { tip.hidden = true; bands.forEach((b) => b.classList.remove('hover')) })
  ruler.addEventListener('click', (e) => onStep(stepAtMs(msFromEvent(e))))

  let lastIdx = -1
  function update(pos, ms, idx, phase) {
    if (idx !== lastIdx) {
      fills.forEach((f, i) => { f.style.transform = `scaleX(${i < idx ? 1 : 0})` })
      segs.forEach((s, i) => { s.classList.toggle('cur', i === idx); s.classList.toggle('done', i < idx) })
      bands.forEach((b, i) => b.classList.toggle('cur', i === idx))
      chapEls.forEach((c, i) => c.classList.toggle('cur', i === chapOf[idx]))
      maskUnderChip()
      marks.forEach((m, i) => { m.classList.toggle('cur', i === idx); m.classList.toggle('done', i < idx) })
      story.setAttribute('aria-valuenow', String(idx + 1))
      story.setAttribute('aria-valuetext', `Step ${idx + 1} of ${N}: ${STEPS[idx].title}`)
      lastIdx = idx
    }
    fills[idx].style.transform = `scaleX(${Math.min(1, phase)})`
    head.style.left = `${(ms / TOTAL_MS) * 100}%`
    msEl.textContent = ms.toFixed(1)
  }
  function setPlaying(state) {
    play.innerHTML = state === 'playing' ? ICON.pause : state === 'ended' ? ICON.replay : ICON.play
    play.setAttribute('aria-label', state === 'playing' ? 'Pause' : state === 'ended' ? 'Replay from the start' : 'Play')
    play.classList.toggle('on', state === 'playing')
  }
  function setSpeed(v, slowText) {
    $('#t-speed').textContent = `${v}×`
    $('#t-slow').textContent = slowText
  }
  return { update, setPlaying, setSpeed }
}
