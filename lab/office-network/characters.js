// Bodies for the people of Cedar & Co. Quaternius' low-poly characters (CC0, quaternius.com), five base bodies
// recoloured per person from their `look`. The models bring their own idle and walk cycles; everything a person
// does at work (sitting at any chair, typing, the mouse, the phone, hands on head) is layered on top with IK
// using the same pose descriptions people.js has always used:
//   · hips pinned to the seat, legs solved so feet stay planted on the floor
//   · spine and head turned in a "spine frame" that matches the old rig's axes (+z forward, +x the figure's left)
//   · arms solved with two-bone IK onto hand targets in that frame or in the world; hands turned palm-down for keys
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const damp = (k, dt) => 1 - Math.exp(-k * dt)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// One literal URL per file so the bundler copies each model into the build.
const FILES = {
  suit: new URL('./models/suit.glb', import.meta.url).href,
  'casual-m': new URL('./models/casual-m.glb', import.meta.url).href,
  dress: new URL('./models/dress.glb', import.meta.url).href,
  'casual-w': new URL('./models/casual-w.glb', import.meta.url).href,
  'jacket-w': new URL('./models/jacket-w.glb', import.meta.url).href,
}
const loading = {}
const loader = new GLTFLoader()
export const loadBody = (kind) => (loading[kind] ??= loader.loadAsync(FILES[kind]))
export const preloadBodies = (kinds) => Promise.all([...new Set(kinds)].map(loadBody))

// Bone names differ a little between Quaternius' two character families.
const BONES = {
  hips: ['Hips'], spine: ['Abdomen', 'Torso', 'Chest'], neck: ['Neck'], head: ['Head'],
  shoulderL: ['Shoulder.L'], upperL: ['UpperArm.L'], lowerL: ['LowerArm.L'], handL: ['Wrist.L', 'Palm.L'], fingerL: ['Middle2.L', 'Fingers.L', 'Middle1.L'], thumbL: ['Thumb2.L', 'Thumb1.L'],
  shoulderR: ['Shoulder.R'], upperR: ['UpperArm.R'], lowerR: ['LowerArm.R'], handR: ['Wrist.R', 'Palm.R'], fingerR: ['Middle2.R', 'Fingers.R', 'Middle1.R'], thumbR: ['Thumb2.R', 'Thumb1.R'],
  thighL: ['UpperLeg.L'], shinL: ['LowerLeg.L'], footL: ['Foot.L'], thighR: ['UpperLeg.R'], shinR: ['LowerLeg.R'], footR: ['Foot.R'],
}
const norm = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '')

// ---------- recolouring ----------
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString()
/** Which part of the outfit a material is, from its name and the mesh it sits on. */
function role(meshName, matName) {
  const m = matName.toLowerCase(), part = meshName.toLowerCase()
  if (/skin_darker/.test(m)) return 'skinDark'
  if (/skin/.test(m)) return 'skin'
  if (/^eyes?$/.test(m)) return 'keep'
  if (/brow/.test(m)) return 'brows'
  if (/hair/.test(m)) return 'hair'
  if (/tie/.test(m)) return 'accent'
  if (/shoe/.test(m) || /feet|foot/.test(part)) return 'shoes'
  if (/pants/.test(m) || /legs/.test(part)) return 'bottom'
  if (/jacket|suit/.test(m)) return 'jacket'
  if (/shirt|white/.test(m) && /body|female|basehuman/.test(part)) return 'shirt'
  if (/gold/.test(m)) return 'accent'
  if (/head/.test(part) && /white/.test(m)) return 'keep'
  if (/head/.test(part)) return 'hair'
  if (/body/.test(part)) return 'top'
  return 'keep'
}
function colourFor(r, look, kind) {
  switch (r) {
    case 'skin': return look.skin
    case 'skinDark': return shade(look.skin, 0.82)
    case 'hair': return look.hair
    case 'brows': return shade(look.hair, 0.8)
    case 'shoes': return look.shoes
    case 'bottom': return kind === 'dress' ? look.top : look.bottom
    case 'jacket': return look.jacketCol ?? (kind === 'suit' ? look.bottom : look.top)
    case 'shirt': return kind === 'suit' || kind === 'jacket-w' ? (look.shirt ?? '#f1efe9') : look.top
    case 'top': return look.top
    case 'accent': return look.accent ?? shade(look.top, 0.7)
  }
  return null
}

