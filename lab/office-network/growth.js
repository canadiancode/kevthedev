// The office grows as tickets close. Each milestone adds something real to the floor (your own desk, plants, a
// better kitchen, a whiteboard with the network on it, a ping-pong table, and a party when every ticket is done).
// Everything is placed clear of the walkways in plan.js, so nobody walks through it.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { DESK, deskPoint } from './plan.js'

const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
const mesh = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o }
const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r)
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const cyl = (a, b, h, s = 20) => new THREE.CylinderGeometry(a, b, h, s)
const M = {
  oak: std('#c9a57c', 0.6), oakDark: std('#a07a52', 0.62), white: std('#f7f6f3', 0.45), steel: std('#c7c9cc', 0.35, 0.85),
  graphite: std('#2b2d31', 0.5, 0.3), plant: std('#5d7a4e', 0.8), plant2: std('#47683f', 0.8), pot: std('#d8cfc3', 0.7), potDark: std('#4a4540', 0.7),
  green: std('#2f6e4f', 0.55), gold: std('#d6a63a', 0.3, 0.85), fabric: std('#c9774f', 0.95), fabric2: std('#5f7f9a', 0.95),
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function plant(g, x, z, s = 1, dark = false) {
  const p = new THREE.Group()
  p.add(mesh(cyl(0.2 * s, 0.16 * s, 0.42 * s), dark ? M.potDark : M.pot, 0, 0.21 * s, 0))
  for (let i = 0; i < 8; i++) { const leaf = mesh(new THREE.SphereGeometry(0.2 * s, 12, 8), i % 2 ? M.plant : M.plant2, Math.cos(i) * 0.13 * s, 0.6 * s + (i % 3) * 0.15 * s, Math.sin(i * 1.7) * 0.13 * s); leaf.scale.set(1, 1.6, 0.6); leaf.rotation.set(i, i * 0.7, 0); p.add(leaf) }
  p.position.set(x, 0, z)
  g.add(p)
}

/** A diagram of this very network, drawn the way someone would on a whiteboard. */
function boardTexture() {
  return canvasTex(1024, 640, (ctx, w, h) => {
    ctx.fillStyle = '#fbfbf8'; ctx.fillRect(0, 0, w, h)
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    const node = (x, y, label, col) => { ctx.strokeStyle = col; ctx.strokeRect(x - 80, y - 32, 160, 64); ctx.fillStyle = col; ctx.font = '600 30px "Comic Sans MS", "Marker Felt", cursive'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + 2) }
    const line = (a, b, c, col) => { ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c[0], c[1]); ctx.stroke() }
    ctx.fillStyle = '#1d1b19'; ctx.font = '700 40px "Comic Sans MS", "Marker Felt", cursive'; ctx.textAlign = 'left'; ctx.fillText('How our network works', 40, 60)
    line(200, 160, [380, 160], '#e06d1f'); line(540, 160, [700, 160], '#1d1b19'); line(780, 192, [780, 300], '#1d1b19')
    node(120, 160, 'Internet', '#e06d1f'); node(460, 160, 'Firewall', '#1d1b19'); node(780, 160, 'Switch', '#1d1b19')
    const kids = [[160, 'Staff PCs', '#2f7de1'], [400, 'Guest Wi-Fi', '#c4900f'], [640, 'Files + printer', '#2f9e5a'], [880, 'Wi-Fi points', '#2f7de1']]
    for (const [x, l, c] of kids) { line(780, 300, [x, 430], c); node(x, 470, l, c) }
    ctx.fillStyle = '#d6453a'; ctx.font = '600 28px "Comic Sans MS", "Marker Felt", cursive'; ctx.fillText('Guests: internet only!', 300, 590)
    ctx.fillStyle = '#2f5bea'; ctx.fillText('It’s always DNS ;)', 700, 590)
  })
}

function banner(text) {
  return canvasTex(1024, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1d1b19'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f7d774'; ctx.font = '700 84px "Inter Tight", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(text, w / 2, h / 2 + 4)
  })
}

