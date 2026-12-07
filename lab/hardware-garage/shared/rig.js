// Hardware Garage — procedural 3D rig. Every part is built from geometry so it can be swapped,
// exploded and inspected. Units: 1 = 10 cm. Rear of case at -x, front at +x, glass side at +z.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import gsap from 'gsap'
import { resolve } from './catalog.js'
import { gpuLayout } from './engine.js'
import { pcbTexture, meshAlpha, finTexture, brushedTexture, labelTexture, pumpScreen, rearIOTexture, gpuPortsTexture, psuRearTexture, ventAlpha } from './textures.js'

const SLOT = 0.2032

// ---------- materials ----------
function makeMaterials(accent) {
  const brushed = brushedTexture()
  const m = {
    shell: new THREE.MeshStandardMaterial({ color: 0x17181b, metalness: 0.82, roughness: 0.42 }),
    shellInner: new THREE.MeshStandardMaterial({ color: 0x0e0f11, metalness: 0.5, roughness: 0.62 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0.25, roughness: 0.55 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x111113, metalness: 0.05, roughness: 0.48 }),
    satin: new THREE.MeshStandardMaterial({ color: 0x1d1e21, metalness: 0.7, roughness: 0.3 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xc8cbd0, metalness: 1, roughness: 0.3, roughnessMap: brushed }),
    aluDark: new THREE.MeshStandardMaterial({ color: 0x5b5e63, metalness: 1, roughness: 0.34, roughnessMap: brushed }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9da1a6, metalness: 1, roughness: 0.25 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xc8804f, metalness: 1, roughness: 0.22 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: 1, roughness: 0.25 }),
    fin: new THREE.MeshStandardMaterial({ color: 0xa9adb3, metalness: 1, roughness: 0.32 }),
    finDark: new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.9, roughness: 0.4 }),
    blade: new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0.1, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.94 }),
    slot: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.2, roughness: 0.6 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0.1, roughness: 0.7 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.15, roughness: 0.55 }),
    pin: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.3, roughness: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0b, metalness: 0, roughness: 0.85 }),
    usbBlue: new THREE.MeshStandardMaterial({ color: 0x1f5fd0, metalness: 0.1, roughness: 0.5 }),
    pcbGreen: new THREE.MeshStandardMaterial({ color: 0x163024, metalness: 0.2, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9aa7ad, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.045, envMapIntensity: 0.7, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.03 }),
    glassEdge: new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.3, roughness: 0.4 }),
    rgb: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(accent), emissiveIntensity: 2.6, toneMapped: false }),
    white: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0xfff3e6), emissiveIntensity: 1.3, toneMapped: false }),
    led: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(accent), emissiveIntensity: 1.4, toneMapped: false }),
  }
  return m
}

// ---------- geometry helpers ----------
const box = (w, h, d, mat, r = 0) => new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat)
function at(mesh, x, y, z) { mesh.position.set(x, y, z); return mesh }

function decal(tex, w, h, { emissive = false, opacity = 1 } = {}) {
  const mat = emissive
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, opacity, color: new THREE.Color(1.25, 1.2, 1.15) })
    : new THREE.MeshStandardMaterial({ map: tex, transparent: true, metalness: 0.3, roughness: 0.5, depthWrite: false, opacity })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
  m.renderOrder = 2
  return m
}

const bladeGeoCache = new Map()
function bladeGeometry(size, n) {
  const key = size + ':' + n
  if (bladeGeoCache.has(key)) return bladeGeoCache.get(key)
  const ri = 0.17 * size, ro = 0.455 * size
  const span0 = (Math.PI * 2) / n * 0.62, span1 = (Math.PI * 2) / n * 0.9, sweep = 0.42
  const shape = new THREE.Shape()
  const steps = 10
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, r = ri + (ro - ri) * t, a = sweep * t * t - (span0 + (span1 - span0) * t) / 2
    pts.push([r * Math.cos(a), r * Math.sin(a)])
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps, r = ri + (ro - ri) * t, a = sweep * t * t + (span0 + (span1 - span0) * t) / 2
    pts.push([r * Math.cos(a), r * Math.sin(a)])
  }
  pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
  const geos = []
  for (let b = 0; b < n; b++) {
    const g = new THREE.ShapeGeometry(shape, 4)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i)
      const r = Math.hypot(x, y), a = Math.atan2(y, x)
      const t = (r - ri) / (ro - ri)
      const mid = sweep * t * t
      p.setZ(i, -(a - mid) * r * 0.55)
    }
    g.rotateZ((b / n) * Math.PI * 2)
    geos.push(g)
  }
  const merged = mergeGeometries(geos)
  merged.computeVertexNormals()
  bladeGeoCache.set(key, merged)
  return merged
}

// Fan facing +z (airflow along -z). size 1.2 = 120 mm.
function fan(M, size = 1.2, { ring = true, frame = M.plastic, blades = 9, depth = 0.25, frameless = false } = {}) {
  const g = new THREE.Group()
  if (frameless) {
    const sp = new THREE.Group()
    sp.add(new THREE.Mesh(bladeGeometry(size, blades), M.blade))
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.17, size * 0.17, depth * 0.6, 32), M.satin)
    hb.rotation.x = Math.PI / 2
    sp.add(hb)
    sp.scale.z = 0.3
    const well = new THREE.Mesh(new THREE.CircleGeometry(size * 0.48, 48), M.black)
    well.position.z = -depth * 0.4
    g.add(well, sp)
    g.userData.spin = sp
    g.userData.fan = true
    return g
  }
  const half = size / 2, r = size * 0.11
  const shape = new THREE.Shape()
  shape.moveTo(-half + r, -half)
  shape.lineTo(half - r, -half); shape.quadraticCurveTo(half, -half, half, -half + r)
  shape.lineTo(half, half - r); shape.quadraticCurveTo(half, half, half - r, half)
  shape.lineTo(-half + r, half); shape.quadraticCurveTo(-half, half, -half, half - r)
  shape.lineTo(-half, -half + r); shape.quadraticCurveTo(-half, -half, -half + r, -half)
  const hole = new THREE.Path()
  hole.absarc(0, 0, size * 0.475, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const fg = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 40 })
  fg.translate(0, 0, -depth / 2)
  g.add(new THREE.Mesh(fg, frame))
  // corner screw pads
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.035, size * 0.035, depth + 0.02, 16), M.steel)
    c.rotation.x = Math.PI / 2
    g.add(at(c, sx * (half - size * 0.07), sy * (half - size * 0.07), 0))
  }
  if (ring) {
    for (const z of [depth / 2 + 0.006, -depth / 2 - 0.006]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(size * 0.468, size * 0.011, 8, 64), M.rgb)
      g.add(at(t, 0, 0, z))
    }
  }
  const spin = new THREE.Group()
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.17, size * 0.17, depth * 0.78, 40), M.black)
  hub.rotation.x = Math.PI / 2
  spin.add(hub)
  const cap = new THREE.Mesh(new THREE.CircleGeometry(size * 0.12, 40), M.satin)
  spin.add(at(cap, 0, 0, depth * 0.39 + 0.002))
  const bl = new THREE.Mesh(bladeGeometry(size, blades), M.blade)
  spin.add(bl)
  g.add(spin)
  // rear struts
  for (let i = 0; i < 4; i++) {
    const s = box(size * 0.47, size * 0.03, 0.02, M.plastic)
    s.position.z = -depth / 2 + 0.02
    s.rotation.z = (i * Math.PI) / 2 + 0.3
    s.translateX(size * 0.26)
    g.add(s)
  }
  g.userData.spin = spin
  g.userData.fan = true
  return g
}

function tube(points, radius, mat, seg = 64) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2)
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, 12, false), mat)
}

// ---------- layout: all anchors in rig space ----------
function layoutFor(r) {
  const { w, h, d } = r.case.dims
  const y0 = 0.14, y1 = y0 + h
  const trayZ = -d / 2 + 0.34
  const glassZ = d / 2
  const boardX = -w / 2 + 0.3
  const boardTop = y1 - 0.34
  const bw = r.board.w, bh = r.board.h
  const eeb = r.board.form === 'CEB' || r.board.form === 'EEB' || r.board.socket === 'sTR5'
  const socket = new THREE.Vector3(boardX + (eeb ? 1.45 : 1.05), boardTop - (eeb ? 1.05 : 0.95), trayZ)
  const slot0 = boardTop - (eeb ? 1.95 : 1.75)
  const dimmXs = eeb ? [0.62, 0.72, 2.18, 2.28, 0.52, 2.38, 0.42, 2.48] : [1.64, 1.73, 1.82, 1.91]
  const shroudTop = y0 + 0.95
  return { w, h, d, y0, y1, trayZ, glassZ, boardX, boardTop, bw, bh, eeb, socket, slot0, dimmXs, shroudTop, rearX: -w / 2, frontX: w / 2 }
}