// ---------- IK helpers (world space) ----------
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion()
const _a = V(), _b = V(), _c = V(), _e = V(), _dir = V(), _perp = V(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4()
/** Premultiply a bone's world rotation by `q` (a world-space rotation), keeping its parent. */
function rotateWorld(bone, q) {
  bone.getWorldQuaternion(_wq)
  bone.parent.getWorldQuaternion(_pq)
  bone.quaternion.copy(_pq.invert().multiply(q).multiply(_wq))
  bone.updateMatrixWorld(true)
}
function aim(bone, from, to) { _q.setFromUnitVectors(from.normalize(), to.normalize()); rotateWorld(bone, _q) }
/** Two-bone chain onto `target`, bending towards `pole`; w blends from the animated pose (0) to solved (1). */
function solve(upper, lower, end, target, pole, w) {
  if (w <= 0.001) return
  upper.getWorldPosition(_a); lower.getWorldPosition(_b); end.getWorldPosition(_c)
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c)
  const t = target.clone().sub(_a)
  const d = clamp(t.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3)
  _dir.copy(t).normalize()
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  _perp.copy(pole).sub(_a); _perp.addScaledVector(_dir, -_perp.dot(_dir))
  if (_perp.lengthSq() < 1e-8) _perp.set(0, -1, 0)
  _perp.normalize()
  _e.copy(_a).addScaledVector(_dir, x).addScaledVector(_perp, y)
  const cur = _b.clone().sub(_a)
  aim(upper, cur.clone(), cur.clone().lerp(_e.clone().sub(_a), w))
  lower.getWorldPosition(_b); end.getWorldPosition(_c)
  const curH = _c.clone().sub(_b), want = _a.clone().addScaledVector(_dir, d).sub(_b)
  aim(lower, curH.clone(), curH.clone().lerp(want, w))
}
/** Turn a hand so its fingers point along `f` and its thumb towards `th`. */
function orientHand(hand, finger, thumb, f, th, w, palmDown = true) {
  if (!finger || !thumb || w <= 0.001) return
  const h = hand.getWorldPosition(V())
  const F = finger.getWorldPosition(V()).sub(h).normalize()
  const T = thumb.getWorldPosition(V()).sub(h); T.addScaledVector(F, -T.dot(F)).normalize()
  const Fd = f.clone().normalize(), Td = th.clone(); Td.addScaledVector(Fd, -Td.dot(Fd)).normalize()
  _m1.makeBasis(F, T, V().crossVectors(F, T))
  // keep the palm facing down: which side of F×T the palm is on was learnt from the bind pose
  if (palmDown && (hand.userData.palmSign ?? 1) * V().crossVectors(Fd, Td).y > 0) Td.negate()
  _m2.makeBasis(Fd, Td, V().crossVectors(Fd, Td))
  const q = new THREE.Quaternion().setFromRotationMatrix(_m2.multiply(_m1.transpose()))
  rotateWorld(hand, new THREE.Quaternion().slerp(q, w))
}
/** Turn a hand so its fingers run along `f` and its palm faces `palm` (world directions). */
function gripHand(hand, finger, thumb, f, palm, w) {
  if (!finger || !thumb || w <= 0.001) return
  const Fd = f.clone().normalize()
  const P = palm.clone().addScaledVector(Fd, -palm.dot(Fd)).normalize()
  // the palm faces palmSign·(fingers × thumb), so the thumb has to point along palmSign·(palm × fingers)
  const th = V().crossVectors(P, Fd).multiplyScalar(hand.userData.palmSign ?? 1)
  orientHand(hand, finger, thumb, Fd, th, w, false)
}
/** Rotate a bone by an Euler given in `frame`'s axes (frame = a world quaternion). */
function rotateInFrame(bone, frameQ, e, k = 1) {
  if (!bone) return
  const local = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.x * k, e.y * k, e.z * k, 'YXZ'))
  const q = frameQ.clone().multiply(local).multiply(frameQ.clone().invert())
  rotateWorld(bone, q)
}

