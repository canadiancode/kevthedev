// Renderer, atmosphere and post stack for the Flight layout: deep-ink sky dome, exponential fog,
// a procedural grid floor that picks up coloured light pools under each machine, drifting dust, bloom.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export const BG = new THREE.Color('#0b0a09')
const FOG_DENSITY = 0.0105
export const MAX_POOLS = 10

export function createWorld(el, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  let dpr = Math.min(window.devicePixelRatio || 1, 2)
  renderer.setPixelRatio(dpr)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.domElement.setAttribute('aria-hidden', 'true')
  el.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = BG.clone()
  scene.fog = new THREE.FogExp2(BG.clone(), FOG_DENSITY)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.32
  pmrem.dispose()

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 700)
  camera.position.set(-40, 62, 96)

  const labels = new CSS2DRenderer()
  labels.domElement.className = 'labels'
  el.appendChild(labels.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.minDistance = 2.5
  controls.maxDistance = 120
  controls.maxPolarAngle = Math.PI * 0.47
  controls.target.set(-3, 0, -6)

  // ---- lights: cool moonlit key, violet rim, sky/ground bounce ----
  scene.add(new THREE.HemisphereLight(0xe4c4aa, 0x130f0e, 0.75))
  const key = new THREE.DirectionalLight(0xf7f1ea, 1.5)
  key.position.set(-20, 34, 26)
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xdbb18f, 1.1)
  rim.position.set(26, 12, -34)
  scene.add(rim)

  // ---- sky dome ----
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color('#080706') }, uHorizon: { value: new THREE.Color('#241d1a') }, uGlow: { value: new THREE.Color('#3f332e') } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uTop, uHorizon, uGlow; varying vec3 vD;
        void main(){
          float h = clamp(vD.y, -0.2, 1.);
          vec3 c = mix(uHorizon, uTop, smoothstep(0., .55, h));
          c += uGlow * pow(1. - abs(h), 9.) * (0.55 + 0.45 * smoothstep(-0.6, 0.8, -vD.z));
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)

  // ---- ground: anti-aliased two-scale grid, light pools, fog-matched falloff ----
  const pools = Array.from({ length: MAX_POOLS }, () => new THREE.Vector4(0, -100, 0, 1))
  const poolCols = Array.from({ length: MAX_POOLS }, () => new THREE.Color(0))
  const groundMat = new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color('#1a1512') },
      uLine: { value: new THREE.Color('#9f6332') },
      uFog: { value: BG.clone() },
      uDensity: { value: FOG_DENSITY },
      uPools: { value: pools },
      uPoolCols: { value: poolCols },
      uTime: { value: 0 },
    },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      #define POOLS ${MAX_POOLS}
      uniform vec3 uBase, uLine, uFog; uniform float uDensity, uTime;
      uniform vec4 uPools[POOLS]; uniform vec3 uPoolCols[POOLS];
      varying vec3 vW;
      float grid(vec2 p, float s, float w){
        vec2 q = p / s; vec2 g = abs(fract(q - .5) - .5) / fwidth(q);
        return 1. - min(min(g.x, g.y) / w, 1.);
      }
      void main(){
        vec3 c = uBase;
        float fine = grid(vW.xz, 1., 1.);
        float major = grid(vW.xz, 6., 1.25);
        float dc = length(vW - cameraPosition);
        float near = 1. - smoothstep(18., 70., dc);
        c += uLine * (fine * .07 * near + major * .22);
        // crosses at major intersections
        vec2 m = abs(fract(vW.xz / 6. - .5) - .5) * 6.;
        float crs = (1. - smoothstep(.0, .05, min(m.x, m.y))) * (1. - smoothstep(.25, .32, max(m.x, m.y)));
        c += uLine * crs * .55;
        for (int i = 0; i < POOLS; i++) {
          vec4 p = uPools[i];
          float d = length(vW.xz - p.xz);
          c += uPoolCols[i] * exp(-(d * d) / (p.w * p.w));
        }
        float f = 1. - exp(-uDensity * uDensity * dc * dc);
        gl_FragColor = vec4(mix(c, uFog, clamp(f, 0., 1.)), 1.);
      }`,
  })
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.renderOrder = -5
  scene.add(ground)

  // ---- dust motes ----
  const DUST = reduced ? 400 : 1100
  const dp = new Float32Array(DUST * 3), ds = new Float32Array(DUST)
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = (Math.random() - 0.5) * 140
    dp[i * 3 + 1] = Math.random() * 34
    dp[i * 3 + 2] = (Math.random() - 0.5) * 110 - 6
    ds[i] = Math.random()
  }
  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3))
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(ds, 1))
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: dpr }, uCol: { value: new THREE.Color('#e4c4aa') }, uMotion: { value: reduced ? 0 : 1 } },
    vertexShader: `attribute float aSeed; uniform float uTime, uPR, uMotion; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.15 + aSeed * 0.35) * uMotion, 34.);
        p.x += sin(uTime * .2 * uMotion + aSeed * 40.) * .8;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.2 + aSeed * 2.2) * uPR * (60. / -mv.z);
        vA = (0.25 + 0.75 * aSeed) * smoothstep(0., 3., p.y) * (1. - smoothstep(26., 34., p.y)) * (1. - smoothstep(60., 140., -mv.z));
      }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); gl_FragColor = vec4(uCol * a * vA * .55, 1.); }',
  })
  const dust = new THREE.Points(dustGeo, dustMat)
  dust.frustumCulled = false
  scene.add(dust)

  // ---- post ----
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.45, 0.95)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // ---- sizing; the overlay (panel/dock) is passed in as insets so the scene composes in the free area ----
  const insets = { right: 0, bottom: 0, top: 0 }
  function resize() {
    const w = el.clientWidth || window.innerWidth, h = el.clientHeight || window.innerHeight
    renderer.setSize(w, h, false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    composer.setSize(w, h)
    labels.setSize(w, h)
    const R = Math.min(insets.right, w * 0.5), B = Math.min(insets.bottom, h * 0.5), T = Math.min(insets.top, h * 0.3)
    // Shift the principal point into the centre of the free area: full frame is (w+R) × (h+B+T).
    camera.aspect = (w + R) / (h + B + T)
    camera.setViewOffset(w + R, h + B + T, R, B, w, h)
    camera.updateProjectionMatrix()
    // How much bigger things look, relative to a desktop window, in the area the overlay leaves free.
    // Shots are composed for desktop; the director pulls back by this factor so they still fit.
    const f = (h + B + T) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    const fw = w - (w >= 900 ? R : 0), fh = h - B - T
    world.fit = Math.min(3.4, Math.max(1, f / Math.max(120, Math.min(fw / 1.34, fh)) / 2.45))
    // wide subjects (opened packets, routes, the whole map) need the width more than the height
    world.fitWide = Math.min(4, Math.max(1, f / Math.max(120, Math.min(fw / 1.75, fh)) / 2.45))
  }
  function setInsets(next) { Object.assign(insets, next); resize() }
  const world = { fit: 1, fitWide: 1 }
  new ResizeObserver(resize).observe(el)
  resize()

  // ---- loop with a gentle adaptive pixel ratio ----
  const frames = []
  let last = performance.now(), elapsed = 0, acc = 0, n = 0, drops = 0
  renderer.setAnimationLoop(() => {
    const now = performance.now()
    const raw = (now - last) / 1000
    last = now
    const dt = Math.min(raw, 0.05)
    elapsed += dt
    groundMat.uniforms.uTime.value = elapsed
    dustMat.uniforms.uTime.value = elapsed
    for (const f of frames) f(dt, elapsed)
    camera.updateProjectionMatrix()
    composer.render()
    labels.render(scene, camera)
    if (!document.hidden && raw < 0.25) {
      acc += raw; n++
      if (n >= 120) {
        const avg = acc / n
        if (avg > 1 / 46 && dpr > 1 && drops < 3) {
          dpr = Math.max(1, dpr - 0.35); drops++
          renderer.setPixelRatio(dpr)
          dustMat.uniforms.uPR.value = dpr
          resize()
        }
        acc = 0; n = 0
      }
    }
  })

  return {
    renderer, scene, camera, controls, composer, bloom, labels, ground, pools, poolCols,
    onFrame: (f) => frames.push(f), setInsets, resize,
    get fit() { return world.fit },
    get fitWide() { return world.fitWide },
  }
}
