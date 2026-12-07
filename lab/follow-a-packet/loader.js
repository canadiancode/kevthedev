// Loading screen, in the same "Lights On" language as the home page (src/loader.js): a dark room, a
// rolling odometer and a hairline while the 3D world downloads and builds, then the packet's glow flares
// and the light opens out to reveal the scene.
//
// This file is the page's entry and stays tiny so it paints at once; the world (three.js and all) comes
// in through the dynamic import below. Progress is real milestones (bundle arrived, fonts, machines built,
// first frame drawn) with a gentle creep between them so it never stalls.
//
// Add ?loader=slow to fake a slow connection.

const slow = /[?&]loader=slow\b/.test(location.search)
const MIN_MS = slow ? 8000 : 1100 // never flash by
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

const STAGES = [
  [0.0, 'Dialling in'],
  [0.62, 'Unpacking the world'],
  [0.72, 'Building nine machines'],
  [0.86, 'Laying fibre'],
  [1.0, 'Lights on'],
]

function createLoader() {
  const root = document.getElementById('loader')
  const veil = root.querySelector('.ld-veil')
  const glow = root.querySelector('.ld-glow')
  const line = root.querySelector('.ld-line i')
  const count = root.querySelector('.ld-count')
  const tag = root.querySelector('.ld-tag')

  // three odometer columns; each strip is 0–9 plus a trailing 0 so the ones column can roll 9 → 0
  count.innerHTML =
    Array.from({ length: 3 }, () => `<span class="d"><span>${'01234567890'.split('').map((n) => `<span>${n}</span>`).join('')}</span></span>`).join('') +
    '<sup>%</sup>'
  const strips = [...count.querySelectorAll('.d > span')]

  const start = performance.now()
  let target = 0 // highest milestone reached
  let shown = 0
  let stage = -1
  let finished = null // resolve() of done()
  let last = start

  function setStage(v) {
    let s = 0
    while (s + 1 < STAGES.length && v >= STAGES[s + 1][0] - 1e-6) s++
    if (s === stage) return
    stage = s
    tag.innerHTML = `<b>${String(s + 1).padStart(2, '0')}</b>${STAGES[s][1]}`
  }

  function render(v) {
    const x = v * 100
    // each digit holds, then snaps to the next over the last 35% of its step
    const f = Math.min(1, Math.max(0, ((x % 1) - 0.65) / 0.35))
    const ones = (Math.floor(x) % 10) + f * f * (3 - 2 * f)
    const roll = Math.max(0, ones - 9)
    const tens = (Math.floor(x / 10) % 10) + roll
    const hundreds = Math.floor(x / 100) + (Math.floor(x / 10) % 10 === 9 ? roll : 0)
    ;[hundreds, tens, ones].forEach((n, i) => (strips[i].style.transform = `translateY(${-n * 0.9}em)`))
    count.classList.toggle('full', x >= 99.5)
    line.style.transform = `scaleX(${v})`
    root.style.setProperty('--p', v.toFixed(3))
    setStage(v)
  }

  function frame(now) {
    const t = now - start
    const dt = Math.min(100, now - last) / 1000
    last = now
    // creep toward (but never reach) the next milestone, so a slow download still shows motion
    const next = STAGES.find(([p]) => p > target + 1e-6)?.[0] ?? 1
    const creepTo = target + (next - target) * 0.85 * (1 - Math.exp(-t / (slow ? 9000 : 2600)))
    const goal = Math.min(target >= 1 ? 1 : creepTo, t / MIN_MS)
    shown = Math.min(Math.max(shown, goal), shown + dt * Math.max(0.3, (goal - shown) * 5))
    render(shown)
    if (shown >= 1 && finished) return reveal()
    requestAnimationFrame(frame)
  }

  Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 900))]).then(() => {
    root.classList.add('on')
    requestAnimationFrame(frame)
  })

  function reveal() {
    const resolve = finished
    root.classList.add('out')
    if (reduced) {
      resolve()
      setTimeout(() => root.remove(), 700)
      return
    }
    // counter and chrome leave, the packet's glow flares, then the light opens out from it
    const flare = glow.animate(
      [
        { opacity: 0.45, transform: 'translate(-50%, -50%) scale(0.55)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(0.8)', offset: 0.35 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(2.4)' },
      ],
      { duration: 1500, delay: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
    )
    const open = veil.animate([{ '--ld-r': 0, opacity: 1 }, { '--ld-r': 70, opacity: 1, offset: 0.6 }, { '--ld-r': 160, opacity: 0 }], { duration: 1500, delay: 560, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' })
    setTimeout(resolve, 760) // the world starts moving while the light opens
    Promise.all([flare.finished, open.finished]).then(() => root.remove())
  }

  return {
    // a real milestone: 0…1
    progress(p) {
      target = Math.max(target, Math.min(1, p))
    },
    // mark loaded; resolves when the reveal has begun, so the page can start its own entrance
    done() {
      target = 1
      return new Promise((r) => (finished = r))
    },
    fail() {
      root.classList.add('failed')
      tag.innerHTML = '<b>!!</b>Lost the connection. Reload to try again'
    },
  }
}

// --ld-r is animated by the Web Animations API above, which needs it registered as a number
try {
  CSS.registerProperty({ name: '--ld-r', syntax: '<number>', inherits: false, initialValue: '0' })
} catch {}

const loader = createLoader()
import('./main.js')
  .then((m) => {
    loader.progress(0.62)
    return m.boot(loader)
  })
  .catch((e) => {
    console.error(e)
    loader.fail()
  })