// ---------- panel helpers (real cut-outs, not painted ones) ----------
const rectPath = (a0, a1, b0, b1, r = 0.03) => {
  const p = new THREE.Path()
  r = Math.min(r, (a1 - a0) / 2, (b1 - b0) / 2)
  p.moveTo(a0 + r, b0); p.lineTo(a1 - r, b0); p.quadraticCurveTo(a1, b0, a1, b0 + r)
  p.lineTo(a1, b1 - r); p.quadraticCurveTo(a1, b1, a1 - r, b1)
  p.lineTo(a0 + r, b1); p.quadraticCurveTo(a0, b1, a0, b1 - r)
  p.lineTo(a0, b0 + r); p.quadraticCurveTo(a0, b0, a0 + r, b0)
  return p
}
function panelGeo(a0, a1, b0, b1, holes, thick) {
  const s = new THREE.Shape()
  s.moveTo(a0, b0); s.lineTo(a1, b0); s.lineTo(a1, b1); s.lineTo(a0, b1); s.lineTo(a0, b0)
  holes.forEach((h) => s.holes.push(h.circle ? (() => { const p = new THREE.Path(); p.absarc(h.circle[0], h.circle[1], h.circle[2], 0, Math.PI * 2, true); return p })() : rectPath(...h)))
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 })
}
// Panel in the XY plane (normal +z), front face at z + thick
const panelXY = (x0, x1, y0, y1, holes, thick, mat) => new THREE.Mesh(panelGeo(x0, x1, y0, y1, holes, thick), mat)
// Panel in the XZ plane (horizontal); holes given as [x0, x1, z0, z1]; bottom face at y = 0
function panelXZ(x0, x1, z0, z1, holes, thick, mat) {
  const flip = (h) => (h.circle ? { circle: [h.circle[0], -h.circle[1], h.circle[2]] } : [h[0], h[1], -h[3], -h[2], h[4]])
  const g = panelGeo(x0, x1, -z1, -z0, holes.map(flip), thick)
  g.rotateX(-Math.PI / 2)
  return new THREE.Mesh(g, mat)
}
// Panel in the ZY plane (vertical, normal -x); holes [z0, z1, y0, y1]; spans x in [-thick, 0]
function panelZY(z0, z1, y0, y1, holes, thick, mat) {
  const g = panelGeo(z0, z1, y0, y1, holes, thick)
  g.rotateY(-Math.PI / 2)
  return new THREE.Mesh(g, mat)
}
// Rubber grommet lip around a rectangular hole in the XY plane
function grommet(M, g, x0, x1, y0, y1, z) {
  const lip = 0.035
  const w = x1 - x0, hgt = y1 - y0
  g.add(at(box(w + lip * 2, lip, 0.03, M.rubber, 0.012), (x0 + x1) / 2, y1 + lip / 2 - 0.004, z))
  g.add(at(box(w + lip * 2, lip, 0.03, M.rubber, 0.012), (x0 + x1) / 2, y0 - lip / 2 + 0.004, z))
  g.add(at(box(lip, hgt, 0.03, M.rubber, 0.012), x0 - lip / 2 + 0.004, (y0 + y1) / 2, z))
  g.add(at(box(lip, hgt, 0.03, M.rubber, 0.012), x1 + lip / 2 - 0.004, (y0 + y1) / 2, z))
}
// Grommet around a horizontal hole (XZ plane)
function grommetXZ(M, g, x0, x1, z0, z1, y) {
  const lip = 0.035
  g.add(at(box(x1 - x0 + lip * 2, 0.03, lip, M.rubber, 0.012), (x0 + x1) / 2, y, z0 - lip / 2 + 0.004))
  g.add(at(box(x1 - x0 + lip * 2, 0.03, lip, M.rubber, 0.012), (x0 + x1) / 2, y, z1 + lip / 2 - 0.004))
  g.add(at(box(lip, 0.03, z1 - z0, M.rubber, 0.012), x0 - lip / 2 + 0.004, y, (z0 + z1) / 2))
  g.add(at(box(lip, 0.03, z1 - z0, M.rubber, 0.012), x1 + lip / 2 - 0.004, y, (z0 + z1) / 2))
}
function screwHead(M, r = 0.03, axis = 'z') {
  const s = new THREE.Group()
  const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, r * 0.6, 20), M.steel)
  const slotA = box(r * 1.5, r * 0.62, r * 0.3, M.black)
  const slotB = box(r * 0.3, r * 0.62, r * 1.5, M.black)
  slotA.position.y = slotB.position.y = r * 0.06
  s.add(head, slotA, slotB)
  if (axis === 'z') s.rotation.x = Math.PI / 2
  if (axis === '-x') s.rotation.z = Math.PI / 2
  return s
}

// ---------- shared anchor points for cable routing ----------
// Cut-outs in the tray and shroud. Cables are built to run through exactly these.
function holesFor(L) {
  const { boardX: bx, boardTop: bt, bw, trayZ, rearX, y0, shroudTop, glassZ } = L
  const gx = bx + bw + 0.3
  return {
    gx,
    tray: [
      { id: 'top', x0: bx + 0.12, x1: bx + 0.95, y0: bt + 0.08, y1: bt + 0.22 }, // EPS pass-through
      { id: 'g1', x0: gx - 0.07, x1: gx + 0.07, y0: bt - 0.62, y1: bt - 0.12 }, // fans / RGB
      { id: 'g24', x0: gx - 0.07, x1: gx + 0.07, y0: bt - 1.5, y1: bt - 0.8 }, // 24-pin
      { id: 'g3', x0: gx - 0.07, x1: gx + 0.07, y0: bt - 2.4, y1: bt - 1.85 }, // USB / front panel
      { id: 'cpu', x0: L.socket.x - 0.55, x1: L.socket.x + 0.55, y0: L.socket.y - 0.55, y1: L.socket.y + 0.55, hidden: true }, // backplate access
      { id: 'psu', x0: rearX + 2.3, x1: rearX + 2.9, y0: y0 + 0.3, y1: shroudTop - 0.15, hidden: true }, // under the shroud
    ],
    shroud: { x0: rearX + 1.35, x1: rearX + 2.8, z0: trayZ + 1.56, z1: Math.min(glassZ - 0.2, trayZ + 1.8) },
    behindZ: trayZ - 0.15,
  }
}

function psuLayout(r, L) {
  const len = r.psu.watts >= 1600 ? 2.0 : r.psu.watts >= 1200 ? 1.8 : 1.6
  const x = L.rearX + 0.1 + len / 2, y = L.y0 + 0.08 + 0.43, z = L.trayZ - 0.1 + 0.75
  const fx = x + len / 2 + 0.005
  const sockets = {
    mb: { x: fx, y: y - 0.12, z: z - 0.48, w: 0.1, h: 0.3, d: 0.16 },
    cpu: [{ x: fx, y: y + 0.22, z: z - 0.48, w: 0.1, h: 0.1, d: 0.16 }, { x: fx, y: y + 0.22, z: z - 0.27, w: 0.1, h: 0.1, d: 0.16 }],
    gpu: Array.from({ length: r.psu.gpuPlugs }, (_, i) => ({ x: fx, y: y + 0.18 - (i % 2) * 0.22, z: z + 0.05 + Math.floor(i / 2) * 0.26, w: 0.1, h: 0.1, d: 0.2 })),
  }
  return { len, x, y, z, sockets }
}