// ---------- a body ----------
export class Body {
  /** kind: suit | casual-m | dress | casual-w | jacket-w */
  constructor(root, look) {
    this.root = root
    this.look = look
    this.kind = look.body
    this.ready = false
    // the frame pose targets are written in (matches the old procedural rig)
    this.spine = new THREE.Group(); root.add(this.spine)
    this.spine.scale.setScalar(look.h)
    this.headSocket = new THREE.Group(); root.add(this.headSocket)
    this.arms = [0, 1].map((i) => ({ side: i === 0 ? 1 : -1, cur: V(i === 0 ? 0.21 : -0.21, -0.06, 0.03), pole: V(i === 0 ? 0.45 : -0.45, -1, -0.45), w: 0 }))
    this.walkW = 0
    this.legW = 1
    loadBody(this.kind).then((g) => this.build(g))
  }
  build(gltf) {
    const model = cloneSkinned(gltf.scene)
    const look = this.look
    const byName = {}
    model.traverse((o) => { byName[norm(o.name)] = o })
    const B = {}
    for (const [k, names] of Object.entries(BONES)) B[k] = k === 'spine' ? names.map((n) => byName[norm(n)]).filter(Boolean) : names.map((n) => byName[norm(n)]).find(Boolean)
    this.B = B
    // every finger's three joints (knuckle → tip), index … pinky, then the thumb: used for typing
    // (one family has separate fingers; the other has all four fingers on a single bone, so they move together)
    this.fingers = ['L', 'R'].map((sd) => {
      const four = ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => [1, 2, 3].map((n) => byName[norm(`${f}${n}.${sd}`)]).filter(Boolean))
      const digits = four.every((j) => j.length) ? four : [[byName[norm(`Fingers.${sd}`)]].filter(Boolean)]
      return { digits, thumb: [1, 2].map((n) => byName[norm(`Thumb${n}.${sd}`)]).filter(Boolean) }
    })
    // recolour: every person gets their own materials
    const made = new Map()
    model.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false
      const chain = [o.name, o.parent?.name, o.parent?.parent?.name].filter(Boolean).join(' ')
      const one = (mat) => {
        const r = role(chain, mat.name ?? '')
        const col = colourFor(r, look, this.kind)
        if (!col) return mat
        const key = `${mat.name}|${col}`
        if (!made.has(key)) made.set(key, new THREE.MeshStandardMaterial({ color: col, roughness: r === 'skin' || r === 'skinDark' ? 0.62 : r === 'shoes' ? 0.45 : 0.86, metalness: 0, flatShading: mat.flatShading }))
        return made.get(key)
      }
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material)
    })
    // height: measured in the bind pose, before any clip runs
    model.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(model)
    const base = look.sex === 'f' ? 1.66 : 1.76
    model.scale.multiplyScalar((base * look.h) / (box.max.y - box.min.y))
    this.root.add(model)
    this.model = model
    // palm side per hand, from the bind pose (arms out, palms down): sign of (fingers × thumb)·down
    model.updateMatrixWorld(true)
    for (const [h, fi, th] of [[B.handL, B.fingerL, B.thumbL], [B.handR, B.fingerR, B.thumbR]]) {
      if (!h || !fi || !th) continue
      const hp = h.getWorldPosition(V()), F = fi.getWorldPosition(V()).sub(hp), T = th.getWorldPosition(V()).sub(hp)
      h.userData.palmSign = Math.sign(V().crossVectors(F, T).y * -1) || 1
    }
    // the head's real shape, from the vertices skinned to the head joint (bind pose, root axes, per unit height):
    // the skeletons put that joint at different places in the skull, so chin, face and ears are measured, not assumed
    {
      const hb = B.head, hp = hb.getWorldPosition(V()), rq = this.root.getWorldQuaternion(new THREE.Quaternion()).invert(), pts = []
      model.traverse((o) => {
        if (!o.isSkinnedMesh) return
        const idx = o.skeleton.bones.indexOf(hb); if (idx < 0) return
        const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight
        for (let i = 0; i < pos.count; i++) {
          let w = 0
          for (let j = 0; j < 4; j++) if (si.getComponent(i, j) === idx) w += sw.getComponent(i, j)
          if (w > 0.9) pts.push(o.localToWorld(o.getVertexPosition(i, V())).sub(hp).applyQuaternion(rq).divideScalar(look.h))
        }
      })
      if (pts.length) {
        const g = { crown: -Infinity, front: -Infinity, side: 0, chin: Infinity }
        for (const v of pts) { g.crown = Math.max(g.crown, v.y); g.front = Math.max(g.front, v.z); g.side = Math.max(g.side, Math.abs(v.x)) }
        // chin: lowest point on the front centre line (long hair hangs lower, but off to the sides and behind)
        for (const v of pts) if (Math.abs(v.x) < 0.03 && v.z > g.front - 0.06) g.chin = Math.min(g.chin, v.y)
        this.headGeo = g
      }
    }
    // wrist → middle fingertip, per hand: used to put the fingertips (not the wrist) on keys, mice and thighs
    const tipOf = (b) => { let o = b; while (o?.children.find((c) => c.isBone)) o = o.children.find((c) => c.isBone); return o }
    this.handLen = [[B.handL, B.fingerL], [B.handR, B.fingerR]].map(([h, f]) => (h && f ? tipOf(f).getWorldPosition(V()).distanceTo(h.getWorldPosition(V())) : 0.18))
    // rest pose of every bone: restored each frame so the layers below never pile up on bones the clip leaves alone
    this.rest = []
    model.traverse((o) => { if (o.isBone) this.rest.push([o, o.quaternion.clone(), o.position.clone(), o.scale.clone()]) })
    // clips
    this.mixer = new THREE.AnimationMixer(model)
    const clip = (re) => gltf.animations.find((a) => re.test(a.name.split('|').pop()))
    this.idle = this.mixer.clipAction(clip(/^(Female_)?Idle$/) ?? gltf.animations[0])
    this.walk = this.mixer.clipAction(clip(/Walk$/) ?? gltf.animations[0])
    // how fast the walk clip would carry the body over the ground: how far a foot travels back past the hips while
    // planted (half a cycle). Used to set the step rate so the feet match the real walking speed instead of racing.
    {
      const wc = this.walk.getClip(), foot = B.footL, hips = B.hips
      if (foot && hips) {
        this.walk.play()
        let lo = Infinity, hi = -Infinity
        for (let i = 0; i < 40; i++) {
          this.mixer.setTime((wc.duration * i) / 40)
          model.updateMatrixWorld(true)
          const d = this.root.worldToLocal(foot.getWorldPosition(V())).z - this.root.worldToLocal(hips.getWorldPosition(V())).z
          lo = Math.min(lo, d); hi = Math.max(hi, d)
        }
        this.walk.stop()
        this.clipSpeed = (hi - lo) / (wc.duration / 2)
        for (const [b, q, pp, sc] of this.rest) { b.quaternion.copy(q); b.position.copy(pp); b.scale.copy(sc) }
      }
    }
    this.idle.play(); this.walk.play()
    this.walk.setEffectiveWeight(0)
    this.idle.time = Math.random() * this.idle.getClip().duration
    // stand the idle pose on the floor; remember ankle height and how far the head bone is below the crown
    this.mixer.update(0)
    this.root.updateMatrixWorld(true)
    const rootY = this.root.getWorldPosition(V()).y
    box.setFromObject(model)
    this.baseY = rootY - box.min.y
    model.position.y = this.baseY
    this.root.updateMatrixWorld(true)
    // In these rigs the foot hangs off the root (Blender IK placed it), so legs are solved to the shin's end joint
    // and the foot is then moved onto it, keeping the offset it has when standing.
    for (const s of ['L', 'R']) {
      const shin = B['shin' + s], foot = B['foot' + s]
      if (!shin || !foot) continue
      const end = shin.children.find((c) => /end/i.test(c.name)) ?? shin.children[0] ?? foot
      B['ankle' + s] = end
      B['footOff' + s] = this.root.worldToLocal(foot.getWorldPosition(V())).sub(this.root.worldToLocal(end.getWorldPosition(V())))
      B['footIn' + s] = !foot.parent || shin.children.includes(foot)
    }
    this.ankle = B.ankleL ? B.ankleL.getWorldPosition(V()).y - rootY : 0.08
    this.headTop = B.head ? box.max.y + this.baseY - B.head.getWorldPosition(V()).y : 0.2
    if (look.glasses) this.headSocket.add(glasses())
    this.ready = true
  }

  headWorld() {
    if (!this.ready) return this.root.localToWorld(V(0, 1.6 * this.look.h, 0))
    return this.B.head.getWorldPosition(V()).add(V(0, this.headTop * 0.55, 0))
  }
  /** A point on the body to put a hand against. side: +1 the figure's left, -1 its right. off: in the spine frame, metres. */
  anchor(at, side = 1, off = [0, 0, 0]) {
    const B = this.B, k = side > 0 ? 'L' : 'R', h = this.look.h
    let p
    if (at === 'thigh') p = B['thigh' + k].getWorldPosition(V()).lerp(B['shin' + k].getWorldPosition(V()), 0.55).add(V(0, 0.055 * h, 0))
    else if (at === 'arm') p = B['upper' + k].getWorldPosition(V()).lerp(B['lower' + k].getWorldPosition(V()), 0.5)
    else {
      // head points in the head's own frame, from the measured head (see build)
      const g = this.headGeo ?? { chin: 0, crown: 0.25, front: 0.13, side: 0.11 }
      const at01 = (k) => g.chin + (g.crown - g.chin) * k // 0 chin … 1 crown
      const HEAD = {
        chin: [0, g.chin - 0.005, g.front - 0.045],
        face: [0, at01(0.5), g.front - 0.01],
        ear: [side * g.side * 0.95, at01(0.42), -0.01],
        back: [side * 0.05, at01(0.6), -g.front * 0.75],
      }
      p = this.headSocket.localToWorld(V(...(HEAD[at] ?? HEAD.face)))
    }
    return p.add(V(...off).multiplyScalar(h).applyQuaternion(this.spine.getWorldQuaternion(new THREE.Quaternion())))
  }
  handWorld(i = 1) { return this.ready ? (i ? this.B.handR : this.B.handL).getWorldPosition(V()) : this.root.localToWorld(V(0, 0.9, 0.2)) }
  /** Curve the fingers over the keys, and push the one that's typing down onto its key. */
  typeFingers(i, gF, gP, key, w) {
    const axis = gF.clone().cross(gP).normalize() // turning the fingers about this curls them towards the palm
    const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qa = new THREE.Quaternion()
    const bend = (b, a) => {
      if (!b?.parent || Math.abs(a) < 1e-4) return
      b.parent.getWorldQuaternion(q1); b.getWorldQuaternion(q2)
      qa.setFromAxisAngle(axis, a * w)
      b.quaternion.copy(q1.invert().multiply(qa.multiply(q2))); b.updateMatrixWorld(true)
    }
    const hand = this.fingers[i]
    if (!hand) return
    const mine = key.hand === i
    const one = hand.digits.length === 1 // mitten hand: the whole hand of fingers taps
    hand.digits.forEach((joints, f) => {
      const press = mine && (one || key.finger === f) ? key.amt : 0
      // relaxed arch over the home row; the pressing finger dips at the knuckle and the middle joint, the others lift a touch
      const base = one ? [0.32] : [0.14 + f * 0.03, 0.3, 0.18]
      const extra = one ? [0.3] : [0.34, 0.2, 0.05]
      const lift = mine && press === 0 && !one ? 0.05 : 0
      joints.forEach((b, j) => bend(b, base[j] + extra[j] * press - (j === 0 ? lift : 0)))
    })
    const thumbPress = mine && key.finger === 4 ? key.amt : 0 // the space bar
    hand.thumb.forEach((b, j) => bend(b, [0.12, 0.18][j] + [0.25, 0.15][j] * thumbPress))
  }
  fingersWorld(i = 1) {
    if (!this.ready) return V(0, -1, 0)
    const h = (i ? this.B.handR : this.B.handL), f = i ? this.B.fingerR : this.B.fingerL
    return f ? f.getWorldPosition(V()).sub(h.getWorldPosition(V())).normalize() : V(0, -1, 0)
  }

  /**
   * Pose the body for this frame.
   * p: the Person (pos, yaw, fwd, right, sit, seatH, walking, walkSpeed, spineCur, headCur, shrugCur, nodCur)
   * P: the pose (spine, L, R, Lpole, Rpole, look, shrug, nod, headDown, headTilt, hands)
   */
  pose(p, P, dt, t, opts) {
    if (!this.ready) return
    const B = this.B, h = this.look.h
    // base clip: idle ↔ walk
    this.walkW += ((p.walking ? 1 : 0) - this.walkW) * damp(8, dt)
    this.walk.setEffectiveWeight(this.walkW)
    this.idle.setEffectiveWeight(1 - this.walkW)
    this.walk.timeScale = this.clipSpeed ? clamp((p.walkSpeed ?? 1) / this.clipSpeed, 0.5, 1.3) : 0.9
    for (const [b, q, pp, sc] of this.rest) { b.quaternion.copy(q); b.position.copy(pp); b.scale.copy(sc) }
    this.mixer.update(dt)
    this.model.position.set(0, this.baseY, 0)
    this.root.updateMatrixWorld(true)
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion())
    const up = V(0, 1, 0), fwd = p.fwd, right = p.right
    const sit = p.sit

    // hips onto the seat
    if (sit > 0.001 && B.hips) {
      const hp = B.hips.getWorldPosition(V())
      const want = p.pos.clone().addScaledVector(fwd, 0.08).add(V(0, (p.seatH ?? 0.51) + 0.08, 0))
      const d = want.sub(hp).multiplyScalar(sit)
      this.model.position.add(d.applyQuaternion(rootQ.clone().invert()))
      this.model.updateMatrixWorld(true)
    }
    // legs: feet planted in front of the chair
    if (sit > 0.001 && B.thighL && B.ankleL) {
      for (const [side, k] of [[1, 'L'], [-1, 'R']]) {
        const thigh = B['thigh' + k], shin = B['shin' + k], end = B['ankle' + k], foot = B['foot' + k]
        const fq = foot.getWorldQuaternion(new THREE.Quaternion())
        const fp = foot.getWorldPosition(V())
        // the figure's left is -right
        const target = p.pos.clone().addScaledVector(fwd, 0.5).addScaledVector(right, -side * 0.12).add(V(0, this.ankle, 0))
        const pole = thigh.getWorldPosition(V()).addScaledVector(fwd, 1).add(V(0, 0.3, 0))
        solve(thigh, shin, end, target, pole, sit)
        if (!B['footIn' + k]) {
          // carry the foot to the solved ankle, blended with where the clip had it
          const at = end.getWorldPosition(V()).add(B['footOff' + k].clone().applyQuaternion(rootQ))
          foot.position.copy(foot.parent.worldToLocal(fp.lerp(at, sit)))
        }
        foot.updateMatrixWorld(true)
        foot.parent.getWorldQuaternion(_pq)
        foot.quaternion.slerp(_pq.invert().multiply(fq), sit)
        foot.updateMatrixWorld(true)
      }
    }
    // spine lean / twist / side-bend, spread over the spine bones (old rig axes: x lean fwd, y twist, z side)
    const sp = p.spineCur
    if (B.spine.length) for (const b of B.spine) rotateInFrame(b, rootQ, sp, 1 / B.spine.length)
    // shrug
    if (p.shrugCur > 0.001) for (const s of [B.shoulderL, B.shoulderR]) {
      if (!s) continue
      const w0 = s.getWorldPosition(V()).add(V(0, 0.035 * p.shrugCur * h, 0))
      s.position.copy(s.parent.worldToLocal(w0)); s.updateMatrixWorld(true)
    }
    // the spine frame: oriented like the old rig's spine, shoulders 0.46 above its origin
    const spineQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(sp.x, sp.y, sp.z, 'YXZ'))
    this.spine.quaternion.copy(spineQ)
    if (B.upperL && B.upperR) {
      const mid = B.upperL.getWorldPosition(V()).add(B.upperR.getWorldPosition(V())).multiplyScalar(0.5)
      const local = this.root.worldToLocal(mid).sub(V(0, 0.46 * h, 0).applyQuaternion(spineQ))
      this.spine.position.copy(local)
    }
    this.spine.updateMatrixWorld(true)
    const frameQ = this.spine.getWorldQuaternion(new THREE.Quaternion())

    // arms
    this.arms.forEach((arm, i) => {
      const tgt = i === 0 ? P.L : P.R
      const free = !tgt || tgt.rest || (p.walking && !(opts.carry && i === 1))
      arm.w += ((free ? 0 : 1) - arm.w) * damp(free ? 6 : 9, dt)
      if (free && arm.w < 0.01) return
      // Contact targets name the point the hand touches and how the hand lies there; the wrist is worked back from
      // that using this body's own hand length, so fingertips land on keys and palms on thighs whatever the rig.
      let gF = null, gP = null
      if (tgt && !tgt.rest) {
        let want = tgt.p
        if (tgt.s === 'w' || tgt.s === 'a') {
          const inward = right.clone().multiplyScalar(i === 0 ? 1 : -1) // towards the body's middle line
          let contact, k
          if (tgt.s === 'w') {
            contact = tgt.p.clone()
            gF = fwd.clone().addScaledVector(inward, 0.15).add(V(0, -0.28, 0)).normalize()
            gP = V(0, -1, 0).addScaledVector(inward, 0.25).normalize()
            k = tgt.k ?? 0.92
          } else {
            contact = this.anchor(tgt.at, tgt.side, tgt.off)
            gF = V(...tgt.grip.f).applyQuaternion(frameQ).normalize()
            gP = V(...tgt.grip.palm).applyQuaternion(frameQ).normalize()
            k = tgt.k ?? 0.5
          }
          const wrist = contact.addScaledVector(gF, -k * this.handLen[i]).addScaledVector(gP, -0.022 * h)
          want = this.spine.worldToLocal(wrist)
        }
        arm.cur.lerp(want, damp(tgt.s === 'l' ? 7 : 8, dt))
      }
      arm.pole.lerp((i === 0 ? P.Lpole : P.Rpole) ?? V(arm.side * 0.45, -1, -0.45), damp(6, dt))
      const upper = i === 0 ? B.upperL : B.upperR, lower = i === 0 ? B.lowerL : B.lowerR, hand = i === 0 ? B.handL : B.handR
      if (!upper || !lower || !hand) return
      const target = this.spine.localToWorld(arm.cur.clone())
      const pole = upper.getWorldPosition(V()).add(arm.pole.clone().applyQuaternion(frameQ))
      solve(upper, lower, hand, target, pole, arm.w)
      // hands on keys, mice, counters and trays lie flat, fingers forward, thumbs in
      const grip = i === 0 ? P.Lgrip : P.Rgrip
      if (!gF && grip) { gF = V(...(grip.f.isVector3 ? grip.f.toArray() : grip.f)).applyQuaternion(frameQ); gP = V(...(grip.palm.isVector3 ? grip.palm.toArray() : grip.palm)).applyQuaternion(frameQ) }
      arm.palm = gP && gP.clone(); arm.fingers = gF && gF.clone()
      if (gF) gripHand(hand, i === 0 ? B.fingerL : B.fingerR, i === 0 ? B.thumbL : B.thumbR, gF, gP, arm.w)
      if (P.typing && gF && tgt?.s === 'w' && arm.w > 0.3) this.typeFingers(i, gF, gP, P.typing, arm.w)
    })

    // head + neck look
    const hc = p.headCur
    rotateInFrame(B.neck, frameQ, hc, 0.4)
    rotateInFrame(B.head, frameQ, hc, 0.6)
    // head socket (glasses) follows the head bone
    if (B.head) {
      const hq = frameQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(hc.x, hc.y, hc.z, 'YXZ')))
      this.headSocket.position.copy(this.root.worldToLocal(B.head.getWorldPosition(V())))
      this.headSocket.quaternion.copy(rootQ.clone().invert().multiply(hq))
      this.headSocket.scale.setScalar(h)
    }
  }
}

// ---------- extras the models don't have ----------
function glasses() {
  const g = new THREE.Group()
  const m = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4 })
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0045, 6, 16), m)
    r.position.set(s * 0.036, 0.1, 0.095); g.add(r)
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.005), m); bridge.position.set(0, 0.104, 0.097); g.add(bridge)
  return g
}
