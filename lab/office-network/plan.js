// The floor plan, in metres (+x right, +z towards the viewer). Shared by the building (office.js) and the people
// (people.js) so a seat, a desk, a keyboard and a walkway always agree with each other.
//
// Desks are 1.6 × 0.8 and come in back-to-back benches: the monitors sit along the spine of the bench and people
// sit on the outside. A desk's `r` is its rotation; whoever sits at it faces into the bench.
import * as THREE from 'three'

const PI = Math.PI
export const DESKS = [
  // open office, bench A (screens of the front row face the viewer)
  { id: 'pc-1', x: -0.4, z: 1.7, r: 0, pc: true },
  { id: 'pc-2', x: 1.4, z: 1.7, r: 0, pc: true },
  { id: 'd-priya', x: -0.4, z: 0.9, r: PI },
  { id: 'd-grace', x: 1.4, z: 0.9, r: PI },
  // bench B
  { id: 'pc-3', x: 4.0, z: 1.7, r: 0, pc: true },
  { id: 'pc-4', x: 5.8, z: 1.7, r: 0, pc: true },
  { id: 'd-sam', x: 4.0, z: 0.9, r: PI },
  { id: 'd-jonah', x: 5.8, z: 0.9, r: PI },
  // back bench, nearer the kitchen
  { id: 'd-hannah', x: -0.4, z: -3.1, r: 0 },
  { id: 'd-marco', x: 1.4, z: -3.1, r: 0 },
  { id: 'd-empty1', x: -0.4, z: -3.9, r: PI },
  { id: 'd-empty2', x: 1.4, z: -3.9, r: PI },
]
export const DESK = Object.fromEntries(DESKS.map((d) => [d.id, d]))

/** A point in a desk's own frame → world. Desk-local +z is the side the person sits on. */
export function deskPoint(d, lx, ly, lz) {
  const c = Math.cos(d.r), s = Math.sin(d.r)
  return new THREE.Vector3(d.x + lx * c + lz * s, ly, d.z - lx * s + lz * c)
}

const v = (x, y, z) => new THREE.Vector3(x, y, z)
function deskSeat(d, { seat = 0.62, kbz = 0.1 } = {}) {
  return {
    pos: deskPoint(d, 0, 0, seat), yaw: d.r + PI, height: 0.51,
    kb: deskPoint(d, 0, 0.775, kbz), mouse: deskPoint(d, 0.3, 0.775, kbz + 0.02),
    screen: deskPoint(d, 0, 1.18, -0.2), stand: deskPoint(d, 0, 0, seat + 0.45),
    entry: d.z > 1.3 ? 'front' : d.z > -2 ? 'mid' : d.z > -3.5 ? 'mid' : 'back',
  }
}

/** Every place someone can sit, with what they reach for and look at from there. */
export const SEATS = {}
for (const d of DESKS) SEATS[d.id] = deskSeat(d)
SEATS.reception = { pos: v(-8.3, 0, 3.8), yaw: 0, height: 0.51, kb: v(-8.3, 0.775, 4.2), mouse: v(-8.6, 0.775, 4.21), screen: v(-8.3, 1.19, 4.49), stand: v(-8.3, 0, 3.32), entry: 'reception' }
SEATS.partner = { pos: v(10.3, 0, -3.98), yaw: PI, height: 0.51, kb: v(10.3, 0.785, -4.56), mouse: v(10.3, 0.785, -4.48), screen: v(10.3, 0.92, -4.72), stand: v(10.3, 0, -3.5), entry: 'partner', laptop: true }
SEATS.sofa = { pos: v(-11.22, 0, 3.75), yaw: PI / 2, height: 0.46, screen: null, stand: v(-10.75, 0, 3.75), entry: 'reception' }
for (const [i, x] of [9.1, 10.3, 11.5].entries()) {
  SEATS[`meet-n${i}`] = { pos: v(x, 0, 3.42), yaw: 0, height: 0.51, kb: v(x, 0.78, 3.9), screen: v(10.3, 1.45, 7.85), stand: v(x, 0, 2.95), entry: 'meeting' }
  SEATS[`meet-s${i}`] = { pos: v(x, 0, 5.38), yaw: PI, height: 0.51, kb: v(x, 0.78, 4.9), screen: v(10.3, 1.45, 7.85), stand: v(x, 0, 5.85), entry: 'meeting' }
}

/** Places people walk to and stand at. */
export const SPOTS = {
  printer: { pos: v(5.6, 0, -6.32), yaw: PI, panel: v(5.72, 1.0, -6.8), tray: v(5.6, 0.83, -6.86), look: v(5.6, 0.95, -7.0), entry: 'printer' },
  coffee: { pos: v(-1.75, 0, -6.86), yaw: PI, counterL: v(-1.95, 0.935, -7.36), counterR: v(-1.55, 0.935, -7.36), look: v(-1.7, 1.05, -7.6), entry: 'kitchen' },
  'reception-front': { pos: v(-8.0, 0, 5.78), yaw: PI, look: v(-8.3, 1.25, 3.8), entry: 'reception-front' },
  present: { pos: v(12.15, 0, 6.95), yaw: -PI * 0.82, tv: v(10.3, 1.45, 7.85), audience: v(9.7, 1.15, 3.42), entry: 'meeting' },
  entrance: v(-8.0, 1.5, 8.2),
}

