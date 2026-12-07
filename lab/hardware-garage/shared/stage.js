// Shared renderer / camera / post stack. Each layout picks its own floor, light mood and post settings.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import gsap from 'gsap'
import { floorGrid, garageFloor } from './textures.js'

export function createStage(el, opts = {}) {
  const {
    background = 0x0b0a09, exposure = 1.0, envIntensity = 0.55, fov = 32,
    bloom = { strength: 0.55, radius: 0.5, threshold: 0.95 }, outline = 0xff8a3d,
    floor = 'showroom', camera: camPos = [9, 5.2, 12], target = [0, 2.5, 0],
  } = opts

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  el.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(background)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture
  scene.environmentIntensity = envIntensity

  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200)
  camera.position.set(...camPos)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(...target)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 2.2
  controls.maxDistance = 30
  controls.maxPolarAngle = Math.PI * 0.52
  controls.update()

  // ---- lights ----
  const key = new THREE.DirectionalLight(0xfff1e2, 2.2)
  key.position.set(6, 12, 9)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 9; key.shadow.camera.bottom = -2
  key.shadow.camera.near = 1; key.shadow.camera.far = 40
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.02
  key.shadow.radius = 4
  key.target.position.set(0, 2.4, 0)
  scene.add(key, key.target)
  const rim = new THREE.SpotLight(0xffb27a, 30, 30, 0.5, 0.8, 1.6)
  rim.position.set(-8, 7, -6)
  rim.target.position.set(0, 2.5, 0)
  scene.add(rim, rim.target)
  const fill = new THREE.SpotLight(0xcfe2ff, 18, 30, 0.6, 1, 1.6)
  fill.position.set(7, 3, 10)
  fill.target.position.set(0, 2.2, 0)
  scene.add(fill, fill.target)
  const lights = { key, rim, fill }

  // ---- floor ----
  const floorGroup = new THREE.Group()
  scene.add(floorGroup)
  if (floor === 'showroom') {
    const mirror = new Reflector(new THREE.CircleGeometry(40, 64), { textureWidth: 1024, textureHeight: 1024, color: 0x6a6a6a, clipBias: 0.003 })
    mirror.rotation.x = -Math.PI / 2
    floorGroup.add(mirror)
    // frosted layer over the mirror: soft reflections + radial falloff into the background
    const frost = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { bg: { value: new THREE.Color(background) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 bg; varying vec2 vUv; void main(){ float d = distance(vUv, vec2(.5)) * 2.; float a = mix(.78, 1., smoothstep(.05, .45, d)); gl_FragColor = vec4(bg, a);\n#include <colorspace_fragment>\n}',
    }))
    frost.rotation.x = -Math.PI / 2
    frost.position.y = 0.002
    floorGroup.add(frost)
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.5 }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.004
    shadow.receiveShadow = true
    floorGroup.add(shadow)
  } else if (floor === 'blueprint') {
    const tex = floorGrid({ cells: 48, bg: '#0d0e10' })
    tex.repeat.set(3, 3)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 }))
    plane.rotation.x = -Math.PI / 2
    plane.receiveShadow = true
    floorGroup.add(plane)
    scene.fog = new THREE.Fog(background, 16, 42)
  } else if (floor === 'garage') {
    const tex = garageFloor()
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.6 }))
    plane.rotation.x = -Math.PI / 2
    plane.receiveShadow = true
    floorGroup.add(plane)
    scene.fog = new THREE.Fog(background, 14, 34)
  }

  // ---- post ----
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), bloom.strength, bloom.radius, bloom.threshold)
  composer.addPass(bloomPass)
  const outlinePass = new OutlinePass(new THREE.Vector2(1, 1), scene, camera)
  outlinePass.visibleEdgeColor.set(outline)
  outlinePass.hiddenEdgeColor.set(new THREE.Color(outline).multiplyScalar(0.35))
  outlinePass.edgeStrength = 3.2
  outlinePass.edgeGlow = 0.6
  outlinePass.edgeThickness = 1.4
  composer.addPass(outlinePass)
  composer.addPass(new OutputPass())

  function resize() {
    const w = el.clientWidth, h = el.clientHeight
    renderer.setSize(w, h, false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    composer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(el)
  resize()

  const frames = []
  const clock = new THREE.Clock()
  let flying = false
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05)
    frames.forEach((f) => f(dt, clock.elapsedTime))
    if (!flying) controls.update()
    composer.render()
  })

  function flyTo({ position, target: tgt }, { duration = 1.5, ease = 'power3.inOut' } = {}) {
    gsap.killTweensOf(camera.position)
    gsap.killTweensOf(controls.target)
    flying = true
    controls.enabled = false
    const tl = gsap.timeline({ onComplete: () => { flying = false; controls.enabled = true } })
    tl.to(camera.position, { x: position.x, y: position.y, z: position.z, duration, ease, onUpdate: () => camera.lookAt(controls.target) }, 0)
    tl.to(controls.target, { x: tgt.x, y: tgt.y, z: tgt.z, duration, ease }, 0)
    return tl
  }

  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  function raycast(ev, objects) {
    const rect = renderer.domElement.getBoundingClientRect()
    ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    return raycaster.intersectObjects(objects, true).filter((h) => h.object.visible && !(h.object.material?.transparent && h.object.material.opacity < 0.3))
  }

  // project a world point to container pixels
  const v = new THREE.Vector3()
  function toScreen(p) {
    v.copy(p).project(camera)
    return { x: (v.x * 0.5 + 0.5) * el.clientWidth, y: (-v.y * 0.5 + 0.5) * el.clientHeight, behind: v.z > 1 }
  }

  return {
    THREE, renderer, scene, camera, controls, composer, bloomPass, outlinePass, lights, floorGroup,
    onFrame: (f) => frames.push(f), flyTo, raycast, toScreen, resize,
    isFlying: () => flying,
  }
}
