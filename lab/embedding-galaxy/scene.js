// Embedding Galaxy: the 3D galaxy. Word stars in their t-SNE (or PCA) layout, nebula glows behind each
// constellation, chunk stars for documents, a query star, energy beams for similarity, and a flying camera.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeStars, makeBackdrop, makeNebula, toScreen } from './shared/stars.js'
import { WORDS, CLUSTERS } from './shared/corpus.js'

export const SCALE = 5
const MAX_CHUNKS = 64
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

// A glowing beam between two points: a thin additive tube with a pulse travelling along it.
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2)
function makeBeam(color) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uAlpha: { value: 0 }, uGrow: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying float vZ; void main(){ vZ = position.z; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uAlpha; uniform float uGrow; varying float vZ;
      void main(){ if (vZ > uGrow) discard;
        float pulse = pow(max(0.0, 1.0 - abs(fract(vZ * 0.9 - uTime * 0.55) - 0.5) * 6.0), 2.0);
        float ends = smoothstep(0.0, 0.08, vZ) * smoothstep(1.0, 0.9, vZ);
        float a = (0.45 + pulse * 1.1) * ends * uAlpha;
        gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const m = new THREE.Mesh(beamGeo, mat)
  m.frustumCulled = false
  m.visible = false
  m.userData.width = 0.012
  m.link = (a, b, width = m.userData.width) => {
    const d = a.distanceTo(b)
    m.position.copy(a); m.lookAt(b)
    m.scale.set(width, width, Math.max(d, 1e-4))
  }
  return m
}

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(container.clientWidth, container.clientHeight)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.outputColorSpace = THREE.SRGBColorSpace
  container.append(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x050407)
  const camera = new THREE.PerspectiveCamera(46, container.clientWidth / container.clientHeight, 0.05, 200)
  camera.position.set(2.5, 9, 26)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.rotateSpeed = 0.55
  controls.zoomSpeed = 0.8
  controls.minDistance = 1.2
  controls.maxDistance = 24
  controls.enablePan = true
  controls.autoRotate = !reduced
  controls.autoRotateSpeed = 0.18

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.85, 0.62, 0.08)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const backdrop = makeBackdrop(scene, { radius: 70, dust: 7000 })

  // ---------- word stars ----------
  const stars = makeStars(WORDS.length, { size: 120, spikes: 1 })
  WORDS.forEach((w, i) => { stars.setColor(i, CLUSTERS[w.cluster].hex); stars.setSize(i, 135 + (w.word.length % 5) * 16) })
  scene.add(stars.points)

  // nebula glows, one cluster of sprites per constellation, re-placed when the layout changes
  const nebulae = new THREE.Group(); scene.add(nebulae)
  const nebs = Object.entries(CLUSTERS).map(([k, c], ci) => {
    const g = new THREE.Group()
    for (let j = 0; j < 3; j++) { const s = makeNebula(c.hex, 2.4 + j * 0.9, ci * 3 + j + 1, 0.05 - j * 0.012); s.userData.base = s.material.opacity; g.add(s) }
    nebulae.add(g)
    return { key: k, g }
  })

  // ---------- chunk stars (documents) ----------
  const chunks = makeStars(MAX_CHUNKS, { size: 190, spikes: 1.6 })
  for (let i = 0; i < MAX_CHUNKS; i++) { chunks.setColor(i, '#e9f1ff'); chunks.setPosition(i, 0, -999, 0) }
  chunks.points.visible = false
  scene.add(chunks.points)
  // a thin halo ring around every chunk star so it reads as "a document", not a word
  const ringGeo = new THREE.RingGeometry(0.92, 1, 48)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  const rings = Array.from({ length: MAX_CHUNKS }, () => { const r = new THREE.Mesh(ringGeo, ringMat.clone()); r.visible = false; r.scale.setScalar(0.11); scene.add(r); return r })

  // ---------- query star ----------
  const query = makeStars(1, { size: 230, spikes: 2.2 })
  query.setColor(0, '#ffd27a'); query.points.visible = false
  scene.add(query.points)
  const qPos = new THREE.Vector3(), qFrom = new THREE.Vector3(), qTo = new THREE.Vector3()
  let qT = 1
  const qHalo = makeNebula('#ffcf7a', 1.4, 4, 0.0); scene.add(qHalo)

  // ---------- beams ----------
  const beams = Array.from({ length: 12 }, () => { const b = makeBeam('#ffd9a0'); scene.add(b); return b })
  const beamState = beams.map(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), on: false, grow: 0, alpha: 0, w: 0.012, delay: 0 }))
  // analogy arrows (cone heads)
  const coneGeo = new THREE.ConeGeometry(1, 2.6, 18).rotateX(Math.PI / 2)
  const heads = beams.map(() => { const m = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); return m })

  // ---------- layout & motion ----------
  const cur = WORDS.map(() => new THREE.Vector3()), tgt = WORDS.map(() => new THREE.Vector3())
  const chunkCur = [], chunkTgt = []
  let chunkCount = 0
  let layoutT = 1, layoutFrom = []
  function setLayout(coords, { instant = false } = {}) {
    layoutFrom = cur.map((v) => v.clone())
    coords.forEach((c, i) => tgt[i].set(c[0] * SCALE, c[1] * SCALE, c[2] * SCALE))
    if (instant) { tgt.forEach((t, i) => cur[i].copy(t)); layoutT = 1 } else layoutT = 0
    placeNebulae()
  }
  function placeNebulae() {
    for (const n of nebs) {
      const idx = WORDS.filter((w) => w.cluster === n.key).map((w) => w.id)
      const c = new THREE.Vector3(); idx.forEach((i) => c.add(tgt[i])); c.divideScalar(idx.length)
      let spread = 0; idx.forEach((i) => { spread = Math.max(spread, tgt[i].distanceTo(c)) })
      n.g.userData.target = c
      n.g.userData.spread = spread
      n.g.children.forEach((s, j) => { s.userData.off = new THREE.Vector3(Math.sin(j * 2.1) * 0.35, Math.cos(j * 1.3) * 0.25, Math.sin(j * 0.7) * 0.3).multiplyScalar(spread * 0.6); s.userData.size = Math.max(2.2, spread * (2.1 + j * 0.6)) })
    }
  }
  function clusterCentre(key) { return nebs.find((n) => n.key === key)?.g.userData.target?.clone() ?? new THREE.Vector3() }

  function setChunks(list) {
    chunkCount = Math.min(list.length, MAX_CHUNKS)
    for (let i = 0; i < MAX_CHUNKS; i++) {
      if (i < chunkCount) {
        const p = list[i].pos
        chunkTgt[i] = new THREE.Vector3(p[0] * SCALE, p[1] * SCALE, p[2] * SCALE)
        // fly in from far away, staggered
        chunkCur[i] = new THREE.Vector3(0, 0, 0).add(new THREE.Vector3((Math.random() - 0.5) * 2, 6 + Math.random() * 3, 8))
        chunkCur[i].userData = { delay: i * 0.045 }
        rings[i].visible = true
      } else { chunks.setPosition(i, 0, -999, 0); rings[i].visible = false }
    }
    chunkFlyT = 0
  }
  let chunkFlyT = 1
  function showChunks(on) { chunks.points.visible = on; for (let i = 0; i < chunkCount; i++) rings[i].visible = on }

  // ---------- query star ----------
  function setQuery(pos, { fromCamera = true } = {}) {
    if (!pos) { query.points.visible = false; qHalo.material.opacity = 0; return }
    qTo.set(pos[0] * SCALE, pos[1] * SCALE, pos[2] * SCALE)
    if (fromCamera && !reduced) { qFrom.copy(camera.position).lerp(controls.target, 0.25); qT = 0 } else { qFrom.copy(qTo); qT = 1 }
    query.points.visible = true
  }

  // ---------- beams API ----------
  function clearBeams() { beamState.forEach((s) => { s.on = false }) ; heads.forEach((h) => { h.visible = false })}
  function setBeams(list) {
    clearBeams()
    list.forEach((l, i) => {
      if (i >= beams.length) return
      const s = beamState[i]
      s.on = true; s.grow = 0; s.alpha = 0; s.w = l.width ?? 0.012; s.delay = l.delay ?? i * 0.08
      s.from = l.from; s.to = l.to; s.arrow = !!l.arrow
      beams[i].material.uniforms.uColor.value.set(l.color ?? '#ffd9a0')
      heads[i].material.color.set(l.color ?? '#ffd9a0')
    })
  }
  // endpoints are resolved every frame so beams follow moving stars
  const resolve = (ref, out) => {
    if (ref === 'query') return out.copy(qPos)
    if (typeof ref === 'number') return out.copy(cur[ref])
    if (typeof ref === 'string' && ref[0] === 'c') return out.copy(chunkCur[+ref.slice(1)] ?? out.set(0, 0, 0))
    if (Array.isArray(ref)) return out.set(ref[0] * SCALE, ref[1] * SCALE, ref[2] * SCALE)
    if (ref?.isVector3) return out.copy(ref)
    return out.set(0, 0, 0)
  }

  // ---------- camera flights ----------
  let fly = null
  let nebK = 1
  function flyTo(target, distance = 4, { dir = null, dur = 1.6 } = {}) {
    const t = target.clone()
    const d = dir ? dir.clone().normalize() : camera.position.clone().sub(controls.target).normalize()
    const endPos = t.clone().add(d.multiplyScalar(distance))
    fly = { t0: performance.now(), dur: reduced ? 0.01 : dur * 1000, fromPos: camera.position.clone(), fromTgt: controls.target.clone(), toPos: endPos, toTgt: t }
  }
  const ease = (x) => 1 - Math.pow(1 - x, 4)
  // fly so that every point in the list is in view
  function frameAll(points, { min = 3, pad = 2.5, dur = 1.6 } = {}) {
    const c = new THREE.Vector3(); points.forEach((p) => c.add(p)); c.divideScalar(points.length)
    const r = Math.max(...points.map((p) => p.distanceTo(c)))
    flyTo(c, Math.max(min, r * pad), { dur })
  }

  // ---------- picking ----------
  const ray = new THREE.Raycaster()
  ray.params.Points.threshold = 0.18
  const ndc = new THREE.Vector2()
  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect()
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const targets = [stars.points]; if (chunks.points.visible) targets.push(chunks.points)
    const hits = ray.intersectObjects(targets, false)
    if (!hits.length) return null
    // prefer the hit closest to the ray, not the first along it
    hits.sort((a, b) => a.distanceToRay - b.distanceToRay)
    const h = hits[0]
    if (h.object === chunks.points) return h.index < chunkCount ? { kind: 'chunk', i: h.index } : null
    return { kind: 'word', i: h.index }
  }

  // ---------- loop ----------
  let last = performance.now(), t = 0, running = true
  const A = new THREE.Vector3(), B = new THREE.Vector3()
  const listeners = new Set()
  function frame(now) {
    if (!running) return
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
    if (fly) {
      const k = Math.min(1, (now - fly.t0) / fly.dur), e = ease(k)
      camera.position.lerpVectors(fly.fromPos, fly.toPos, e)
      controls.target.lerpVectors(fly.fromTgt, fly.toTgt, e)
      if (k >= 1) fly = null
    }
    controls.update()
    // layout morph
    if (layoutT < 1) {
      layoutT = Math.min(1, layoutT + dt / (reduced ? 0.01 : 1.8))
      const e = ease(layoutT)
      for (let i = 0; i < cur.length; i++) cur[i].lerpVectors(layoutFrom[i], tgt[i], e)
    }
    for (let i = 0; i < cur.length; i++) {
      // a slow breathing drift so the galaxy feels alive
      const dx = reduced ? 0 : Math.sin(t * 0.3 + i) * 0.012, dy = reduced ? 0 : Math.cos(t * 0.27 + i * 1.3) * 0.012
      stars.setPosition(i, cur[i].x + dx, cur[i].y + dy, cur[i].z)
    }
    for (const n of nebs) {
      const c = n.g.userData.target; if (!c) continue
      n.g.children.forEach((s) => { s.material.opacity += (s.userData.base * nebK - s.material.opacity) * 0.05; s.position.lerp(c.clone().add(s.userData.off), 0.05); const sz = s.scale.x + (s.userData.size - s.scale.x) * 0.05; s.scale.setScalar(sz) })
    }
    // chunk fly-in
    if (chunkCount) {
      chunkFlyT += dt
      for (let i = 0; i < chunkCount; i++) {
        const c = chunkCur[i], d = c.userData?.delay ?? 0
        if (chunkFlyT > d) c.lerp(chunkTgt[i], 1 - Math.exp(-dt * (reduced ? 60 : 3.2)))
        chunks.setPosition(i, c.x, c.y, c.z)
        rings[i].position.copy(c); rings[i].quaternion.copy(camera.quaternion)
        rings[i].material.opacity = chunks.points.visible ? 0.28 + 0.6 * (chunks.geo.attributes.aHi.array[i]) : 0
      }
    }
    // query star
    if (query.points.visible) {
      if (qT < 1) { qT = Math.min(1, qT + dt / 1.2) }
      const e = ease(qT)
      qPos.lerpVectors(qFrom, qTo, e)
      query.setPosition(0, qPos.x, qPos.y, qPos.z)
      qHalo.position.copy(qPos)
      qHalo.material.opacity += ((qT >= 1 ? 0.24 : 0.1) - qHalo.material.opacity) * 0.08
      qHalo.scale.setScalar(1.1 + Math.sin(t * 2) * 0.08)
    }
    // beams wait for the query star to land
    beamState.forEach((s, i) => {
      const b = beams[i]
      if (!s.on) { s.alpha += (0 - s.alpha) * 0.15; if (s.alpha < 0.01) { b.visible = false; heads[i].visible = false } }
      else if (qT >= 1 || s.from !== 'query') { s.delay -= dt; if (s.delay <= 0) { s.grow = Math.min(1, s.grow + dt * 1.4); s.alpha += (1 - s.alpha) * 0.1 } }
      if (s.alpha < 0.01) return
      resolve(s.from, A); resolve(s.to, B)
      if (s.arrow) { const dir = B.clone().sub(A); const L = dir.length(); B.copy(A).add(dir.multiplyScalar(Math.max(0, (L - 0.16) / L))) }
      b.visible = true
      b.link(A, B, s.w)
      b.material.uniforms.uTime.value = t
      b.material.uniforms.uAlpha.value = s.alpha
      b.material.uniforms.uGrow.value = ease(s.grow)
      const h = heads[i]
      if (s.arrow && s.grow > 0.95) {
        h.visible = true; h.position.copy(B); h.lookAt(B.clone().add(B.clone().sub(A)))
        h.scale.setScalar(0.035); h.material.opacity = s.alpha * 0.9
      } else h.visible = false
    })
    stars.tick(t, dt); chunks.tick(t, dt); query.tick(t, dt)
    backdrop.rotation.y += dt * 0.002
    composer.render()
    for (const f of listeners) f(t, dt)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) { last = performance.now(); requestAnimationFrame(frame) } })

  function resize() {
    const w = container.clientWidth, h = container.clientHeight
    renderer.setSize(w, h); composer.setSize(w, h); bloom.setSize(w, h)
    camera.aspect = w / h
    // keep the galaxy centred in the space left of the side panel, not behind it
    const panel = document.getElementById('panel')
    const pw = w > 860 && panel ? panel.offsetWidth + 18 : 0
    if (pw) camera.setViewOffset(w, h, pw / 2, 0, w, h); else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    stars.resize(h); chunks.resize(h); query.resize(h)
  }
  addEventListener('resize', resize); resize()

  const v = new THREE.Vector3()
  return {
    renderer, camera, controls, stars, chunks, query,
    setLayout, setChunks, showChunks, setQuery, setBeams, clearBeams, flyTo, frame: frameAll, pick, clusterCentre,
    wordPos: (i) => cur[i].clone(),
    wordTarget: (i) => tgt[i].clone(),
    chunkPos: (i) => (chunkTgt[i] ?? new THREE.Vector3()).clone(),
    queryPos: () => qTo.clone(),
    screen(p) { return toScreen(p, camera, container.clientWidth, container.clientHeight) },
    screenOfWord(i) { v.copy(cur[i]); return toScreen(v, camera, container.clientWidth, container.clientHeight) },
    screenOfChunk(i) { const c = chunkCur[i]; return c ? toScreen(c, camera, container.clientWidth, container.clientHeight) : null },
    screenOfQuery() { return query.points.visible ? toScreen(qPos, camera, container.clientWidth, container.clientHeight) : null },
    camDist: (p) => camera.position.distanceTo(p),
    onFrame: (f) => listeners.add(f),
    setBloom: (s) => { bloom.strength = s },
    dimNebulae: (on) => { nebK = on ? 0.35 : 1 },
    vec3: (x, y, z) => new THREE.Vector3(x, y, z),
  }
}
