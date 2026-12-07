// The machines of the journey, each a small sculpture built from primitives. Geometries and materials
// are cached and shared; every builder returns { group, anchor, focus, radius, update(t, act) } in local space.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SITE } from './shared/journey.js'

// ---------- layout: world positions (x, z), dais radius and the camera's preferred view of each machine ----------
// shot: az (radians from +z toward +x), el (radians above the horizon), dist (world units)
export const LAYOUT = {
  laptop: { pos: [-31, 7], yaw: 0.42, dais: 3.1, shot: { az: 0.42, el: 0.36, dist: 7.5 } },
  router: { pos: [-22, 1.5], yaw: -0.25, dais: 2.6, shot: { az: 0.2, el: 0.42, dist: 7.2 } },
  isp: { pos: [-11, -4], yaw: 0.12, dais: 4.4, shot: { az: 0.38, el: 0.26, dist: 17 } },
  ixp: { pos: [0.5, 0], yaw: 0, dais: 5.8, shot: { az: -0.95, el: 0.36, dist: 12 } },
  resolver: { pos: [10, -9], yaw: -0.1, dais: 3.2, shot: { az: 0.3, el: 0.22, dist: 12.5 } },
  root: { pos: [5, -25], yaw: 0.18, dais: 0, plinth: 4.6, shot: { az: 0.22, el: 0.16, dist: 10 } },
  tld: { pos: [13.5, -22.5], yaw: 0.0, dais: 0, plinth: 3.0, shot: { az: 0.15, el: 0.18, dist: 9.5 } },
  auth: { pos: [22, -19], yaw: -0.2, dais: 0, plinth: 1.5, shot: { az: 0.05, el: 0.2, dist: 9.5 } },
  edge: { pos: [15, 9.5], yaw: -0.35, dais: 5.6, shot: { az: -0.32, el: 0.26, dist: 15 } },
}

// ---------- shared materials ----------
export const MAT = {
  alu: new THREE.MeshStandardMaterial({ color: 0xe7cab2, metalness: 0.9, roughness: 0.27 }),
  graphite: new THREE.MeshStandardMaterial({ color: 0x2e2521, metalness: 0.55, roughness: 0.42 }),
  ink: new THREE.MeshStandardMaterial({ color: 0x161210, metalness: 0.35, roughness: 0.55 }),
  slate: new THREE.MeshStandardMaterial({ color: 0x57371c, metalness: 0.25, roughness: 0.62 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x181412, metalness: 0.92, roughness: 0.1 }),
  key: new THREE.MeshStandardMaterial({ color: 0x211b18, metalness: 0.2, roughness: 0.58 }),
  dais: new THREE.MeshStandardMaterial({ color: 0x1b1613, metalness: 0.7, roughness: 0.32 }),
  satin: new THREE.MeshStandardMaterial({ color: 0x643f20, metalness: 0.8, roughness: 0.34 }),
}

const glowCache = new Map()
/** Emissive-looking unlit material whose colour can exceed 1 so it feeds the bloom pass. */
export function glow(hex, k = 3, opts = {}) {
  const id = `${hex}|${k}|${JSON.stringify(opts)}`
  if (!glowCache.has(id)) glowCache.set(id, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), ...opts }))
  return glowCache.get(id)
}
const geoCache = new Map()
function rbox(w, h, d, r = 0.06, seg = 3) {
  const id = `rb${w}|${h}|${d}|${r}|${seg}`
  if (!geoCache.has(id)) geoCache.set(id, new RoundedBoxGeometry(w, h, d, seg, r))
  return geoCache.get(id)
}
function box(w, h, d) {
  const id = `b${w}|${h}|${d}`
  if (!geoCache.has(id)) geoCache.set(id, new THREE.BoxGeometry(w, h, d))
  return geoCache.get(id)
}
function cyl(rt, rb, h, seg = 24, open = false) {
  const id = `c${rt}|${rb}|${h}|${seg}|${open}`
  if (!geoCache.has(id)) geoCache.set(id, new THREE.CylinderGeometry(rt, rb, h, seg, 1, open))
  return geoCache.get(id)
}
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m }

// ---------- canvas helpers ----------
export function textTexture(lines, { w = 1024, h = 256, bg = null, pad = 40 } = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h) }
  for (const l of lines) {
    g.font = l.font
    g.fillStyle = l.color
    g.textAlign = l.align ?? 'center'
    g.textBaseline = 'middle'
    if (l.spacing) g.letterSpacing = l.spacing
    g.fillText(l.text, l.align === 'left' ? pad : l.align === 'right' ? w - pad : w / 2, l.y)
    g.letterSpacing = '0px'
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

let blobTex
function blobTexture() {
  if (blobTex) return blobTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(0,0,0,0.85)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128)
  blobTex = new THREE.CanvasTexture(c)
  return blobTex
}
let haloTex
export function haloTexture() {
  if (haloTex) return haloTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.18, 'rgba(255,255,255,0.45)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.08)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128)
  haloTex = new THREE.CanvasTexture(c)
  return haloTex
}