// ---------- builders ----------
function buildCase(M, r, L) {
  const g = new THREE.Group()
  const { w, h, d, y0, y1, trayZ } = L
  const t = 0.05
  const cy = y0 + h / 2
  const H = holesFor(L)
  g.add(at(box(w, h, t, M.shell, 0.02), 0, cy, -d / 2 + t / 2)) // right side
  g.add(at(box(w + 0.04, t, d + 0.04, M.shell, 0.02), 0, y0 + t / 2, 0)) // bottom

  // top panel with a fan cut-out under a fine dust-filter mesh
  const topHole = [L.rearX + 0.45, L.frontX - 0.55, trayZ + 0.3, L.glassZ - 0.22, 0.05]
  const topP = panelXZ(-w / 2 - 0.02, w / 2 + 0.02, -d / 2 - 0.02, d / 2 + 0.02, [topHole], t, M.shell)
  topP.position.y = y1 - t
  g.add(topP)
  const meshMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0.7, roughness: 0.5, alphaMap: meshAlpha([(topHole[1] - topHole[0]) * 14, (topHole[3] - topHole[2]) * 14]), alphaTest: 0.5, side: THREE.DoubleSide })
  const filt = new THREE.Mesh(new THREE.PlaneGeometry(topHole[1] - topHole[0] + 0.06, topHole[3] - topHole[2] + 0.06), meshMat)
  filt.rotation.x = -Math.PI / 2
  g.add(at(filt, (topHole[0] + topHole[1]) / 2, y1 + 0.004, (topHole[2] + topHole[3]) / 2))

  // front-panel I/O on top, near the front edge
  const io = new THREE.Group()
  const ioX = L.frontX - 0.28
  const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 32), M.alu)
  io.add(at(pb, ioX, y1 + 0.015, 0.55))
  const pbRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 8, 40), M.led)
  pbRing.rotation.x = Math.PI / 2
  io.add(at(pbRing, ioX, y1 + 0.006, 0.55))
  const usbA = (z, blue) => {
    io.add(at(box(0.07, 0.012, 0.15, M.steel), ioX, y1 + 0.003, z))
    io.add(at(box(0.05, 0.014, 0.12, M.black), ioX, y1 + 0.004, z))
    io.add(at(box(0.018, 0.016, 0.1, blue ? M.usbBlue : M.plastic), ioX - 0.012, y1 + 0.005, z))
  }
  usbA(0.22, true); usbA(0.04, true)
  io.add(at(box(0.04, 0.012, 0.1, M.steel, 0.018), ioX, y1 + 0.003, -0.12))
  io.add(at(box(0.022, 0.014, 0.075, M.black, 0.01), ioX, y1 + 0.004, -0.12))
  const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 20), M.black)
  io.add(at(jack, ioX, y1 + 0.004, -0.26))
  const jr = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 6, 24), M.steel)
  jr.rotation.x = Math.PI / 2
  io.add(at(jr, ioX, y1 + 0.006, -0.26))
  const rst = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 16), M.satin)
  io.add(at(rst, ioX, y1 + 0.004, -0.38))
  g.add(io)

  // rear panel with real openings: I/O, exhaust fan, expansion slots and the PSU bay
  const slotTop = L.slot0 + 0.16, slotBot = Math.max(L.shroudTop - 0.05, L.slot0 - r.case.slots * SLOT - 0.05)
  const fanY = L.boardTop - 0.8, fanZ = trayZ + 0.95
  const psuZ0 = trayZ - 0.05, psuZ1 = trayZ + 1.35
  const rear = panelZY(-d / 2, d / 2, y0, y1, [
    [trayZ + 0.02, trayZ + 0.4, L.boardTop - 1.3, L.boardTop - 0.08, 0.01],
    { circle: [fanZ, fanY, 0.56] },
    [trayZ + 0.22, trayZ + 1.36, slotBot, slotTop, 0.01],
    [psuZ0, psuZ1, y0 + 0.1, y0 + 0.92, 0.02],
  ], t, M.shell)
  rear.position.x = -w / 2 + t
  g.add(rear)
  // hex grille over the exhaust fan opening
  const grille = new THREE.Mesh(new THREE.CircleGeometry(0.565, 48), new THREE.MeshStandardMaterial({ color: 0x17181b, metalness: 0.8, roughness: 0.42, alphaMap: ventAlpha([7, 7]), alphaTest: 0.5, side: THREE.DoubleSide }))
  grille.rotation.y = -Math.PI / 2
  g.add(at(grille, -w / 2 + 0.01, fanY, fanZ))
  // slot retention bar + thumbscrews
  g.add(at(box(0.04, 0.1, 1.2, M.shell, 0.01), -w / 2 - 0.02, slotTop + 0.06, trayZ + 0.8))
  for (let i = 0; i < 2; i++) {
    const ts = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 16), M.black)
    ts.rotation.z = Math.PI / 2
    g.add(at(ts, -w / 2 - 0.05, slotTop + 0.06, trayZ + 0.4 + i * 0.8))
  }
  // side-panel thumbscrews on the rear edge
  for (const yy of [y0 + 0.4, y1 - 0.4]) {
    const ts = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 18), M.black)
    ts.rotation.z = Math.PI / 2
    g.add(at(ts, -w / 2 - 0.03, yy, -d / 2 + 0.12))
  }

  // motherboard tray with real cable cut-outs, rubber grommets on the visible ones
  const tray = panelXY(-w / 2 + 0.05, w / 2 - 0.05, y0 + 0.05, y1 - 0.05, H.tray.map((o) => [o.x0, o.x1, o.y0, o.y1, 0.04]), 0.02, M.shellInner)
  tray.position.z = trayZ - 0.022
  g.add(tray)
  H.tray.filter((o) => !o.hidden).forEach((o) => grommet(M, g, o.x0, o.x1, o.y0, o.y1, trayZ + 0.01))
  // standoffs are part of the board; tie-down points behind the tray
  for (let i = 0; i < 6; i++) g.add(at(box(0.05, 0.03, 0.03, M.steel), H.gx + 0.18, y0 + 1.3 + i * 0.6, trayZ - 0.04))

  // PSU shroud: top with a cable pass-through, front face with window and vents
  const sh = L.shroudTop - y0
  const shroud = new THREE.Group()
  const faceZ = L.glassZ - 0.14
  const S = H.shroud
  const sTop = panelXZ(-w / 2 + 0.05, w / 2 - 0.05, trayZ - 0.02, faceZ + 0.03, [[S.x0, S.x1, S.z0, S.z1, 0.04]], 0.03, M.shell)
  sTop.position.y = L.shroudTop - 0.03
  shroud.add(sTop)
  grommetXZ(M, shroud, S.x0, S.x1, S.z0, S.z1, L.shroudTop + 0.005)
  const faceShape = new THREE.Shape()
  faceShape.moveTo(-w / 2 + 0.05, 0); faceShape.lineTo(w / 2 - 0.05, 0); faceShape.lineTo(w / 2 - 0.05, sh); faceShape.lineTo(-w / 2 + 0.05, sh); faceShape.lineTo(-w / 2 + 0.05, 0)
  const wx0 = -w / 2 + 0.42, wx1 = wx0 + 1.25
  faceShape.holes.push(rectPath(wx0, wx1, 0.22, sh - 0.2, 0.04))
  for (let i = 0; i < 14; i++) {
    const vx = w / 2 - 0.4 - i * 0.12
    faceShape.holes.push(rectPath(vx, vx + 0.05, 0.25, sh - 0.25, 0.02))
  }
  const face = new THREE.Mesh(new THREE.ExtrudeGeometry(faceShape, { depth: 0.03, bevelEnabled: false }), M.shell)
  face.position.set(0, y0, faceZ)
  shroud.add(face)
  const brand = decal(labelTexture('KEVTHEDEV LAB', { w: 1024, h: 128, size: 64, tracking: 0.3, color: 'rgba(241,236,229,0.5)' }), 1.6, 0.2)
  shroud.add(at(brand, w / 2 - 1.3 - 0.4, y0 + sh / 2, faceZ + 0.034))
  g.add(shroud)
  // feet
  for (const fx of [-w / 2 + 0.4, w / 2 - 0.4]) for (const fz of [-d / 2 + 0.3, d / 2 - 0.3]) g.add(at(box(0.6, 0.14, 0.3, M.black, 0.04), fx, 0.07, fz))
  // interior LED strip along top edge + the light it throws
  g.add(at(box(w - 0.4, 0.015, 0.015, M.led), 0, y1 - 0.07, L.glassZ - 0.08))
  const il = new THREE.PointLight(0xffd2a8, 3.2, 6, 1.8)
  il.position.set(0.3, y1 - 0.5, L.glassZ - 0.3)
  g.add(il)
  const il2 = new THREE.PointLight(0xffe6cc, 1.4, 4, 1.8)
  il2.position.set(1.2, L.shroudTop + 0.5, L.glassZ - 0.15)
  g.add(il2)
  // front intake fans (inside front panel)
  const nFront = r.case.fans
  const fsz = 1.2
  for (let i = 0; i < nFront; i++) {
    const f = fan(M, fsz)
    f.rotation.y = Math.PI / 2
    f.position.set(w / 2 - 0.22, y1 - 0.95 - i * 1.28, trayZ + 0.95)
    if (f.position.y - fsz / 2 > L.shroudTop - 0.1) g.add(f)
  }
  // rear exhaust
  const rf = fan(M, 1.2)
  rf.rotation.y = -Math.PI / 2
  rf.position.set(-w / 2 + 0.2, fanY, fanZ)
  g.add(rf)
  // top exhaust when there is no radiator up there
  if (r.cooler.kind === 'air') {
    for (let i = 0; i < 2; i++) {
      const tf = fan(M, 1.2)
      tf.rotation.x = -Math.PI / 2
      tf.position.set(-w / 2 + 1.4 + i * 1.3, y1 - 0.2, trayZ + 0.95)
      g.add(tf)
    }
  }
  return g
}

function buildFront(M, r, L) {
  const g = new THREE.Group()
  const { w, h, d, y0 } = L
  if (r.case.front === 'glass') {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.04, h - 0.04), M.glass)
    p.rotation.y = Math.PI / 2
    g.add(at(p, w / 2 + 0.02, y0 + h / 2, 0))
    g.add(at(box(0.05, h, 0.06, M.shell), w / 2 + 0.02, y0 + h / 2, -d / 2 + 0.03))
  } else {
    const mat = new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.75, roughness: 0.45, alphaMap: meshAlpha([d * 9, h * 9]), alphaTest: 0.5, side: THREE.DoubleSide })
    const p = new THREE.Mesh(new THREE.PlaneGeometry(d, h), mat)
    p.rotation.y = Math.PI / 2
    g.add(at(p, w / 2 + 0.03, y0 + h / 2, 0))
    // frame rails
    g.add(at(box(0.08, h, 0.1, M.shell, 0.03), w / 2 + 0.03, y0 + h / 2, d / 2 - 0.05))
    g.add(at(box(0.08, h, 0.1, M.shell, 0.03), w / 2 + 0.03, y0 + h / 2, -d / 2 + 0.05))
    g.add(at(box(0.012, h * 0.5, 0.012, M.led), w / 2 + 0.075, y0 + h * 0.5, d / 2 - 0.1))
  }
  return g
}

function buildGlass(M, r, L) {
  const g = new THREE.Group()
  const { w, h, y0, glassZ } = L
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), M.glass)
  g.add(at(p, 0, y0 + h / 2, glassZ))
  // black ceramic border
  const bwid = 0.12
  g.add(at(box(w, bwid, 0.012, M.glassEdge), 0, y0 + h - bwid / 2, glassZ))
  g.add(at(box(w, bwid, 0.012, M.glassEdge), 0, y0 + bwid / 2, glassZ))
  g.add(at(box(bwid, h, 0.012, M.glassEdge), -w / 2 + bwid / 2, y0 + h / 2, glassZ))
  g.add(at(box(bwid, h, 0.012, M.glassEdge), w / 2 - bwid / 2, y0 + h / 2, glassZ))
  return g
}

