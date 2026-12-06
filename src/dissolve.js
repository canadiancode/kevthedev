// Snow turns into data: the film → terrain transition.
//
// One fixed, full-screen canvas over both scenes. It reads whatever the film canvas is
// showing right now, so nothing has to line up pixel for pixel, even while Instagram's or
// Safari's toolbars resize the viewport mid-scroll.
//
//   u (0 → 1, film's last frames → terrain locks in)
//     0.00–0.30  fade the layer in over the live film. It's a crossfade on purpose: the film's
//                shade, route UI and last chapter line are still fading out there, and this
//                layer only samples the film canvas, so a quick fade would pop them away.
//     0.04–0.50  pixelate: cells grow from a few px to CELL, so the powder turns to a grid
//     0.50–1.00  break apart: each cell, on its own delay, shrinks from a square to a dot,
//                cools to white and drifts down; most wink out, the rest are "stars".
//                The gaps go black and a faint grid flickers through, like a render pass.
//                By u = 1 (the terrain swaps in underneath) the gaps are solid page colour.
//   v (0 → 1, first part of the terrain's scroll)
//     the last cells finish settling while the dot layer fades out over Three.js's own
//     flakes, which start scattered the same way.
//
// Both are pure functions of scroll position: scrubbing back up rebuilds the frame exactly.
// The only other input is the film frame, which keeps easing after the scroll stops
// (GSAP scrub), so while the layer is up a rAF tick redraws whenever the film redraws.

const BG = [11, 10, 9] // --bg, and the Three.js clear colour
const COPPER = [210, 154, 108]
const BREAK = 0.5 // u where the pixel grid starts breaking apart