function windowsTexture() {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = '#181412'; g.fillRect(0, 0, 256, 512)
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let y = 10; y < 500; y += 18) {
    for (let x = 10; x < 246; x += 20) {
      const v = r()
      g.fillStyle = v > 0.72 ? '#ffd9a0' : v > 0.5 ? '#e0bc9e' : v > 0.4 ? '#764925' : '#231c19'
      g.globalAlpha = v > 0.5 ? 0.55 + r() * 0.45 : 1
      g.fillRect(x, y, 13, 9)
    }
  }
  g.globalAlpha = 1
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ---------- blinking server-LED field (one shared shader; instanced or not) ----------
const ledUniforms = { uTime: { value: 0 } }
function ledMaterial({ grid = [4, 24], tint = '#90d898', boost = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: ledUniforms.uTime, uGrid: { value: new THREE.Vector2(...grid) }, uTint: { value: new THREE.Color(tint) }, uBoost: { value: boost } },
    vertexShader: `varying vec2 vUv; varying float vSeed;
      void main(){
        vUv = uv;
        #ifdef USE_INSTANCING
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
          vSeed = fract(dot((modelMatrix * instanceMatrix[3]).xyz, vec3(0.1031, 0.1137, 0.0973)) * 13.7);
        #else
          vec4 w = modelMatrix * vec4(position, 1.);
          vSeed = fract(dot(modelMatrix[3].xyz, vec3(0.1031, 0.1137, 0.0973)) * 13.7);
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float uTime, uBoost; uniform vec2 uGrid; uniform vec3 uTint;
      varying vec2 vUv; varying float vSeed;
      float h(vec2 p){ p = fract(p * vec2(0.1031, 0.1030) + vSeed); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      void main(){
        vec2 g = vUv * uGrid; vec2 c = floor(g); vec2 f = fract(g) - .5;
        float unit = step(.1, fract(g.y * .5 + .05));
        vec3 col = vec3(.012, .016, .026) + vec3(.012, .016, .024) * unit;
        float r = h(c);
        float present = step(.22, h(c + 7.3));
        float rate = 1.5 + floor(r * 7.);
        float on = step(.42, h(c + floor(uTime * rate + r * 10.)));
        float led = smoothstep(.26, .1, length(f * vec2(1.25, 2.4)));
        vec3 lc = r < .68 ? vec3(.3, 1., .55) : r < .9 ? vec3(1., .68, .22) : vec3(.35, .65, 1.);
        lc = mix(lc, uTint, .3);
        col += lc * led * on * present * (2.2 + uBoost);
        gl_FragColor = vec4(col, 1.);
      }`,
  })
}

// ---------- shared furniture: the dais every machine stands on ----------
function dais(radius, accent) {
  const g = new THREE.Group()
  g.add(mesh(cyl(radius, radius * 1.03, 0.16, 72), MAT.dais, 0, 0.08, 0))
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(2.2), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.05, radius, 128), ringMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.162
  g.add(ring)
  const inner = new THREE.Mesh(new THREE.RingGeometry(radius * 0.62, radius * 0.62 + 0.015, 128), ringMat)
  inner.rotation.x = -Math.PI / 2
  inner.position.y = 0.162
  g.add(inner)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.7, radius * 1.7), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.6 }))
  blob.rotation.x = -Math.PI / 2
  blob.position.y = 0.164
  g.add(blob)
  return { group: g, ringMat }
}

function port(accent) {
  const g = new THREE.Group()
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8), glow(accent, 4)))
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: new THREE.Color(accent), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }))
  sp.scale.setScalar(0.9)
  g.add(sp)
  return g
}

// ===================================================================================================
// Laptop: aluminium unibody, real key grid, lid on a hinge, a live browser on screen.
// ===================================================================================================
function laptop(accent) {
  const g = new THREE.Group()
  g.add(mesh(rbox(3.3, 0.13, 2.3, 0.06), MAT.alu, 0, 0.065, 0))
  const deck = mesh(new THREE.PlaneGeometry(2.96, 1.1), MAT.ink, 0, 0.1305, -0.33)
  deck.rotation.x = -Math.PI / 2
  g.add(deck)
  const keys = new THREE.InstancedMesh(rbox(0.178, 0.03, 0.17, 0.025, 2), MAT.key, 14 * 5 + 1)
  const m4 = new THREE.Matrix4()
  let k = 0
  for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
    if (r === 4 && c > 3 && c < 10) continue
    m4.makeTranslation(-1.38 + c * 0.212, 0.14, -0.8 + r * 0.205)
    keys.setMatrixAt(k++, m4)
  }
  m4.compose(new THREE.Vector3(0, 0.14, -0.8 + 4 * 0.205), new THREE.Quaternion(), new THREE.Vector3(6.6, 1, 1))
  keys.setMatrixAt(k++, m4)
  keys.count = k
  g.add(keys)
  // keyboard backlight seeping between the keys
  const kb = mesh(new THREE.PlaneGeometry(2.9, 1.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(0.35), transparent: true, opacity: 0.5, depthWrite: false }), 0, 0.132, -0.38)
  kb.rotation.x = -Math.PI / 2
  g.add(kb)
  g.add(mesh(rbox(1.25, 0.012, 0.74, 0.03, 2), MAT.glass, 0, 0.132, 0.66))

  const hinge = new THREE.Group()
  hinge.position.set(0, 0.13, -1.12)
  hinge.rotation.x = -0.27
  g.add(hinge)
  hinge.add(mesh(rbox(3.3, 2.18, 0.065, 0.05), MAT.alu, 0, 1.09, 0))
  hinge.add(mesh(new THREE.PlaneGeometry(3.24, 2.12), MAT.ink, 0, 1.09, 0.035))
  hinge.add(mesh(cyl(0.05, 0.05, 2.6, 16), MAT.satin, 0, 0, 0).rotateZ(Math.PI / 2))

  // screen
  const canvas = document.createElement('canvas')
  canvas.width = 1024; canvas.height = 652
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1, 1, 1).multiplyScalar(0.92) })
  const screen = mesh(new THREE.PlaneGeometry(3.06, 1.95), screenMat, 0, 1.11, 0.037)
  hinge.add(screen)
  const spill = new THREE.PointLight(0xe7cbb5, 2.2, 5, 2)
  spill.position.set(0, 0.9, 0.9)
  hinge.add(spill)
  const ctx = canvas.getContext('2d')
  let lastKey = '', lastState = { mode: 'idle' }
  const setScreen = (state) => {
    const key = JSON.stringify(state)
    if (key === lastKey) return
    lastKey = key
    lastState = state
    drawBrowser(ctx, state)
    tex.needsUpdate = true
  }
  setScreen(lastState)
  // web fonts arrive after first paint: redraw once they are ready
  document.fonts?.ready.then(() => { lastKey = ''; setScreen(lastState) })

  return {
    group: g, anchor: new THREE.Vector3(0, 0.95, 0.35), focus: new THREE.Vector3(0, 0.85, -0.3), radius: 2.4,
    screen, setScreen,
    update() {},
  }
}