function buildBoard(M, r, L) {
  const g = new THREE.Group()
  const b = r.board
  const { boardX: bx, boardTop: bt, trayZ: z, bw, bh } = L
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.02), [M.black, M.black, M.black, M.black, new THREE.MeshStandardMaterial({ map: pcbTexture(b.id.length * 13 + 5, b.name.split(' ')[0]), metalness: 0.25, roughness: 0.55 }), M.black])
  g.add(at(pcb, bx + bw / 2, bt - bh / 2, z + 0.01))
  const zs = z + 0.02
  // I/O shroud + VRM heatsinks
  const io = box(0.44, 1.3, 0.36, M.satin, 0.04)
  g.add(at(io, bx + 0.25, bt - 0.7, zs + 0.18))
  const ioPlate = decal(labelTexture(b.name.split(' ')[0], { w: 512, h: 128, size: 72, color: 'rgba(241,236,229,0.75)' }), 0.38, 0.095)
  ioPlate.rotation.z = Math.PI / 2
  g.add(at(ioPlate, bx + 0.25, bt - 0.75, zs + 0.365))
  g.add(at(box(0.36, 0.02, 0.02, M.led), bx + 0.25, bt - 1.33, zs + 0.37))
  const vrmTopW = L.eeb ? 1.5 : 1.0
  const vrm = box(vrmTopW, 0.3, 0.3, M.satin, 0.03)
  g.add(at(vrm, bx + 0.5 + vrmTopW / 2, bt - 0.22, zs + 0.15))
  // fin grooves on VRM
  for (let i = 0; i < 8; i++) g.add(at(box(vrmTopW - 0.06, 0.012, 0.01, M.aluDark), bx + 0.5 + vrmTopW / 2, bt - 0.11 - i * 0.03, zs + 0.302))
  // chokes around socket
  const choke = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.06), M.aluDark, 24)
  const mtx = new THREE.Matrix4()
  for (let i = 0; i < 12; i++) { mtx.setPosition(bx + 0.56 + i * 0.075, bt - 0.43, zs + 0.03); choke.setMatrixAt(i, mtx) }
  for (let i = 0; i < 12; i++) { mtx.setPosition(bx + 0.5, bt - 0.52 - i * 0.075, zs + 0.03); choke.setMatrixAt(12 + i, mtx) }
  g.add(choke)
  // SMD scatter
  const smd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.012, 0.006), M.black, 380)
  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 380; i++) {
    mtx.makeRotationZ(rnd() < 0.5 ? 0 : Math.PI / 2)
    mtx.setPosition(bx + 0.45 + rnd() * (bw - 0.55), bt - 0.4 - rnd() * (bh - 0.5), zs + 0.003)
    smd.setMatrixAt(i, mtx)
  }
  g.add(smd)
  // capacitors
  const cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 14), M.steel, 10)
  for (let i = 0; i < 10; i++) {
    mtx.makeRotationX(Math.PI / 2)
    mtx.setPosition(bx + bw - 0.5 - (i % 5) * 0.08, bt - 2.0 - Math.floor(i / 5) * 0.09, zs + 0.045)
    cap.setMatrixAt(i, mtx)
  }
  g.add(cap)
  // socket
  const sx = L.socket.x, sy = L.socket.y
  const sockW = L.eeb ? 0.86 : 0.56, sockH = L.eeb ? 0.98 : 0.62
  g.add(at(box(sockW, sockH, 0.03, M.black), sx, sy, zs + 0.015))
  g.add(at(box(sockW * 0.92, 0.04, 0.05, M.steel), sx, sy + sockH / 2 - 0.03, zs + 0.03))
  g.add(at(box(sockW * 0.92, 0.04, 0.05, M.steel), sx, sy - sockH / 2 + 0.03, zs + 0.03))
  // DIMM slots
  L.dimmXs.slice(0, b.dimms).forEach((x) => g.add(at(box(0.035, 1.38, 0.09, M.slot), bx + x, sy + 0.02, zs + 0.045)))
  // PCIe slots
  b.pcie.forEach((p) => {
    const y = L.slot0 - p.pos * SLOT
    const len = p.lanes >= 8 ? 0.89 : 0.89
    g.add(at(box(len, 0.075, 0.11, M.slot), bx + 0.45 + len / 2, y, zs + 0.055))
    if (p.lanes >= 8) g.add(at(box(len + 0.04, 0.085, 0.06, M.steel), bx + 0.45 + len / 2, y, zs + 0.03))
  })
  // chipset heatsink + bottom M.2 covers
  const chip = box(0.72, 0.62, 0.12, M.satin, 0.03)
  g.add(at(chip, bx + bw - 0.5, bt - bh + 0.52, zs + 0.06))
  g.add(at(box(0.5, 0.012, 0.012, M.led), bx + bw - 0.5, bt - bh + 0.82, zs + 0.125))
  g.add(at(box(0.95, 0.26, 0.06, M.satin, 0.02), bx + 0.98, L.slot0 - 4.5 * SLOT, zs + 0.03))
  // ATX 24-pin + EPS
  g.add(at(box(0.1, 0.56, 0.16, M.black, 0.01), bx + bw - 0.08, bt - 1.15, zs + 0.08))
  g.add(at(box(0.36, 0.09, 0.14, M.black, 0.01), bx + 0.4, bt - 0.04, zs + 0.07))
  // rear I/O block reaching out to the case's I/O opening
  const ioLen = bx + 0.03 - (L.rearX + 0.05)
  g.add(at(box(ioLen + 0.05, 1.18, 0.36, M.black), L.rearX + 0.05 + (ioLen + 0.05) / 2, bt - 0.69, zs + 0.18))
  const rio = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.18), new THREE.MeshStandardMaterial({ map: rearIOTexture(), metalness: 0.4, roughness: 0.5 }))
  rio.rotation.y = -Math.PI / 2
  g.add(at(rio, L.rearX + 0.045, bt - 0.69, zs + 0.18))
  // mounting standoffs + screws
  const holes = [[0.2, 0.12], [bw * 0.55, 0.12], [bw - 0.12, 0.12], [0.2, bh * 0.45], [bw - 0.12, bh * 0.45], [0.2, bh - 0.12], [bw * 0.55, bh - 0.12], [bw - 0.12, bh - 0.12]]
  holes.forEach(([hx, hy]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.055, 20), M.gold)
    g.add(at(ring, bx + hx, bt - hy, zs + 0.001))
    g.add(at(screwHead(M, 0.03), bx + hx, bt - hy, zs + 0.012))
  })
  // DIMM latches at both ends of each slot
  L.dimmXs.slice(0, b.dimms).forEach((x) => {
    for (const e of [-1, 1]) g.add(at(box(0.05, 0.05, 0.13, M.slot, 0.008), bx + x, sy + 0.02 + e * 0.715, zs + 0.065))
  })
  // PCIe release latches
  b.pcie.forEach((p) => g.add(at(box(0.06, 0.1, 0.13, M.slot, 0.01), bx + 0.45 + 0.92, L.slot0 - p.pos * SLOT, zs + 0.065)))
  // headers along the bottom edge: USB 3 (blue), front panel, fan, RGB
  const hb = bt - bh + 0.1
  g.add(at(box(0.08, 0.3, 0.1, M.usbBlue), bx + bw - 0.08, hb + 0.55, zs + 0.05))
  for (let i = 0; i < 4; i++) g.add(at(box(0.16, 0.05, 0.08, M.black), bx + bw - 0.4 - i * 0.3, hb, zs + 0.04))
  // USB 3 header cable to the lower grommet (flat, braided)
  const H = holesFor(L)
  const g3 = H.tray.find((o) => o.id === 'g3')
  g.add(at(box(0.09, 0.32, 0.08, M.black, 0.01), bx + bw - 0.08, hb + 0.55, zs + 0.13))
  g.add(ribbon([[bx + bw - 0.08, hb + 0.55, zs + 0.17], [bx + bw + 0.02, hb + 0.55, zs + 0.24], [H.gx - 0.02, hb + 0.6, zs + 0.18], [H.gx, (g3.y0 + g3.y1) / 2 - 0.1, zs + 0.04], [H.gx, (g3.y0 + g3.y1) / 2 - 0.1, L.trayZ - 0.12]], 6, 0.045, [0, 1, 0], 0.018, M.usbBlue))
  // front-panel leads (thin pairs) into the same grommet
  for (let i = 0; i < 3; i++) g.add(tube([[bx + bw - 0.4 - i * 0.3, hb, zs + 0.09], [bx + bw - 0.4 - i * 0.3, hb - 0.02, zs + 0.2], [H.gx - 0.1, g3.y0 + 0.12 + i * 0.05, zs + 0.15], [H.gx, g3.y0 + 0.12 + i * 0.05, zs], [H.gx, g3.y0 + 0.12 + i * 0.05, L.trayZ - 0.1]], 0.011, M.cable, 24))
  return g
}

function buildCPU(M, r, L) {
  const g = new THREE.Group()
  const tr = r.cpu.socket === 'sTR5'
  const s = tr ? 0.72 : 0.4
  const z = L.trayZ + 0.05
  g.add(at(box(s, tr ? s * 1.05 : s, 0.02, M.pcbGreen), L.socket.x, L.socket.y, z))
  const ihs = box(s * 0.9, (tr ? s * 1.05 : s) * 0.9, 0.04, M.alu, 0.01)
  g.add(at(ihs, L.socket.x, L.socket.y, z + 0.03))
  const lbl = decal(labelTexture(r.cpu.name.split(' ').slice(-1)[0], { w: 512, h: 160, size: 80, color: 'rgba(40,40,40,0.8)', sub: r.cpu.cores + ' CORES', subColor: 'rgba(40,40,40,0.6)' }), s * 0.7, s * 0.22)
  g.add(at(lbl, L.socket.x, L.socket.y, z + 0.052))
  return g
}