// Milestones: how many tickets closed, what appears, and where the camera goes to show it.
export const MILESTONES = [
  { at: 1, id: 'desk', name: ['You got your own desk', 'Your own desk', 'Desk assigned'], text: ['Priya has cleared the empty desk by the kitchen for you, with a mug and a name plate.', 'The spare desk on the back bench is now the IT desk.', 'd-empty1 → IT desk.'], view: { pos: [1.3, 2.7, -6.7], target: [-0.4, 0.85, -3.95] } },
  { at: 4, id: 'plants', name: ['New plants', 'The office got greener', 'Plants'], text: ['Things are calmer, so someone finally bought the plants they’d been talking about.', 'Fewer outages, more plants. Reception got a reading corner too.', 'Facilities budget unlocked.'], view: { pos: [-4.2, 7.5, 6.5], target: [-11.4, 0.4, -0.6] } },
  { at: 8, id: 'kitchen', name: ['A better kitchen', 'Kitchen upgrade', 'Kitchen v2'], text: ['A water cooler and a fruit bowl appeared next to the kitchen. People are clearly happier.', 'Water cooler and snack counter added by the kitchen.', 'Amenities++'], view: { pos: [2.8, 3.4, -3.2], target: [0.6, 0.8, -7.5] } },
  { at: 12, id: 'board', name: ['A whiteboard of the network', 'Network whiteboard', 'Topology on the wall'], text: ['Marco asked you to draw how the network works so the team understands it. It’s in the meeting room.', 'Your network diagram now lives on a whiteboard in the meeting room.', 'Documentation: L3 topology on the meeting-room board.'], view: { pos: [9.6, 2.6, 3.2], target: [12.6, 1.2, 1.9] } },
  { at: 17, id: 'pingpong', name: ['A ping-pong table', 'Ping-pong table', 'ICMP table'], text: ['With so few problems left, the team bought a ping-pong table. You know what a ping is now.', 'Reward for uptime: a ping-pong table near the closet.', 'Echo request / echo reply, physical edition.'], view: { pos: [-3.2, 4.2, -0.4], target: [-5.4, 0.6, -3.7] } },
  { at: 22, id: 'tidy', name: ['A tidy server closet', 'Server closet tidied', 'Closet cleaned up'], text: ['You labelled the cupboard and put a battery backup in the closet, so power cuts don’t switch things off.', 'Labelled shelves and a UPS in the server closet.', 'UPS + labelling in the closet.'], view: { pos: [-6.2, 6.4, 0.8], target: [-11.4, 0.4, -5.6] } },
  { at: 26, id: 'party', name: ['A party for you', 'Every ticket closed', '26/26'], text: ['Every ticket is closed. The office threw you a party: bunting, a banner and a trophy on your desk.', 'All tickets closed: bunting, a banner and a trophy on your desk.', 'Queue empty. Celebrate.'], view: { pos: [2.6, 5.2, 6.8], target: [1.8, 1.4, -4.2] } },
]