export function createDissolve(canvas, filmCanvas) {
  const ctx = canvas.getContext('2d')
  const sample = document.createElement('canvas') // one pixel per cell
  const sctx = sample.getContext('2d', { willReadFrequently: true })
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const hasRoundRect = typeof ctx.roundRect === 'function'

  let W = 0
  let H = 0
  let dpr = 1
  let CELL = 16
  let cols = 0
  let rows = 0
  let seedA, seedB, seedC // per-cell randoms: delay, survive, drift
  let last = null
  let lastU = 0
  let lastV = 0
  let shown = false
  let tick = 0

  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    dpr = Math.min(devicePixelRatio || 1, 1.5)
    W = w
    H = h
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    // ~22 cells across a phone, ~80 on a wide desktop. Depends on width only, so a toolbar
    // resize (height only) keeps the same grid.
    CELL = Math.max(14, Math.round(Math.min(W, 1600) / (W < 760 ? 26 : 80) + 2))
    cols = Math.ceil(W / CELL)
    rows = Math.ceil(H / CELL)
    const n = cols * rows
    seedA = new Float32Array(n)
    seedB = new Float32Array(n)
    seedC = new Float32Array(n)
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        // Seeded by grid position, not Math.random: if the viewport changes mid-transition
        // every cell keeps its fate, so nothing reshuffles.
        const n = j * cols + i
        // Delay leans top-to-bottom a little, so it reads as a sweep, not noise.
        seedA[n] = Math.min(1, hash(i, j, 1) * 0.75 + ((j * CELL) / 900) * 0.25)
        seedB[n] = hash(i, j, 2)
        seedC[n] = hash(i, j, 3)
      }
    }
    // Setting canvas.width cleared it; redraw now (before paint) so a resize mid-transition
    // never shows a blank frame.
    last = null
    if (shown) draw(lastU, lastV)
  }

  // Pull the film's current frame into a gc × gr grid of cells of size `cell`, whose top-left
  // sits at (ox, oy) in viewport px. The film is cover-fitted to the viewport (not to the
  // grid), so the picture stays put while the cells grow.
  function grab(gc, gr, cell, ox, oy) {
    if (sample.width !== gc) sample.width = gc
    if (sample.height !== gr) sample.height = gr
    const fw = filmCanvas.width
    const fh = filmCanvas.height
    if (!fw || !fh) {
      sctx.fillStyle = '#e9edf2'
      sctx.fillRect(0, 0, gc, gr)
      return
    }
    const s = Math.max(W / fw, H / fh)
    const vx = (W - fw * s) / 2
    const vy = (H - fh * s) / 2
    sctx.fillStyle = '#e9edf2' // edge cells that hang past the film (under a pixel)
    sctx.fillRect(0, 0, gc, gr)
    sctx.imageSmoothingEnabled = true
    sctx.imageSmoothingQuality = 'high'
    sctx.drawImage(filmCanvas, (vx - ox) / cell, (vy - oy) / cell, (fw * s) / cell, (fh * s) / cell)
  }

  function render(u, v) {
    if (!W) resize()
    lastU = u
    lastV = v
    const visible = Math.min(smooth(0, 0.3, u), 1 - smooth(0.15, 1, v))
    if (visible <= 0 || !W) {
      if (shown) {
        canvas.style.visibility = 'hidden'
        canvas.style.opacity = 0
        shown = false
      }
      last = null
      return
    }
    if (!shown) {
      canvas.style.visibility = 'visible'
      shown = true
    }
    const o = visible > 0.999 ? '1' : visible.toFixed(4)
    if (canvas.style.opacity !== o) canvas.style.opacity = o
    draw(u, v)
    // The film eases on after the scroll stops; keep sampling it while it can still change.
    if (u < 1 && !tick) tick = requestAnimationFrame(follow)
  }

  function follow() {
    tick = 0
    if (shown) render(lastU, lastV)
  }

  function draw(u, v) {
    const key = `${u.toFixed(4)}|${v.toFixed(4)}|${filmCanvas.dataset.frame || ''}|${reduce.matches}`
    if (key === last) return
    last = key

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (reduce.matches) {
      // No motion: a calm fade through the page colour instead.
      ctx.fillStyle = `rgb(${BG.join(',')})`
      ctx.fillRect(0, 0, W, H)
      return
    }

    // Stage 1: pixelate. Cell size grows from 3px to CELL; the grid is centred.
    const grow = smooth(0.04, BREAK, u)
    // 82% of the break happens before the swap, the rest while the layer fades (u is 1
    // whenever v > 0, so this is continuous).
    const breakT = clamp((u - BREAK) / (1 - BREAK)) * 0.82 + smooth(0, 0.6, v) * 0.18
    const cell = breakT > 0 ? CELL : 3 + (CELL - 3) * grow
    const gc = breakT > 0 ? cols : Math.ceil(W / cell)
    const gr = breakT > 0 ? rows : Math.ceil(H / cell)
    const ox = (W - gc * cell) / 2
    const oy = (H - gr * cell) / 2
    grab(gc, gr, cell, ox, oy)
    ctx.imageSmoothingEnabled = false

    if (breakT <= 0) {
      ctx.drawImage(sample, 0, 0, gc, gr, ox, oy, gc * cell, gr * cell)
      return
    }

    // Stage 2: break apart. Same grid as the end of stage 1 (cols × rows at CELL, same
    // offset), so the hand-off is exact.
    const data = sctx.getImageData(0, 0, cols, rows).data

    // Underneath: the pixel image darkening to the page colour.
    ctx.drawImage(sample, 0, 0, cols, rows, ox, oy, cols * CELL, rows * CELL)
    ctx.fillStyle = `rgba(${BG.join(',')},${smooth(0, 0.45, breakT)})`
    ctx.fillRect(0, 0, W, H)

    // A faint grid flickers through mid-way: the "render pass". The flicker is stepped on
    // scroll position, so it's still a pure function of scroll.
    const flicker = 0.55 + 0.45 * hash(Math.floor(breakT * 40), 7, 9)
    const gridA = Math.sin(Math.PI * clamp(breakT * 1.4)) * 0.08 * flicker
    if (gridA > 0.003) {
      ctx.strokeStyle = `rgba(255,255,255,${gridA.toFixed(3)})`
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = 0; x <= cols; x++) {
        const px = Math.round(ox + x * CELL) + 0.5
        ctx.moveTo(px, 0)
        ctx.lineTo(px, H)
      }
      for (let y = 0; y <= rows; y++) {
        const py = Math.round(oy + y * CELL) + 0.5
        ctx.moveTo(0, py)
        ctx.lineTo(W, py)
      }
      ctx.stroke()
    }

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const n = j * cols + i
        const k = smooth(seedA[n] * 0.6, seedA[n] * 0.6 + 0.4, breakT)
        // ~40% of cells survive as stars; the rest wink out as they shrink.
        const survive = seedB[n] < 0.4
        const alpha = survive ? 1 - k * 0.25 : 1 - smooth(0.35, 0.9, k)
        if (alpha <= 0.01) continue

        const o = n * 4
        // Colour cools from the frame's to white; a few flash copper on the way.
        const warm = seedC[n] > 0.94 ? Math.sin(Math.PI * k) : 0
        const tr = 255 + (COPPER[0] - 255) * warm
        const tg = 255 + (COPPER[1] - 255) * warm
        const tb = 255 + (COPPER[2] - 255) * warm
        const r = data[o] + (tr - data[o]) * k
        const g = data[o + 1] + (tg - data[o + 1]) * k
        const b = data[o + 2] + (tb - data[o + 2]) * k

        // Square → dot. Survivors end small, like the terrain's flakes.
        const end = survive ? 0.12 + seedC[n] * 0.16 : 0.05
        const size = CELL * (1 - k * (1 - end))
        const cx = ox + i * CELL + CELL / 2 + (seedC[n] - 0.5) * k * CELL * 0.8
        const cy = oy + j * CELL + CELL / 2 + k * k * (4 + seedC[n] * 22)
        const rad = (size / 2) * smooth(0.1, 0.6, k)

        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${alpha.toFixed(3)})`
        ctx.beginPath()
        if (k <= 0) ctx.rect(cx - size / 2, cy - size / 2, size, size)
        else if (hasRoundRect) ctx.roundRect(cx - size / 2, cy - size / 2, size, size, rad)
        else if (rad > size * 0.3) ctx.arc(cx, cy, size / 2, 0, Math.PI * 2)
        else ctx.rect(cx - size / 2, cy - size / 2, size, size)
        ctx.fill()
      }
    }
  }

  new ResizeObserver(resize).observe(canvas)
  return { render }
}

function hash(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const clamp = (v) => Math.min(1, Math.max(0, v))
