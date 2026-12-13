// The server-closet rack: a 42U enclosure with its front door swung open, 19" rails, finger ducts, and
// rack gear with drawn faceplates (silkscreen, vents, port numbers) plus real depth where it reads: port
// shields, plugs with boots, drive trays, ear screws and LEDs.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const U = 0.0445
const EAR = 0.4826 // 19 inches, ear to ear
const BODY = 0.44
const PX = 4200 // faceplate texture pixels per metre

const geo = new Map()
const box = (w, h, d) => { const k = `b${w}|${h}|${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k) }
const rbox = (w, h, d, r) => { const k = `r${w}|${h}|${d}|${r}`; if (!geo.has(k)) geo.set(k, new RoundedBoxGeometry(w, h, d, 2, r)); return geo.get(k) }
const cyl = (r, h, s = 16) => { const k = `c${r}|${h}|${s}`; if (!geo.has(k)) geo.set(k, new THREE.CylinderGeometry(r, r, h, s)); return geo.get(k) }
const std = (color, roughness = 0.5, metalness = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
const mesh = (g, m, x = 0, y = 0, z = 0, cast = false) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o }
const ledCache = new Map()
export const led = (hex) => { if (!ledCache.has(hex)) ledCache.set(hex, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.6), toneMapped: false })); return ledCache.get(hex) }

const M = {
  frame: std('#17181b', 0.55, 0.35),
  side: std('#1c1d21', 0.42, 0.3),
  plinth: std('#0f1012', 0.7, 0.2),
  rail: std('#2a2c30', 0.45, 0.6),
  body: std('#1a1b1e', 0.5, 0.45),
  shield: std('#b9bcc1', 0.28, 0.95),
  hole: std('#050506', 0.9, 0),
  screw: std('#9a9da3', 0.3, 0.9),
  plugClear: std('#dfe6ea', 0.15, 0, { transparent: true, opacity: 0.55 }),
  keystone: std('#101113', 0.7, 0.1),
  finger: std('#141518', 0.6, 0.2),
  tray: std('#2b2d31', 0.45, 0.35),
  button: std('#3a3d42', 0.35, 0.5),
}

// ---------- faceplate drawing ----------
function plate(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * PX); c.height = Math.round(h * PX)
  const ctx = c.getContext('2d')
  const T = { w, h, X: (x) => (x + w / 2) * PX, Y: (y) => (h / 2 - y) * PX, S: (m) => m * PX }
  draw(ctx, T)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const MONO = 'JetBrains Mono, ui-monospace, monospace'
const SANS = 'Inter Tight, system-ui, sans-serif'
function metal(ctx, T, base, streak = 0.035) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, T.S(T.w), T.S(T.h))
  // brushed finish
  for (let i = 0; i < T.S(T.h); i += 2) { ctx.fillStyle = `rgb(255 255 255 / ${((i * 7919) % 13) / 13 * streak})`; ctx.fillRect(0, i, T.S(T.w), 1) }
  // top and bottom bevel
  const g = ctx.createLinearGradient(0, 0, 0, T.S(T.h))
  g.addColorStop(0, 'rgb(255 255 255 / 0.10)'); g.addColorStop(0.08, 'rgb(255 255 255 / 0)'); g.addColorStop(0.92, 'rgb(0 0 0 / 0)'); g.addColorStop(1, 'rgb(0 0 0 / 0.35)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, T.S(T.w), T.S(T.h))
}
function ears(ctx, T, units) {
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? T.X(-T.w / 2) : T.X(BODY / 2 + 0.0005)
    ctx.fillStyle = 'rgb(0 0 0 / 0.18)'; ctx.fillRect(x0, 0, T.S((T.w - BODY) / 2 - 0.0005), T.S(T.h))
    ctx.fillStyle = 'rgb(0 0 0 / 0.5)'; ctx.fillRect(s < 0 ? T.X(-BODY / 2) - 2 : T.X(BODY / 2), 0, 2, T.S(T.h))
    for (const y of earScrews(units)) { ctx.fillStyle = '#060607'; ctx.beginPath(); ctx.roundRect(T.X(s * 0.2325) - T.S(0.0045), T.Y(y) - T.S(0.0032), T.S(0.009), T.S(0.0064), T.S(0.003)); ctx.fill() }
  }
}
const earScrews = (units) => { const h = units * U; const out = []; for (let u = 0; u < units; u++) out.push(-h / 2 + u * U + U / 2); return units === 1 ? [0] : out.filter((_, i) => i % 2 === 0 || i === units - 1) }
function vents(ctx, T, x0, y0, x1, y1, r = 0.0011, pitch = 0.0034) {
  ctx.fillStyle = '#050506'
  let row = 0
  for (let y = y1 - pitch / 2; y > y0; y -= pitch * 0.87, row++) {
    for (let x = x0 + pitch / 2 + (row % 2 ? pitch / 2 : 0); x < x1; x += pitch) { ctx.beginPath(); ctx.arc(T.X(x), T.Y(y), T.S(r), 0, 7); ctx.fill() }
  }
}
function slots(ctx, T, x0, y0, x1, y1, n, color = '#060607') {
  const step = (x1 - x0) / n
  ctx.fillStyle = color
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.roundRect(T.X(x0 + i * step + step * 0.3), T.Y(y1), T.S(step * 0.4), T.S(y1 - y0), T.S(step * 0.2)); ctx.fill() }
}
function text(ctx, T, s, x, y, size, color, { weight = 600, font = SANS, align = 'left', base = 'middle', spacing = 0 } = {}) {
  ctx.font = `${weight} ${T.S(size)}px ${font}`
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base
  if (spacing) ctx.letterSpacing = `${T.S(spacing)}px`
  ctx.fillText(s, T.X(x), T.Y(y))
  ctx.letterSpacing = '0px'
}
function cutout(ctx, T, x, y, w, h, r = 0.0006, fill = '#050506') { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(T.X(x - w / 2), T.Y(y + h / 2), T.S(w), T.S(h), T.S(r)); ctx.fill() }

// ---------- 3D bits ----------
/** An RJ45 socket in a metal shield, opening facing +z, latch notch up or down. */
function rj45(g, x, y, z, notchUp, shield = true) {
  if (shield) g.add(mesh(box(0.0142, 0.0122, 0.003), M.shield, x, y, z + 0.0015))
  g.add(mesh(box(0.0116, 0.0092, 0.0032), M.hole, x, y, z + 0.0017))
  g.add(mesh(box(0.0042, 0.0022, 0.0034), M.hole, x, y + (notchUp ? 1 : -1) * 0.0054, z + 0.0017))
}
/** A plug with a coloured strain-relief boot, sticking out of a socket at (x, y, z). Returns it. */
function plug(x, y, z, notchUp) {
  const g = new THREE.Group()
  g.add(mesh(box(0.0114, 0.0084, 0.012), M.plugClear, 0, 0, 0.006))
  const boot = mesh(rbox(0.0128, 0.0106, 0.02, 0.002), std('#2f7de1', 0.55, 0.05), 0, 0, 0.021)
  g.add(boot)
  g.add(mesh(box(0.0034, 0.0016, 0.012), std('#cfd6da', 0.3, 0), 0, (notchUp ? 1 : -1) * 0.0055, 0.004)) // latch
  g.position.set(x, y, z)
  g.userData.boot = boot
  g.visible = false
  return g
}
function screws(g, units, z) {
  for (const s of [-1, 1]) for (const y of earScrews(units)) {
    const sc = mesh(cyl(0.0034, 0.0022, 12), M.screw, s * 0.2325, y, z + 0.0012)
    sc.rotation.x = Math.PI / 2
    g.add(sc)
  }
}

export function buildRack(parent) {
  const RW = 0.6, RD = 0.8, RH = 2.0
  const g0 = new THREE.Group()
  parent.add(g0)
  const FACE = RD / 2 - 0.049 // where faceplates sit
  const add = (o) => (g0.add(o), o)

  // ---- enclosure ----
  add(mesh(box(RW - 0.02, 0.07, RD - 0.03), M.plinth, 0, 0.035, 0, true))
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    add(mesh(box(0.035, RH - 0.07, 0.035), M.frame, sx * (RW / 2 - 0.0175), 0.07 + (RH - 0.07) / 2, sz * (RD / 2 - 0.0175), true))
    add(mesh(cyl(0.018, 0.02, 12), M.screw, sx * (RW / 2 - 0.05), 0.01, sz * (RD / 2 - 0.06)))
  }
  // top with two fan cut-outs and a brush cable entry
  {
    const t = plate(RW, RD, (ctx, T) => {
      metal(ctx, T, '#1b1c20', 0.02)
      for (const fz of [-0.15, 0.12]) {
        ctx.fillStyle = '#08090a'; ctx.beginPath(); ctx.arc(T.X(-0.08), T.Y(fz), T.S(0.062), 0, 7); ctx.fill()
        ctx.strokeStyle = '#2a2c31'; ctx.lineWidth = T.S(0.004)
        for (const r of [0.02, 0.038, 0.056]) { ctx.beginPath(); ctx.arc(T.X(-0.08), T.Y(fz), T.S(r), 0, 7); ctx.stroke() }
        for (let a = 0; a < 4; a++) { ctx.beginPath(); ctx.moveTo(T.X(-0.08), T.Y(fz)); ctx.lineTo(T.X(-0.08 + Math.cos(a * 1.571) * 0.06), T.Y(fz + Math.sin(a * 1.571) * 0.06)); ctx.stroke() }
      }
      // brush strip, for cables leaving through the roof
      ctx.fillStyle = '#060607'; ctx.fillRect(T.X(0.14), T.Y(0.3), T.S(0.12), T.S(0.55))
      ctx.strokeStyle = 'rgb(60 62 68 / 0.9)'; ctx.lineWidth = 1
      for (let i = 0; i < 400; i++) { const x = T.X(0.14 + (i % 40) * 0.003); const y = T.Y(0.3 - Math.floor(i / 40) * 0.055); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + T.S(0.002), y + T.S(0.05)); ctx.stroke() }
    })
    const top = mesh(box(RW, 0.025, RD), [M.frame, M.frame, std('#ffffff', 0.5, 0.35, { map: t }), M.frame, M.frame, M.frame], 0, RH - 0.0125, 0, true)
    // canvas is drawn with z running down the image; rotate the map so front is +z
    t.center.set(0.5, 0.5); t.rotation = 0
    add(top)
  }
  // side panels and rear door
  for (const sx of [-1, 1]) {
    add(mesh(box(0.012, RH - 0.1, RD - 0.05), M.side, sx * (RW / 2 - 0.006), 0.07 + (RH - 0.1) / 2, 0, true))
    // recessed handle and a lock
    add(mesh(rbox(0.004, 0.14, 0.03, 0.0015), M.plinth, sx * (RW / 2 + 0.0005), 1.1, 0.0))
    add(mesh(cyl(0.006, 0.004, 12), M.screw, sx * (RW / 2 + 0.002), 1.2, 0.0)).rotation.z = Math.PI / 2
  }
  add(mesh(box(RW - 0.04, RH - 0.1, 0.012), M.side, 0, 0.07 + (RH - 0.1) / 2, -RD / 2 + 0.006, true))
  // inner dark back plane so empty U spaces read as deep
  add(mesh(box(BODY + 0.02, RH - 0.15, 0.004), std('#0b0b0d', 0.9, 0.1), 0, 0.07 + (RH - 0.15) / 2, -RD / 2 + 0.06))

  // front rails with square holes and U numbers
  const RAIL_H = RH - 0.17, RAIL_Y0 = 0.08
  const railTex = plate(0.02, RAIL_H, (ctx, T) => {
    metal(ctx, T, '#2c2e33', 0.02)
    for (let u = 0; u < 42; u++) {
      const yb = -RAIL_H / 2 + 0.006 + u * U
      for (const off of [0.00635, 0.02225, 0.0381]) cutout(ctx, T, 0, yb + off, 0.0095, 0.0095, 0.0005, '#060607')
      text(ctx, T, String(u + 1), -0.0098, yb + U / 2, 0.0042, 'rgb(230 232 236 / 0.7)', { font: MONO, weight: 500 })
    }
  })
  for (const sx of [-1, 1]) {
    add(mesh(box(0.02, RAIL_H, 0.002), [M.rail, M.rail, M.rail, M.rail, std('#ffffff', 0.45, 0.55, { map: railTex }), M.rail], sx * 0.2325, RAIL_Y0 + RAIL_H / 2, FACE - 0.0035))
    add(mesh(box(0.002, RAIL_H, 0.05), M.rail, sx * 0.2425, RAIL_Y0 + RAIL_H / 2, FACE - 0.03))
  }
  const yOf = (uFromTop, units) => RAIL_Y0 + RAIL_H - 0.006 - uFromTop * U - (units * U) / 2 - 0.009

  // vertical finger ducts either side of the rails (the office cables climb these)
  for (const sx of [-1, 1]) {
    add(mesh(box(0.002, RAIL_H, 0.11), M.finger, sx * 0.249, RAIL_Y0 + RAIL_H / 2, FACE - 0.03))
    add(mesh(box(0.046, RAIL_H, 0.002), M.finger, sx * 0.272, RAIL_Y0 + RAIL_H / 2, FACE - 0.085))
    for (let u = 0; u < 42; u += 2) add(mesh(rbox(0.042, 0.009, 0.008, 0.002), M.finger, sx * 0.271, RAIL_Y0 + 0.02 + u * U, FACE + 0.02))
  }

  // perforated front door, swung open on its left hinge
  {
    const holes = plate(0.06, 0.06, (ctx, T) => {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, T.S(0.06), T.S(0.06))
      ctx.fillStyle = '#000'
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { ctx.beginPath(); ctx.arc(T.X(-0.03 + (c + (r % 2) * 0.5) * 0.015), T.Y(0.03 - (r + 0.5) * 0.015), T.S(0.0055), 0, 7); ctx.fill() }
    })
    holes.colorSpace = THREE.NoColorSpace
    holes.wrapS = holes.wrapT = THREE.RepeatWrapping
    holes.repeat.set(8, 28)
    const pivot = new THREE.Group()
    pivot.position.set(-RW / 2, 0, RD / 2)
    pivot.rotation.y = -1.92
    const DH = RH - 0.1
    const mesh2 = new THREE.Mesh(new THREE.PlaneGeometry(RW - 0.08, DH - 0.12), std('#17181b', 0.55, 0.35, { alphaMap: holes, alphaTest: 0.5, side: THREE.DoubleSide }))
    mesh2.position.set(RW / 2, 0.07 + DH / 2, 0)
    pivot.add(mesh2)
    // solid frame round the mesh, a handle and hinges
    for (const [w, h, x, y] of [[RW, 0.06, RW / 2, 0.07 + 0.03], [RW, 0.06, RW / 2, 0.07 + DH - 0.03], [0.04, DH, 0.02, 0.07 + DH / 2], [0.04, DH, RW - 0.02, 0.07 + DH / 2]]) pivot.add(mesh(box(w, h, 0.018), M.frame, x, y, 0, true))
    pivot.add(mesh(rbox(0.022, 0.16, 0.03, 0.006), std('#2b2d31', 0.3, 0.7), RW - 0.02, 1.05, 0.02))
    for (const y of [0.3, 1.0, 1.7]) pivot.add(mesh(cyl(0.008, 0.06, 10), M.screw, 0, y, 0))
    add(pivot)
  }

  // ---- gear ----
  function unit(uFromTop, units, faceT, opts = {}) {
    const h = units * U - 0.0008
    const g = new THREE.Group()
    g.position.set(0, yOf(uFromTop, units), FACE)
    const faceMat = std('#ffffff', opts.rough ?? 0.5, opts.metal ?? 0.35, { map: faceT })
    g.add(mesh(box(EAR, h, 0.0025), [M.body, M.body, M.body, M.body, faceMat, M.body], 0, 0, -0.00125))
    if (!opts.shallow) g.add(mesh(box(BODY, h - 0.001, opts.depth ?? 0.5), M.body, 0, 0, -(opts.depth ?? 0.5) / 2 - 0.0025, true))
    screws(g, units, 0)
    add(g)
    return { g, h }
  }
  const leds = {}

  // U1: blank, U2: patch panel
  blank(1, 1, 'plain')
  {
    const t = plate(EAR, U - 0.0008, (ctx, T) => {
      metal(ctx, T, '#16171a', 0.025)
      ears(ctx, T, 1)
      for (let n = 0; n < 24; n++) {
        const x = -0.19 + n * 0.0152 + Math.floor(n / 6) * 0.006
        text(ctx, T, String(n + 1), x, 0.0158, 0.0034, 'rgb(240 240 240 / 0.85)', { align: 'center', font: MONO, weight: 600 })
        cutout(ctx, T, x, 0.002, 0.0128, 0.0112, 0.0008, '#050506')
      }
      for (let gi = 0; gi < 4; gi++) { const x0 = -0.198 + gi * (6 * 0.0152 + 0.006); ctx.fillStyle = '#e9e6df'; ctx.fillRect(T.X(x0), T.Y(-0.0085), T.S(0.0905), T.S(0.0062)); text(ctx, T, ['DESK A', 'DESK B', 'ROOMS', 'SPARE'][gi], x0 + 0.004, -0.0116, 0.0034, '#3a3a3a', { font: MONO, weight: 600 }) }
      text(ctx, T, 'PP-A · CAT6', 0.205, 0.0, 0.0034, 'rgb(240 240 240 / 0.5)', { align: 'right', font: MONO })
    })
    const { g } = unit(2, 1, t, { depth: 0.12 })
    for (let n = 0; n < 24; n++) { const x = -0.19 + n * 0.0152 + Math.floor(n / 6) * 0.006; g.add(mesh(box(0.0122, 0.0106, 0.004), M.keystone, x, 0.002, 0.001)); g.add(mesh(box(0.0098, 0.0078, 0.0042), M.hole, x, 0.0015, 0.0012)) }
  }
  // U3: brush panel
  {
    const t = plate(EAR, U - 0.0008, (ctx, T) => {
      metal(ctx, T, '#16171a', 0.02); ears(ctx, T, 1)
      ctx.fillStyle = '#050506'; ctx.beginPath(); ctx.roundRect(T.X(-0.2), T.Y(0.008), T.S(0.4), T.S(0.016), T.S(0.004)); ctx.fill()
      ctx.strokeStyle = 'rgb(48 50 56 / 0.95)'; ctx.lineWidth = 1.2
      for (let i = 0; i < 900; i++) { const x = T.X(-0.199 + (i / 900) * 0.398); ctx.beginPath(); ctx.moveTo(x, T.Y(0.0078)); ctx.lineTo(x + ((i * 37) % 5) - 2, T.Y(0.0004)); ctx.moveTo(x, T.Y(-0.0078)); ctx.lineTo(x + ((i * 53) % 5) - 2, T.Y(-0.0004)); ctx.stroke() }
    })
    unit(3, 1, t, { shallow: true })
  }

  // U4: the switch — 24 x RJ45, 4 x SFP+, console, system LEDs
  const portXY = (n) => { const col = Math.floor((n - 1) / 2); return [-0.105 + col * 0.0152 + (col >= 6 ? 0.007 : 0), n % 2 ? 0.0072 : -0.0072] }
  const switchPorts = {}
  const sw = (() => {
    const t = plate(EAR, U - 0.0008, (ctx, T) => {
      metal(ctx, T, '#3a3e45', 0.04)
      ears(ctx, T, 1)
      // brand strip and model
      ctx.fillStyle = '#2f7de1'; ctx.fillRect(T.X(-0.218), T.Y(0.0195), T.S(0.003), T.S(0.039))
      text(ctx, T, 'SW-CORE-01', -0.212, 0.0125, 0.0058, '#f2f3f5', { weight: 700, spacing: 0.0002 })
      text(ctx, T, '24×1G  4×SFP+  L2+ managed', -0.212, 0.005, 0.0027, 'rgb(230 232 236 / 0.65)', { font: MONO, weight: 500 })
      for (const [i, s] of ['PWR', 'SYS', 'FAN', 'PoE'].entries()) text(ctx, T, s, -0.2085 + i * 0.0105, -0.0155, 0.0025, 'rgb(230 232 236 / 0.7)', { font: MONO, align: 'center' })
      text(ctx, T, 'CONSOLE', -0.137, 0.0148, 0.0024, 'rgb(230 232 236 / 0.7)', { font: MONO, align: 'center' })
      ctx.fillStyle = '#7fb2e8'; ctx.fillRect(T.X(-0.1442), T.Y(-0.0085), T.S(0.0144), T.S(0.0012))
      // port numbers beside each LED
      for (let n = 1; n <= 24; n++) { const [x, y] = portXY(n); text(ctx, T, String(n), x + 0.0042, y + (n % 2 ? 0.0094 : -0.0094), 0.0026, 'rgb(240 242 245 / 0.8)', { font: MONO, align: 'center', weight: 600 }) }
      // group outlines
      ctx.strokeStyle = 'rgb(255 255 255 / 0.25)'; ctx.lineWidth = 2
      for (const gx of [-0.105, -0.105 + 6 * 0.0152 + 0.007]) { ctx.beginPath(); ctx.roundRect(T.X(gx - 0.0088), T.Y(0.0145), T.S(5 * 0.0152 + 0.0176), T.S(0.029), T.S(0.0015)); ctx.stroke() }
      // SFP+
      for (let i = 0; i < 4; i++) text(ctx, T, String(25 + i), 0.094 + (i >> 1) * 0.0178 + 0.0058, (i % 2 ? -0.0168 : 0.0168), 0.0026, 'rgb(240 242 245 / 0.8)', { font: MONO, align: 'center' })
      text(ctx, T, 'SFP+', 0.103, 0.0, 0.0022, 'rgb(240 242 245 / 0.4)', { font: MONO, align: 'center' })
      vents(ctx, T, 0.14, -0.0175, 0.214, 0.0175)
      text(ctx, T, 'RESET', 0.128, -0.0165, 0.0022, 'rgb(230 232 236 / 0.6)', { font: MONO, align: 'center' })
      ctx.fillStyle = '#050506'; ctx.beginPath(); ctx.arc(T.X(0.128), T.Y(-0.012), T.S(0.0011), 0, 7); ctx.fill()
    })
    const { g } = unit(4, 1, t)
    // system LEDs
    leds.sw = []
    for (let i = 0; i < 4; i++) { const l = mesh(box(0.0032, 0.0022, 0.001), led(i === 3 ? '#d9a21b' : '#3ad07a'), -0.2085 + i * 0.0105, -0.0112, 0.0005); g.add(l); if (i < 2) leds.sw.push(l) }
    rj45(g, -0.137, 0.0035, 0, true, false)
    for (let n = 1; n <= 24; n++) {
      const [x, y] = portXY(n), up = n % 2 === 0
      rj45(g, x, y, 0, up)
      const l = mesh(box(0.003, 0.0018, 0.001), led('#2a2c30'), x - 0.0036, y + (n % 2 ? 0.0094 : -0.0094), 0.0005)
      g.add(l)
      const p = plug(x, y, 0.003, up)
      g.add(p)
      switchPorts[n] = { led: l, g, plug: p, local: new THREE.Vector3(x, y, 0.034) }
    }
    // SFP+ cages, one with a module and a fibre pair in it
    for (let i = 0; i < 4; i++) {
      const x = 0.094 + (i >> 1) * 0.0178, y = i % 2 ? -0.0072 : 0.0072
      g.add(mesh(box(0.0144, 0.0098, 0.003), M.shield, x, y, 0.0015))
      g.add(mesh(box(0.0124, 0.0062, 0.0032), M.hole, x, y, 0.0017))
      g.add(mesh(box(0.0026, 0.0018, 0.001), led(i === 0 ? '#3ad07a' : '#2a2c30'), x + 0.0058, y + (i % 2 ? -0.0068 : 0.0068), 0.0005))
    }
    { const x = 0.094, y = 0.0072; g.add(mesh(box(0.0122, 0.0084, 0.014), M.shield, x, y, 0.007)); g.add(mesh(box(0.012, 0.0024, 0.018), std('#2f62d8', 0.5, 0), x, y - 0.0052, 0.011)); for (const dx of [-0.003, 0.003]) g.add(mesh(box(0.0044, 0.0062, 0.012), std('#1fa0a8', 0.45, 0), x + dx, y, 0.02)) }
    return g
  })()

  // U5: horizontal cable manager with D-rings
  {
    const t = plate(EAR, U - 0.0008, (ctx, T) => { metal(ctx, T, '#141518', 0.02); ears(ctx, T, 1); for (let i = 0; i < 6; i++) cutout(ctx, T, -0.18 + i * 0.072, 0, 0.034, 0.03, 0.003, '#060607') })
    const { g } = unit(5, 1, t, { shallow: true })
    for (let i = 0; i < 5; i++) {
      const x = -0.144 + i * 0.072
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0028, 8, 18, Math.PI), M.finger)
      ring.rotation.set(0, Math.PI / 2, Math.PI / 2)
      ring.position.set(x, 0, 0.0)
      g.add(ring)
      g.add(mesh(box(0.006, 0.036, 0.003), M.finger, x, 0, 0.0015))
    }
  }

  // U6: the firewall — OLED status, WAN / DMZ / LAN ports
  const fwPortX = (i) => -0.06 + i * 0.0168 + (i >= 3 ? 0.009 : 0)
  const FW_LABELS = ['WAN1', 'WAN2', 'DMZ', 'LAN1', 'LAN2', 'LAN3', 'LAN4', 'LAN5']
  let fwStatusTex = null, fwDraw = null
  const fw = (() => {
    const t = plate(EAR, U - 0.0008, (ctx, T) => {
      metal(ctx, T, '#25272c', 0.03)
      ears(ctx, T, 1)
      // red accent bezel
      ctx.fillStyle = '#b3262b'; ctx.beginPath(); ctx.roundRect(T.X(-0.219), T.Y(0.0205), T.S(0.062), T.S(0.041), T.S(0.003)); ctx.fill()
      const gr = ctx.createLinearGradient(0, T.Y(0.02), 0, T.Y(-0.02)); gr.addColorStop(0, 'rgb(255 255 255 / 0.18)'); gr.addColorStop(1, 'rgb(0 0 0 / 0.25)'); ctx.fillStyle = gr; ctx.fillRect(T.X(-0.219), T.Y(0.0205), T.S(0.062), T.S(0.041))
      text(ctx, T, 'FW-01', -0.214, 0.009, 0.0068, '#ffffff', { weight: 800 })
      text(ctx, T, 'EDGE FIREWALL', -0.214, 0.0012, 0.0026, 'rgb(255 255 255 / 0.8)', { font: MONO, weight: 600 })
      for (const [i, s] of ['PWR', 'STAT', 'HA'].entries()) text(ctx, T, s, -0.2095 + i * 0.0135, -0.0158, 0.0024, 'rgb(255 255 255 / 0.8)', { font: MONO, align: 'center' })
      // display bezel
      ctx.fillStyle = '#0b0c0e'; ctx.beginPath(); ctx.roundRect(T.X(-0.152), T.Y(0.0145), T.S(0.058), T.S(0.029), T.S(0.002)); ctx.fill()
      text(ctx, T, 'USB', -0.084, 0.0145, 0.0024, 'rgb(230 232 236 / 0.6)', { font: MONO, align: 'center' })
      cutout(ctx, T, -0.084, 0.006, 0.0125, 0.0048, 0.0006, '#050506')
      ctx.fillStyle = '#3c7ad6'; ctx.fillRect(T.X(-0.0895), T.Y(0.0062), T.S(0.011), T.S(0.0018))
      text(ctx, T, 'MGMT', -0.084, -0.0155, 0.0024, 'rgb(230 232 236 / 0.6)', { font: MONO, align: 'center' })
      for (const [i, s] of FW_LABELS.entries()) text(ctx, T, s, fwPortX(i), 0.0155, 0.0026, i < 3 ? '#ffb3a8' : 'rgb(240 242 245 / 0.85)', { font: MONO, align: 'center', weight: 600 })
      ctx.strokeStyle = 'rgb(255 140 120 / 0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(T.X(fwPortX(0) - 0.0095), T.Y(0.0185), T.S(2 * 0.0168 + 0.019), T.S(0.0335), T.S(0.0015)); ctx.stroke()
      vents(ctx, T, 0.1, -0.0175, 0.214, 0.0175, 0.0012, 0.0036)
    })
    const { g } = unit(6, 1, t)
    // OLED, redrawn when the firewall's state changes
    const oc = document.createElement('canvas'); oc.width = 256; oc.height = 128
    fwStatusTex = new THREE.CanvasTexture(oc); fwStatusTex.colorSpace = THREE.SRGBColorSpace
    fwDraw = (line1, line2, color) => {
      const c = oc.getContext('2d')
      c.fillStyle = '#04070a'; c.fillRect(0, 0, 256, 128)
      c.fillStyle = color; c.font = '700 40px JetBrains Mono, monospace'; c.fillText(line1, 14, 54)
      c.fillStyle = 'rgb(150 200 230 / 0.85)'; c.font = '500 26px JetBrains Mono, monospace'; c.fillText(line2, 14, 100)
      fwStatusTex.needsUpdate = true
    }
    fwDraw('ONLINE', 'WAN ▲ 940M', '#6fe3a0')
    const oled = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.023), new THREE.MeshBasicMaterial({ map: fwStatusTex, toneMapped: false }))
    oled.position.set(-0.123, 0, 0.0006)
    g.add(oled)
    // nav buttons
    for (const dy of [0.006, -0.006]) { const b = mesh(cyl(0.0024, 0.002, 12), M.button, -0.0905, dy - 0.008 + 0.008, 0.001); b.rotation.x = Math.PI / 2; b.position.set(-0.091 + 0.014, dy, 0.001); g.add(b) }
    rj45(g, -0.084, -0.006, 0, true, false)
    const sys = []
    for (let i = 0; i < 3; i++) { const l = mesh(box(0.003, 0.002, 0.001), led(i === 2 ? '#2a2c30' : '#3ad07a'), -0.2095 + i * 0.0135, -0.011, 0.0005); g.add(l); if (i === 1) sys.push(l) }
    const portLeds = []
    const fwPlugs = []
    for (let i = 0; i < 8; i++) {
      const x = fwPortX(i)
      rj45(g, x, -0.001, 0, true)
      const l = mesh(box(0.003, 0.0018, 0.001), led(i === 0 || i === 3 ? '#3ad07a' : '#2a2c30'), x, -0.0105, 0.0005)
      g.add(l); portLeds.push(l)
      const p = plug(x, -0.001, 0.003, true); g.add(p); fwPlugs.push(p)
    }
    fwPlugs[0].visible = true; fwPlugs[0].userData.boot.material = std('#5b6068', 0.55, 0.05)
    fwPlugs[3].visible = true; fwPlugs[3].userData.boot.material = std('#f3f0eb', 0.55, 0.05)
    leds.fw = [portLeds[0], portLeds[3], ...sys]
    return g
  })()

  // U7 vented blank, U8–9 blank
  blank(7, 1, 'vent'); blank(8, 2, 'plain')

  // U10–11: the file server — 2U, 12 hot-swap bays
  const nasAct = []
  const nas = (() => {
    const H2 = 2 * U - 0.0008
    const t = plate(EAR, H2, (ctx, T) => {
      metal(ctx, T, '#1b1c20', 0.03)
      ears(ctx, T, 2)
      // ear controls
      text(ctx, T, 'FILES-01', -0.2325, 0.03, 0.0026, 'rgb(240 242 245 / 0.85)', { font: MONO, align: 'center', weight: 700 })
      for (const [i, s] of ['STAT', 'LAN', 'ALRT'].entries()) text(ctx, T, s, 0.2325, 0.022 - i * 0.0105, 0.0024, 'rgb(240 242 245 / 0.75)', { font: MONO, align: 'center' })
      // bay frame
      ctx.fillStyle = '#060607'; ctx.fillRect(T.X(-0.2155), T.Y(0.0415), T.S(0.431), T.S(0.083))
    })
    const { g } = unit(10, 2, t)
    // the drive trays
    const trayT = plate(0.1, 0.026, (ctx, T) => {
      metal(ctx, T, '#34373c', 0.04)
      // handle
      ctx.fillStyle = '#24262a'; ctx.beginPath(); ctx.roundRect(T.X(-0.048), T.Y(0.011), T.S(0.03), T.S(0.022), T.S(0.002)); ctx.fill()
      ctx.fillStyle = '#4a4e55'; ctx.beginPath(); ctx.roundRect(T.X(-0.045), T.Y(0.004), T.S(0.012), T.S(0.008), T.S(0.0015)); ctx.fill()
      vents(ctx, T, -0.014, -0.0105, 0.046, 0.0105, 0.0011, 0.0031)
      ctx.strokeStyle = 'rgb(255 255 255 / 0.12)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, T.S(0.1) - 2, T.S(0.026) - 2)
    })
    const trayMat = std('#ffffff', 0.45, 0.4, { map: trayT })
    const L = []
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const x = -0.1605 + c * 0.107, y = 0.0272 - r * 0.0272
      g.add(mesh(box(0.1, 0.026, 0.004), [M.tray, M.tray, M.tray, M.tray, trayMat, M.tray], x, y, 0.002))
      const s = mesh(box(0.0026, 0.0016, 0.001), led('#3ad07a'), x - 0.0445, y + 0.0085, 0.0045)
      const a = mesh(box(0.0026, 0.0016, 0.001), led('#47a3ff'), x - 0.0445, y + 0.0055, 0.0045)
      g.add(s, a); L.push(s); nasAct.push(a)
    }
    // power button on the left ear, LEDs on the right
    const pb = mesh(cyl(0.0045, 0.003, 18), M.button, -0.2325, 0.012, 0.0015); pb.rotation.x = Math.PI / 2; g.add(pb)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0046, 0.0007, 6, 24), led('#47a3ff')); ring.position.set(-0.2325, 0.012, 0.003); g.add(ring)
    for (let i = 0; i < 3; i++) { const l = mesh(box(0.003, 0.002, 0.001), led(i === 2 ? '#2a2c30' : '#3ad07a'), 0.2325, 0.017 - i * 0.0105, 0.0005); g.add(l); if (i < 2) L.push(l) }
    leds.nas = L
    return g
  })()

  // U13 vented blank, U16–17 shelf with a spare switch on it, U20–21 blank; the rest stays open
  blank(13, 1, 'vent'); blank(20, 2, 'plain')
  {
    const y = yOf(17, 1) - U / 2 + 0.002
    add(mesh(box(BODY, 0.003, 0.42), M.frame, 0, y, FACE - 0.21))
    add(mesh(box(EAR, 0.04, 0.002), M.frame, 0, y + 0.018, FACE - 0.001))
    const spare = new THREE.Group()
    spare.add(mesh(rbox(0.26, 0.03, 0.17, 0.004), std('#d9d6cf', 0.5, 0.1), 0, 0.015, 0, true))
    for (let i = 0; i < 8; i++) spare.add(mesh(box(0.012, 0.01, 0.003), M.hole, -0.07 + i * 0.016, 0.014, 0.0855))
    spare.add(mesh(box(0.06, 0.006, 0.001), std('#9a958d', 0.6), 0.09, 0.02, 0.0855))
    spare.position.set(-0.05, y + 0.0015, FACE - 0.12)
    spare.rotation.y = 0.06
    add(spare)
  }

  // U36–38: the UPS
  {
    const H3 = 3 * U - 0.0008
    const t = plate(EAR, H3, (ctx, T) => {
      metal(ctx, T, '#131417', 0.015)
      ears(ctx, T, 3)
      slots(ctx, T, -0.21, -0.055, 0.21, -0.03, 60)
      slots(ctx, T, -0.21, 0.03, -0.06, 0.055, 22)
      slots(ctx, T, 0.06, 0.03, 0.21, 0.055, 22)
      text(ctx, T, 'UPS 1500VA', -0.21, -0.012, 0.0062, '#f0f1f3', { weight: 700 })
      text(ctx, T, 'ONLINE · DOUBLE CONVERSION', -0.21, -0.022, 0.0028, 'rgb(240 242 245 / 0.55)', { font: MONO })
      ctx.fillStyle = '#060708'; ctx.beginPath(); ctx.roundRect(T.X(-0.052), T.Y(0.024), T.S(0.104), T.S(0.044), T.S(0.003)); ctx.fill()
      ctx.fillStyle = '#123a4a'; ctx.fillRect(T.X(-0.045), T.Y(0.018), T.S(0.072), T.S(0.032))
      text(ctx, T, '230V  50Hz', -0.042, 0.0105, 0.0042, '#8fe6ff', { font: MONO, weight: 600 })
      text(ctx, T, 'LOAD 31%', -0.042, 0.003, 0.0042, '#8fe6ff', { font: MONO, weight: 600 })
      text(ctx, T, 'BATT 100%', -0.042, -0.0045, 0.0042, '#8fe6ff', { font: MONO, weight: 600 })
      ctx.fillStyle = '#8fe6ff'; for (let i = 0; i < 5; i++) ctx.fillRect(T.X(0.016), T.Y(0.012 - i * 0.0052), T.S(0.008), T.S(0.0036))
    })
    const { g } = unit(36, 3, t, { depth: 0.6 })
    for (let i = 0; i < 3; i++) { const b = mesh(rbox(0.009, 0.006, 0.003, 0.0012), M.button, 0.037 + (i % 2) * 0.0, 0.012 - i * 0.012, 0.0015); g.add(b) }
    const pb = mesh(cyl(0.006, 0.004, 18), M.button, 0.075, 0, 0.002); pb.rotation.x = Math.PI / 2; g.add(pb)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0062, 0.0008, 6, 24), led('#3ad07a')); ring.position.set(0.075, 0, 0.0042); g.add(ring)
  }

  function blank(uFromTop, units, kind) {
    const h = units * U - 0.0008
    const t = plate(EAR, h, (ctx, T) => {
      metal(ctx, T, '#141518', 0.02); ears(ctx, T, units)
      if (kind === 'vent') slots(ctx, T, -0.2, -h / 2 + 0.008, 0.2, h / 2 - 0.008, 70)
      else for (let i = 1; i < units * 2; i++) { ctx.fillStyle = 'rgb(0 0 0 / 0.35)'; ctx.fillRect(T.X(-0.215), T.Y(-h / 2 + (i * h) / (units * 2)), T.S(0.43), 2) }
    })
    unit(uFromTop, units, t, { shallow: true, rough: 0.6 })
  }

  const bootMats = new Map()
  return {
    sw, fw, nas, switchPorts, leds,
    /** Where a cable leaves a firewall plug, in world space. */
    fwPort: (i) => fw.localToWorld(new THREE.Vector3(fwPortX(i), -0.001, 0.034)),
    /** Show a plug in switch port n with the cable's colour (null hides it). */
    plug(n, hex) {
      const p = switchPorts[n]?.plug
      if (!p) return
      p.visible = !!hex
      if (hex) { if (!bootMats.has(hex)) bootMats.set(hex, std(hex, 0.55, 0.05)); p.userData.boot.material = bootMats.get(hex) }
    },
    fwStatus(state) { fwDraw?.(state === 'ok' ? 'ONLINE' : state === 'warn' ? 'DEGRADED' : 'OFFLINE', state === 'down' ? 'WAN ▼ no link' : 'WAN ▲ 940M', state === 'ok' ? '#6fe3a0' : state === 'warn' ? '#ffc65c' : '#ff7a70') },
    tick(t, reduced) {
      if (reduced) return
      nasAct.forEach((l, i) => { l.visible = Math.sin(t * (7 + (i % 5) * 2.3) + i * 1.7) * Math.sin(t * 1.3 + i) > -0.2 })
      if (leds.fw[0]) leds.fw[0].visible = Math.sin(t * 11) > -0.5
    },
  }
}