function buildCooler(M, r, L, pump) {
  const g = new THREE.Group()
  const { socket: s } = L
  const z = L.trayZ + 0.1
  if (r.cooler.kind === 'air') {
    const tr = r.cooler.id === 'tr-air'
    g.add(at(box(tr ? 0.75 : 0.42, tr ? 0.8 : 0.42, 0.1, M.copper, 0.02), s.x, s.y, z + 0.05))
    g.add(at(box(tr ? 0.8 : 0.5, 0.18, 0.08, M.alu, 0.02), s.x, s.y, z + 0.15))
    const stackW = 0.5, stackH = tr ? 1.5 : 1.3, zA = z + 0.45, zB = z + 1.5
    const stacks = tr ? [s.x] : [s.x - 0.55, s.x + 0.55]
    const fins = Math.round((zB - zA) / 0.024)
    const geo = new THREE.BoxGeometry(stackW, stackH, 0.007)
    stacks.forEach((cx) => {
      const im = new THREE.InstancedMesh(geo, M.fin, fins)
      const mtx = new THREE.Matrix4()
      for (let i = 0; i < fins; i++) { mtx.setPosition(cx, s.y, zA + i * 0.024); im.setMatrixAt(i, mtx) }
      g.add(im)
      const cap = box(stackW + 0.02, stackH + 0.02, 0.05, M.satin, 0.02)
      g.add(at(cap, cx, s.y, zB + 0.03))
      g.add(at(box(stackW * 0.6, 0.014, 0.01, M.copper), cx, s.y, zB + 0.06))
    })
    // heat pipes
    const pipes = tr ? 8 : 6
    for (let i = 0; i < pipes; i++) {
      const py = s.y - 0.3 + (i / (pipes - 1)) * 0.6
      stacks.forEach((cx) => {
        const dir = Math.sign(cx - s.x) || 0
        g.add(tube([[s.x + dir * 0.05, py, z + 0.1], [s.x + dir * 0.15, py, z + 0.25], [cx, py, z + 0.42], [cx, py, zB + 0.02]], 0.018, M.copper, 20))
      })
    }
    // fans
    const fsz = tr ? 1.4 : 1.4
    const f1 = fan(M, fsz, { frame: M.black })
    f1.rotation.y = Math.PI / 2
    f1.position.set(tr ? s.x + 0.4 : s.x, s.y, (zA + zB) / 2 + 0.05)
    g.add(f1)
    if (!tr) {
      const f2 = fan(M, fsz, { frame: M.black })
      f2.rotation.y = Math.PI / 2
      f2.position.set(s.x + 0.95, s.y, (zA + zB) / 2 + 0.05)
      g.add(f2)
    }
  } else {
    // pump block
    const pr = r.cpu.socket === 'sTR5' ? 0.46 : 0.36
    const body = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 1.04, 0.34, 64), M.black)
    body.rotation.x = Math.PI / 2
    g.add(at(body, s.x, s.y, z + 0.17))
    const ring = new THREE.Mesh(new THREE.TorusGeometry(pr * 0.98, 0.018, 12, 64), M.alu)
    g.add(at(ring, s.x, s.y, z + 0.34))
    const glow = new THREE.Mesh(new THREE.TorusGeometry(pr * 1.02, 0.008, 8, 64), M.rgb)
    g.add(at(glow, s.x, s.y, z + 0.2))
    const screen = new THREE.Mesh(new THREE.CircleGeometry(pr * 0.86, 64), new THREE.MeshBasicMaterial({ map: pump.texture, toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) }))
    g.add(at(screen, s.x, s.y, z + 0.345))
    // radiator up top
    const big = r.cooler.rad === 420
    const fsz = big ? 1.4 : 1.2
    const radLen = fsz * 3 + 0.35
    const ry = L.y1 - 0.24
    const rx = L.rearX + 0.45 + radLen / 2
    const rz = L.trayZ + 1.05
    const core = box(radLen - 0.3, 0.26, fsz, new THREE.MeshStandardMaterial({ map: finTexture([radLen * 18, 1]), metalness: 0.9, roughness: 0.4 }))
    g.add(at(core, rx, ry, rz))
    g.add(at(box(0.16, 0.3, fsz + 0.04, M.satin, 0.02), rx - radLen / 2 + 0.08, ry, rz))
    g.add(at(box(0.16, 0.3, fsz + 0.04, M.satin, 0.02), rx + radLen / 2 - 0.08, ry, rz))
    for (let i = 0; i < 3; i++) {
      const f = fan(M, fsz)
      f.rotation.x = Math.PI / 2
      f.position.set(rx - fsz + i * fsz, ry - 0.27, rz)
      g.add(f)
    }
    // tubes from pump to end tank
    const tx = rx - radLen / 2 + 0.08
    for (const off of [-0.09, 0.09]) {
      g.add(tube([[s.x + pr * 0.7, s.y + off, z + 0.2], [s.x + 0.7, s.y + 0.2 + off, z + 0.5], [s.x + 0.3, ry - 0.9, rz - 0.2 + off], [tx + 0.15, ry - 0.4, rz + off * 2], [tx, ry - 0.12, rz + off * 3]], 0.045, M.cable, 48))
    }
  }
  return g
}

function buildRAM(M, r, L) {
  const g = new THREE.Group()
  const n = Math.min(r.ram.sticks, r.board.dimms)
  const xs = L.dimmXs.slice(0, r.board.dimms)
  const pick = n === xs.length ? xs : n === 2 ? [xs[1], xs[3]] : xs.slice(0, n)
  const rdimm = r.ram.type === 'RDIMM'
  const label = labelTexture(`${r.ram.gb / r.ram.sticks}GB`, { w: 512, h: 128, size: 70, color: 'rgba(241,236,229,0.7)', sub: rdimm ? 'DDR5 RDIMM ECC' : `DDR5-${r.ram.mt}` })
  pick.forEach((x) => {
    const st = new THREE.Group()
    const cx = L.boardX + x, cy = L.socket.y + 0.02, z = L.trayZ + 0.1
    st.add(at(box(0.012, 1.33, 0.3, M.pcbGreen), cx, cy, z + 0.15))
    // heat spreader
    const hs = box(0.05, 1.3, rdimm ? 0.28 : 0.4, rdimm ? M.aluDark : M.satin, 0.012)
    st.add(at(hs, cx, cy, z + (rdimm ? 0.14 : 0.2)))
    if (!rdimm) {
      st.add(at(box(0.044, 1.24, 0.03, M.rgb), cx, cy, z + 0.415))
      const dl = decal(label, 0.95, 0.24)
      dl.rotation.y = Math.PI / 2
      dl.rotation.x = 0
      dl.rotation.z = Math.PI / 2
      st.add(at(dl, cx + 0.026, cy, z + 0.22))
    }
    g.add(st)
  })
  return g
}

function buildGPU(M, gpu, L, slotY, index, isLast) {
  const g = new THREE.Group()
  const len = gpu.lengthCm / 10
  const T = Math.max(0.38, Math.ceil(gpu.slots * 2) / 2 * SLOT - 0.03)
  const H = gpu.style === 'blower' || gpu.style === 'passive' ? 1.11 : 1.37
  const x0 = L.rearX + 0.07
  const z0 = L.trayZ + 0.12
  const top = slotY + 0.06
  const cx = x0 + 0.06 + len / 2
  const cyBody = top - T / 2
  const cz = z0 + H / 2
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(gpu.accent || 0xffffff), emissiveIntensity: 2.4, toneMapped: false })

  // bracket
  g.add(at(box(0.02, T + 0.08, H + 0.15, M.steel), x0, top - T / 2, cz - 0.04))
  // pcb + backplate (backplate faces up)
  g.add(at(box(len - 0.05, 0.02, H - 0.08, M.pcbGreen), cx, top - 0.02, cz - 0.03))
  g.add(at(box(len, 0.025, H, M.satin, 0.01), cx, top + 0.005, cz))
  g.add(at(box(0.5, 0.004, 0.3, M.gold), x0 + 0.4, top - 0.03, z0 - 0.05)) // edge fingers

  const name = gpu.name.replace(/^(NVIDIA|AMD|Intel)\s+/, '').replace(/\s*\d+GB.*$/, '').replace(/\s*\(used\)/, '')
  const long = name.length > 12
  const sideTex = labelTexture(name.toUpperCase(), { w: long ? 1536 : 1024, h: 128, size: 62, color: '#f1ece5', tracking: 0.12 })
  const lw = long ? 1.5 : 1

  if (gpu.style === 'founders') {
    // aluminum frame with dark centre band and two fans (one through the backplate)
    const shell = box(len, T, H, M.alu, 0.05)
    g.add(at(shell, cx, cyBody, cz))
    g.add(at(box(len - 0.25, T + 0.004, H * 0.62, M.black, 0.03), cx, cyBody, cz))
    const f1 = fan(M, Math.min(1.0, H * 0.68), { frameless: true, depth: 0.1 })
    f1.rotation.x = Math.PI / 2
    f1.position.set(x0 + 0.06 + len * 0.27, top - T - 0.006, cz)
    g.add(f1)
    const f2 = fan(M, Math.min(1.0, H * 0.68), { frameless: true, depth: 0.1 })
    f2.rotation.x = -Math.PI / 2
    f2.position.set(x0 + 0.06 + len * 0.76, top + 0.022, cz)
    g.add(f2)
    const logo = decal(sideTex, 1.5 * lw, 0.19, { emissive: true })
    g.add(at(logo, x0 + 0.06 + len * 0.36, cyBody, z0 + H + 0.003))
    // light strip on the V
    g.add(at(box(0.012, T * 0.62, 0.01, M.white), x0 + 0.06 + len * 0.86, cyBody, z0 + H + 0.004))
    g.add(at(box(0.012, T * 0.62, 0.01, M.white), x0 + 0.06 + len * 0.1, cyBody, z0 + H + 0.004))
  } else if (gpu.style === 'blower') {
    const shell = box(len, T, H, M.black, 0.03)
    g.add(at(shell, cx, cyBody, cz))
    g.add(at(box(len - 0.2, 0.01, 0.02, accentMat), cx, cyBody + T * 0.28, z0 + H + 0.004))
    const logo = decal(sideTex, 1.5 * lw, 0.19, { emissive: false })
    g.add(at(logo, cx - 0.15, cyBody - T * 0.08, z0 + H + 0.003))
    // radial intake on underside near the end
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 48), M.steel)
    g.add(at(ring, x0 + len - 0.45, top - T - 0.005, cz))
    const imp = new THREE.Group()
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 32), M.satin)
    imp.add(hub)
    for (let i = 0; i < 28; i++) {
      const b = box(0.18, 0.025, 0.012, M.plastic)
      b.rotation.y = (i / 28) * Math.PI * 2
      b.translateX(0.2)
      b.rotateY(0.5)
      imp.add(b)
    }
    imp.position.set(x0 + len - 0.45, top - T - 0.01, cz)
    imp.userData.axis = 'y'
    g.add(imp)
    g.userData.impeller = imp
  } else if (gpu.style === 'passive') {
    // datacenter card: closed shroud, fins run end to end, the server's fans push air through
    const shell = box(len, T, H, M.satin, 0.02)
    g.add(at(shell, cx, cyBody, cz))
    const finMat = new THREE.MeshStandardMaterial({ map: finTexture([1, T * 30]), metalness: 0.9, roughness: 0.4 })
    g.add(at(box(0.012, T - 0.05, H - 0.1, finMat), x0 + 0.06 + len + 0.002, cyBody, cz)) // open tail
    g.add(at(box(len - 0.3, 0.008, 0.02, accentMat), cx, cyBody + T * 0.3, z0 + H + 0.004))
    const logo = decal(sideTex, 1.5 * lw, 0.19, { emissive: false })
    g.add(at(logo, cx - 0.1, cyBody - T * 0.06, z0 + H + 0.003))
    for (let i = 0; i < 6; i++) g.add(at(box(0.02, T * 0.5, 0.006, M.black), x0 + 0.35 + i * 0.07, cyBody, z0 + H + 0.003))
  } else {
    // triple / dual axial cooler with fin stack visible through the side
    const nFans = gpu.style === 'dual' ? 2 : 3
    const shrH = Math.min(T, 0.24)
    g.add(at(box(len, shrH, H, M.plastic, 0.03), cx, top - T + shrH / 2, cz))
    const finBand = box(len - 0.2, T - shrH - 0.04, H - 0.06, new THREE.MeshStandardMaterial({ map: finTexture([len * 22, 1]), metalness: 0.9, roughness: 0.38 }))
    g.add(at(finBand, cx, top - (T - shrH) / 2 - 0.02, cz))
    // angular side armor
    const armor = box(len * 0.48, shrH * 0.9, 0.05, M.satin, 0.015)
    armor.rotation.z = -0.03
    g.add(at(armor, x0 + 0.1 + len * 0.26, top - T + shrH / 2, z0 + H + 0.01))
    const armor2 = box(len * 0.36, shrH * 0.9, 0.05, M.satin, 0.015)
    g.add(at(armor2, x0 + len * 0.78, top - T + shrH / 2, z0 + H + 0.01))
    g.add(at(box(len * 0.9, 0.018, 0.012, accentMat), cx, top - T + shrH + 0.008, z0 + H + 0.012))
    const logo = decal(sideTex, 1.4 * lw, 0.175, { emissive: false })
    g.add(at(logo, x0 + 0.2 + len * 0.3, top - T + shrH * 0.42, z0 + H + 0.04))
    const fs = Math.min((len - 0.3) / nFans, 1.0)
    for (let i = 0; i < nFans; i++) {
      const f = fan(M, fs * 0.98, { ring: true, frame: M.plastic, depth: 0.1 })
      f.rotation.x = Math.PI / 2
      f.position.set(x0 + 0.2 + fs / 2 + i * fs + (len - 0.3 - fs * nFans) / 2, top - T - 0.03, cz)
      g.add(f)
    }
  }
  // 12V-2x6 socket (the cable that plugs in here is routed by buildCables)
  if (gpu.tdp > 0) {
    const pp = gpuPlug(gpu, L, slotY)
    g.add(at(box(0.2, 0.12, 0.06, M.black, 0.01), pp.x, pp.y, z0 + H + 0.01))
    g.add(at(box(0.16, 0.07, 0.02, M.pin, 0.004), pp.x, pp.y, z0 + H + 0.045))
  }
  // I/O on the bracket, seen through the case's rear slot openings
  const ports = new THREE.Mesh(new THREE.PlaneGeometry(T + 0.06, H + 0.1), new THREE.MeshStandardMaterial({ map: gpuPortsTexture(gpu.style === 'blower' || gpu.style === 'passive'), metalness: 0.7, roughness: 0.4 }))
  ports.rotation.order = 'YXZ'
  ports.rotation.y = -Math.PI / 2
  ports.rotation.z = Math.PI / 2
  g.add(at(ports, x0 - 0.012, top - T / 2, cz - 0.04))
  g.add(at(screwHead(M, 0.035, '-x'), x0 - 0.03, top + 0.05, cz - 0.04 + (H + 0.15) / 2 - 0.08))
  return g
}