// A browser window drawn on a canvas: tab strip, toolbar, address field, progress line, status bubble, page.
function drawBrowser(g, s) {
  const W = 1024, H = 652
  g.fillStyle = '#181412'; g.fillRect(0, 0, W, H)
  // tab strip
  g.fillStyle = '#241d1a'; g.fillRect(0, 0, W, 52)
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(28 + i * 24, 26, 7, 0, Math.PI * 2); g.fill() })
  g.fillStyle = '#181412'
  roundRect(g, 108, 10, 260, 42, 10); g.fill()
  g.font = '500 17px "Inter Tight", system-ui, sans-serif'
  g.fillStyle = '#eadcc9'
  g.textBaseline = 'middle'
  const tabTitle = s.mode === 'paint' && s.paint > 0.25 ? 'KevTheDev' : s.mode === 'idle' || s.mode === 'typing' ? 'New Tab' : SITE
  if (s.mode === 'loading' || (s.mode === 'paint' && s.paint <= 0.25)) {
    g.strokeStyle = '#e0ba9b'; g.lineWidth = 3
    const a = (s.spin ?? 0) * Math.PI * 2
    g.beginPath(); g.arc(134, 31, 8, a, a + Math.PI * 1.4); g.stroke()
  } else {
    g.fillStyle = s.mode === 'paint' ? '#e4c4aa' : '#8d582d'
    roundRect(g, 126, 23, 16, 16, 4); g.fill()
  }
  g.fillStyle = '#eadcc9'
  g.fillText(tabTitle, 154, 32)
  // toolbar
  g.fillStyle = '#181412'; g.fillRect(0, 52, W, 54)
  g.fillStyle = '#a96a36'
  g.font = '600 22px "Inter Tight", system-ui, sans-serif'
  g.fillText('‹   ›   ↻', 22, 80)
  g.fillStyle = '#2e2521'
  roundRect(g, 150, 62, W - 190, 36, 18); g.fill()
  // address
  const typed = s.mode === 'typing' ? SITE.slice(0, Math.max(0, Math.round((s.typed ?? 1) * SITE.length))) : s.mode === 'idle' ? '' : SITE
  g.font = '500 18px "JetBrains Mono", ui-monospace, monospace'
  if (s.mode !== 'idle' && s.mode !== 'typing') {
    // padlock
    g.strokeStyle = '#dcb28f'; g.lineWidth = 2.2
    g.beginPath(); g.arc(178, 76, 5.5, Math.PI, 0); g.stroke()
    g.fillStyle = '#dcb28f'; roundRect(g, 170, 76, 16, 12, 2.5); g.fill()
    g.fillStyle = '#f8f3ec'; g.fillText(typed, 198, 81)
  } else {
    g.fillStyle = typed ? '#f8f3ec' : '#a96a36'
    g.fillText(typed || 'Search or type a URL', 172, 81)
    if (s.mode === 'typing') {
      const x = 172 + g.measureText(typed).width + 2
      g.fillStyle = '#e4c4aa'; g.fillRect(x, 68, 2, 26)
    }
  }
  // progress line
  if (s.mode === 'loading' || s.mode === 'paint') {
    const p = Math.min(1, s.progress ?? 0)
    if (p < 1) {
      g.fillStyle = '#2e2521'; g.fillRect(0, 104, W, 3)
      const grd = g.createLinearGradient(0, 0, W * p, 0)
      grd.addColorStop(0, '#d09769'); grd.addColorStop(1, '#e4c4aa')
      g.fillStyle = grd; g.fillRect(0, 104, W * p, 3)
    }
  }
  // content
  const top = 107
  g.fillStyle = '#14100f'; g.fillRect(0, top, W, H - top)
  // before the page paints, the content area shows the address big and centred, so it reads even
  // when the laptop is small on screen (phones)
  if (s.mode === 'idle' || s.mode === 'typing' || s.mode === 'loading' || (s.mode === 'paint' && s.paint <= 0)) heroAddress(g, s, typed, top, W, H)
  if (s.mode === 'paint' && s.paint > 0) {
    g.save()
    g.beginPath(); g.rect(0, top, W, (H - top) * Math.min(1, s.paint * 1.25)); g.clip()
    paintPage(g, top, W, H)
    g.restore()
  }
  if (s.status && s.mode === 'paint' && s.paint > 0) {
    g.font = '500 15px "Inter Tight", system-ui, sans-serif'
    const tw = g.measureText(s.status).width
    g.fillStyle = '#2e2521'; roundRect(g, 0, H - 34, tw + 28, 34, 0); g.fill()
    g.fillStyle = '#e6c9b1'; g.fillText(s.status, 14, H - 16)
  }
}
function heroAddress(g, s, typed, top, W, H) {
  const cx = W / 2, cy = top + (H - top) * 0.44
  const glow = g.createRadialGradient(cx, cy, 10, cx, cy, 420)
  glow.addColorStop(0, 'rgba(210,154,108,0.16)'); glow.addColorStop(1, 'rgba(210,154,108,0)')
  g.fillStyle = glow; g.fillRect(0, top, W, H - top)
  const loading = s.mode === 'loading' || s.mode === 'paint'
  // the omnibox
  const bw = 820, bh = 112, bx = cx - bw / 2, by = cy - bh / 2
  g.fillStyle = '#2a211e'; roundRect(g, bx, by, bw, bh, bh / 2); g.fill()
  g.strokeStyle = loading ? 'rgba(228,196,170,0.35)' : 'rgba(228,196,170,0.7)'; g.lineWidth = 3
  roundRect(g, bx, by, bw, bh, bh / 2); g.stroke()
  g.textBaseline = 'middle'
  g.font = '600 58px "JetBrains Mono", ui-monospace, monospace'
  const text = loading ? SITE : typed
  const tw = g.measureText(text || ' ').width
  let x = cx - tw / 2 + (loading ? 30 : 0)
  if (loading) {
    // padlock in front of the name
    const lx = x - 58, ly = cy
    g.strokeStyle = '#7fd18b'; g.lineWidth = 5
    g.beginPath(); g.arc(lx + 16, ly - 6, 11, Math.PI, 0); g.stroke()
    g.fillStyle = '#7fd18b'; roundRect(g, lx, ly - 6, 32, 26, 5); g.fill()
  }
  if (text) {
    g.fillStyle = '#f8f3ec'; g.fillText(text, x, cy + 3)
  } else {
    g.font = '500 44px "Inter Tight", system-ui, sans-serif'
    g.fillStyle = '#a7774f'
    const ph = 'Search or type a URL'
    g.fillText(ph, cx - g.measureText(ph).width / 2, cy + 2)
  }
  if (s.mode === 'typing') { g.fillStyle = '#e4c4aa'; g.fillRect(x + tw + 6, cy - 34, 5, 68) }
  // under the box: what is happening
  g.font = '500 30px "Inter Tight", system-ui, sans-serif'
  let line = ''
  if (s.mode === 'idle') line = ''
  else if (s.mode === 'typing') line = (s.typed ?? 0) >= 0.99 ? 'Press Enter ↵' : ''
  else line = s.status || (s.mode === 'paint' ? 'Painting…' : 'Loading…')
  if (line) {
    g.fillStyle = '#d6b597'
    const lw = g.measureText(line).width
    let tx = cx - lw / 2
    if (loading) {
      // spinner
      const a = (s.spin ?? 0) * Math.PI * 2
      g.strokeStyle = '#e0ba9b'; g.lineWidth = 5
      g.beginPath(); g.arc(tx - 6, by + bh + 64, 15, a, a + Math.PI * 1.4); g.stroke()
      tx += 22
    }
    g.fillText(line, tx, by + bh + 66)
  }
  // a fat progress bar for the load
  if (loading) {
    const p = Math.min(1, s.progress ?? 0), pw = 560, px = cx - pw / 2, py = by + bh + 118
    g.fillStyle = '#2e2521'; roundRect(g, px, py, pw, 10, 5); g.fill()
    const grd = g.createLinearGradient(px, 0, px + pw, 0)
    grd.addColorStop(0, '#d09769'); grd.addColorStop(1, '#e4c4aa')
    g.fillStyle = grd; roundRect(g, px, py, Math.max(10, pw * p), 10, 5); g.fill()
  }
}
function paintPage(g, top, W, H) {
  const bg = g.createLinearGradient(0, top, W, H)
  bg.addColorStop(0, '#1a1513'); bg.addColorStop(1, '#261f1c')
  g.fillStyle = bg; g.fillRect(0, top, W, H - top)
  // nav
  g.fillStyle = '#f8f3ec'; g.font = '700 20px "Inter Tight", system-ui, sans-serif'
  g.fillText('KevTheDev', 56, top + 40)
  g.fillStyle = '#754925'
  for (let i = 0; i < 4; i++) { roundRect(g, W - 420 + i * 92, top + 32, 64, 12, 6); g.fill() }
  // hero
  const grd = g.createLinearGradient(56, 0, 640, 0)
  grd.addColorStop(0, '#f8f3ec'); grd.addColorStop(1, '#e4c4aa')
  g.fillStyle = grd
  g.font = '700 64px "Inter Tight", system-ui, sans-serif'
  g.fillText(SITE, 56, top + 150)
  g.fillStyle = '#5e3b1e'
  roundRect(g, 56, top + 196, 520, 14, 7); g.fill()
  roundRect(g, 56, top + 222, 430, 14, 7); g.fill()
  g.fillStyle = '#d8a982'; roundRect(g, 56, top + 262, 160, 44, 22); g.fill()
  // cards
  const cols = ['#ff9a6a', '#4fc15d', '#e3c2a7']
  for (let i = 0; i < 3; i++) {
    const x = 56 + i * 312
    g.fillStyle = '#241d1a'; roundRect(g, x, top + 340, 288, 180, 16); g.fill()
    g.fillStyle = cols[i]; roundRect(g, x + 22, top + 362, 40, 40, 10); g.fill()
    g.fillStyle = '#5e3b1e'
    roundRect(g, x + 22, top + 424, 200, 12, 6); g.fill()
    roundRect(g, x + 22, top + 448, 150, 12, 6); g.fill()
  }
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

// ===================================================================================================
// Home router: graphite body, vent slats, four paddle antennas, LED strip, Wi-Fi wavefronts.
// ===================================================================================================
function router(accent) {
  const g = new THREE.Group()
  for (const [x, z] of [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6]]) g.add(mesh(cyl(0.08, 0.1, 0.08, 12), MAT.ink, x, 0.04, z))
  g.add(mesh(rbox(2.6, 0.4, 1.7, 0.12, 4), MAT.graphite, 0, 0.28, 0))
  g.add(mesh(rbox(2.2, 0.03, 1.3, 0.012, 2), MAT.satin, 0, 0.48, 0))
  const vents = new THREE.InstancedMesh(box(1.8, 0.012, 0.035), MAT.ink, 9)
  const m4 = new THREE.Matrix4()
  for (let i = 0; i < 9; i++) { m4.makeTranslation(0, 0.497, -0.48 + i * 0.12); vents.setMatrixAt(i, m4) }
  g.add(vents)
  // LEDs: power, 2.4 GHz, 5 GHz, WAN, LAN
  const ledCols = ['#90d898', '#e4c4aa', '#e4c4aa', '#f5a35c', '#90d898']
  const leds = ledCols.map((c, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) })
    const m = mesh(rbox(0.12, 0.035, 0.02, 0.01, 1), mat, -0.5 + i * 0.25, 0.3, 0.851)
    g.add(m)
    return { mat, base: new THREE.Color(c), phase: i * 1.7 }
  })
  // antennas
  const ants = []
  ;[[-1.15, -0.78, 0.28], [-0.4, -0.85, 0.08], [0.4, -0.85, -0.08], [1.15, -0.78, -0.28]].forEach(([x, z, lean]) => {
    const p = new THREE.Group()
    p.position.set(x, 0.42, z)
    p.rotation.set(-0.16, 0, lean)
    p.add(mesh(cyl(0.07, 0.07, 0.14, 12), MAT.satin).rotateZ(Math.PI / 2))
    p.add(mesh(rbox(0.17, 1.55, 0.06, 0.03, 2), MAT.graphite, 0, 0.82, 0))
    g.add(p)
    ants.push(p)
  })
  // Wi-Fi wavefronts radiating toward the laptop side (-x)
  const waveMat = []
  const waves = new THREE.Group()
  waves.position.set(-1.2, 1.0, 0.1)
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(2.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.45 + i * 0.36, 0.022, 6, 48, Math.PI * 0.5), mat)
    t.rotation.z = Math.PI * 0.75
    waves.add(t)
    waveMat.push(mat)
  }
  g.add(waves)
  return {
    group: g, anchor: new THREE.Vector3(0, 1.25, 0.25), focus: new THREE.Vector3(0, 0.7, 0), radius: 2,
    update(t, act) {
      leds.forEach((l, i) => {
        const blink = i === 0 ? 1 : 0.35 + 0.65 * (Math.sin(t * (4 + i * 3.1) + l.phase) > -0.2 + (1 - act) * 0.6 ? 1 : 0.15)
        l.mat.color.copy(l.base).multiplyScalar(3 * blink)
      })
      waveMat.forEach((m, i) => { m.opacity = (0.15 + act * 0.85) * Math.pow(0.5 + 0.5 * Math.sin(t * 3.2 - i * 1.1), 3) })
    },
  }
}

