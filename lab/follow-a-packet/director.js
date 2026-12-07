// Cinematic camera. Every frame a desired shot is computed from the story state (establishing wide,
// node close-up, side-on tracking shot of the packet in flight, or a framing of a compact exchange),
// and the real camera glides toward it with critically damped smoothing. Dragging hands control to the
// user (OrbitControls) until they ask for the auto camera back or the step changes.
import * as THREE from 'three'
import gsap from 'gsap'

const UP = new THREE.Vector3(0, 1, 0)
const dirFrom = (az, el, out = new THREE.Vector3()) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))

export const OVERVIEW = { pos: new THREE.Vector3(-6, 33, 47), target: new THREE.Vector3(-3, 0, -5) }
const OVERVIEW_TALL = { target: new THREE.Vector3(-8, 0, -3.5), az: Math.PI / 2 + 0.2, el: 0.82, dist: 72 }

export function createDirector(world, { reduced = false, onManual = () => {} } = {}) {
  const { camera, controls } = world
  const cur = { pos: camera.position.clone(), tgt: controls.target.clone() }
  const des = { pos: new THREE.Vector3(), tgt: new THREE.Vector3() }
  let mode = 'intro' // intro | auto | overview | manual
  let side = new THREE.Vector3(0, 0, 1)
  let kPos = 2.0, kTgt = 3.2
  const baseFov = 36

  controls.enabled = true
  controls.addEventListener('start', () => {
    if (mode === 'intro') return
    if (mode !== 'manual') { mode = 'manual'; onManual(true) }
  })

  const v = new THREE.Vector3(), w = new THREE.Vector3(), d = new THREE.Vector3(), fitted = new THREE.Vector3()

  function shotOfNode(n, { distK = 1, look = null, az = 0, el = 0, dist = null } = {}) {
    const s = n.layout.shot
    des.tgt.copy(look ?? n.focusW)
    dirFrom(s.az + az, s.el + el, v)
    des.pos.copy(des.tgt).addScaledVector(v, dist ?? s.dist * distK)
  }

  /**
   * ctx: { kind: 'node'|'chase'|'frame', node, endNode, packet, dir, points, focusProx, t, variant, screenW }
   */
  let shotKind = 'overview'
  function setShot(ctx) {
    shotKind = ctx.tight ? 'screen' : ctx.kind
    if (ctx.kind === 'overview') {
      const drift = reduced ? 0 : Math.sin(ctx.t * 0.05) * 0.08
      if (innerWidth < innerHeight) {
        // portrait: turn the map so the journey runs top (your laptop) to bottom (the server)
        des.tgt.copy(OVERVIEW_TALL.target)
        dirFrom(OVERVIEW_TALL.az + drift, OVERVIEW_TALL.el, v)
        des.pos.copy(des.tgt).addScaledVector(v, OVERVIEW_TALL.dist)
        return
      }
      des.tgt.copy(OVERVIEW.target)
      v.copy(OVERVIEW.pos).sub(OVERVIEW.target)
      v.applyAxisAngle(UP, drift)
      des.pos.copy(OVERVIEW.target).add(v)
      return
    }
    if (ctx.kind === 'screen') {
      // straight at the laptop's display
      ctx.screen.getWorldPosition(des.tgt)
      ctx.screen.getWorldDirection(v)
      const drift = reduced ? 0 : Math.sin(ctx.t * 0.25) * 0.08
      v.applyAxisAngle(UP, drift)
      des.pos.copy(des.tgt).addScaledVector(v, ctx.dist ?? 4.2).add(w.set(0, 0.55, 0))
      des.tgt.y -= 0.12
      return
    }
    if (ctx.kind === 'node') {
      const drift = reduced ? 0 : Math.sin(ctx.t * 0.12) * 0.16
      const look = ctx.look ? w.copy(ctx.node.focusW).lerp(ctx.look, ctx.lookMix ?? 0.5) : null
      shotOfNode(ctx.node, { distK: ctx.distK ?? 1, look, az: drift, el: ctx.el ?? 0, dist: ctx.dist ?? null })
      return
    }
    if (ctx.kind === 'frame') {
      const box = new THREE.Box3().setFromPoints(ctx.points)
      const c = box.getCenter(w)
      const r = Math.max(5, box.getSize(d).length() * 0.5)
      des.tgt.copy(c).lerp(ctx.packet, 0.25)
      dirFrom(0.32 + (reduced ? 0 : Math.sin(ctx.t * 0.1) * 0.08), 0.32, v)
      des.pos.copy(c).addScaledVector(v, r * 2.1 + 4)
      return
    }
    if (ctx.kind === 'chase') {
      // side-on tracking shot, slightly behind and above, on whichever side the camera already is
      d.copy(ctx.dir); d.y = 0
      if (d.lengthSq() < 1e-4) d.set(1, 0, 0)
      d.normalize()
      const s1 = v.crossVectors(UP, d).normalize()
      w.copy(cur.pos).sub(ctx.packet); w.y = 0; w.normalize()
      if (s1.dot(w) < 0) s1.negate()
      side.lerp(s1, 0.08).normalize()
      const dist = 9.5 * (1 - 0.32 * (ctx.focusProx ?? 0))
      des.tgt.copy(ctx.packet).addScaledVector(d, 0.8)
      des.pos.copy(ctx.packet).addScaledVector(side, dist * 0.86).addScaledVector(d, -dist * 0.42)
      des.pos.y += dist * 0.42
    }
  }

  function update(dt) {
    if (mode === 'manual') { controls.update(); cur.pos.copy(camera.position); cur.tgt.copy(controls.target); return }
    if (mode === 'intro') { camera.lookAt(controls.target); cur.pos.copy(camera.position); cur.tgt.copy(controls.target); return }
    // keep the shot's framing when the free area is small (phones): back off along the view line
    let fit = (shotKind === 'screen' ? world.fit : world.fitWide) ?? 1
    if (fit > 1.001) fitted.copy(des.pos).sub(des.tgt).multiplyScalar(fit).add(des.tgt)
    else fitted.copy(des.pos)
    const a = 1 - Math.exp(-dt * (reduced ? 14 : kPos))
    const b = 1 - Math.exp(-dt * (reduced ? 16 : kTgt))
    cur.pos.lerp(fitted, a)
    cur.tgt.lerp(des.tgt, b)
    // never dip under the floor
    if (cur.pos.y < 0.6) cur.pos.y = 0.6
    camera.position.copy(cur.pos)
    controls.target.copy(cur.tgt)
    camera.lookAt(cur.tgt)
  }

  function intro(done) {
    mode = 'intro'
    camera.position.set(-46, 70, 104)
    controls.target.copy(OVERVIEW.target)
    camera.lookAt(controls.target)
    const finish = () => { if (mode === 'intro') { mode = 'overview'; setShot({ kind: 'overview', t: 0 }) } cur.pos.copy(camera.position); cur.tgt.copy(controls.target); done?.() }
    if (reduced) { camera.position.copy(OVERVIEW.pos); finish(); return }
    gsap.to(camera.position, { x: OVERVIEW.pos.x, y: OVERVIEW.pos.y, z: OVERVIEW.pos.z, duration: 4.2, ease: 'power3.inOut', onComplete: finish })
  }

  // a soft "push in" every time a new step takes the camera
  function punch() {
    if (reduced) return
    gsap.fromTo(camera, { fov: baseFov + 5 }, { fov: baseFov, duration: 1.8, ease: 'power2.out', overwrite: true })
  }

  return {
    setShot, update, intro, punch,
    get mode() { return mode },
    setMode(m) {
      if (m === mode) return
      if (mode === 'intro') gsap.killTweensOf(camera.position)
      const wasManual = mode === 'manual'
      mode = m
      cur.pos.copy(camera.position); cur.tgt.copy(controls.target)
      if (wasManual) onManual(false)
    },
    setSpeed(p, t) { kPos = p; kTgt = t },
  }
}
