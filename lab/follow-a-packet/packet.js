// The packet: a glowing capsule with a light trail. Its protocol layers are concentric shells that
// wrap on in order (encapsulation) when it is built and peel apart side by side when it is opened.
import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { haloTexture } from './models.js'
import { LAYER_COLORS, LAYER_SLUG } from './theme.js'

const Y = new THREE.Vector3(0, 1, 0)
const shellVS = `varying vec3 vN; varying vec3 vV;
  void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`
const shellFS = `uniform vec3 uColor; uniform float uOpacity, uHi;
  varying vec3 vN; varying vec3 vV;
  void main(){
    float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2);
    vec3 c = uColor * (.05 + f * 1.05 + uHi * (.35 + f));
    gl_FragColor = vec4(c * uOpacity, 1.);
  }`

const shellGeos = []
const shellGeo = (k) => (shellGeos[k] ??= new THREE.CapsuleGeometry(0.2 + k * 0.085, 0.42 + k * 0.1, 8, 28))

export function createPacket(scene, { reduced = false } = {}) {
  const root = new THREE.Group()
  scene.add(root)

  const color = new THREE.Color('#e4c4aa')
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x14100f, emissive: color.clone(), emissiveIntensity: 2.2, metalness: 0.3, roughness: 0.25 })
  const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.4, 8, 24), coreMat)
  root.add(core)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: color.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }))
  halo.scale.setScalar(1.6)
  root.add(halo)
  const light = new THREE.PointLight(color.clone(), 5, 7, 1.8)
  root.add(light)

  // ---- tag that rides above the capsule ----
  const tagEl = document.createElement('div')
  tagEl.className = 'ptag'
  const tag = new CSS2DObject(tagEl)
  tag.position.set(0, 0.85, 0)
  root.add(tag)

  // ---- shells ----
  let shells = []
  const shellGroup = new THREE.Group()
  root.add(shellGroup)
  function setLayers(list) {
    for (const s of shells) { shellGroup.remove(s.mesh); s.mat.dispose(); s.label.element.remove(); shellGroup.remove(s.label) }
    const n = list.length
    shells = list.map((l, i) => {
      const k = n - 1 - i // outermost wire layer gets the largest shell
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(LAYER_COLORS[l.layer] ?? '#ffffff') }, uOpacity: { value: 0 }, uHi: { value: 0 } },
        vertexShader: shellVS, fragmentShader: shellFS,
      })
      const mesh = new THREE.Mesh(shellGeo(k), mat)
      mesh.renderOrder = 5 + i
      shellGroup.add(mesh)
      const el = document.createElement('div')
      el.className = `shell-label L-${LAYER_SLUG[l.layer] ?? 'x'}`
      el.innerHTML = `<b>${l.name ?? l.layer}</b>${l.sub === '' ? '' : `<span>${l.sub ?? `${l.len} B`}</span>`}`
      const label = new CSS2DObject(el)
      shellGroup.add(label)
      return { layer: l.layer, k, mesh, mat, label, el, hi: 0, hiT: 0 }
    })
  }

  // ---- trail: camera-facing ribbon through recent positions ----
  const N = reduced ? 18 : 56
  const hist = Array.from({ length: N }, () => new THREE.Vector3())
  let histCount = 0
  const tPos = new Float32Array(N * 2 * 3), tA = new Float32Array(N * 2)
  const idx = []
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  const trailGeo = new THREE.BufferGeometry()
  trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3).setUsage(THREE.DynamicDrawUsage))
  trailGeo.setAttribute('aA', new THREE.BufferAttribute(tA, 1).setUsage(THREE.DynamicDrawUsage))
  trailGeo.setIndex(idx)
  const trailMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: color.clone() } },
    vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * 2.2, 1.); }',
  })
  const trail = new THREE.Mesh(trailGeo, trailMat)
  trail.frustumCulled = false
  scene.add(trail)

  const tmp = new THREE.Vector3(), side = new THREE.Vector3(), tan = new THREE.Vector3(), view = new THREE.Vector3()
  function updateTrail(camera) {
    for (let i = 0; i < N; i++) {
      const p = hist[Math.min(i, Math.max(0, histCount - 1))]
      const pn = hist[Math.min(i + 1, Math.max(0, histCount - 1))]
      const pp = hist[Math.max(0, Math.min(i - 1, histCount - 1))]
      tan.subVectors(pp, pn)
      if (tan.lengthSq() < 1e-8) tan.set(1, 0, 0)
      tan.normalize()
      view.subVectors(camera.position, p).normalize()
      side.crossVectors(tan, view).normalize()
      const u = i / (N - 1)
      const w = 0.13 * (1 - u) * (1 - u) + 0.01
      const a = i < histCount ? (1 - u) * (1 - u) * 0.9 : 0
      tmp.copy(p).addScaledVector(side, w); tPos.set([tmp.x, tmp.y, tmp.z], i * 6)
      tmp.copy(p).addScaledVector(side, -w); tPos.set([tmp.x, tmp.y, tmp.z], i * 6 + 3)
      tA[i * 2] = a; tA[i * 2 + 1] = a
    }
    trailGeo.attributes.position.needsUpdate = true
    trailGeo.attributes.aA.needsUpdate = true
  }
  function pushTrail(p) {
    if (histCount && hist[0].distanceTo(p) > 4) histCount = 0 // a jump (scrub): don't draw a streak across the world
    if (histCount && hist[0].distanceTo(p) < 0.015) {
      // at rest: let the tail catch up so the trail fades away
      for (let i = N - 1; i > 0; i--) hist[i].lerp(hist[i - 1], 0.25)
      hist[0].copy(p)
      return
    }
    for (let i = N - 1; i > 0; i--) hist[i].copy(hist[i - 1])
    hist[0].copy(p)
    histCount = Math.min(N, histCount + 1)
  }

  // ---- per-frame state ----
  const qTravel = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), qUp = new THREE.Quaternion()
  const camRight = new THREE.Vector3(), camUp = new THREE.Vector3()
  let visible = 1, visT = 1, scale = 1

  function setColor(hex) {
    color.set(hex)
    coreMat.emissive.copy(color)
    halo.material.color.copy(color)
    light.color.copy(color)
    trailMat.uniforms.uColor.value.copy(color)
  }

  /**
   * @param s { pos, dir, wrap (0..1), peel (0..1), hiLayer, camera, dt, t, show, scale, cols }
   */
  function update(s) {
    root.position.copy(s.pos)
    visT = s.show ? 1 : 0
    visible += (visT - visible) * (1 - Math.exp(-s.dt * 8))
    scale = s.scale ?? 1
    const v = visible * scale
    core.visible = halo.visible = v > 0.01
    light.intensity = 9 * v
    halo.material.opacity = 0.55 * v * (0.85 + 0.15 * Math.sin(s.t * 6))
    pushTrail(s.pos)
    updateTrail(s.camera)
    trail.visible = v > 0.01

    if (s.dir && s.dir.lengthSq() > 1e-6) qTravel.setFromUnitVectors(Y, tmp.copy(s.dir).normalize())
    const peel = s.peel
    // capsules stand upright when opened, so the shells read as a row of envelopes
    qTmp.copy(qTravel).slerp(qUp, Math.min(1, peel * 1.4))
    core.quaternion.copy(qTmp)
    core.scale.setScalar(Math.max(0.0001, v))

    camRight.setFromMatrixColumn(s.camera.matrixWorld, 0)
    camUp.setFromMatrixColumn(s.camera.matrixWorld, 1)
    const n = shells.length
    const spacing = 1.05
    const ease = peel * peel * (3 - 2 * peel)
    shells.forEach((sh, i) => {
      // wrap: innermost first (sender builds from the payload outward)
      const order = n - 1 - i
      const appear = THREE.MathUtils.clamp(s.wrap * (n + 0.6) - order, 0, 1)
      // opened: one row, or rows of `cols` on narrow portrait screens so every envelope stays in frame
      const cols = s.cols ?? 99, rows = Math.ceil(n / cols)
      const r = Math.floor(i / cols), j = i - r * cols, m = Math.min(cols, n - r * cols)
      const off = (j - (m - 1) / 2) * spacing * ease
      const lift = rows > 1 ? (((rows - 1) / 2 - r) * 1.75 + 0.45) * ease : Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 0.18 * ease
      sh.mesh.position.copy(camRight).multiplyScalar(off).addScaledVector(camUp, lift)
      sh.mesh.quaternion.copy(qTmp)
      const grow = 1 + (1 - appear) * 0.9
      sh.mesh.scale.setScalar(grow * Math.max(0.0001, v) * (1 - ease * 0.25))
      sh.hi += ((s.hiLayer === sh.layer ? 1 : 0) - sh.hi) * (1 - Math.exp(-s.dt * 10))
      sh.mat.uniforms.uOpacity.value = appear * v * (0.55 + ease * 0.45)
      sh.mat.uniforms.uHi.value = sh.hi
      sh.label.position.copy(sh.mesh.position).addScaledVector(camUp, -(0.75 + sh.k * 0.09))
      sh.el.style.opacity = String(Math.max(0, ease * 1.15 - 0.15) * v)
      sh.el.classList.toggle('hi', sh.hi > 0.5)
    })
    // when peeled, the bare payload core sits inside the innermost shell
    if (n) core.position.copy(shells[n - 1].mesh.position)
    else core.position.set(0, 0, 0)
    halo.position.copy(core.position)
  }

  function setTag(html, show = true) {
    if (tagEl.innerHTML !== html) tagEl.innerHTML = html
    tagEl.classList.toggle('on', show && !!html)
  }

  return { root, setLayers, setColor, update, setTag, tagEl, color, get shells() { return shells } }
}