// ===================================================================================================
// ISP: a lit office tower with a radio mast, dishes and the subscriber gateway cabinet on its podium.
// ===================================================================================================
function isp(accent) {
  const g = new THREE.Group()
  g.add(mesh(rbox(5.4, 0.6, 4.2, 0.1), MAT.graphite, 0, 0.3, 0))
  const win = windowsTexture()
  const winMat = new THREE.MeshStandardMaterial({ color: 0xd6a57c, map: win, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1.3, metalness: 0.6, roughness: 0.3 })
  g.add(mesh(rbox(2.5, 7.4, 2.5, 0.08), winMat, -0.6, 0.6 + 3.7, -0.4))
  g.add(mesh(rbox(1.8, 2.0, 1.8, 0.06), winMat, -0.6, 0.6 + 7.4 + 1.0, -0.4))
  g.add(mesh(rbox(1.95, 0.18, 1.95, 0.04), MAT.slate, -0.6, 0.6 + 7.4 + 2.08, -0.4))
  // accent edge lights
  for (const [x, z] of [[0.66, 0.86], [-1.86, 0.86]]) g.add(mesh(box(0.035, 7.2, 0.035), glow(accent, 2.6), x, 0.6 + 3.7, z))
  // mast
  const mastY = 0.6 + 7.4 + 2.17
  g.add(mesh(cyl(0.04, 0.08, 3.4, 8), MAT.alu, -0.6, mastY + 1.7, -0.4))
  for (let i = 0; i < 3; i++) g.add(mesh(box(0.9 - i * 0.2, 0.03, 0.03), MAT.alu, -0.6, mastY + 0.8 + i * 0.9, -0.4))
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4b5c').multiplyScalar(4) })
  g.add(mesh(new THREE.SphereGeometry(0.1, 12, 8), beaconMat, -0.6, mastY + 3.45, -0.4))
  // dishes
  const dishGeo = new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, 0.85)
  for (const [y, rot] of [[6.2, -0.5], [5.0, 0.35]]) {
    const d = new THREE.Mesh(dishGeo, MAT.alu)
    d.position.set(0.72, y, -0.4 + rot)
    d.rotation.set(0, 0, -Math.PI / 2 + 0.25)
    g.add(d)
  }
  // BNG cabinet on the podium
  g.add(mesh(rbox(1.3, 1.25, 0.7, 0.04), MAT.ink, 1.65, 0.6 + 0.625, 1.1))
  const face = mesh(new THREE.PlaneGeometry(1.1, 1.05), ledMaterial({ grid: [3, 14], tint: accent }), 1.65, 0.6 + 0.625, 1.452)
  g.add(face)
  return {
    group: g, anchor: new THREE.Vector3(0.4, 1.25, 2.3), focus: new THREE.Vector3(0, 3.6, 0), radius: 5,
    update(t, act) {
      const on = Math.sin(t * 2.4) > 0.6 ? 1 : 0.08
      beaconMat.color.setRGB(4 * on, 0.3 * on, 0.4 * on)
      winMat.emissiveIntensity = 1.2 + act * 0.6
    },
  }
}

