import { animate, stagger, inView } from 'motion'
import './title-reveal.css'

// Title reveal: every big headline arrives word by word. Each word rises out of
// its own clipped line with a slight tilt that straightens as it lands, staggered
// left to right, and the copper accent words finish with one pass of light across
// them. The text stays real, crisp HTML the whole time (no canvas, no blur).
//
//  - Hero: plays when the intro loader hands it over ('hero:reveal' in loader.js),
//    or as soon as fonts are ready on repeat visits.
//  - Film chapters: play as their chapter comes on screen ('film:scroll' from
//    film.js) and reset once it's gone, so scrubbing back replays them.
//  - Section titles: play once when they come into view.
//
// Skipped entirely for prefers-reduced-motion (titles just show).

const EASE = [0.16, 1, 0.3, 1] // expo-out: fast start, long soft landing
const HIDDEN = { y: '112%', rotate: 6 }

export function initTitleReveal() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const titles = []
  const add = (el, kind, extra = {}) => {
    if (!el) return
    el.classList.remove('reveal') // the words replace the block fade
    const words = split(el)
    const t = { el, kind, words, sheen: words.filter((w) => w.closest('em')), shown: false, anim: null, ...extra }
    hide(t)
    titles.push(t)
    return t
  }

  const film = document.querySelector('.film')
  const hero = add(film?.querySelector('.chapter-hero h1'), 'hero')
  film?.querySelectorAll('.chapter:not(.chapter-hero)').forEach((ch) => {
    add(ch.querySelector('h2'), 'chapter', { from: Number(ch.dataset.from), to: Number(ch.dataset.to) })
  })
  document.querySelectorAll('main .section h2').forEach((el) => {
    const t = add(el, 'section')
    // Already scrolled past (reload mid-page): just show it.
    if (el.getBoundingClientRect().bottom < 0) show(t)
    else inView(el, () => { if (!t.shown) play(t) }, { amount: 0.6 })
  })

  // Film chapters follow the film's scroll progress. film.js fades a chapter in over
  // its first ~0.035 of progress and out over its last; play as it starts to show,
  // reset once it's fully hidden so it can play again.
  addEventListener('film:scroll', (e) => {
    const p = e.detail
    for (const t of titles) {
      if (t.kind !== 'chapter') continue
      const on = p >= t.from && p <= t.to
      if (on && !t.shown) play(t)
      else if (!on && t.shown && (p < t.from - 0.004 || p > t.to + 0.04)) hide(t)
    }
  })

  // Hero: the intro loader hands it over once the lights are on; otherwise it plays
  // as soon as the font is ready.
  if (hero) {
    if (document.documentElement.classList.contains('is-loading')) {
      addEventListener('hero:reveal', (e) => (e.detail.play = () => play(hero, 1.25)), { once: true })
    } else {
      fonts().then(() => (scrollY > innerHeight ? show(hero) : play(hero, 1.25)))
    }
  }
}

function play(t, duration = 1.1) {
  t.shown = true
  t.anim?.stop()
  t.sheenAnim?.stop()
  const n = t.words.length
  t.anim = animate(t.words, { y: [HIDDEN.y, '0%'], rotate: [HIDDEN.rotate, 0] }, { duration, ease: EASE, delay: stagger(n > 5 ? 0.055 : 0.075) })
  if (!t.sheen.length) return
  // One sweep of light across the accent words, starting as the last of them lands.
  const at = Math.min(n - 1, t.words.indexOf(t.sheen[0])) * (n > 5 ? 0.055 : 0.075) + duration * 0.45
  t.sheen.forEach((w) => w.classList.add('tw-sheen'))
  t.sheenAnim = animate(t.sheen, { backgroundPosition: ['100% 0', '0% 0'] }, { duration: 1.5, delay: at, ease: [0.45, 0, 0.2, 1] })
  t.sheenAnim.then?.(() => t.sheen.forEach((w) => w.classList.remove('tw-sheen')))
}

function hide(t) {
  t.shown = false
  t.anim?.stop()
  t.sheenAnim?.stop()
  t.sheen.forEach((w) => w.classList.remove('tw-sheen'))
  animate(t.words, HIDDEN, { duration: 0 })
}

function show(t) {
  t.shown = true
  animate(t.words, { y: '0%', rotate: 0 }, { duration: 0 })
}

// Wrap every word in a clipping line box with an inner span that moves. Only plain
// spaces split words, so a non-breaking space keeps its pair together.
function split(root) {
  const words = []
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) {
        walk(child)
        continue
      }
      if (child.nodeType !== 3 || !child.textContent.trim()) continue
      const frag = document.createDocumentFragment()
      for (const part of child.textContent.split(/( +|\n+)/)) {
        if (!part) continue
        if (/^[ \n]+$/.test(part)) {
          frag.append(' ')
          continue
        }
        const box = document.createElement('span')
        box.className = 'tw'
        const inner = document.createElement('span')
        inner.className = 'tw-i'
        inner.textContent = part
        box.append(inner)
        frag.append(box)
        words.push(inner)
      }
      child.replaceWith(frag)
    }
  }
  walk(root)
  return words
}

function fonts() {
  return document.fonts?.ready ?? Promise.resolve()
}
