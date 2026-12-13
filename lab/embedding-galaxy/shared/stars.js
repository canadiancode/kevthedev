// Photographic-looking stars for Three.js, shared by all three MVPs.
// - makeStars(): the "data" stars (one per word/chunk): hot core, soft halo, diffraction spikes, gentle twinkle,
//   and per-star highlight / dim so the UI can spotlight search results.
// - makeBackdrop(): deep-space dust, a faint galactic band and coloured nebula clouds behind each constellation.
import * as THREE from 'three'

const VERT = /* glsl */`
  attribute float aSize;
  attribute float aHi;     // 0..1 spotlight
  attribute float aDim;    // 0..1 fade out
  attribute float aSeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPx;       // device pixel ratio * viewport scale
  uniform float uScale;
  varying vec3 vColor;
  varying float vHi;
  varying float vDim;
  varying float vTw;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.86 + 0.14 * sin(uTime * (0.7 + aSeed * 1.9) + aSeed * 40.0);
    vTw = tw;
    vColor = aColor;
    vHi = aHi;
    vDim = aDim;
    float s = aSize * (1.0 + aHi * 0.9) * mix(1.0, 0.55, aDim);
    gl_PointSize = clamp(s * uScale * uPx / -mv.z, 1.5, 220.0);
  }
`
const FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vHi;
  varying float vDim;
  varying float vTw;
  uniform float uSpikes;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float core = exp(-r * r * 60.0);
    float inner = exp(-r * r * 14.0);
    float halo = exp(-r * 4.2) * 0.42;
    // four-point diffraction spikes, like a telescope's secondary-mirror vanes
    float sp = (exp(-abs(p.x) * 46.0) * (1.0 - smoothstep(0.0, 1.0, abs(p.y)))
             + exp(-abs(p.y) * 46.0) * (1.0 - smoothstep(0.0, 1.0, abs(p.x)))) * uSpikes * (0.35 + vHi * 0.9);
    float a = (core * 1.25 + inner * 0.55 + halo + sp * 0.55) * vTw;
    vec3 white = vec3(1.0, 0.98, 0.95);
    vec3 col = mix(vColor, white, clamp(core * 0.95 + vHi * 0.15, 0.0, 1.0));
    a *= mix(1.0, 0.16, vDim);
    a *= 1.0 - smoothstep(0.82, 1.0, r);
    gl_FragColor = vec4(col * a, a);
  }
