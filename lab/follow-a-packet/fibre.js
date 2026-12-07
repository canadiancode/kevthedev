// Fibre links: arched tubes between machine ports with light streaming along them. The packet rides
// exactly these curves, so what you see carrying it is the link itself.
import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'

const flowUniforms = { uTime: { value: 0 } }

const vertexShader = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
const fragmentShader = `
  uniform float uTime, uActive, uDir, uLen, uKind, uGain, uHead;
  uniform vec3 uColor, uHot;
  varying vec2 vUv;
  void main(){
    float x = vUv.x * uLen;
    float speed = 1.2 + uActive * 4.5;
    float s = fract(x * .18 - uTime * speed * .18 * uDir);
    float streak = smoothstep(0., .02, s) * (1. - smoothstep(.02, .3, s));
    float dots = uKind > .5 ? smoothstep(.35, .5, abs(fract(x * 2.2) - .5) * 2.) : 1.;
    // a bright bloom where the packet currently is
    float dh = (vUv.x - uHead) * uLen * .9;
    float head = exp(-dh * dh) * step(0., uHead);
    float ends = smoothstep(0., .04, vUv.x) * smoothstep(1., .96, vUv.x);
    vec3 c = uColor * (.22 + uActive * .55) * dots
      + mix(uColor, uHot, .55) * streak * (.35 + uActive * 2.6) * dots
      + uHot * head * 3.;
    gl_FragColor = vec4(c * ends * uGain, 1.);
  }`

/**
 * @param scene THREE.Scene
 * @param links [[a, b, label]] from journey.js
 * @param nodes map id -> node (needs anchorW)
 */
export function createLinks(scene, links, nodes) {
  const group = new THREE.Group()
  scene.add(group)
  const list = links.map(([a, b, label]) => {
    const A = nodes[a].anchorW, B = nodes[b].anchorW
    const len = A.distanceTo(B)
    const mid = A.clone().lerp(B, 0.5)
    const wifi = /wi-?fi/i.test(label)
    mid.y += wifi ? 0.9 + len * 0.08 : 1.4 + len * 0.16
    const curve = new THREE.QuadraticBezierCurve3(A.clone(), mid, B.clone())
    const length = curve.getLength()
    const segs = Math.max(48, Math.round(length * 6))
    const mk = (radius, gain, radial) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: flowUniforms.uTime, uActive: { value: 0 }, uDir: { value: 1 }, uLen: { value: length }, uKind: { value: wifi ? 1 : 0 },
          uGain: { value: gain }, uHead: { value: -1 },
          uColor: { value: new THREE.Color(wifi ? '#e4c4aa' : '#d5a279') }, uHot: { value: new THREE.Color('#f8f3ed') },
        },
        vertexShader, fragmentShader,
      })
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, radial, false), mat)
      group.add(m)
      return mat
    }
    const core = mk(wifi ? 0.035 : 0.045, 1, 6)
    const sheath = mk(wifi ? 0.1 : 0.14, 0.22, 10)
    // caption at the apex, shown when the link carries the packet
    const el = document.createElement('div')
    el.className = 'link-label'
    el.textContent = label
    const cap = new CSS2DObject(el)
    cap.position.copy(curve.getPoint(0.5)).add(new THREE.Vector3(0, 0.45, 0))
    group.add(cap)
    return { a, b, label, curve, length, mats: [core, sheath], el, active: 0, target: 0, head: -1 }
  })

  const find = (a, b) => list.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))

  function setHot(set) { for (const l of list) l.target = set.has(l) ? 1 : 0 }

  function update(dt, t) {
    flowUniforms.uTime.value = t
    const k = 1 - Math.exp(-dt * 4)
    for (const l of list) {
      l.active += (l.target - l.active) * k
      for (const m of l.mats) { m.uniforms.uActive.value = l.active; m.uniforms.uHead.value = l.head }
      l.el.classList.toggle('on', l.target > 0.5)
    }
  }

  return { list, find, setHot, update }
}