// ===================================================================================================
// Internet exchange: an open hall with two rows of racks facing a cold aisle, cable trays overhead.
// ===================================================================================================
function ixp(accent) {
  const g = new THREE.Group()
  g.add(mesh(rbox(8.4, 0.3, 5.2, 0.08), MAT.graphite, 0, 0.15, 0))
  // floor tiles in the aisle
  const aisle = mesh(new THREE.PlaneGeometry(7.6, 1.3), new THREE.MeshStandardMaterial({ color: 0x302622, metalness: 0.6, roughness: 0.25 }), 0, 0.302, 0)
  aisle.rotation.x = -Math.PI / 2
  g.add(aisle)
  const racks = new THREE.InstancedMesh(rbox(0.78, 2.3, 0.95, 0.03, 2), MAT.ink, 12)
  const fronts = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.66, 2.12), ledMaterial({ grid: [4, 26], tint: accent }), 12)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
  let i = 0
  for (const row of [-1, 1]) for (let c = 0; c < 6; c++) {
    const x = -2.85 + c * 1.14, z = row * 1.25
    m4.makeTranslation(x, 0.3 + 1.15, z)
    racks.setMatrixAt(i, m4)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), row < 0 ? 0 : Math.PI)
    m4.compose(new THREE.Vector3(x, 0.3 + 1.15, z - row * 0.477), q, one)
    fronts.setMatrixAt(i, m4)
    i++
  }
  g.add(racks, fronts)
  // overhead trays with lit fibre bundles
  for (const z of [-1.25, 1.25]) {
    g.add(mesh(box(7.2, 0.06, 0.34), MAT.alu, 0, 2.9, z))
    g.add(mesh(box(7.1, 0.035, 0.06), glow('#f7cf6e', 2.2), 0, 2.95, z - 0.06))
    g.add(mesh(box(7.1, 0.035, 0.06), glow('#d39e73', 2.0), 0, 2.95, z + 0.07))
  }
  for (let c = 0; c < 4; c++) g.add(mesh(box(0.05, 0.04, 2.5), glow('#f7cf6e', 1.6), -2.3 + c * 1.55, 2.97, 0))
  // open frame
  for (const [x, z] of [[-4, -2.4], [4, -2.4], [-4, 2.4], [4, 2.4]]) g.add(mesh(cyl(0.06, 0.06, 3.3, 10), MAT.satin, x, 0.3 + 1.65, z))
  for (const z of [-2.4, 2.4]) g.add(mesh(box(8.1, 0.1, 0.1), MAT.satin, 0, 3.6, z))
  for (const x of [-4, 4]) g.add(mesh(box(0.1, 0.1, 4.9), MAT.satin, x, 3.6, 0))
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(2.6) })
  for (const z of [-2.4, 2.4]) g.add(mesh(box(8.0, 0.025, 0.025), strip, 0, 3.54, z))
  return {
    group: g, anchor: new THREE.Vector3(0, 1.55, 0), focus: new THREE.Vector3(0, 1.4, 0), radius: 5,
    update(t, act) { strip.color.set(accent).multiplyScalar(1.6 + act * 2) },
  }
}