`

export function makeStars(count, { size = 22, spikes = 1 } = {}) {
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3)
  const sz = new Float32Array(count).fill(size), hi = new Float32Array(count), dim = new Float32Array(count), seed = new Float32Array(count)
  for (let i = 0; i < count; i++) seed[i] = Math.random()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1))
  geo.setAttribute('aHi', new THREE.BufferAttribute(hi, 1))
  geo.setAttribute('aDim', new THREE.BufferAttribute(dim, 1))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 2) }, uScale: { value: 1 }, uSpikes: { value: spikes } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  // smooth per-star animation targets; call stars.tick(dt) each frame
  const tHi = new Float32Array(count), tDim = new Float32Array(count)
  const api = {
    points, geo, mat, count,
    setPosition(i, x, y, z) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; geo.attributes.position.needsUpdate = true },
    getPosition(i, out = new THREE.Vector3()) { return out.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) },
    setColor(i, hex) { const c = new THREE.Color(hex); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; geo.attributes.aColor.needsUpdate = true },
    setSize(i, s) { sz[i] = s; geo.attributes.aSize.needsUpdate = true },
    highlight(i, v) { tHi[i] = v },
    dim(i, v) { tDim[i] = v },
    clearFocus() { tHi.fill(0); tDim.fill(0) },
    tick(t, dt) {
      mat.uniforms.uTime.value = t
      const k = 1 - Math.exp(-dt * 7)
      let ch = false
      for (let i = 0; i < count; i++) {
        const a = hi[i] + (tHi[i] - hi[i]) * k, b = dim[i] + (tDim[i] - dim[i]) * k
        if (Math.abs(a - hi[i]) > 1e-4 || Math.abs(b - dim[i]) > 1e-4) ch = true
        hi[i] = a; dim[i] = b
      }
      if (ch) { geo.attributes.aHi.needsUpdate = true; geo.attributes.aDim.needsUpdate = true }
    },
    resize(h) { mat.uniforms.uScale.value = h / 900 },
  }
  return api
}

// Soft cloudy texture for nebulae, drawn once into a canvas.
function nebulaTexture(seed = 1) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S
  const g = cv.getContext('2d')
  let s = seed
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  for (let i = 0; i < 70; i++) {
    const x = S / 2 + (r() - 0.5) * S * 0.62, y = S / 2 + (r() - 0.5) * S * 0.62, rad = S * (0.06 + r() * 0.2)
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    const a = 0.05 + r() * 0.08
    grd.addColorStop(0, `rgba(255,255,255,${a})`); grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd; g.fillRect(0, 0, S, S)
  }
  // fade the edge to nothing
  const fade = g.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S / 2)
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)')
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Background: a sphere of faint dust stars + a galactic band, and nebula sprites you place per cluster.
export function makeBackdrop(scene, { radius = 40, dust = 5000, band = true } = {}) {
  const group = new THREE.Group()
  const n = dust, p = new Float32Array(n * 3), c = new Float32Array(n * 3), sz = new Float32Array(n)
  const tints = [[1, 0.86, 0.72], [0.78, 0.86, 1], [1, 1, 1], [1, 0.95, 0.85]]
  for (let i = 0; i < n; i++) {
    let x, y, z
    const inBand = band && Math.random() < 0.55
    const u = Math.random() * Math.PI * 2
    const v = inBand ? (Math.random() - 0.5) * 0.36 * (Math.random() < 0.5 ? 1 : Math.random()) : Math.acos(2 * Math.random() - 1) - Math.PI / 2
    x = Math.cos(v) * Math.cos(u); y = Math.sin(v); z = Math.cos(v) * Math.sin(u)
    // tilt the band
    const ty = y * 0.92 + x * 0.38, tx = x * 0.92 - y * 0.38
    const rr = radius * (0.85 + Math.random() * 0.3)
    p[i * 3] = tx * rr; p[i * 3 + 1] = ty * rr; p[i * 3 + 2] = z * rr
    const t = tints[(Math.random() * tints.length) | 0], b = 0.25 + Math.pow(Math.random(), 3) * 0.9
    c[i * 3] = t[0] * b; c[i * 3 + 1] = t[1] * b; c[i * 3 + 2] = t[2] * b
    sz[i] = 0.6 + Math.pow(Math.random(), 6) * 2.6
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1))
  const m = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uPx; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uPx; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 q = gl_PointCoord*2.0-1.0; float a = exp(-dot(q,q)*3.5); gl_FragColor = vec4(vC*a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const pts = new THREE.Points(g, m)
  pts.frustumCulled = false
  group.add(pts)

  if (band) {
    // a broad, faint glow along the band using a few large sprites
    const tex = nebulaTexture(11)
    for (let i = 0; i < 26; i++) {
      const u = (i / 26) * Math.PI * 2
      const x = Math.cos(u), z = Math.sin(u)
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: i % 3 ? 0x6d5a4a : 0x3e4a66, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }))
      s.position.set((x * 0.92) * radius * 0.9, (x * 0.38) * radius * 0.9, z * radius * 0.9)
      s.scale.setScalar(radius * 0.7)
      group.add(s)
    }
  }
  scene.add(group)
  return group
}

const nebTex = []
export function makeNebula(color, size = 1, seed = 1, opacity = 0.32) {
  if (!nebTex[seed % 5]) nebTex[seed % 5] = nebulaTexture(seed * 97 + 13)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex[seed % 5], color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }))
  s.scale.setScalar(size)
  s.material.rotation = seed * 1.7
  return s
}

// A soft glowing line (for similarity links). Width in world units is faked with opacity; good enough at our scale.
export function makeLink(color = 0xffffff, opacity = 0.7) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
  const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })
  const l = new THREE.Line(g, m)
  l.frustumCulled = false
  l.set = (a, b) => { const p = g.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true }
  return l
}

// Project a world position to CSS pixels in a container (for DOM labels). Returns null when behind the camera.
const _v = new THREE.Vector3()
export function toScreen(pos, camera, w, h) {
  _v.copy(pos).project(camera)
  if (_v.z > 1) return null
  return { x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h, z: _v.z }
}