export function createGrowth(office, { reduced = false } = {}) {
  const groups = {}
  const make = (id) => { const g = new THREE.Group(); g.visible = false; office.scene.add(g); groups[id] = g; return g }

  // 1 · your desk: the empty desk on the back bench gets a mug, papers, a lamp, a name plate and a plant
  {
    const g = make('desk')
    const d = DESK['d-empty1']
    const at = (lx, ly, lz) => deskPoint(d, lx, ly, lz)
    const add = (o, p, ry = 0) => { o.position.copy(p); o.rotation.y = d.r + ry; g.add(o) }
    add(mesh(cyl(0.04, 0.036, 0.095, 16), std('#2f5bea', 0.4)), at(0.55, 0.805, 0.05))
    const plate = mesh(box(0.32, 0.08, 0.02), std('#1d1b19', 0.4), 0, 0, 0)
    plate.material = new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (ctx, w, h) => { ctx.fillStyle = '#1d1b19'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.font = '700 34px Inter Tight, system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('IT · YOU', w / 2, h / 2 + 2) }), roughness: 0.5 })
    plate.rotation.x = -0.35
    add(plate, at(0, 0.8, 0.32), Math.PI)
    for (let i = 0; i < 3; i++) add(mesh(box(0.21, 0.004, 0.297), std('#fbfaf6', 0.7)), at(-0.45, 0.76 + i * 0.004, 0.16), 0.15 * i - 0.2)
    const lamp = new THREE.Group(); lamp.add(mesh(cyl(0.06, 0.07, 0.02, 16), M.graphite, 0, 0.01, 0), mesh(cyl(0.008, 0.008, 0.34, 8), M.graphite, 0, 0.18, 0), mesh(cyl(0.03, 0.07, 0.08, 16), std('#2f5bea', 0.5), 0.05, 0.36, 0)); add(lamp, at(0.68, 0.757, -0.25))
    const pl = new THREE.Group(); pl.add(mesh(cyl(0.05, 0.04, 0.08, 12), M.pot, 0, 0.04, 0), mesh(new THREE.SphereGeometry(0.07, 10, 8), M.plant, 0, 0.13, 0)); add(pl, at(-0.66, 0.757, -0.25))
    // a little label above it so you can find it from the whole-floor view
    groups.desk.userData.trophyAt = at(-0.15, 0.757, 0.05)
  }

  // 2 · plants: a reading corner in reception and green along the walls
  {
    const g = make('plants')
    plant(g, -12.45, -2.15, 1.25); plant(g, -7.7, -7.45, 1.1, true); plant(g, 12.6, -7.5, 1.1); plant(g, 7.05, -7.55, 0.9, true); plant(g, -12.6, 2.2, 1.0, true)
    // bookshelf + armchair in reception
    const shelf = new THREE.Group()
    // an open shelf: back, sides and boards, with the books facing the room (+x)
    shelf.add(mesh(box(0.03, 1.5, 1.4), M.oakDark, -0.165, 0.75, 0))
    for (const sz of [-1, 1]) shelf.add(mesh(box(0.36, 1.5, 0.04), M.oakDark, 0, 0.75, sz * 0.68))
    const boards = [0.04, 0.52, 1.0, 1.48]
    for (const y of boards) shelf.add(mesh(box(0.36, 0.03, 1.4), M.oakDark, 0, y, 0))
    for (let s = 0; s < 3; s++) for (let i = 0; i < 7; i++) { const h = 0.3 - (i % 3) * 0.04; shelf.add(mesh(box(0.24, h, 0.07 + (i % 2) * 0.02), std(['#7a2f2f', '#2f4a6a', '#c9b58c', '#3e5a3a', '#e9e4dc'][(i + s) % 5], 0.8), 0.01, boards[s] + 0.015 + h / 2, -0.54 + i * 0.18, false)) }
    shelf.position.set(-12.95, 0, 0.3)
    g.add(shelf)
    const ac = new THREE.Group()
    ac.add(mesh(rbox(0.8, 0.38, 0.8, 0.08), M.fabric, 0, 0.25, 0), mesh(rbox(0.8, 0.5, 0.18, 0.08), M.fabric, 0, 0.6, -0.33))
    for (const sx of [-1, 1]) ac.add(mesh(rbox(0.16, 0.3, 0.8, 0.06), M.fabric, sx * 0.36, 0.5, 0))
    ac.position.set(-12.0, 0, 1.4); ac.rotation.y = Math.PI / 2 + 0.4
    g.add(ac)
  }

  // 3 · kitchen: snack counter with a fruit bowl, and a water cooler
  {
    const g = make('kitchen')
    g.add(mesh(rbox(1.5, 0.9, 0.6, 0.02), M.white, 0.35, 0.45, -7.62), mesh(rbox(1.5, 0.04, 0.64, 0.01), M.oak, 0.35, 0.92, -7.62))
    g.add(mesh(cyl(0.18, 0.1, 0.09, 24), std('#e9e4dc', 0.3), 0.05, 0.985, -7.6))
    const fruit = ['#d6453a', '#f3c13a', '#6aa84f', '#e8822e', '#d6453a', '#f3c13a']
    fruit.forEach((c, i) => g.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), std(c, 0.5), 0.05 + Math.cos(i * 1.1) * 0.08, 1.05 + (i > 3 ? 0.05 : 0), -7.6 + Math.sin(i * 1.1) * 0.08)))
    for (let i = 0; i < 4; i++) g.add(mesh(cyl(0.035, 0.03, 0.09, 12), std(['#2f5bea', '#c45a3c', '#3c6e5a', '#e9e4dc'][i], 0.4), 0.55 + i * 0.11, 0.985, -7.7))
    const wc = new THREE.Group()
    wc.add(mesh(rbox(0.36, 1.0, 0.36, 0.03), M.white, 0, 0.5, 0), mesh(cyl(0.15, 0.15, 0.4, 20), std('#bfe0f2', 0.05, 0.1, { transparent: true, opacity: 0.6 }), 0, 1.2, 0), mesh(box(0.06, 0.04, 0.04), std('#2f5bea', 0.4), 0, 0.82, 0.19))
    wc.position.set(1.55, 0, -7.6)
    g.add(wc)
  }

  // 4 · whiteboard on a stand in the meeting room, with this network drawn on it
  {
    const g = make('board')
    const wb = new THREE.Group()
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.35 }))
    face.position.set(0, 1.45, 0.021)
    wb.add(mesh(box(1.68, 1.08, 0.04), M.steel, 0, 1.45, 0), face)
    for (const sx of [-1, 1]) { wb.add(mesh(box(0.04, 1.9, 0.04), M.steel, sx * 0.8, 0.95, 0)); wb.add(mesh(box(0.04, 0.04, 0.6), M.steel, sx * 0.8, 0.04, 0)) }
    wb.add(mesh(box(1.5, 0.03, 0.08), M.steel, 0, 0.9, 0.04))
    wb.position.set(12.6, 0, 2.0); wb.rotation.y = -Math.PI / 2 - 0.35
    g.add(wb)
  }

  // 5 · ping-pong table between the closet and the kitchen
  {
    const g = make('pingpong')
    const t = new THREE.Group()
    t.add(mesh(box(2.74, 0.04, 1.52), M.green, 0, 0.76, 0))
    t.add(mesh(box(2.74, 0.005, 0.02), M.white, 0, 0.783, 0, false), mesh(box(0.02, 0.005, 1.52), M.white, 0, 0.783, 0, false))
    t.add(mesh(box(0.02, 0.15, 1.6), std('#f4f2ee', 0.9, 0, { transparent: true, opacity: 0.75 }), 0, 0.855, 0))
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) t.add(mesh(box(0.05, 0.74, 0.05), M.graphite, sx * 1.2, 0.37, sz * 0.65))
    for (const sx of [-1, 1]) { const bat = new THREE.Group(); bat.add(mesh(cyl(0.08, 0.08, 0.015, 18), std('#c0392b', 0.6), 0, 0, 0), mesh(box(0.03, 0.015, 0.1), M.oak, 0, 0, 0.12)); bat.position.set(sx * 0.9, 0.79, sx * 0.3); bat.rotation.y = sx; t.add(bat) }
    t.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), std('#ffffff', 0.4), 0.3, 0.8, -0.2))
    t.position.set(-5.4, 0, -3.7)
    g.add(t)
  }

  // 6 · closet: a UPS on the floor next to the rack and labelled storage
  {
    const g = make('tidy')
    g.add(mesh(rbox(0.55, 0.6, 0.7, 0.02), M.graphite, -12.4, 0.3, -7.35))
    g.add(mesh(box(0.14, 0.04, 0.005), new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fd18b').multiplyScalar(1.6), toneMapped: false }), -12.4, 0.5, -6.997, false))
    const shelf = new THREE.Group()
    shelf.add(mesh(rbox(1.3, 1.6, 0.26, 0.02), M.white, 0, 0.8, -0.08))
    // coloured bins stick out of the unit so they read from across the room, each with a white label
    for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) {
      shelf.add(mesh(rbox(0.36, 0.3, 0.3, 0.02), std(['#2f7de1', '#c4900f', '#2f9e5a'][i], 0.7), -0.42 + i * 0.42, 0.27 + s * 0.5, 0.1))
      shelf.add(mesh(box(0.2, 0.07, 0.005), M.white, -0.42 + i * 0.42, 0.3 + s * 0.5, 0.253, false))
    }
    shelf.position.set(-12.92, 0, -4.4); shelf.rotation.y = Math.PI / 2
    g.add(shelf)
  }

  // 7 · party: bunting over the open office, a banner on the back wall, a trophy on your desk
  {
    const g = make('party')
    const cols = ['#d6453a', '#f3c13a', '#2f7de1', '#2f9e5a', '#e06d1f', '#8f5bd6']
    const strings = [[[-8.3, -1.2], [7.4, -1.2]], [[-8.3, 3.6], [7.4, 3.6]], [[-2.2, -7.9], [-2.2, 7.9]], [[3.6, -7.9], [3.6, 7.9]]]
    for (const [[x0, z0], [x1, z1]] of strings) {
      const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.45)
      const pts = []
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, 2.65 - Math.sin(Math.PI * t) * 0.35, z0 + (z1 - z0) * t)) }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#6b645c' })))
      const dir = Math.atan2(z1 - z0, x1 - x0)
      for (let i = 1; i < n; i++) {
        const tri = new THREE.Shape(); tri.moveTo(-0.13, 0); tri.lineTo(0.13, 0); tri.lineTo(0, -0.26); tri.closePath()
        const f = new THREE.Mesh(new THREE.ShapeGeometry(tri), std(cols[i % cols.length], 0.8, 0, { side: THREE.DoubleSide }))
        f.position.copy(pts[i]); f.rotation.y = -dir
        g.add(f)
      }
    }
    const b = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.98), new THREE.MeshBasicMaterial({ map: banner('THANK YOU, IT!'), side: THREE.DoubleSide }))
    b.position.set(3.2, 1.9, -7.95)
    g.add(b)
    for (const sx of [-1, 1]) g.add(mesh(cyl(0.012, 0.012, 1.4, 8), M.steel, 3.2 + sx * 2.6, 1.6, -7.95))
    const trophy = new THREE.Group()
    trophy.add(mesh(box(0.12, 0.04, 0.12), M.oakDark, 0, 0.02, 0), mesh(cyl(0.015, 0.015, 0.08, 10), M.gold, 0, 0.08, 0), mesh(cyl(0.07, 0.03, 0.1, 18), M.gold, 0, 0.17, 0))
    for (const sx of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12, Math.PI), M.gold, sx * 0.075, 0.18, 0); h.rotation.z = sx * Math.PI / 2; trophy.add(h) }
    trophy.position.copy(groups.desk.userData.trophyAt)
    g.add(trophy)
  }

  // pop-in: new things grow out of the floor
  const anims = []
  office.onFrame((dt) => {
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i]
      a.t = Math.min(1, a.t + dt / 0.9)
      const k = 1 - Math.pow(1 - a.t, 3)
      const s = 0.001 + k * (1 + Math.sin(k * Math.PI) * 0.08)
      a.g.scale.set(1, s, 1)
      if (a.t >= 1) { a.g.scale.set(1, 1, 1); anims.splice(i, 1) }
    }
  })

  let shown = new Set()
  return {
    /** Show every milestone reached with `closed` tickets. Returns the milestones that are new since last time. */
    set(closed, { animate = true } = {}) {
      const fresh = []
      for (const m of MILESTONES) {
        const on = closed >= m.at
        groups[m.id].visible = on
        if (on && !shown.has(m.id)) {
          fresh.push(m)
          if (animate && !reduced) { groups[m.id].scale.set(1, 0.001, 1); anims.push({ g: groups[m.id], t: 0 }) }
        }
      }
      shown = new Set(MILESTONES.filter((m) => closed >= m.at).map((m) => m.id))
      return fresh
    },
    next: (closed) => MILESTONES.find((m) => m.at > closed) ?? null,
    show(m) { office.flyToPoint(new THREE.Vector3(...m.view.pos), new THREE.Vector3(...m.view.target)) },
  }
}