function buildStorage(M, r, L) {
  const g = new THREE.Group()
  const y = L.slot0 + 0.36
  const x = L.boardX + 0.98
  const z = L.trayZ + 0.04
  const gen5 = r.storage.gen === 5
  // drive (visible when exploded)
  g.add(at(box(0.8, 0.22, 0.012, M.black), x, y, z))
  g.add(at(box(0.18, 0.16, 0.014, M.aluDark), x - 0.15, y, z + 0.01))
  g.add(at(box(0.18, 0.16, 0.014, M.aluDark), x + 0.12, y, z + 0.01))
  // heatsink
  const hs = box(0.95, 0.27, gen5 ? 0.06 : 0.05, M.satin, 0.015)
  g.add(at(hs, x, y, z + 0.05))
  if (gen5) {
    for (let i = 0; i < 10; i++) g.add(at(box(0.9, 0.012, 0.14, M.aluDark), x, y - 0.11 + i * 0.024, z + 0.15))
  }
  const lbl = decal(labelTexture(`${r.storage.tb} TB`, { w: 512, h: 128, size: 76, color: 'rgba(241,236,229,0.8)', sub: `NVMe GEN ${r.storage.gen}` }), 0.4, 0.1)
  g.add(at(lbl, x + 0.18, y, z + (gen5 ? 0.23 : 0.077)))
  g.add(at(box(0.012, 0.2, 0.01, M.led), x - 0.42, y, z + 0.08))
  return g
}

function buildPSU(M, r, L) {
  const g = new THREE.Group()
  const P = psuLayout(r, L)
  const { len, x, y, z } = P
  g.add(at(box(len, 0.86, 1.5, M.satin, 0.03), x, y, z))
  const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.01, 48), M.black)
  g.add(at(grill, x, y - 0.435, z))
  const lbl = decal(labelTexture(`${r.psu.watts} W`, { w: 1024, h: 256, size: 130, color: '#f1ece5', sub: r.psu.name.split(' ').slice(1, 3).join(' ').toUpperCase() + '  ·  ' + r.psu.gpuPlugs + '× 12V-2x6' }), 1.0, 0.25)
  g.add(at(lbl, x + 0.05, y + 0.06, z + 0.752))
  g.add(at(box(len * 0.9, 0.012, 0.01, M.led), x, y - 0.25, z + 0.754))
  // modular panel: labelled sockets for the cables that are actually used
  const fx = x + len / 2
  g.add(at(box(0.012, 0.8, 1.42, M.black), fx + 0.006, y, z))
  const sock = (s, label) => {
    g.add(at(box(s.w, s.h, s.d, M.plastic, 0.01), s.x + s.w / 2, s.y, s.z))
    const tag = decal(labelTexture(label, { w: 256, h: 64, size: 40, color: 'rgba(241,236,229,0.6)' }), 0.16, 0.04)
    tag.rotation.y = Math.PI / 2
    g.add(at(tag, fx + 0.014, s.y + s.h / 2 + 0.035, s.z))
  }
  sock(P.sockets.mb, 'MB')
  P.sockets.cpu.forEach((s) => sock(s, 'CPU'))
  P.sockets.gpu.forEach((s, i) => sock(s, 'PCIe ' + (i + 1)))
  // rear: grille, inlet and switch, seen through the case's PSU opening
  const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.86), new THREE.MeshStandardMaterial({ map: psuRearTexture(), metalness: 0.5, roughness: 0.5 }))
  rear.rotation.y = -Math.PI / 2
  g.add(at(rear, x - len / 2 - 0.002, y, z))
  // mains cable plugged into the inlet, dropping to the floor behind the case
  const iz = z + 0.42, iy = y + 0.1
  g.add(at(box(0.16, 0.2, 0.24, M.black, 0.03), x - len / 2 - 0.13, iy, iz))
  g.add(tube([[x - len / 2 - 0.2, iy, iz], [x - len / 2 - 0.45, iy - 0.05, iz], [x - len / 2 - 0.62, iy - 0.35, iz + 0.1], [x - len / 2 - 0.7, 0.04, iz + 0.4], [x - len / 2 - 0.9, 0.035, iz + 1.4]], 0.04, M.cable, 40))
  return g
}

// A sleeved multi-wire cable: n parallel tubes offset along `axis`, merged into one mesh.
function ribbon(points, n, spacing, axis, radius, mat, seg = 40) {
  const geos = []
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * spacing
    const pts = points.map((p) => new THREE.Vector3(p[0] + axis[0] * o, p[1] + axis[1] * o, p[2] + axis[2] * o))
    const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2)
    geos.push(new THREE.TubeGeometry(c, seg, radius, 7, false))
  }
  return new THREE.Mesh(mergeGeometries(geos), mat)
}
function comb(M, g, p, axis, n, spacing) {
  const span = n * spacing + 0.04
  const c = box(axis[0] ? span : 0.05, axis[1] ? span : 0.05, axis[2] ? span : 0.035, M.plastic, 0.01)
  g.add(at(c, p[0], p[1], p[2]))
}

function gpuDims(gpu, L, slotY) {
  const len = gpu.lengthCm / 10
  const T = Math.max(0.38, Math.ceil(gpu.slots * 2) / 2 * SLOT - 0.03)
  const H = gpu.style === 'blower' || gpu.style === 'passive' ? 1.11 : 1.37
  return { len, T, H, x0: L.rearX + 0.07, z0: L.trayZ + 0.12, top: slotY + 0.06 }
}
function gpuPlug(gpu, L, slotY) {
  const d = gpuDims(gpu, L, slotY)
  return { x: d.x0 + 0.06 + d.len * (gpu.style === 'founders' ? 0.7 : 0.66), y: d.top - d.T * 0.35, z: d.z0 + d.H + 0.05 }
}