// ---------- walkways ----------
// A small graph of aisles. People leave their seat to an entry point on the nearest aisle, follow the graph,
// and step off at the other end. Every edge was checked against the furniture above.
const N = {
  C1: v(-7.6, 0, -1.2), C2: v(-2.0, 0, -1.2), C3: v(2.7, 0, -1.2), C4: v(5.0, 0, -1.2), C5: v(7.0, 0, -1.2),
  F1: v(-2.0, 0, 3.6), F2: v(2.7, 0, 3.6), F3: v(7.0, 0, 3.6),
  R1: v(-7.3, 0, 3.0), R2: v(-6.3, 0, 4.1), R3: v(-6.3, 0, 5.85),
  K1: v(-2.0, 0, -5.6), P1: v(5.0, 0, -5.6),
  PD: v(8.4, 0, -1.9), M0: v(7.0, 0, 7.25), M1: v(8.4, 0, 7.25),
}
const E = [['C1', 'C2'], ['C2', 'C3'], ['C3', 'C4'], ['C4', 'C5'], ['F1', 'F2'], ['F2', 'F3'], ['C2', 'F1'], ['C3', 'F2'], ['C5', 'F3'], ['R1', 'C1'], ['R1', 'F1'], ['R1', 'R2'], ['R2', 'R3'], ['C2', 'K1'], ['K1', 'P1'], ['C4', 'P1'], ['C5', 'PD'], ['F3', 'M0'], ['M0', 'M1']]
const ADJ = {}
for (const [a, b] of E) { (ADJ[a] ??= []).push(b); (ADJ[b] ??= []).push(a) }

function nearest(p, names) {
  let best = null, bd = Infinity
  for (const n of names) { const d = N[n].distanceTo(p); if (d < bd) { bd = d; best = n } }
  return best
}
/** From a standing point, how to get onto the aisle network: extra points, then the graph node. */
function onRamp(p, entry) {
  switch (entry) {
    case 'front': { const e = v(p.x, 0, 3.6); return { pts: [e], node: nearest(e, ['F1', 'F2', 'F3']) } }
    case 'mid': { const e = v(p.x, 0, -1.2); return { pts: [e], node: nearest(e, ['C2', 'C3', 'C4']) } }
    case 'back': { const e = v(p.x, 0, -5.6); return { pts: [e], node: nearest(e, ['K1', 'P1']) } }
    case 'reception': return { pts: [], node: 'R1' }
    case 'reception-front': return { pts: [], node: 'R3' }
    case 'partner': return { pts: [], node: 'PD' }
    case 'printer': return { pts: [], node: 'P1' }
    case 'kitchen': return { pts: [], node: 'K1' }
    case 'meeting': return { pts: [], node: 'M1' }
    default: return { pts: [], node: nearest(p, Object.keys(N)) }
  }
}
function shortest(a, b) {
  const dist = { [a]: 0 }, prev = {}, open = new Set([a])
  while (open.size) {
    let u = null
    for (const n of open) if (u == null || dist[n] < dist[u]) u = n
    open.delete(u)
    if (u === b) break
    for (const w of ADJ[u] ?? []) {
      const d = dist[u] + N[u].distanceTo(N[w])
      if (d < (dist[w] ?? Infinity)) { dist[w] = d; prev[w] = u; open.add(w) }
    }
  }
  const out = [b]
  while (out[0] !== a && prev[out[0]]) out.unshift(prev[out[0]])
  return out
}
/** A walking route between two standing points. */
export function route(from, fromEntry, to, toEntry) {
  const A = onRamp(from, fromEntry), B = onRamp(to, toEntry)
  const pts = [from.clone(), ...A.pts]
  for (const n of shortest(A.node, B.node)) pts.push(N[n].clone())
  pts.push(...B.pts.reverse(), to.clone())
  // drop points that double back on themselves (entry already on the aisle next to the node)
  const out = [pts[0]]
  for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(out[out.length - 1]) > 0.05) out.push(pts[i])
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1]
    const ab = b.clone().sub(a), bc = c.clone().sub(b)
    if (ab.length() > 0 && bc.length() > 0 && ab.normalize().dot(bc.normalize()) < -0.95) out.splice(i, 1)
  }
  return out
}

// Where each networked device stands (used by the building).
export const SPOT = {
  rack: [-11.2, -7.15],
  'pc-reception': [-8.3, 4.3, PI],
  'pc-1': [DESK['pc-1'].x, DESK['pc-1'].z, 0], 'pc-2': [DESK['pc-2'].x, DESK['pc-2'].z, 0],
  'pc-3': [DESK['pc-3'].x, DESK['pc-3'].z, 0], 'pc-4': [DESK['pc-4'].x, DESK['pc-4'].z, 0],
  prn: [5.6, -7.0],
  'ap-office': [2.7, 2.75, -0.4],
  'ap-lobby': [-9.0, 2.75, 3.2],
  'lap-partner': [10.3, -4.62],
  'phone-guest': [-11.0, 5.9],
}