// ===================================================================================================
// Anycast resolver: a hex obelisk crowned with a light, rings pulsing out over the ground.
// ===================================================================================================
function resolver(accent) {
  const g = new THREE.Group()
  const base = mesh(cyl(1.7, 1.9, 0.45, 6), MAT.graphite, 0, 0.225, 0)
  base.rotation.y = Math.PI / 6
  g.add(base)
  const band = mesh(cyl(1.73, 1.73, 0.04, 6, true), glow(accent, 2.4), 0, 0.43, 0)
  band.rotation.y = Math.PI / 6
  g.add(band)
  const pillar = mesh(cyl(0.32, 0.52, 4.2, 6), MAT.graphite, 0, 0.45 + 2.1, 0)
  pillar.rotation.y = Math.PI / 6
  g.add(pillar)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6
    const s = mesh(box(0.045, 3.7, 0.045), glow(accent, 3), Math.sin(a) * 0.43, 0.45 + 2.1, Math.cos(a) * 0.43)
    s.rotation.set(Math.cos(a) * 0.043, 0, -Math.sin(a) * 0.043)
    g.add(s)
  }
  g.add(mesh(cyl(0.58, 0.33, 0.26, 6), MAT.alu, 0, 4.78, 0).rotateY(Math.PI / 6))
  const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(3.2) })
  const orb = mesh(new THREE.SphereGeometry(0.4, 32, 16), orbMat, 0, 5.38, 0)
  g.add(orb)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: new THREE.Color(accent), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }))
  halo.scale.setScalar(3.4)
  halo.position.y = 5.38
  g.add(halo)
  const rings = new THREE.Group()
  rings.position.y = 5.38
  for (let i = 0; i < 2; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.85 + i * 0.25, 0.02, 8, 80), glow(accent, 2.2))
    r.rotation.x = Math.PI / 2 + (i ? 0.5 : -0.3)
    rings.add(r)
  }
  g.add(rings)
  // light beam
  const beam = new THREE.Mesh(cyl(0.06, 0.32, 30, 20, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(accent) }, uK: { value: 0.5 } },
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uK; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float e = pow(abs(dot(vN, vV)), 1.5); float a = (1. - vY) * (1. - vY) * e * uK; gl_FragColor = vec4(uCol * a * 2., 1.); }',
  }))
  beam.position.y = 5.38 + 15
  g.add(beam)
  // anycast pulses on the ground
  const pulses = []
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    const p = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), mat)
    p.rotation.x = -Math.PI / 2
    p.position.y = 0.17
    g.add(p)
    pulses.push({ p, mat, off: i / 3 })
  }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), new THREE.MeshBasicMaterial({
    map: textTexture([{ text: '1.1.1.1', font: '600 150px "JetBrains Mono", ui-monospace, monospace', color: '#caedce', y: 128 }], { w: 1024, h: 205 }),
    transparent: true, depthWrite: false,
  }))
  label.position.set(0, 0.24, 1.59)
  g.add(label)
  return {
    group: g, anchor: new THREE.Vector3(0, 1.7, 0.7), focus: new THREE.Vector3(0, 2.6, 0), radius: 3.2,
    update(t, act) {
      rings.rotation.y = t * 0.6
      rings.position.y = 5.38 + Math.sin(t * 1.3) * 0.08
      beam.material.uniforms.uK.value = 0.35 + act * 0.5
      for (const q of pulses) {
        const k = (t * 0.28 + q.off) % 1
        q.p.scale.setScalar(1.6 + k * 6.5)
        q.mat.opacity = (1 - k) * (1 - k) * (0.35 + act * 0.65)
      }
    },
  }
}