// Every power cable, from the part it feeds to the PSU socket it comes from.
// Visible runs are sleeved; behind the tray and under the shroud they show in x-ray.
function buildCables(M, r, L, lay) {
  const g = new THREE.Group()
  const Hs = holesFor(L)
  const P = psuLayout(r, L)
  const bz = Hs.behindZ
  const { boardX: bx, boardTop: bt, bw, trayZ } = L
  const zs = trayZ + 0.02
  const hole = (id) => Hs.tray.find((o) => o.id === id)
  const pass = hole('psu')
  const passX = (pass.x0 + pass.x1) / 2, passY = (pass.y0 + pass.y1) / 2
  const fromSocket = (s, dz = 0) => [[s.x + s.w + 0.02, s.y, s.z + dz], [s.x + s.w + 0.25, s.y, s.z + dz]]
  const plug = (s) => g.add(at(box(0.08, s.h + 0.02, s.d + 0.02, M.black, 0.01), s.x + s.w + 0.04, s.y, s.z))

  // 24-pin: board connector → grommet → behind tray → under shroud → MB socket
  const g24 = hole('g24')
  const y24 = bt - 1.15
  g.add(at(box(0.12, 0.6, 0.06, M.black, 0.01), bx + bw - 0.08, y24, zs + 0.19))
  const front24 = [[bx + bw - 0.08, y24, zs + 0.22], [bx + bw + 0.0, y24, zs + 0.33], [Hs.gx - 0.1, y24, zs + 0.3], [Hs.gx, y24, zs + 0.1], [Hs.gx, y24, trayZ - 0.1]]
  g.add(ribbon(front24, 12, 0.045, [0, 1, 0], 0.02, M.sleeve))
  comb(M, g, [Hs.gx - 0.05, y24, zs + 0.27], [0, 1, 0], 12, 0.045)
  const mb = P.sockets.mb
  plug(mb)
  g.add(tube([[Hs.gx, y24, trayZ - 0.1], [Hs.gx - 0.05, y24 - 0.1, bz], [passX + 0.1, passY + 0.6, bz], [passX, passY, bz], [passX, passY, trayZ + 0.1], ...fromSocket(mb).reverse()], 0.075, M.sleeve, 60))

  // EPS 8-pin ×(1–2): top-left connector → up through the top cut-out → behind tray → CPU sockets
  const top = hole('top')
  const nEps = r.cpu.tdp >= 150 || r.board.id !== 'b650' ? 2 : 1
  for (let i = 0; i < nEps; i++) {
    const ex = bx + 0.31 + i * 0.18
    g.add(at(box(0.17, 0.1, 0.06, M.black, 0.01), ex, bt - 0.04, zs + 0.17))
    const fr = [[ex, bt - 0.04, zs + 0.2], [ex, bt + 0.02, zs + 0.3], [ex, (top.y0 + top.y1) / 2, zs + 0.14], [ex, (top.y0 + top.y1) / 2, trayZ - 0.08]]
    g.add(ribbon(fr, 4, 0.04, [1, 0, 0], 0.019, M.sleeve, 28))
    const cs = P.sockets.cpu[i]
    plug(cs)
    g.add(tube([[ex, (top.y0 + top.y1) / 2, trayZ - 0.08], [ex - 0.05, (top.y0 + top.y1) / 2 - 0.1, bz], [L.rearX + 0.35 + i * 0.12, bt - 0.6, bz], [L.rearX + 0.35 + i * 0.12, passY + 0.4, bz], [passX - 0.15, passY + 0.05 * i, bz], [passX - 0.1, passY + 0.05 * i, trayZ + 0.12], ...fromSocket(cs).reverse()], 0.045, M.sleeve, 60))
  }

  // 12V-2x6 per card: plug → sweep out and down → shroud pass-through → PCIe socket
  const S = Hs.shroud
  const cutZ = (S.z0 + S.z1) / 2
  lay.forEach((it, idx) => {
    if (!it.gpu.tdp) return
    const y = L.slot0 - it.pos * SLOT
    const pp = gpuPlug(it.gpu, L, y)
    const d = gpuDims(it.gpu, L, y)
    const dropX = Math.min(S.x1 - 0.15, Math.max(S.x0 + 0.15, pp.x + 0.1 + idx * 0.2))
    // lower cards sit in the way; clear their front face
    const clearZ = d.z0 + d.H + 0.14 + idx * 0.04
    g.add(at(box(0.2, 0.13, 0.06, M.black, 0.01), pp.x, pp.y, pp.z + 0.01))
    const run = [[pp.x, pp.y, pp.z + 0.04], [pp.x, pp.y - 0.02, pp.z + 0.13], [pp.x + 0.05, pp.y - 0.25, clearZ], [dropX, L.shroudTop + 0.35, Math.min(cutZ, clearZ)], [dropX, L.shroudTop + 0.05, cutZ], [dropX, L.shroudTop - 0.15, cutZ]]
    g.add(ribbon(run, 6, 0.03, [1, 0, 0], 0.014, M.sleeve, 48))
    comb(M, g, [pp.x + 0.03, pp.y - 0.17, (pp.z + clearZ) / 2 + 0.03], [1, 0, 0], 6, 0.03)
    const s = P.sockets.gpu[idx % P.sockets.gpu.length]
    plug(s)
    g.add(tube([[dropX, L.shroudTop - 0.15, cutZ], [dropX - 0.05, s.y + 0.15, cutZ - 0.3], [s.x + s.w + 0.4, s.y, s.z + 0.2], ...fromSocket(s).reverse()], 0.04, M.sleeve, 48))
  })
  g.userData.category = 'psu'
  return g
}

// Expansion-slot covers for every slot that a GPU bracket is not using.
function buildCovers(M, r, L, lay) {
  const g = new THREE.Group()
  const used = new Set()
  lay.forEach((it) => { for (let k = 0; k < Math.max(1, Math.ceil(it.gpu.slots)); k++) used.add(it.pos + k) })
  for (let i = 0; i < r.case.slots; i++) {
    if (used.has(i)) continue
    const yy = L.slot0 - i * SLOT - 0.04
    if (yy - SLOT / 2 < L.shroudTop) break
    g.add(at(box(0.015, SLOT * 0.92, 1.18, M.aluDark), L.rearX + 0.065, yy, L.trayZ + 0.78))
    for (let k = 0; k < 6; k++) g.add(at(box(0.017, 0.05, 0.12, M.black), L.rearX + 0.065, yy, L.trayZ + 0.4 + k * 0.16))
    g.add(at(screwHead(M, 0.03, '-x'), L.rearX - 0.01, L.slot0 + 0.12, L.trayZ + 1.3 - (i % 2) * 0.001))
  }
  // support post under heavy cards so they do not sag
  const last = lay.at(-1)
  if (last && (last.gpu.lengthCm >= 30 || last.gpu.tdp >= 300)) {
    const gpu = last.gpu, { len, T, H, x0, z0, top } = gpuDims(gpu, L, L.slot0 - last.pos * SLOT), cz = z0 + H / 2
    const bottom = top - T - (gpu.style === 'founders' || gpu.style === 'blower' || gpu.style === 'passive' ? 0.01 : 0.08)
    const postH = bottom - L.shroudTop
    if (postH > 0.15) {
      const px = x0 + len - 0.45
      g.add(at(box(0.32, 0.03, 0.32, M.satin, 0.01), px, L.shroudTop + 0.015, cz))
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, postH - 0.06, 20), M.alu)
      g.add(at(post, px, L.shroudTop + postH / 2, cz))
      g.add(at(box(0.16, 0.03, 0.22, M.rubber, 0.01), px, bottom - 0.015, cz))
      g.add(at(box(0.012, postH * 0.6, 0.012, M.led), px + 0.04, L.shroudTop + postH / 2, cz + 0.03))
    }
  }
  return g
}

// ---------- the rig ----------
const VIEW = {
  case: { dir: [0.62, 0.32, 1], dist: 1.55 },
  glass: { dir: [0.5, 0.25, 1], dist: 1.5 },
  front: { dir: [1, 0.2, 0.55], dist: 1.6 },
  board: { dir: [0.25, 0.1, 1], dist: 1.45 },
  cpu: { dir: [0.35, 0.35, 1], dist: 2.4 },
  cooler: { dir: [0.75, 0.45, 1], dist: 1.9 },
  ram: { dir: [0.6, 0.5, 1], dist: 2.2 },
  gpu: { dir: [0.4, 0.18, 1], dist: 1.25 },
  storage: { dir: [0.25, 0.4, 1], dist: 3.2 },
  psu: { dir: [0.35, -0.05, 1], dist: 1.7 },
}

const EXPLODE = {
  glass: [0, 0, 4.2],
  front: [2.2, 0, 0.6],
  case: [0, 0, 0],
  board: [0, 0, 0.5],
  cpu: [0, 0, 1.6],
  cooler: [0, 0.4, 3.0],
  ram: [0.3, 0.5, 2.0],
  gpu: [0, -0.4, 3.6],
  storage: [-0.2, 0.2, 1.1],
  psu: [-0.6, -0.4, 3.0],
  cables: [0, 0, 0],
  covers: [0, 0, 0],
}

// Layer groups the UI can show / ghost / hide, and the parts the inspector can lift out.
export const LAYERS = {
  case: ['case', 'front', 'glass', 'covers'],
  board: ['board'], cpu: ['cpu'], cooler: ['cooler'], ram: ['ram'], gpu: ['gpu'], storage: ['storage'], psu: ['psu'], cables: ['cables'],
}

export class Rig {
  constructor({ accent = 0xff8a3d } = {}) {
    this.root = new THREE.Group()
    this.M = makeMaterials(accent)
    this.pump = pumpScreen()
    this.containers = {}
    for (const k of ['case', 'front', 'glass', 'covers', 'board', 'cpu', 'cooler', 'ram', 'gpu', 'storage', 'psu', 'cables']) {
      const c = new THREE.Group()
      c.name = k
      c.userData.category = k === 'front' || k === 'glass' || k === 'covers' ? 'case' : k === 'cables' ? 'psu' : k
      this.containers[k] = c
      this.root.add(c)
    }
    this.sigs = {}
    this.modes = {} // layer key -> 'solid' | 'ghost' | 'hidden'
    this.inspecting = null
    this.inspectT = 0
    this.inspectOff = new THREE.Vector3()
    this.ghostMat = new THREE.MeshStandardMaterial({ color: 0x7d8fa1, emissive: new THREE.Color(0x10161d), metalness: 0, roughness: 1, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide })
    this.explode = 0
    this.load = 0
    this.loadTarget = 0
    this.spinSpeed = 4
    this.t = 0
  }

  setAccent(hex) {
    const c = new THREE.Color(hex)
    this.M.rgb.emissive.copy(c)
    this.M.led.emissive.copy(c)
  }

  // Swap whatever changed. Returns list of categories that changed.
  setBuild(build, { animate = true, stagger = 0.06 } = {}) {
    const r = resolve(build)
    this.r = r
    const L = (this.L = layoutFor(r))
    const lay = gpuLayout(r)
    const caseSig = [r.case.id, r.board.id, r.cooler.kind].join()
    const sigs = {
      case: caseSig,
      front: r.case.id,
      glass: r.case.id,
      board: [r.case.id, r.board.id].join(),
      cpu: [caseSig, r.cpu.id].join(),
      cooler: [caseSig, r.cooler.id, r.cpu.socket].join(),
      ram: [caseSig, r.ram.id].join(),
      gpu: [caseSig, build.gpu.join('+')].join(),
      storage: [caseSig, r.storage.id].join(),
      psu: [r.case.id, r.psu.id].join(),
      covers: [caseSig, build.gpu.join('+')].join(),
      cables: [caseSig, r.cpu.id, r.cpu.tdp, r.psu.id, build.gpu.join('+')].join(),
    }
    const changed = Object.keys(sigs).filter((k) => sigs[k] !== this.sigs[k])
    const first = !Object.keys(this.sigs).length
    let i = 0
    for (const k of changed) {
      const built = this.build(k, r, L, lay)
      if (k === 'cables' || k === 'covers') { this.swapQuiet(k, built, animate ? (first ? 1.2 : 1.0) : 0); continue }
      this.swap(k, built, animate && !first ? i++ * stagger : null, first && animate ? i++ * 0.08 : null)
    }
    this.sigs = sigs
    this.applyExplode()
    return changed.map((k) => this.containers[k].userData.category)
  }

