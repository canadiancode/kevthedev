// The 3D office. An architectural cut-away model of Cedar & Co.'s floor in soft daylight:
// walls sliced at hip height, oak and stone floors, real furniture, the rack in the server closet, and every
// network cable routed under the floor to it. Monitors show what their computer actually sees right now.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { DEVICE, DEVICES, VLANS } from './shared/scenario.js'
import { DESKS, SEATS, SPOT, deskPoint } from './plan.js'
import { drawScreen as paintScreen } from './screens.js'
import { buildRack } from './rack.js'
export { SPOT }

// ---------- palette (light, architectural) ----------
export const BG = '#e9e4dc'
const VCOL = { 10: '#2f7de1', 20: '#d9a21b', 30: '#2f9e5a' }
const COL = { ok: '#2e9e5b', warn: '#d08a1e', bad: '#d6453a', path: '#2f5bea', idle: '#b7aea3', trunk: '#f3f0eb' }

// ---------- geometry / material helpers ----------
const geo = new Map()
const rbox = (w, h, d, r = 0.02, s = 3) => { const k = `r${w}|${h}|${d}|${r}`; if (!geo.has(k)) geo.set(k, new RoundedBoxGeometry(w, h, d, s, r)); return geo.get(k) }
const box = (w, h, d) => { const k = `b${w}|${h}|${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k) }
const cyl = (a, b, h, s = 24) => { const k = `c${a}|${b}|${h}|${s}`; if (!geo.has(k)) geo.set(k, new THREE.CylinderGeometry(a, b, h, s)); return geo.get(k) }
const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
const M = {
  wall: std('#ebe6de', 0.92),
  cut: std('#2c2926', 0.85),
  white: std('#f7f6f3', 0.45),
  whiteGloss: std('#fbfaf8', 0.25),
  oak: std('#c9a57c', 0.6),
  oakDark: std('#a07a52', 0.62),
  steel: std('#c7c9cc', 0.35, 0.85),
  graphite: std('#2b2d31', 0.5, 0.3),
  black: std('#16171a', 0.38, 0.2),
  fabric: std('#5f6772', 0.95),
  fabricWarm: std('#b8a48c', 0.95),
  glass: new THREE.MeshStandardMaterial({ color: '#cfe3e8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false }),
  plant: std('#5d7a4e', 0.8),
  pot: std('#d8cfc3', 0.7),
  rack: std('#1e2023', 0.45, 0.55),
  panel: std('#26282c', 0.4, 0.5),
  port: std('#0b0c0d', 0.6),
}
const mesh = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o }
const led = (hex) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.6), toneMapped: false })

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  draw(ctx, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return { t, c, ctx }
}

// oak planks / stone / epoxy floor textures
function floorTex(kind) {
  return canvasTex(1024, 1024, (ctx, w, h) => {
    if (kind === 'oak') {
      ctx.fillStyle = '#c9ab85'; ctx.fillRect(0, 0, w, h)
      const rows = 8
      for (let r = 0; r < rows; r++) {
        let x = -((r * 337) % 400)
        while (x < w) {
          const len = 380 + ((r * 97 + x) % 260)
          const tone = 196 + ((r * 31 + x * 7) % 26)
          ctx.fillStyle = `rgb(${tone + 8} ${tone - 22} ${tone - 62})`
          ctx.fillRect(x, (r * h) / rows, len, h / rows)
          ctx.strokeStyle = 'rgb(120 92 60 / 0.25)'; ctx.lineWidth = 2
          ctx.strokeRect(x, (r * h) / rows, len, h / rows)
          for (let g = 0; g < 6; g++) { ctx.strokeStyle = `rgb(150 112 72 / ${0.05 + (g % 3) * 0.02})`; ctx.beginPath(); const y = (r * h) / rows + 10 + g * 20; ctx.moveTo(x, y); ctx.bezierCurveTo(x + len * 0.3, y + 4, x + len * 0.6, y - 4, x + len, y + 2); ctx.stroke() }
          x += len
        }
      }
    } else if (kind === 'stone') {
      ctx.fillStyle = '#e7e2da'; ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 2600; i++) { ctx.fillStyle = `rgb(${170 + (i % 50)} ${165 + (i % 45)} ${155 + (i % 40)} / 0.12)`; ctx.fillRect((i * 7919) % w, (i * 104729) % h, 2, 2) }
      ctx.strokeStyle = 'rgb(160 150 138 / 0.35)'; ctx.lineWidth = 2
      for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(0, (i * h) / 4); ctx.lineTo(w, (i * h) / 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo((i * w) / 4, 0); ctx.lineTo((i * w) / 4, h); ctx.stroke() }
    } else {
      ctx.fillStyle = '#cfcbc5'; ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 3000; i++) { ctx.fillStyle = `rgb(120 118 112 / 0.08)`; ctx.fillRect((i * 7919) % w, (i * 104729) % h, 3, 3) }
    }
  }).t
}

export function createOffice(el, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.domElement.setAttribute('aria-hidden', 'true')
  el.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(BG)
  scene.fog = new THREE.Fog(BG, 38, 80)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
  scene.environmentIntensity = 0.55
  pmrem.dispose()

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400)
  const HOME = { pos: new THREE.Vector3(19.3, 27, 33.6), target: new THREE.Vector3(-2.6, 0, 1.4) }
  const HOME_DIR = HOME.pos.clone().sub(HOME.target).normalize()
  const HOME_WIDE_TARGET = HOME.target.clone()
  const HOME_TALL_TARGET = new THREE.Vector3(-1.5, 0, 0)
  const HOME_DIR_TALL = new THREE.Vector3(34, 30, 9).normalize()
  camera.position.copy(HOME.pos)

  const labels = new CSS2DRenderer()
  labels.domElement.className = 'labels'
  el.appendChild(labels.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = 3
  controls.maxDistance = 60
  controls.maxPolarAngle = Math.PI * 0.44
  controls.target.copy(HOME.target)
  controls.screenSpacePanning = true

  // ---- light: soft overcast sky + a warm low sun through the windows ----
  scene.add(new THREE.HemisphereLight('#ffffff', '#cbbfae', 0.8))
  const sun = new THREE.DirectionalLight('#fff1de', 2.7)
  sun.position.set(12, 22, 14)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -17; sun.shadow.camera.right = 17; sun.shadow.camera.top = 13; sun.shadow.camera.bottom = -13
  sun.shadow.camera.near = 4; sun.shadow.camera.far = 60
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4
  scene.add(sun)
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.5)
  fill.position.set(-14, 10, -6)
  scene.add(fill)

  const world = new THREE.Group()
  scene.add(world)

  // ---- ground + slab ----
  const ground = mesh(new THREE.PlaneGeometry(220, 220), std('#e3ddd4', 1), 0, -0.22, 0, false)
  ground.rotation.x = -Math.PI / 2
  world.add(ground)
  const slab = mesh(rbox(26.6, 0.24, 16.6, 0.04), std('#d9d3ca', 0.9), 0, -0.12, 0)
  world.add(slab)

  const floorPatch = (tex, x0, x1, z0, z1, rep = 4) => {
    const t = tex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((x1 - x0) / rep, (z1 - z0) / rep)
    const m = mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), std('#ffffff', 0.72, 0, { map: t }), (x0 + x1) / 2, 0.002, (z0 + z1) / 2, false)
    m.rotation.x = -Math.PI / 2
    world.add(m)
  }
  const oak = floorTex('oak'), stone = floorTex('stone'), epoxy = floorTex('epoxy')
  floorPatch(oak, -8.5, 13, -8, 8, 5)
  floorPatch(stone, -13, -8.5, -3, 8, 3)
  floorPatch(epoxy, -13, -8.5, -8, -3, 2)

  // ---- walls: cut at 1.1 m, dark section cap on top like an architect's model ----
  const WALL_H = 1.1, T = 0.14
  const wall = (x0, z0, x1, z1, h = WALL_H) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const g = new THREE.Group()
    const w = mesh(box(len, h, T), M.wall, 0, h / 2, 0)
    const cap = mesh(box(len + 0.001, 0.012, T + 0.001), M.cut, 0, h + 0.006, 0, false)
    g.add(w, cap)
    g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    g.rotation.y = -Math.atan2(z1 - z0, x1 - x0)
    world.add(g)
  }
  const glassWall = (x0, z0, x1, z1, h = 2.3) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const g = new THREE.Group()
    g.add(mesh(box(len, h, 0.02), M.glass, 0, h / 2, 0, false))
    g.add(mesh(box(len, 0.04, 0.05), M.steel, 0, h, 0), mesh(box(len, 0.04, 0.05), M.steel, 0, 0.02, 0))
    for (let i = 0; i <= Math.round(len / 1.4); i++) g.add(mesh(box(0.04, h, 0.05), M.steel, -len / 2 + (i * len) / Math.round(len / 1.4), h / 2, 0))
    g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    g.rotation.y = -Math.atan2(z1 - z0, x1 - x0)
    world.add(g)
  }
  // outer shell
  wall(-13.3, -8.07, 13.3, -8.07)
  wall(-13.3 + 0.07, -8, -13.3 + 0.07, 8)
  wall(13.23, -8, 13.23, 8)
  wall(-13.3, 8.07, -9.4, 8.07); wall(-6.6, 8.07, 13.3, 8.07)
  // glass entrance
  glassWall(-9.4, 8.07, -6.6, 8.07, 2.2)
  // server closet (door gap on its right side)
  wall(-8.5, -8, -8.5, -5.4); wall(-8.5, -4.3, -8.5, -3)
  wall(-13.2, -3, -8.43, -3)
  // partner's office + meeting room: glass
  glassWall(7.5, -8, 7.5, -2.4); glassWall(7.5, -1.4, 13.2, -1.4, 2.3)
  glassWall(7.5, 1, 7.5, 6.6); glassWall(7.5, 1, 13.2, 1)
  // windows on the back wall (light slots)
  for (let x = -6; x < 12; x += 3.2) world.add(mesh(box(2.4, 0.01, 0.16), std('#a8c7d6', 0.1, 0.2), x, WALL_H + 0.014, -8.07, false))

  // floor lettering
  const floorText = (text, x, z, size = 0.55, rot = 0, opacity = 0.42) => {
    const { t } = canvasTex(1024, 160, (ctx, w, h) => { ctx.fillStyle = `rgb(40 34 28 / ${opacity})`; ctx.font = '600 84px Inter Tight, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.letterSpacing = '18px'; ctx.fillText(text.toUpperCase(), w / 2, h / 2) })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 6.4, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }))
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot
    m.position.set(x, 0.006, z)
    world.add(m)
  }
  floorText('Server closet', -10.8, -3.6, 0.32)
  floorText('Reception', -10.6, 7.3, 0.42)
  floorText('Open office', 2.6, 6.8, 0.5)
  floorText('Partner', 10.4, -1.95, 0.32)
  floorText('Meeting room', 10.4, 6.9, 0.32)

  // ---------- furniture ----------
  const furniture = new THREE.Group()
  const chairs = {} // seat id → its chair, so people can roll them back when they get up
  const chairList = [] // every chair, so people walk round them rather than through them
  world.add(furniture)
  function desk(x, z, rot = 0, { w = 1.6, d = 0.8 } = {}) {
    const g = new THREE.Group()
    g.add(mesh(rbox(w, 0.035, d, 0.012), M.whiteGloss, 0, 0.74, 0))
    for (const sx of [-1, 1]) g.add(mesh(box(0.05, 0.72, d * 0.9), M.steel, sx * (w / 2 - 0.08), 0.36, 0))
    g.add(mesh(box(w - 0.2, 0.3, 0.02), M.white, 0, 0.55, -d / 2 + 0.04))
    g.position.set(x, 0, z); g.rotation.y = rot
    furniture.add(g)
    return g
  }
  /** An office chair. `yaw` is the way the person sitting in it faces (their +z). */
  function chair(x, z, yaw = 0, kind = 'task') {
    const g = new THREE.Group()
    chairList.push(g)
    const fab = kind === 'meeting' ? M.fabricWarm : M.fabric
    g.add(mesh(rbox(0.5, 0.08, 0.48, 0.03), fab, 0, 0.47, 0))
    g.add(mesh(rbox(0.48, kind === 'meeting' ? 0.42 : 0.58, 0.06, 0.03), fab, 0, kind === 'meeting' ? 0.78 : 0.84, -0.24))
    g.add(mesh(box(0.04, 0.3, 0.03), M.graphite, 0, 0.62, -0.25))
    if (kind === 'task') for (const sx of [-1, 1]) { g.add(mesh(box(0.04, 0.2, 0.04), M.graphite, sx * 0.26, 0.6, -0.05)); g.add(mesh(rbox(0.06, 0.03, 0.26, 0.012), M.graphite, sx * 0.26, 0.71, 0.0)) }
    g.add(mesh(cyl(0.025, 0.025, 0.4, 10), M.graphite, 0, 0.25, 0))
    for (let i = 0; i < 5; i++) { const leg = mesh(box(0.32, 0.03, 0.04), M.graphite, 0, 0.05, 0); leg.rotation.y = (i / 5) * Math.PI * 2; leg.translateX(0.16); g.add(leg); const wh = mesh(new THREE.SphereGeometry(0.025, 8, 6), M.black, 0, 0.025, 0); wh.position.copy(leg.position).multiplyScalar(2); wh.position.y = 0.025; g.add(wh) }
    g.position.set(x, 0, z); g.rotation.y = yaw
    furniture.add(g)
    return g
  }
  function plant(x, z, s = 1) {
    const g = new THREE.Group()
    g.add(mesh(cyl(0.2 * s, 0.16 * s, 0.42 * s, 20), M.pot, 0, 0.21 * s, 0))
    for (let i = 0; i < 7; i++) { const leaf = mesh(new THREE.SphereGeometry(0.2 * s, 12, 8), M.plant, Math.cos(i) * 0.12 * s, 0.6 * s + (i % 3) * 0.14 * s, Math.sin(i * 1.7) * 0.12 * s); leaf.scale.set(1, 1.5, 0.6); leaf.rotation.set(i, i * 0.7, 0); g.add(leaf) }
    g.position.set(x, 0, z)
    furniture.add(g)
  }
  function sofa(x, z, rot = 0) {
    const g = new THREE.Group()
    g.add(mesh(rbox(2.0, 0.4, 0.85, 0.08), M.fabricWarm, 0, 0.26, 0))
    g.add(mesh(rbox(2.0, 0.45, 0.2, 0.08), M.fabricWarm, 0, 0.6, -0.34))
    for (const sx of [-1, 1]) g.add(mesh(rbox(0.2, 0.32, 0.85, 0.06), M.fabricWarm, sx * 0.92, 0.55, 0))
    g.position.set(x, 0, z); g.rotation.y = rot
    furniture.add(g)
  }
  // open office: back-to-back benches. Monitors run along the spine of each bench; people sit on the outside.
  for (const d of DESKS) {
    desk(d.x, d.z, d.r)
    const seat = SEATS[d.id]
    // empty desks have their chair tucked in, a little askew
    const empty = d.id.startsWith('d-empty') || d.id === 'd-marco'
    const c = empty ? deskPoint(d, 0.1, 0, 0.42) : seat.pos
    const ch = chair(c.x, c.z, seat.yaw + (empty ? 0.35 : 0))
    if (!empty) chairs[d.id] = ch
    deskProps(d)
  }
  // bench spine: a low frosted screen between facing desks, with a cable tray
  for (const x of [0.5, 4.9]) {
    furniture.add(mesh(rbox(3.5, 0.34, 0.03, 0.01), std('#dfe5e3', 0.4, 0, { transparent: true, opacity: 0.55 }), x, 0.93, 1.3))
    furniture.add(mesh(box(3.4, 0.05, 0.12), M.graphite, x, 0.6, 1.3))
  }
  furniture.add(mesh(rbox(3.5, 0.34, 0.03, 0.01), std('#dfe5e3', 0.4, 0, { transparent: true, opacity: 0.55 }), 0.5, 0.93, -3.5))
  // reception
  const rec = new THREE.Group()
  rec.add(mesh(rbox(2.8, 1.05, 0.7, 0.06), M.oakDark, 0, 0.525, 0))
  rec.add(mesh(rbox(2.9, 0.05, 0.8, 0.02), M.whiteGloss, 0, 1.07, 0))
  rec.add(mesh(rbox(2.4, 0.04, 0.66, 0.02), M.whiteGloss, 0, 0.74, -0.55))
  for (let i = 0; i < 5; i++) rec.add(mesh(box(0.012, 0.9, 0.01), std('#8c6a48', 0.6), -1.2 + i * 0.6, 0.5, 0.356))
  rec.position.set(-8.3, 0, 4.9)
  furniture.add(rec)
  chairs.reception = chair(SEATS.reception.pos.x, SEATS.reception.pos.z, SEATS.reception.yaw)
  // reception counter: sign-in tablet, bell, flowers
  furniture.add(mesh(rbox(0.2, 0.012, 0.15, 0.01), M.black, -7.6, 1.1, 5.0), mesh(cyl(0.05, 0.06, 0.04, 16), std('#c9a14a', 0.25, 0.9), -9.0, 1.115, 5.0))
  furniture.add(mesh(cyl(0.06, 0.05, 0.18, 14), std('#e6edf0', 0.05, 0.1, { transparent: true, opacity: 0.5 }), -9.4, 1.18, 4.95))
  for (let i = 0; i < 5; i++) furniture.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), std(['#e8a7b1', '#f3d36b', '#f4f0ea'][i % 3], 0.7), -9.4 + Math.cos(i * 1.3) * 0.05, 1.32 + (i % 2) * 0.04, 4.95 + Math.sin(i * 1.3) * 0.05))
  sofa(-11.6, 6.6, Math.PI / 2)
  sofa(-11.3, 4.1, Math.PI / 2)
  furniture.add(mesh(rbox(0.9, 0.36, 0.6, 0.04), M.oak, -10.9, 0.18, 5.6))
  // magazines on the coffee table
  for (let i = 0; i < 3; i++) { const m = mesh(box(0.21, 0.008, 0.28), std(['#c84b3c', '#2f5f8c', '#e3d6c2'][i], 0.7), -10.95 + i * 0.05, 0.365 + i * 0.008, 5.55 + i * 0.03); m.rotation.y = i * 0.35 - 0.3; furniture.add(m) }
  // rug in reception
  { const r = mesh(new THREE.PlaneGeometry(3.2, 4.4), std('#b9ad9c', 1), -11.2, 0.004, 5.2, false); r.rotation.x = -Math.PI / 2; furniture.add(r) }
  plant(-12.4, 7.25, 1.3); plant(-6.2, 7.3, 1.1); plant(6.9, -7.3, 1.2); plant(-3.6, 7.2, 1.0); plant(12.5, 0.2, 1.1); plant(-5.2, -7.4, 1.0); plant(7.0, 4.9, 0.9)
  // partner's office: desk facing the window, a bookcase and two armchairs
  desk(10.3, -4.8, 0, { w: 1.9, d: 0.9 })
  chairs.partner = chair(SEATS.partner.pos.x, SEATS.partner.pos.z, SEATS.partner.yaw)
  furniture.add(mesh(rbox(1.6, 0.9, 0.42, 0.03), M.oakDark, 12.3, 0.45, -6.4)) // sideboard: ends 0.06 short of the wall
  {
    const bk = new THREE.Group()
    bk.add(mesh(rbox(0.36, 1.9, 1.6, 0.02), M.oakDark, 0, 0.95, 0))
    for (let sh = 0; sh < 4; sh++) for (let i = 0; i < 9; i++) bk.add(mesh(box(0.22, 0.26 - (i % 3) * 0.03, 0.05 + (i % 2) * 0.02), std(['#7a2f2f', '#2f4a6a', '#c9b58c', '#3e5a3a', '#e9e4dc'][(i + sh) % 5], 0.8), -0.05, 0.3 + sh * 0.44, -0.66 + i * 0.16, false))
    bk.position.set(12.98, 0, -4.4)
    furniture.add(bk)
  }
  furniture.add(mesh(rbox(0.3, 0.02, 0.22, 0.01), M.black, 9.6, 0.768, -4.95)) // desk phone
  furniture.add(mesh(cyl(0.04, 0.036, 0.095, 16), std('#2b3442', 0.4), 11.0, 0.805, -4.75)) // mug
  // meeting room
  furniture.add(mesh(rbox(3.2, 0.05, 1.3, 0.04), M.oak, 10.3, 0.74, 4.4))
  furniture.add(mesh(cyl(0.12, 0.2, 0.72, 16), M.steel, 9.3, 0.36, 4.4), mesh(cyl(0.12, 0.2, 0.72, 16), M.steel, 11.3, 0.36, 4.4))
  for (const [k, sp] of Object.entries(SEATS)) if (k.startsWith('meet-')) chairs[k] = chair(sp.pos.x, sp.pos.z, sp.yaw, 'meeting')
  furniture.add(mesh(rbox(2.2, 1.24, 0.06, 0.02), M.black, 10.3, 1.45, 7.92))
  // jug + glasses + notepads on the table
  furniture.add(mesh(cyl(0.06, 0.05, 0.22, 16), std('#dfeef2', 0.05, 0.1, { transparent: true, opacity: 0.45 }), 10.3, 0.875, 4.4))
  for (const [x, z] of [[9.1, 3.95], [10.3, 3.95], [11.5, 3.95]]) { furniture.add(mesh(box(0.15, 0.006, 0.21), std('#fbfaf6', 0.7), x + 0.12, 0.768, z)); furniture.add(mesh(cyl(0.033, 0.03, 0.09, 12), std('#e6f0f2', 0.05, 0.1, { transparent: true, opacity: 0.5 }), x - 0.2, 0.81, z)) }
  // kitchen: counter, sink, coffee machine, kettle, fridge, a café table
  furniture.add(mesh(rbox(3.4, 0.9, 0.62, 0.02), M.white, -2.6, 0.45, -7.6), mesh(rbox(3.4, 0.04, 0.66, 0.01), M.oak, -2.6, 0.92, -7.6))
  for (let i = 0; i < 5; i++) furniture.add(mesh(box(0.004, 0.82, 0.004), std('#d7d2ca', 0.5), -4.2 + i * 0.68 + 0.34, 0.45, -7.286, false))
  furniture.add(mesh(rbox(0.5, 0.03, 0.38, 0.02), M.steel, -3.4, 0.93, -7.6), mesh(cyl(0.012, 0.012, 0.25, 8), M.steel, -3.4, 1.07, -7.78))
  {
    const cm = new THREE.Group()
    cm.add(mesh(rbox(0.3, 0.42, 0.36, 0.03), M.graphite, 0, 0.21, 0))
    cm.add(mesh(rbox(0.24, 0.04, 0.14, 0.01), M.steel, 0, 0.06, 0.1))
    cm.add(mesh(box(0.08, 0.04, 0.003), led('#7fd18b'), 0.06, 0.36, 0.182, false))
    cm.add(mesh(cyl(0.035, 0.03, 0.08, 14), std('#f3efe8', 0.4), 0, 0.12, 0.11))
    cm.position.set(-1.7, 0.94, -7.66)
    furniture.add(cm)
  }
  furniture.add(mesh(cyl(0.07, 0.08, 0.2, 18), std('#d9d6d1', 0.3, 0.6), -2.3, 1.04, -7.62))
  furniture.add(mesh(rbox(0.7, 1.8, 0.66, 0.03), std('#e9e7e3', 0.35, 0.2), -4.75, 0.9, -7.6))
  furniture.add(mesh(box(0.02, 0.6, 0.02), M.steel, -4.47, 1.15, -7.26))
  furniture.add(mesh(cyl(0.38, 0.38, 0.03, 28), M.oak, -2.6, 1.02, -5.85), mesh(cyl(0.03, 0.03, 1.0, 10), M.steel, -2.6, 0.5, -5.85), mesh(cyl(0.22, 0.22, 0.02, 20), M.steel, -2.6, 0.01, -5.85))
  for (const a of [0, 2.1, 4.2]) furniture.add(mesh(cyl(0.16, 0.16, 0.05, 18), M.fabric, -2.6 + Math.sin(a) * 0.62, 0.72, -5.85 + Math.cos(a) * 0.62), mesh(cyl(0.02, 0.02, 0.7, 8), M.steel, -2.6 + Math.sin(a) * 0.62, 0.35, -5.85 + Math.cos(a) * 0.62))
  // printer corner: paper cabinet, recycling bin
  furniture.add(mesh(rbox(1.2, 0.75, 0.5, 0.02), M.white, 4.2, 0.375, -7.6))
  for (let i = 0; i < 4; i++) furniture.add(mesh(box(0.3, 0.06, 0.21), std('#f6f4ef', 0.7), 4.0 + (i % 2) * 0.35, 0.78 + Math.floor(i / 2) * 0.06, -7.6))
  furniture.add(mesh(cyl(0.18, 0.16, 0.5, 18), std('#3e6f5a', 0.6), 6.55, 0.25, -7.5))

  /** Little things that make a desk someone's desk: a mug, papers, a lamp, a photo, a plant, headphones. */
  function deskProps(d) {
    const n = d.id.length + Math.round(d.x * 3 + d.z * 7)
    const at = (lx, ly, lz) => deskPoint(d, lx, ly, lz)
    const add = (o, p, rotY = 0) => { o.position.copy(p); o.rotation.y = d.r + rotY; furniture.add(o) }
    if (d.id.startsWith('d-empty')) return
    add(mesh(cyl(0.04, 0.036, 0.095, 16), std(['#e9e4dc', '#2b3442', '#c45a3c', '#3c6e5a'][((n % 4) + 4) % 4], 0.4), 0, 0, 0, false), at(n % 2 ? -0.55 : 0.55, 0.805, 0.05))
    for (let i = 0; i < 3; i++) add(mesh(box(0.21, 0.004, 0.297), std('#fbfaf6', 0.7), 0, 0, 0, false), at(-0.5 + (n % 3) * 0.02, 0.76 + i * 0.004, 0.18), 0.15 * i - 0.2)
    if (n % 3 === 0) { const l = new THREE.Group(); l.add(mesh(cyl(0.06, 0.07, 0.02, 16), M.graphite, 0, 0.01, 0), mesh(cyl(0.008, 0.008, 0.34, 8), M.graphite, 0, 0.18, 0), mesh(cyl(0.03, 0.07, 0.08, 16), M.graphite, 0.05, 0.36, 0)); add(l, at(0.68, 0.757, -0.25)) }
    if (n % 3 === 1) { const ph = mesh(rbox(0.1, 0.13, 0.012, 0.004), M.black, 0, 0, 0, false); ph.rotation.x = -0.2; add(ph, at(0.62, 0.83, -0.22), Math.PI) }
    if (n % 4 === 2) { const pl = new THREE.Group(); pl.add(mesh(cyl(0.05, 0.04, 0.08, 12), M.pot, 0, 0.04, 0), mesh(new THREE.SphereGeometry(0.07, 10, 8), M.plant, 0, 0.13, 0)); add(pl, at(-0.66, 0.757, -0.25)) }
    if (n % 5 === 1) add(mesh(new THREE.TorusGeometry(0.08, 0.015, 8, 20, Math.PI), M.black, 0, 0, 0, false), at(-0.3, 0.775, 0.28), Math.PI / 2)
  }
  // ---------- devices ----------
  const devices = {}
  const pickables = []
  const screens = {}
  const leds = {}
  function register(id, g, anchorY, hit) {
    g.traverse((o) => { if (o.isMesh) o.userData.id = id })
    const h = new THREE.Mesh(box(hit[0], hit[1], hit[2]), new THREE.MeshBasicMaterial({ visible: false }))
    h.position.set(0, hit[1] / 2 + (hit[3] ?? 0), 0)
    h.userData.id = id
    g.add(h)
    pickables.push(h)
    devices[id] = { id, group: g, anchor: new THREE.Vector3(0, anchorY, 0) }
  }

  function monitor(id) {
    const g = new THREE.Group()
    g.add(mesh(rbox(0.24, 0.015, 0.18, 0.006), M.steel, 0, 0.008, 0))
    g.add(mesh(box(0.04, 0.3, 0.02), M.steel, 0, 0.16, -0.04))
    g.add(mesh(rbox(0.66, 0.4, 0.025, 0.008), M.black, 0, 0.42, -0.02))
    const { t, c, ctx } = canvasTex(768, 446, (x, w, h) => { x.fillStyle = '#0c0d10'; x.fillRect(0, 0, w, h) })
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))
    scr.position.set(0, 0.42, -0.006)
    g.add(scr)
    if (id) screens[id] = { t, c, ctx, kind: 'monitor' }
    // keyboard (with key rows) + mouse on a mat
    g.add(mesh(rbox(0.42, 0.015, 0.13, 0.005), M.white, 0, 0.008, 0.28))
    for (let r = 0; r < 4; r++) g.add(mesh(box(0.38, 0.003, 0.018), std('#dcdad6', 0.6), 0, 0.0165, 0.236 + r * 0.028, false))
    g.add(mesh(rbox(0.24, 0.003, 0.2, 0.01), std('#2a2c30', 0.9), 0.3, 0.002, 0.3, false))
    g.add(mesh(rbox(0.06, 0.02, 0.1, 0.01), M.white, 0.3, 0.012, 0.3))
    return g
  }
  for (const id of ['pc-reception', 'pc-1', 'pc-2', 'pc-3', 'pc-4']) {
    const [x, z, r] = SPOT[id]
    const g = monitor(id)
    // mini PC beside the monitor
    g.add(mesh(rbox(0.18, 0.05, 0.18, 0.012), M.graphite, -0.46, 0.025, -0.06))
    const l = mesh(box(0.02, 0.008, 0.004), led(COL.ok), -0.42, 0.03, 0.032, false)
    g.add(l); leds[id] = [l]
    g.position.set(x, id === 'pc-reception' ? 0.765 : 0.76, z + (r ? 0.18 : -0.18) * (id === 'pc-reception' ? -1 : 1))
    g.rotation.y = r
    if (id === 'pc-reception') g.position.z = z + 0.17 // in front of the counter's raised front, on the worktop
    world.add(g)
    register(id, g, 0.85, [0.9, 0.7, 0.5])
  }
  // everyone else's desks: same kit, their own screens (drawn by people.js), not part of the simulated network
  for (const d of DESKS) {
    if (d.pc || d.id.startsWith('d-empty')) continue
    const g = monitor(d.id)
    g.add(mesh(rbox(0.18, 0.05, 0.18, 0.012), M.graphite, -0.46, 0.025, -0.06))
    g.position.copy(deskPoint(d, 0, 0.76, -0.18))
    g.rotation.y = d.r
    furniture.add(g)
  }
  for (const d of DESKS) if (d.id.startsWith('d-empty')) { const g = monitor(null); g.position.copy(deskPoint(d, 0, 0.76, -0.18)); g.rotation.y = d.r; furniture.add(g) }
  // the meeting-room screen shows the presentation
  {
    const { t, c, ctx } = canvasTex(960, 540, () => {})
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.18), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))
    scr.position.set(10.3, 1.45, 7.885); scr.rotation.y = Math.PI
    world.add(scr)
    screens.tv = { t, c, ctx, kind: 'tv' }
    paintScreen(screens.tv, {})
  }
  // partner's laptop
  {
    const [x, z] = SPOT['lap-partner']
    const g = new THREE.Group()
    g.add(mesh(rbox(0.34, 0.014, 0.24, 0.008), M.steel, 0, 0.007, 0))
    const lid = new THREE.Group()
    lid.add(mesh(rbox(0.34, 0.23, 0.008, 0.006), M.steel, 0, 0.115, 0))
    const { t, c, ctx } = canvasTex(400, 270, (x2, w, h) => { x2.fillStyle = '#0c0d10'; x2.fillRect(0, 0, w, h) })
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))
    scr.position.set(0, 0.118, 0.0045)
    lid.add(scr)
    lid.position.set(0, 0.012, -0.115)
    lid.rotation.x = -0.32
    g.add(lid)
    screens['lap-partner'] = { t, c, ctx, kind: 'laptop' }
    g.position.set(x, 0.762, z)
    world.add(g)
    register('lap-partner', g, 0.45, [0.6, 0.45, 0.5])
  }
  // visitor's phone on the coffee table
  {
    const [x, z] = SPOT['phone-guest']
    const g = new THREE.Group()
    g.add(mesh(rbox(0.08, 0.009, 0.16, 0.012), M.black, 0, 0.005, 0))
    const { t, c, ctx } = canvasTex(160, 320, (x2, w, h) => { x2.fillStyle = '#0c0d10'; x2.fillRect(0, 0, w, h) })
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.15), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))
    scr.rotation.x = -Math.PI / 2; scr.position.y = 0.0102
    g.add(scr)
    screens['phone-guest'] = { t, c, ctx, kind: 'phone' }
    g.position.set(x, 0.365, z)
    g.rotation.y = 0.4
    world.add(g)
    register('phone-guest', g, 0.35, [0.5, 0.35, 0.5])
  }
  // printer
  {
    const [x, z] = SPOT.prn
    const g = new THREE.Group()
    g.add(mesh(rbox(0.62, 0.7, 0.6, 0.03), M.white, 0, 0.35 + 0.1, 0))
    g.add(mesh(rbox(0.64, 0.1, 0.62, 0.02), M.graphite, 0, 0.05, 0))
    for (let i = 0; i < 3; i++) g.add(mesh(box(0.58, 0.004, 0.01), std('#d9d6d1', 0.6), 0, 0.2 + i * 0.12, 0.302, false))
    g.add(mesh(rbox(0.62, 0.18, 0.56, 0.03), M.white, 0, 0.9, -0.02))
    g.add(mesh(box(0.42, 0.02, 0.2), std('#f2f0ec', 0.5), 0, 0.81, 0.12))
    const { t, c, ctx } = canvasTex(256, 140, (x2, w, h) => { x2.fillStyle = '#10141a'; x2.fillRect(0, 0, w, h) })
    const pnl = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.11), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))
    pnl.position.set(0.12, 1.0, 0.22); pnl.rotation.x = -0.9
    g.add(pnl)
    screens.prn = { t, c, ctx, kind: 'printer' }
    const l = mesh(box(0.03, 0.01, 0.005), led(COL.ok), -0.22, 0.98, 0.27, false)
    g.add(l); leds.prn = [l]
    g.position.set(x, 0, z)
    world.add(g)
    register('prn', g, 1.2, [0.8, 1.1, 0.8])
  }
  // access points: ceiling pucks (the ceiling is hidden; a hairline drops to show where they hang)
  const wifiRings = {}
  for (const id of ['ap-office', 'ap-lobby']) {
    const [x, y, z] = SPOT[id]
    const g = new THREE.Group()
    g.add(mesh(cyl(0.2, 0.22, 0.05, 40), M.whiteGloss, 0, 0, 0))
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.008, 8, 48), led('#47a3ff'))
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.028
    g.add(ring)
    leds[id] = [ring]
    const rod = new THREE.Mesh(cyl(0.004, 0.004, 0.5, 6), std('#9a948c', 0.6))
    rod.position.y = 0.27
    g.add(rod)
    // coverage: concentric rings on the floor
    const rings = []
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), new THREE.MeshBasicMaterial({ color: '#2f7de1', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
      r.rotation.x = -Math.PI / 2
      r.position.set(x, 0.01, z)
      world.add(r)
      rings.push(r)
    }
    wifiRings[id] = rings
    g.position.set(x, y, z)
    world.add(g)
    register(id, g, 0.3, [0.6, 0.4, 0.6, -0.2])
  }

  // ---- the rack (see rack.js) ----
  const rackG = new THREE.Group()
  const [rx, rz] = SPOT.rack
  rackG.position.set(rx, 0, rz)
  world.add(rackG)
  const rack = buildRack(rackG)
  const switchPorts = rack.switchPorts
  rackG.updateMatrixWorld(true)
  register('sw', rack.sw, 0.25, [0.56, 0.12, 0.6, -0.06])
  register('fw', rack.fw, 0.25, [0.56, 0.12, 0.6, -0.06])
  register('nas', rack.nas, 0.3, [0.56, 0.16, 0.6, -0.08])
  Object.assign(leds, rack.leds)
  // the closet's ceiling light, so the gear reads
  { const L = new THREE.PointLight('#fff4e6', 3.2, 4.5, 2); L.position.set(rx + 0.5, 2.6, rz + 1.4); world.add(L) }

  // ONT on the closet's back wall, beside the rack
  {
    const g = new THREE.Group()
    g.add(mesh(rbox(0.28, 0.2, 0.06, 0.02), M.whiteGloss, 0, 0, 0))
    const l = mesh(box(0.01, 0.006, 0.004), led(COL.ok), -0.08, -0.06, 0.032, false)
    const l2 = mesh(box(0.01, 0.006, 0.004), led(COL.ok), -0.05, -0.06, 0.032, false)
    g.add(l, l2)
    leds.ont = [l, l2]
    g.position.set(-9.6, 1.35, -7.95)
    world.add(g)
    register('ont', g, 0.3, [0.5, 0.4, 0.3, -0.2])
  }
  // the street: a fibre pedestal outside, and the fibre running off into the distance
  {
    const g = new THREE.Group()
    g.add(mesh(rbox(0.5, 1.0, 0.36, 0.04), std('#3e4a45', 0.6, 0.3), 0, 0.5, 0))
    g.add(mesh(box(0.3, 0.06, 0.02), std('#d9a21b', 0.5), 0, 0.85, 0.19))
    g.position.set(-9.6, -0.2, -11.5)
    world.add(g)
    register('isp', g, 1.5, [1, 1.4, 1])
  }

  // ---------- cable routes ----------
  const v = (x, y, z) => new THREE.Vector3(x, y, z)
  const UNDER = 0.03
  const rackEntry = (i = 0) => [v(-8.5, UNDER, -4.85 + i * 0.012), v(-10.2, UNDER, -4.85 + i * 0.012), v(rx + 0.27, UNDER, rz + 0.25), v(rx + 0.272, 0.12, rz + 0.31)]
  function switchPortPoint(n) {
    const p = switchPorts[n]
    return p.g.localToWorld(p.local.clone())
  }
  /** Floor route from a desk to the closet, staggered by port so cables don't overlap. */
  function floorRoute(id, n) {
    const d = devices[id]
    const w = d.group.getWorldPosition(new THREE.Vector3())
    const o = (n ?? 0) * 0.025
    const pts = [w.clone().add(v(0, -0.1, 0)), v(w.x, 0.45, w.z), v(w.x, UNDER, w.z + 0.05)]
    pts.push(v(w.x, UNDER, -1.8 - o))
    pts.push(v(-8.0, UNDER, -1.8 - o))
    pts.push(...rackEntry(n ?? 0))
    return pts
  }
  function ceilingRoute(id, n) {
    const p = devices[id].group.getWorldPosition(new THREE.Vector3())
    const o = (n ?? 0) * 0.04
    return [p.clone(), v(p.x, 2.95, p.z), v(p.x, 2.95, -5.2 - o), v(rx + 0.2, 2.95, -5.2 - o), v(rx + 0.2, 2.1, rz + 0.1), v(rx + 0.272, 1.95, rz + 0.31)]
  }
  function routeTo(id, n) {
    const base = DEVICE[id].kind === 'ap' ? ceilingRoute(id, n) : id === 'nas' ? [devices.nas.group.localToWorld(v(0.2, 0, -0.1)), devices.nas.group.localToWorld(v(0.25, 0, -0.06)), v(rx + 0.272, devices.nas.group.getWorldPosition(new THREE.Vector3()).y - 0.05, rz + 0.33)] : id === 'prn' ? floorRoute(id, n).map((p, i) => (i < 3 ? (i === 0 ? p.clone().add(v(0, -0.2, -0.3)) : p.clone().add(v(0, 0, -0.35))) : p)) : floorRoute(id, n)
    if (n != null) {
      const sp = switchPortPoint(n)
      base.push(v(rx + 0.272, sp.y - 0.06, rz + 0.31), v(rx + 0.262, sp.y - 0.05, rz + 0.37), v(rx + 0.2, sp.y - 0.045, rz + 0.395), sp.clone().add(v(0.02, -0.035, 0.03)), sp.clone().add(v(0, -0.004, 0.012)), sp)
    }
    return base
  }
  const curves = {}
  const cableGroup = new THREE.Group()
  world.add(cableGroup)
  const cableMats = new Map()
  const cableMat = (hex, dim = false) => {
    const k = hex + dim
    if (!cableMats.has(k)) cableMats.set(k, std(hex, 0.55, 0.05, dim ? { transparent: true, opacity: 0.55 } : {}))
    return cableMats.get(k)
  }
  const addTube = (pts, hex, r = 0.012, dim = false, key) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05)
    const t = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(24, pts.length * 14), r, 6, false), cableMat(hex, dim))
    t.castShadow = false
    cableGroup.add(t)
    if (key) curves[key] = c
    return c
  }
  // fixed infrastructure runs
  const fwPos = () => rack.fwPort(3)
  const swPos = () => switchPortPoint(1)
  function infraCurves(net) {
    const s = swPos(), f = fwPos()
    addTube([s, s.clone().add(v(0, -0.004, 0.012)), s.clone().add(v(0.01, -0.03, 0.035)), f.clone().add(v(-0.01, 0.02, 0.04)), f.clone().add(v(0, 0.004, 0.012)), f], net.s.ports[1].enabled ? COL.trunk : COL.idle, 0.0032, false, 'sw|fw')
    const ont = devices.ont.group.getWorldPosition(new THREE.Vector3())
    const wan = rack.fwPort(0)
    addTube([wan, wan.clone().add(v(0, -0.004, 0.012)), wan.clone().add(v(0.03, -0.03, 0.04)), v(rx + 0.25, wan.y - 0.02, rz + 0.39), v(rx + 0.272, wan.y + 0.05, rz + 0.33), v(rx + 0.272, 1.9, rz + 0.33), v(rx + 0.2, 2.08, rz + 0.1), v(ont.x - 0.3, 2.05, ont.z + 0.06), ont.clone().add(v(0, 0.1, 0.03))], net.s.ontLink ? '#5b6068' : COL.idle, 0.0034, !net.s.ontLink, 'fw|ont')
    const isp = devices.isp.group.getWorldPosition(new THREE.Vector3()).add(v(0, 0.9, 0))
    addTube([ont.clone().add(v(0, -0.1, -0.02)), v(ont.x, 0.25, -8.3), v(ont.x, -0.05, -9.4), v(isp.x, 0.4, isp.z + 0.3), isp], net.s.isp.up ? '#d9a21b' : COL.idle, 0.014, !net.s.isp.up, 'ont|isp')
    // fibre into the distance
    addTube([isp, v(isp.x, 0.2, isp.z - 2), v(isp.x - 2, -0.1, isp.z - 14), v(isp.x - 6, -0.15, isp.z - 40)], net.s.isp.up ? '#d9a21b' : COL.idle, 0.02, true, null)
  }

  // ---------- labels ----------
  const labelEls = {}
  const labelMeta = {}
  for (const d of DEVICES) {
    if (!devices[d.id]) continue
    const el2 = document.createElement('button')
    el2.type = 'button'
    el2.className = 'dlabel'
    el2.dataset.id = d.id
    el2.innerHTML = '<i class="dot"></i><span class="t"><b></b><small class="mono"></small></span>'
    const o = new CSS2DObject(el2)
    o.position.copy(devices[d.id].anchor)
    devices[d.id].group.add(o)
    labelEls[d.id] = el2
  }
  // rack devices: their labels are stacked; fan them out to the side
  for (const id of ['fw', 'sw', 'nas']) { const o = devices[id].group.children.find((c) => c.isCSS2DObject); o.position.set(0.33, id === 'fw' ? -0.04 : id === 'sw' ? 0.06 : -0.12, 0.08); o.center.set(0, 0.5) }
  for (const id of ['fw', 'sw', 'nas']) labelEls[id].classList.add('side')

  function setLabel(id, { title, sub, state }) {
    const e = labelEls[id]
    if (!e) return
    e.querySelector('b').textContent = title
    e.querySelector('small').textContent = sub ?? ''
    e.querySelector('small').hidden = !sub
    e.dataset.state = state ?? 'ok'
  }

  // ---------- packet ----------
  const halo = canvasTex(128, 128, (ctx, w) => { const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, w) }).t
  const packet = new THREE.Group()
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), new THREE.MeshBasicMaterial({ color: COL.path, toneMapped: false }))
  const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: COL.path, transparent: true, depthWrite: false, opacity: 0.9 }))
  glowS.scale.setScalar(0.55)
  packet.add(core, glowS)
  packet.visible = false
  scene.add(packet)
  const trail = []
  for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: COL.path, transparent: true, depthWrite: false, opacity: 0 })); s.scale.setScalar(0.2); scene.add(s); trail.push(s) }
  const pulse = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color: COL.bad, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
  pulse.rotation.x = -Math.PI / 2
  scene.add(pulse)
  const selRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 64), new THREE.MeshBasicMaterial({ color: '#1d1b19', transparent: true, opacity: 0, depthWrite: false }))
  selRing.rotation.x = -Math.PI / 2
  selRing.position.y = 0.012
  scene.add(selRing)

  function anchorWorld(id) {
    const d = devices[id]
    if (!d) return new THREE.Vector3()
    return d.group.localToWorld(d.anchor.clone().multiplyScalar(0.5))
  }
  function curveBetween(a, b) {
    if (curves[`${a}|${b}`]) return { c: curves[`${a}|${b}`], rev: false }
    if (curves[`${b}|${a}`]) return { c: curves[`${b}|${a}`], rev: true }
    // radio hop: an arc through the air
    const p = anchorWorld(a), q = anchorWorld(b)
    const mid = p.clone().lerp(q, 0.5).add(v(0, 0.8, 0))
    return { c: new THREE.QuadraticBezierCurve3(p, mid, q), rev: false }
  }

  let anim = null
  /** Fly the packet through a list of node ids; resolves when done. `stopAt` is where it fails, if it does. */
  function playJourney(nodes, { ok, color = COL.path, duration = 6, onNode } = {}) {
    return new Promise((resolve) => {
      const segs = []
      for (let i = 0; i < nodes.length - 1; i++) {
        const { c, rev } = curveBetween(nodes[i], nodes[i + 1])
        segs.push({ c, rev, len: c.getLength(), to: nodes[i + 1] })
      }
      const total = segs.reduce((a, s) => a + s.len, 0)
      const speed = Math.max(4, total / duration)
      if (!segs.length) { onNode?.(nodes[0], 0); finish(nodes[0], ok); resolve(); return }
      core.material.color.set(color); glowS.material.color.set(color); for (const t of trail) t.material.color.set(color)
      packet.visible = true
      anim = { segs, i: 0, d: 0, speed, total, onNode, resolve, ok, hist: [] }
      onNode?.(nodes[0], 0)
    })
  }
  function finish(id, ok) {
    const p = anchorWorld(id)
    pulse.position.set(p.x, 0.02, p.z)
    pulse.material.color.set(ok ? COL.ok : COL.bad)
    pulse.userData.t = 0
    pulse.userData.on = true
  }

  // ---------- live update from the engine ----------
  let level = 'standard'
  let lastNet = null
  function update(net, health, levelNow = level) {
    level = levelNow
    lastNet = net
    // cables
    for (const c of cableGroup.children) c.geometry.dispose()
    cableGroup.clear()
    for (const k of Object.keys(curves)) delete curves[k]
    infraCurves(net)
    const plugged = { 1: net.s.ports[1].enabled ? COL.trunk : COL.idle }
    for (const w of net.wires()) {
      if (['isp-ont', 'ont-fw', 'fw-sw'].includes(w.id) || w.kind === 'wifi') continue
      const id = w.a
      if (!devices[id]) continue
      if (w.unplugged) {
        // a loose cable coiled on the floor next to the desk
        const p = devices[id].group.getWorldPosition(new THREE.Vector3())
        const pts = [p.clone().add(v(0, -0.1, 0)), v(p.x + 0.15, 0.4, p.z + 0.1), v(p.x + 0.35, 0.03, p.z + 0.35)]
        for (let i = 0; i < 10; i++) pts.push(v(p.x + 0.45 + Math.cos(i * 1.2) * 0.16, 0.03 + i * 0.002, p.z + 0.45 + Math.sin(i * 1.2) * 0.16))
        addTube(pts, '#8d867d', 0.012, false, null)
        continue
      }
      const vl = w.vlans.length > 1 ? null : w.vlans[0]
      const hex = !w.up ? COL.idle : w.kind === 'trunk' ? COL.trunk : VCOL[vl] ?? COL.idle
      const pts = routeTo(id, w.port)
      if (w.port != null) {
        // thick run under the floor and up the duct; a thin patch cord from the duct to the plug
        const k = pts.length - 6
        addTube(pts.slice(0, k + 1), hex, 0.013, !w.up, null)
        addTube(pts.slice(k), hex, 0.003, !w.up, null)
        curves[`${id}|sw`] = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05)
        plugged[w.port] = hex
      } else addTube(pts, hex, 0.013, !w.up, `${id}|sw`)
    }
    for (let n = 1; n <= 24; n++) rack.plug(n, plugged[n] ?? null)
    // switch port LEDs
    for (let n = 1; n <= 24; n++) {
      const p = net.s.ports[n]
      const who = net.whoIsOnPort(n)
      const hex = !p.enabled ? '#c27b1a' : who ? (p.mode === 'trunk' ? '#e8f1ff' : VCOL[p.vlan]) : '#2a2c30'
      switchPorts[n].led.material = led(hex)
      switchPorts[n].active = !!who && p.enabled
    }
    // device LEDs + labels + screens
    for (const d of DEVICES) {
      const h = health[d.id] ?? { state: 'ok' }
      const hex = h.state === 'ok' ? COL.ok : h.state === 'warn' ? COL.warn : COL.bad
      for (const l of leds[d.id] ?? []) if (!['ap-office', 'ap-lobby'].includes(d.id)) l.material = led(hex)
      if (d.kind === 'ap') { const up = net.s.aps[d.id].up; leds[d.id][0].material = led(up ? (h.state === 'ok' ? '#47a3ff' : COL.warn) : '#333') }
      const cfg = net.s.hosts[d.id] ? net.config(d.id) : null
      const vl = cfg?.vlan
      const sub = level === 'engineer' ? (cfg?.ip ? `${cfg.ip}${vl ? ` · v${vl}` : ''}` : d.host) : level === 'standard' ? (cfg?.ip ?? (d.kind === 'switch' ? '24 ports' : d.kind === 'firewall' ? 'Gateway · DHCP · DNS' : d.kind === 'ap' ? '2 Wi-Fi networks' : d.kind === 'modem' ? 'Fibre handoff' : d.kind === 'cloud' ? 'Lakeshore Fibre' : '')) : ''
      setLabel(d.id, { title: level === 'basic' ? d.plain : level === 'engineer' ? d.host : d.name, sub, state: h.state })
      if (d.id === 'fw') rack.fwStatus(h.state)
      if (d.kind === 'printer') {
        const cfg2 = net.config(d.id)
        paintScreen(screens.prn, { net: h.state === 'ok' ? 'ok' : h.state === 'warn' ? 'warn' : 'down', title: h.state === 'ok' ? 'Ready' : 'Network error', ip: cfg2?.ip ?? '—', line2: h.state === 'ok' ? 'printer.cedar.lan' : `VLAN ${cfg2?.vlan ?? '?'} · check port`, jobs: h.state === 'ok' ? 0 : 3 })
      }
    }
    // Wi-Fi coverage
    for (const [id, rings] of Object.entries(wifiRings)) rings.forEach((r) => (r.userData.on = net.s.aps[id].up && health[id]?.state !== 'down'))
  }

  // ---------- picking / hover / selection ----------
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  function pickAt(x, y) {
    const r = renderer.domElement.getBoundingClientRect()
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(pickables, false)[0]
    return hit?.object.userData.id ?? null
  }
  let selected = null
  let personAnchor = () => null
  function select(id) {
    selected = id
    for (const [k, e] of Object.entries(labelEls)) e.classList.toggle('is-sel', k === id)
    if (!id) { selRing.material.opacity = 0; return }
    placeRing()
    selRing.material.opacity = 0.7
  }
  function placeRing() {
    const p = selected?.startsWith('person:') ? personAnchor(selected.slice(7)) : anchorWorld(selected)
    if (p) { selRing.position.x = p.x; selRing.position.z = p.z }
  }
  function setHover(id) { for (const [k, e] of Object.entries(labelEls)) e.classList.toggle('is-hover', k === id) }

  // ---------- camera ----------
  const FOCUS = {
    rack: { pos: [-8.6, 2.6, -3.4], target: [-11.2, 1.1, -7.1] },
    sw: { pos: [-10.76, 1.79, -6.18], target: [-11.08, 1.67, -6.8] },
    fw: { pos: [-10.76, 1.72, -6.18], target: [-11.08, 1.6, -6.8] },
    nas: { pos: [-10.76, 1.53, -6.18], target: [-11.08, 1.41, -6.8] },
    ont: { pos: [-8.2, 2.2, -4.8], target: [-9.8, 1.2, -7.8] },
    isp: { pos: [-4.5, 6, -4], target: [-9.6, 0.4, -11.5] },
    'pc-reception': { pos: [-7.5, 2.0, 2.7], target: [-8.3, 1.0, 4.6] },
    'pc-1': { pos: [0.35, 2.05, 3.6], target: [-0.4, 0.98, 1.5] },
    'pc-2': { pos: [2.15, 2.05, 3.6], target: [1.4, 0.98, 1.5] },
    'pc-3': { pos: [4.75, 2.05, 3.6], target: [4.0, 0.98, 1.5] },
    'pc-4': { pos: [6.55, 2.05, 3.6], target: [5.8, 0.98, 1.5] },
    prn: { pos: [7.4, 2.4, -4.2], target: [5.6, 0.8, -6.9] },
    'lap-partner': { pos: [11.0, 1.95, -2.85], target: [10.3, 0.85, -4.65] },
    'phone-guest': { pos: [-9.9, 1.75, 4.55], target: [-10.95, 0.85, 3.75] },
    'ap-office': { pos: [7, 6.5, 6], target: [2.7, 1.4, -0.4] },
    'ap-lobby': { pos: [-4.5, 6, 9], target: [-9, 1.4, 3.2] },
  }
  let fly = null, follow = null, atHome = false
  function flyTo(id, dur = 1.4) {
    follow = null
    atHome = !id
    resize()
    const f = id ? FOCUS[id] : null
    // the rack gear is small: let the camera come right up to it, then give the room back
    const minD = id && ['sw', 'fw', 'nas'].includes(id) ? 0.8 : 3
    controls.minDistance = 0.8
    const k = id && ['sw', 'fw', 'nas', 'ont'].includes(id) ? 1.5 : id && /^(pc-|lap-|phone-)/.test(id) ? 1.75 : 2.3
    const to = f ? { pos: v(...f.target).add(v(...f.pos).sub(v(...f.target)).multiplyScalar(k * scale)), target: v(...f.target) } : HOME
    if (reduced) { camera.position.copy(to.pos); controls.target.copy(to.target); controls.minDistance = minD; return }
    fly = { t: 0, dur, minD, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: to.pos.clone(), toT: to.target.clone() }
  }
  /** Fly to an arbitrary viewpoint (used to follow a person). */
  function flyToPoint(pos, target, dur = 1.3) {
    resize()
    atHome = false
    if (reduced) { camera.position.copy(pos); controls.target.copy(target); return }
    fly = { t: 0, dur, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: pos.clone(), toT: target.clone() }
  }
  const ease = (t) => 1 - Math.pow(1 - t, 4)

  // ---------- frame ----------
  let w = 0, h = 0
  // Panels cover part of a small screen. `inset` is how much; the picture is slid so the scene's centre lands in the
  // middle of what is left (a view offset, so picking and labels stay true), and "whole floor" backs off to fit it.
  let inset = { top: 0, right: 0, bottom: 0, left: 0 }, insetDirty = false, scale = 1, compact = false
  const off = { x: 0, y: 0 }, offTo = { x: 0, y: 0 }
  const applyOffset = () => { if (Math.abs(off.x) < 0.5 && Math.abs(off.y) < 0.5) camera.clearViewOffset(); else camera.setViewOffset(w, h, -off.x, -off.y, w, h) }
  function setInsets(i) {
    if (i.top === inset.top && i.right === inset.right && i.bottom === inset.bottom && i.left === inset.left) return
    inset = { ...i }; insetDirty = true
    // still on the whole-floor view: re-frame it for the space that is left
    if (atHome && fly) { resize(); fly.toP.copy(HOME.pos); fly.toT.copy(HOME.target) }
    else if (atHome) { resize(); if (reduced) { camera.position.copy(HOME.pos); controls.target.copy(HOME.target) } else fly = { t: 0, dur: 0.7, home: true, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: HOME.pos.clone(), toT: HOME.target.clone() } }
  }
  function resize() {
    const r = el.getBoundingClientRect()
    const sized = r.width !== w || r.height !== h
    if (!sized && !insetDirty) return
    insetDirty = false
    if (sized) {
      w = r.width; h = r.height
      renderer.setSize(w, h, false)
      renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'
      labels.setSize(w, h)
      camera.aspect = w / h
    }
    const fw = Math.max(w * 0.3, w - inset.left - inset.right), fh = Math.max(h * 0.22, h - inset.top - inset.bottom)
    offTo.x = (inset.left - inset.right) / 2; offTo.y = (inset.top - inset.bottom) / 2
    if (sized) { off.x = offTo.x; off.y = offTo.y; camera.updateProjectionMatrix(); applyOffset() }
    // tall and thin: look down the long side of the floor so it stands upright on the screen
    const tall = fw / fh < 1.2
    const dist = 48 * (tall ? Math.max((0.85 * h) / fh, h / fw) : Math.max(h / fh, (1.55 * h) / fw))
    controls.maxDistance = Math.max(60, dist * 1.2)
    HOME.target.copy(tall ? HOME_TALL_TARGET : HOME_WIDE_TARGET)
    HOME.pos.copy(HOME.target).addScaledVector(tall ? HOME_DIR_TALL : HOME_DIR, dist)
    // close-ups: back off enough that the same slice of room fits the free area
    scale = Math.max(1, Math.min(3, (0.8 * h) / fh, (0.95 * h) / fw))
    compact = w < 600
  }
  const clock = new THREE.Timer()
  let elapsed = 0
  function frame() {
    clock.update()
    const dt = Math.min(clock.getDelta(), 0.05)
    elapsed += dt
    resize()
    if (fly) {
      if (follow) { const q = follow.get(); if (q) { const d = q.clone().sub(follow.last); d.y = 0; fly.toP.add(d); fly.toT.add(d); fly.fromP.add(d); fly.fromT.add(d); follow.last.copy(q) } }
      fly.t += dt / fly.dur
      const k = ease(Math.min(1, fly.t))
      camera.position.lerpVectors(fly.fromP, fly.toP, k)
      controls.target.lerpVectors(fly.fromT, fly.toT, k)
      if (fly.t >= 1) { if (fly.minD) controls.minDistance = fly.minD; fly = null }
    }
    if (Math.abs(offTo.x - off.x) > 0.5 || Math.abs(offTo.y - off.y) > 0.5) {
      const k = reduced ? 1 : Math.min(1, dt * 7)
      off.x += (offTo.x - off.x) * k; off.y += (offTo.y - off.y) * k
      applyOffset()
    }
    controls.update()
    // small screens stand further back than the fog was tuned for: push it out by the same amount
    const far = Math.max(0, camera.position.distanceTo(controls.target) - 60)
    scene.fog.near = 38 + far; scene.fog.far = 80 + far
    labels.domElement.classList.toggle('compact', compact && camera.position.distanceTo(controls.target) > 24)
    rack.tick(elapsed, reduced)
    // switch activity blink
    for (let n = 1; n <= 24; n++) { const p = switchPorts[n]; p.led.visible = !p.active || reduced || Math.sin(elapsed * (9 + n) + n) > -0.6 }
    // Wi-Fi rings
    for (const rings of Object.values(wifiRings)) rings.forEach((r, i) => {
      if (!r.userData.on) { r.material.opacity = 0; return }
      const t = reduced ? 0.5 : ((elapsed * 0.35 + i / 3) % 1)
      const s = 0.6 + t * 4.2
      r.scale.set(s, s, s)
      r.material.opacity = 0.22 * (1 - t)
    })
    // packet
    if (anim) {
      const a = anim, seg = a.segs[a.i]
      a.d += a.speed * dt
      const u = Math.min(1, a.d / seg.len)
      const p = seg.c.getPointAt(seg.rev ? 1 - u : u)
      packet.position.copy(p)
      a.hist.unshift(p.clone()); if (a.hist.length > 40) a.hist.pop()
      trail.forEach((s, i) => { const q = a.hist[i * 2 + 2]; if (q) { s.position.copy(q); s.material.opacity = 0.5 * (1 - i / trail.length); s.scale.setScalar(0.22 * (1 - i / trail.length) + 0.05) } })
      if (u >= 1) {
        a.onNode?.(seg.to, a.i + 1)
        a.i++; a.d = 0
        if (a.i >= a.segs.length) {
          finish(seg.to, a.ok)
          anim = null
          setTimeout(() => { packet.visible = false; trail.forEach((s) => (s.material.opacity = 0)) }, 900)
          a.resolve()
        }
      }
    }
    if (pulse.userData.on) {
      pulse.userData.t += dt
      const t = pulse.userData.t % 1.2 / 1.2
      pulse.scale.setScalar(0.3 + t * 1.6)
      pulse.material.opacity = 0.75 * (1 - t)
      if (pulse.userData.t > 3.6) { pulse.userData.on = false; pulse.material.opacity = 0 }
    }
    for (const fn of frameHooks) fn(dt, elapsed, camera)
    if (follow && !fly) {
      const q = follow.get()
      if (q) { const d = q.clone().sub(follow.last); d.y = 0; camera.position.add(d); controls.target.add(d); follow.last.copy(q) }
    }
    if (selected) { placeRing(); const s = 1 + Math.sin(elapsed * 3) * 0.04; selRing.scale.set(s, s, s) }
    renderer.render(scene, camera)
    labels.render(scene, camera)
    requestAnimationFrame(frame)
  }

  const frameHooks = []
  // Keep the camera with a person as they walk; any drag of the view lets go.
  controls.addEventListener('start', () => { follow = null; atHome = false })
  return {
    follow: (get) => { const q = get?.(); follow = q ? { get, last: q.clone() } : null },
    renderer, scene, camera, controls, devices, labelEls, chairs, chairList,
    update, pickAt, select, setHover, flyTo, flyToPoint, playJourney, setInsets, viewScale: () => scale, start: () => requestAnimationFrame(frame),
    onFrame: (fn) => frameHooks.push(fn),
    addPickable: (m) => pickables.push(m),
    setPersonAnchor: (fn) => { personAnchor = fn },
    /** Move a device into something else (the visitor's hands). */
    attachDevice: (id, parent) => { const g = devices[id].group; parent.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0) },
    drawScreen: (id, view) => { if (screens[id]) paintScreen(screens[id], view) },
    stopPulse: () => { pulse.userData.on = false; pulse.material.opacity = 0 },
    COL,
  }
}