// ===================================================================================================
// DNS server: a dark glass monolith on a plinth whose height encodes its rank in the hierarchy.
// ===================================================================================================
const DNS_TEXT = {
  root: { glyph: '.', cap: 'ROOT ZONE' },
  tld: { glyph: '.site', cap: 'TOP-LEVEL DOMAIN' },
  auth: { glyph: SITE, cap: 'AUTHORITATIVE' },
}
function dns(accent, id, plinth) {
  const g = new THREE.Group()
  g.add(mesh(rbox(3.0, plinth, 3.0, 0.08), MAT.graphite, 0, plinth / 2, 0))
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box(3.02, plinth, 3.02)), new THREE.LineBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.4), transparent: true, opacity: 0.45 }))
  edges.position.y = plinth / 2
  g.add(edges)
  g.add(mesh(rbox(1.36, 2.7, 0.82, 0.06), MAT.glass, 0, plinth + 1.35, 0))
  const stripeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(2.6) })
  for (let i = 0; i < 6; i++) g.add(mesh(box(i % 2 ? 0.7 : 1.02, 0.03, 0.02), stripeMat, i % 2 ? -0.16 : 0, plinth + 0.55 + i * 0.36, 0.42))
  const face = mesh(new THREE.PlaneGeometry(1.12, 0.5), ledMaterial({ grid: [6, 4], tint: accent }), 0, plinth + 2.4, 0.413)
  g.add(face)
  const t = DNS_TEXT[id]
  const big = t.glyph.length > 6
  const tex = textTexture([
    { text: t.glyph, font: `600 ${big ? 120 : 190}px "Inter Tight", system-ui, sans-serif`, color: '#ffffff', y: 120 },
    { text: t.cap, font: '600 46px "JetBrains Mono", ui-monospace, monospace', color: accent, y: 232, spacing: '10px' },
  ], { w: 1024, h: 270 })
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(big ? 3.6 : 2.6, big ? 0.95 : 0.69), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(1.3, 1.3, 1.3) }))
  sign.position.set(0, plinth + 3.35, 0)
  g.add(sign)
  return {
    group: g, anchor: new THREE.Vector3(0, plinth + 1.2, 0.85), focus: new THREE.Vector3(0, plinth + 1.5, 0), radius: 2.6, sign,
    update(time, act) { stripeMat.color.set(accent).multiplyScalar(1.6 + act * 2.6 + Math.sin(time * 2 + plinth) * 0.3) },
  }
}

// ===================================================================================================
// CDN edge: a finned data-centre block, a glazed hall full of racks, fans spinning on the roof.
// ===================================================================================================
function edge(accent) {
  const g = new THREE.Group()
  g.add(mesh(rbox(7.6, 0.3, 5.4, 0.08), MAT.graphite, 0, 0.15, 0))
  g.add(mesh(rbox(6.6, 2.9, 4.5, 0.1), MAT.ink, 0, 0.3 + 1.45, 0))
  const fins = new THREE.InstancedMesh(box(0.07, 2.6, 0.16), MAT.satin, 64)
  const m4 = new THREE.Matrix4()
  let n = 0
  for (let x = -3.1; x <= 3.11; x += 0.31) {
    if (Math.abs(x) > 1.85) { m4.makeTranslation(x, 1.75, 2.3); fins.setMatrixAt(n++, m4) }
    m4.makeTranslation(x, 1.75, -2.3); fins.setMatrixAt(n++, m4)
  }
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), one = new THREE.Vector3(1, 1, 1)
  for (let z = -2.0; z <= 2.01; z += 0.4) for (const x of [-3.35, 3.35]) { m4.compose(new THREE.Vector3(x, 1.75, z), q, one); fins.setMatrixAt(n++, m4) }
  fins.count = n
  g.add(fins)
  // glazed hall: rack LEDs seen through glass
  g.add(mesh(new THREE.PlaneGeometry(3.4, 1.9), ledMaterial({ grid: [14, 18], tint: accent }), 0, 1.6, 2.255))
  const glass = mesh(new THREE.PlaneGeometry(3.4, 1.9), new THREE.MeshStandardMaterial({ color: 0x342a26, metalness: 1, roughness: 0.05, transparent: true, opacity: 0.25 }), 0, 1.6, 2.262)
  g.add(glass)
  const frameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(2.4) })
  g.add(mesh(box(3.5, 0.04, 0.04), frameMat, 0, 2.57, 2.27), mesh(box(3.5, 0.04, 0.04), frameMat, 0, 0.63, 2.27))
  g.add(mesh(box(0.04, 1.96, 0.04), frameMat, -1.73, 1.6, 2.27), mesh(box(0.04, 1.96, 0.04), frameMat, 1.73, 1.6, 2.27))
  // roof band
  g.add(mesh(box(6.62, 0.05, 0.05), frameMat, 0, 3.17, 2.26), mesh(box(6.62, 0.05, 0.05), frameMat, 0, 3.17, -2.26))
  g.add(mesh(box(0.05, 0.05, 4.5), frameMat, 3.31, 3.17, 0), mesh(box(0.05, 0.05, 4.5), frameMat, -3.31, 3.17, 0))
  // rooftop cooling
  const fans = []
  for (const x of [-2.1, 0, 2.1]) {
    g.add(mesh(rbox(1.5, 0.5, 1.5, 0.06), MAT.slate, x, 3.2 + 0.25, -0.6))
    g.add(mesh(cyl(0.6, 0.6, 0.04, 32), MAT.ink, x, 3.71, -0.6))
    const ring = mesh(new THREE.TorusGeometry(0.6, 0.03, 8, 40), MAT.alu, x, 3.74, -0.6)
    ring.rotation.x = Math.PI / 2
    g.add(ring)
    const f = new THREE.Group()
    f.position.set(x, 3.75, -0.6)
    for (let b = 0; b < 4; b++) { const bl = mesh(box(1.0, 0.012, 0.14), MAT.alu); bl.rotation.y = (b / 4) * Math.PI; bl.rotation.x = 0.25; f.add(bl) }
    g.add(f)
    fans.push(f)
  }
  g.add(mesh(rbox(1.4, 0.8, 0.9, 0.05), MAT.slate, 2.3, 3.2 + 0.4, 1.3))
  return {
    group: g, anchor: new THREE.Vector3(0, 1.3, 2.75), focus: new THREE.Vector3(0, 1.7, 0), radius: 5,
    update(t, act) { fans.forEach((f, i) => { f.rotation.y = t * (3 + i * 0.4) }); frameMat.color.set(accent).multiplyScalar(1.6 + act * 0.9) },
  }
}