  build(k, r, L, lay) {
    const M = this.M
    let g
    switch (k) {
      case 'case': g = buildCase(M, r, L); break
      case 'front': g = buildFront(M, r, L); break
      case 'glass': g = buildGlass(M, r, L); break
      case 'board': g = buildBoard(M, r, L); break
      case 'cpu': g = buildCPU(M, r, L); break
      case 'cooler': g = buildCooler(M, r, L, this.pump); break
      case 'ram': g = buildRAM(M, r, L); break
      case 'storage': g = buildStorage(M, r, L); break
      case 'psu': g = buildPSU(M, r, L); break
      case 'cables': g = buildCables(M, r, L, lay); break
      case 'covers': g = buildCovers(M, r, L, lay); break
      case 'gpu': {
        g = new THREE.Group()
        lay.forEach((it, idx) => {
          const y = L.slot0 - it.pos * SLOT
          const card = buildGPU(M, it.gpu, L, y, idx, idx === lay.length - 1)
          card.userData.gpuIndex = idx
          g.add(card)
        })
        break
      }
    }
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = !o.material.transparent && k !== 'glass' && k !== 'front'
        o.receiveShadow = true
      }
    })
    return g
  }

  swap(k, next, delay, introDelay) {
    const c = this.containers[k]
    const old = [...c.children]
    const out = new THREE.Vector3(...(EXPLODE[k] || [0, 0, 2])).normalize().multiplyScalar(5)
    if (out.lengthSq() === 0) out.set(0, 0, 5)
    old.forEach((o) => {
      if (delay == null) { c.remove(o); dispose(o); return }
      gsap.killTweensOf(o.position)
      gsap.to(o.position, { x: out.x, y: out.y + 0.6, z: out.z, duration: 0.45, delay, ease: 'power2.in', onComplete: () => { c.remove(o); dispose(o) } })
      gsap.to(o.scale, { x: 0.92, y: 0.92, z: 0.92, duration: 0.45, delay, ease: 'power2.in' })
    })
    c.add(next)
    this.applyMode(k)
    if (delay != null || introDelay != null) {
      const d = delay != null ? delay + 0.32 : introDelay
      next.position.set(out.x, out.y + 0.8, out.z)
      next.scale.setScalar(0.96)
      gsap.to(next.position, { x: 0, y: 0, z: 0, duration: 0.9, delay: d, ease: 'expo.out' })
      gsap.to(next.scale, { x: 1, y: 1, z: 1, duration: 0.9, delay: d, ease: 'expo.out' })
    }
  }

  // Cables and slot covers do not fly; they swap out of sight and reappear once the parts have landed.
  swapQuiet(k, next, delay) {
    const c = this.containers[k]
    ;[...c.children].forEach((o) => { c.remove(o); dispose(o) })
    c.add(next)
    this.applyMode(k)
    if (delay) {
      next.visible = false
      gsap.delayedCall(delay, () => { next.visible = true })
    }
  }

  layerOf(k) { return Object.keys(LAYERS).find((g) => LAYERS[g].includes(k)) }

  // mode: 'solid' | 'ghost' | 'hidden'
  setLayer(layer, mode) {
    this.modes[layer] = mode
    LAYERS[layer].forEach((k) => this.applyMode(k))
  }

  effectiveMode(k) {
    const layer = this.layerOf(k)
    let mode = this.modes[layer] || 'solid'
    if (this.inspecting && layer !== this.inspecting && mode === 'solid') mode = 'ghost'
    if (k === 'glass' && mode === 'ghost') mode = 'hidden'
    return mode
  }

  applyMode(k) {
    const c = this.containers[k]
    const mode = this.effectiveMode(k)
    c.userData.mode = mode
    c.traverse((o) => {
      if (o.isLight) { o.visible = mode !== 'hidden'; return }
      if (!o.isMesh) return
      if (o.userData.mat === undefined) { o.userData.mat = o.material; o.userData.cast = o.castShadow }
      o.material = mode === 'ghost' ? this.ghostMat : o.userData.mat
      o.castShadow = mode === 'solid' && o.userData.cast
    })
    this.applyExplode()
  }

  // Lift one part group out in front of the case and ghost everything else.
  inspect(layer) {
    const prev = this.inspecting
    this.inspecting = layer || null
    if (layer && layer !== 'case' && layer !== 'cables') {
      const b = new THREE.Box3()
      LAYERS[layer].forEach((k) => {
        const c = this.containers[k]
        const p = c.position.clone()
        c.position.set(0, 0, 0)
        c.updateMatrixWorld(true)
        b.expandByObject(c)
        c.position.copy(p)
      })
      // out past the glass, raised to eye height, centred on the case
      const ctr = b.getCenter(new THREE.Vector3())
      this.root.updateMatrixWorld(true)
      const local = this.root.worldToLocal(ctr.clone())
      const sz = b.getSize(new THREE.Vector3())
      this.inspectOff.set(-local.x * 0.6, Math.max(0, this.L.y0 + this.L.h * 0.55 - local.y), this.L.glassZ - local.z + Math.max(1.2, sz.z * 0.5 + 0.9))
    } else this.inspectOff.set(0, 0, 0)
    gsap.killTweensOf(this, 'inspectT')
    if (prev && layer) this.inspectT = 0
    gsap.to(this, { inspectT: layer ? 1 : 0, duration: 1.1, ease: 'expo.inOut', onUpdate: () => this.applyExplode(), onComplete: () => { if (!layer) this.inspectOff.set(0, 0, 0) } })
    Object.keys(this.containers).forEach((k) => this.applyMode(k))
  }

  // Camera pose for whatever is being inspected (after the lift)
  inspectFocus(layer) {
    const b = new THREE.Box3()
    LAYERS[layer].forEach((k) => {
      const c = this.containers[k]
      const p = c.position.clone()
      c.position.copy(EXPLODE[k] ? new THREE.Vector3() : p).add(this.inspectOff)
      c.updateMatrixWorld(true)
      b.expandByObject(c)
      c.position.copy(p)
      c.updateMatrixWorld(true)
    })
    const center = b.getCenter(new THREE.Vector3())
    const size = b.getSize(new THREE.Vector3())
    const radius = Math.max(size.x, size.y, size.z) * 0.5
    const dir = new THREE.Vector3(0.45, 0.32, 1).normalize()
    return { target: center, position: center.clone().add(dir.multiplyScalar(Math.max(2.2, radius * 3.4))), radius }
  }

  setExplode(t) {
    this.explode = t
    this.applyExplode()
  }

  applyExplode() {
    const lifted = this.inspecting ? LAYERS[this.inspecting] : []
    for (const [k, c] of Object.entries(this.containers)) {
      const v = EXPLODE[k] || [0, 0, 0]
      if (k === 'gpu') {
        // container holds swap-groups; each card inside fans out on its own so a stack reads clearly
        c.position.set(0, 0, 0)
        c.children.forEach((sg) => sg.children.forEach((card, i) => {
          card.position.set(v[0], v[1] - i * 0.5, v[2] + i * 1.1).multiplyScalar(this.explode)
        }))
      } else {
        c.position.set(v[0] * this.explode, v[1] * this.explode, v[2] * this.explode)
      }
      if (lifted.includes(k)) c.position.addScaledVector(this.inspectOff, this.inspectT)
      const mode = c.userData.mode || 'solid'
      c.visible = mode !== 'hidden'
      if (k === 'glass') c.visible = c.visible && this.explode < 0.35
      if (k === 'cables' || k === 'covers') c.visible = c.visible && this.explode < 0.04
    }
  }

  // Bounding info for camera framing
  focus(cat) {
    const key = cat === 'case' ? 'case' : cat
    const c = this.containers[key]
    const b = new THREE.Box3().setFromObject(c.children.at(-1) || c)
    if (b.isEmpty()) b.setFromObject(this.containers.case)
    const center = b.getCenter(new THREE.Vector3())
    const size = b.getSize(new THREE.Vector3())
    const radius = Math.max(size.x, size.y, size.z * 0.6) * 0.5
    const v = VIEW[key] || VIEW.case
    const dir = new THREE.Vector3(...v.dir).normalize()
    const dist = Math.max(1.4, radius) * 3.1 * v.dist * 0.8 + (key === 'case' ? 3.2 : 1.6)
    return { target: center, position: center.clone().add(dir.multiplyScalar(dist)), radius }
  }

  pickables() {
    return Object.values(this.containers)
  }

  categoryOf(obj) {
    let o = obj
    while (o) {
      if (o.userData?.category) return o.userData.category
      o = o.parent
    }
    return null
  }

  setLoad(x) { this.loadTarget = x }

  update(dt) {
    this.t += dt
    this.load += (this.loadTarget - this.load) * Math.min(1, dt * 1.6)
    const speed = 3 + this.load * 34
    this.root.traverse((o) => {
      if (o.userData.spin) o.userData.spin.rotation.z += speed * dt * (o.userData.dir || 1)
      if (o.userData.impeller) o.userData.impeller.rotation.y += speed * 1.3 * dt
    })
    const pulse = 1 + Math.sin(this.t * 2.2) * 0.12 * (0.3 + this.load)
    this.M.rgb.emissiveIntensity = (2.2 + this.load * 1.8) * pulse
    this.M.led.emissiveIntensity = 1.2 + this.load * 0.8
    this.pump.draw(34 + this.load * 41 + Math.sin(this.t * 0.7) * 0.6, this.load)
  }
}

const shared = () => new Set(bladeGeoCache.values())
function dispose(o) {
  const keep = shared()
  o.traverse((m) => {
    if (m.isMesh && m.geometry && !keep.has(m.geometry)) m.geometry.dispose()
  })
}
