// The star field for "Where do the numbers come from?". Stars glide to whatever positions the counting
// produced, so readers can watch the galaxy form, scramble and drift.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeStars, makeBackdrop, makeLink, toScreen } from '../shared/stars.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

export function createScene({ container, labels, items, onPick }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  container.append(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x070708)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200)
  camera.position.set(3.6, 2.2, 6.4)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.minDistance = 2.5
  controls.maxDistance = 14
  controls.enablePan = false
  controls.autoRotate = !reduced
  controls.autoRotateSpeed = 0.3

  makeBackdrop(scene, { radius: 60, dust: 3600 })

  const n = items.length
  const stars = makeStars(n, { size: 230, spikes: 1 })
  scene.add(stars.points)
  items.forEach((it, i) => stars.setColor(i, it.color))

  // current + target positions, and "present" (has the word been read yet?)
  const cur = items.map(() => new THREE.Vector3())
  const tgt = items.map(() => new THREE.Vector3())
  const present = new Float32Array(n)
  const shown = new Float32Array(n)

  const links = Array.from({ length: 5 }, () => { const l = makeLink(0xffe3c4, 0.5); l.visible = false; scene.add(l); return l })
  let focus = -1, hits = []

  // DOM labels
  const labelEls = items.map((it) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'lbl'
    el.style.setProperty('--c', it.color)
    el.textContent = it.word
    el.tabIndex = -1
    el.addEventListener('click', () => onPick?.(it.word))
    labels.append(el)
    return el
  })

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.75, 0.55, 0.12)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let W = 1, H = 1
  function resize() {
    const r = container.getBoundingClientRect()
    W = Math.max(1, r.width); H = Math.max(1, r.height)
    renderer.setSize(W, H, false)
    composer.setSize(W, H)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    stars.resize(H)
  }
  new ResizeObserver(resize).observe(container)
  resize()

  // click a star
  const ray = new THREE.Raycaster(); ray.params.Points.threshold = 0.14
  const ndc = new THREE.Vector2()
  let down = null
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY] })
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
    const r = renderer.domElement.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObject(stars.points).find((h) => present[h.index] > 0.5)
    if (hit) onPick?.(items[hit.index].word)
  })

  function setTargets(coords, isPresent, { snap = false } = {}) {
    for (let i = 0; i < n; i++) {
      present[i] = isPresent[i] ? 1 : 0
      if (coords[i]) tgt[i].set(coords[i][0], coords[i][1], coords[i][2])
      else tgt[i].set(0, 0, 0)
      if (snap) cur[i].copy(tgt[i])
    }
    refreshFocus()
  }
  function setFocus(i, neighbours = []) { focus = i; hits = neighbours; refreshFocus() }
  function refreshFocus() {
    stars.clearFocus()
    for (let i = 0; i < n; i++) {
      if (!present[i]) { stars.dim(i, 1); continue }
      if (focus >= 0 && i !== focus && !hits.includes(i)) stars.dim(i, 0.35)
    }
    if (focus >= 0) { stars.highlight(focus, 1); for (const h of hits) stars.highlight(h, 0.5) }
  }

  const clock = new THREE.Clock()
  const tmp = new THREE.Vector3()
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime
    const k = reduced ? 1 : 1 - Math.exp(-dt * 3.2)
    for (let i = 0; i < n; i++) {
      cur[i].lerp(tgt[i], k)
      stars.setPosition(i, cur[i].x, cur[i].y, cur[i].z)
      shown[i] += (present[i] - shown[i]) * (reduced ? 1 : 1 - Math.exp(-dt * 4))
    }
    stars.tick(t, dt)
    links.forEach((l, j) => {
      const h = hits[j]
      l.visible = focus >= 0 && h != null && present[h] > 0
      if (l.visible) l.set(cur[focus], cur[h])
    })
    controls.update()
    composer.render()
    // labels: project, then place greedily (focus first, then hits, then nearest) so they don't pile up
    const cand = []
    for (let i = 0; i < n; i++) {
      const el = labelEls[i]
      const p = shown[i] > 0.05 ? toScreen(tmp.copy(cur[i]), camera, W, H) : null
      if (!p) { el.style.opacity = '0'; el.style.pointerEvents = 'none'; continue }
      const isF = i === focus, isH = hits.includes(i)
      cand.push({ i, p, isF, isH, pri: isF ? 0 : isH ? 1 : 2 + p.z })
    }
    cand.sort((a, b) => a.pri - b.pri)
    const placed = []
    for (const c of cand) {
      const el = labelEls[c.i]
      const w = c.isF ? 52 + items[c.i].word.length * 7 : 18 + items[c.i].word.length * 7, h = 18
      let y = c.p.y - 14, ok = false
      for (let tries = 0; tries < 4 && !ok; tries++) {
        ok = !placed.some((b) => Math.abs(b.x - c.p.x) < (b.w + w) / 2 && Math.abs(b.y - y) < h)
        if (!ok) y -= h
      }
      const base = focus >= 0 ? (c.isF ? 1 : c.isH ? 0.95 : 0.3) : 0.6 + (1 - Math.min(1, Math.max(0, (c.p.z - 0.96) / 0.04))) * 0.3
      const vis = ok || c.isF || c.isH
      if (vis) placed.push({ x: c.p.x, y, w })
      el.style.opacity = String(vis ? base * shown[c.i] : 0)
      el.style.pointerEvents = vis && shown[c.i] > 0.5 ? 'auto' : 'none'
      el.classList.toggle('on', c.isF)
      el.classList.toggle('hit', c.isH)
      el.style.transform = `translate(${c.p.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  return { setTargets, setFocus, pause(v) { controls.autoRotate = !v && !reduced } }
}