// ---------- the DNS staircase: steps between plinths, a delegation line from root down to the zone ----------
export function dnsStairs(nodes) {
  const g = new THREE.Group()
  const pairs = [['root', 'tld'], ['tld', 'auth']]
  const stepGeo = box(1, 1, 1)
  const steps = new THREE.InstancedMesh(stepGeo, MAT.graphite, 40)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3()
  let n = 0
  for (const [a, b] of pairs) {
    const A = nodes[a], B = nodes[b]
    const ha = LAYOUT[a].plinth, hb = LAYOUT[b].plinth
    const from = new THREE.Vector3(A.world.x, 0, A.world.z), to = new THREE.Vector3(B.world.x, 0, B.world.z)
    const dir = to.clone().sub(from); const len = dir.length(); dir.normalize()
    const yaw = Math.atan2(dir.x, dir.z)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    const count = 7
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count
      const along = 1.6 + u * (len - 3.2)
      const h = ha + (hb - ha) * ((along - 1.6) / (len - 3.2))
      v.copy(from).addScaledVector(dir, along)
      m4.compose(new THREE.Vector3(v.x, h / 2, v.z), q, new THREE.Vector3(1.1, h, (len - 3.2) / count + 0.02))
      steps.setMatrixAt(n++, m4)
    }
  }
  steps.count = n
  g.add(steps)
  // delegation: dashed light from glyph to glyph
  const pts = ['root', 'tld', 'auth'].map((id) => nodes[id].world.clone().add(new THREE.Vector3(0, LAYOUT[id].plinth + 2.75, 0)))
  const curve = new THREE.CatmullRomCurve3(pts)
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(80)), new THREE.LineDashedMaterial({ color: new THREE.Color('#ff7eb0').multiplyScalar(2), dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.7 }))
  line.computeLineDistances()
  g.add(line)
  return g
}

// ---------- zone captions lying on the ground ----------
export function groundCaption(text, sub, w = 9) {
  const tex = textTexture([
    { text, font: '600 74px "JetBrains Mono", ui-monospace, monospace', color: '#e2c0a5', y: 70, align: 'left', spacing: '14px' },
    { text: sub, font: '500 50px "JetBrains Mono", ui-monospace, monospace', color: '#bb753b', y: 150, align: 'left', spacing: '6px' },
  ], { w: 1536, h: 200, pad: 10 })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * (200 / 1536)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.55 }))
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.02
  return m
}

// ---------- factory ----------
export function buildNode(def, accent) {
  const L = LAYOUT[def.id]
  let m
  switch (def.kind) {
    case 'laptop': m = laptop(accent); break
    case 'router': m = router(accent); break
    case 'isp': m = isp(accent); break
    case 'ixp': m = ixp(accent); break
    case 'resolver': m = resolver(accent); break
    case 'dns': m = dns(accent, def.id, L.plinth); break
    case 'server': m = edge(accent); break
    default: m = { group: new THREE.Group(), anchor: new THREE.Vector3(0, 1, 0), focus: new THREE.Vector3(0, 1, 0), radius: 2, update() {} }
  }
  const root = new THREE.Group()
  root.position.set(L.pos[0], 0, L.pos[1])
  let ring = null
  const lift = L.dais ? 0.16 : 0
  if (L.dais) { const d = dais(L.dais, accent); root.add(d.group); ring = d.ringMat }
  m.group.position.y = lift
  m.group.rotation.y = L.yaw
  root.add(m.group)
  const p = port(accent)
  p.position.copy(m.anchor)
  m.group.add(p)
  root.updateMatrixWorld(true)
  const toWorld = (v) => m.group.localToWorld(v.clone())
  return {
    ...m, id: def.id, def, accent, root, layout: L, ringMat: ring,
    world: root.position.clone(),
    anchorW: toWorld(m.anchor),
    focusW: toWorld(m.focus),
    act: 0,
  }
}

export const tickLeds = (t) => { ledUniforms.uTime.value = t }
