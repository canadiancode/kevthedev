// Procedural canvas textures: PCB, perforated mesh, labels, radiator fins, pump screen.
import * as THREE from 'three'

const cache = new Map()
function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  draw(g, w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat[0], repeat[1])
  }
  return t
}

export function pcbTexture(seed = 7, label = 'X870E') {
  const key = 'pcb' + seed + label
  if (cache.has(key)) return cache.get(key)
  const t = canvasTex(1024, 1280, (g, w, h) => {
    const r = rng(seed)
    // matte black solder mask with slight mottling
    g.fillStyle = '#121417'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.012})`
      g.fillRect(r() * w, r() * h, 30 + r() * 80, 30 + r() * 80)
    }
    // traces: orthogonal + 45° runs
    g.lineCap = 'round'
    for (let i = 0; i < 520; i++) {
      g.strokeStyle = `rgba(${60 + r() * 30},${62 + r() * 30},${70 + r() * 30},${0.22 + r() * 0.25})`
      g.lineWidth = r() < 0.85 ? 1.2 : 3
      let x = r() * w, y = r() * h
      g.beginPath()
      g.moveTo(x, y)
      const segs = 2 + Math.floor(r() * 4)
      for (let s = 0; s < segs; s++) {
        const len = 20 + r() * 160
        const dir = Math.floor(r() * 8)
        const a = (dir * Math.PI) / 4
        x += Math.cos(a) * len
        y += Math.sin(a) * len
        g.lineTo(x, y)
      }
      g.stroke()
    }
    // vias
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = 'rgba(120,124,130,0.35)'
      g.beginPath()
      g.arc(r() * w, r() * h, 1.6, 0, Math.PI * 2)
      g.fill()
    }
    // silkscreen
    g.fillStyle = 'rgba(230,230,230,0.55)'
    g.font = '600 15px Inter, sans-serif'
    const marks = ['PCIEX16_1', 'PCIEX16_2', 'M.2_1', 'M.2_2', 'DDR5_A1', 'DDR5_A2', 'DDR5_B1', 'DDR5_B2', 'CPU_FAN', 'SYS_FAN1', 'EPS_12V', 'BIOS', 'USB4', 'CHA_FAN2', 'AUD', 'R118', 'C402', 'Q7', 'LED_STAT']
    for (let i = 0; i < 46; i++) g.fillText(marks[i % marks.length], r() * (w - 120), 20 + r() * (h - 30))
    g.strokeStyle = 'rgba(230,230,230,0.28)'
    g.lineWidth = 1.5
    for (let i = 0; i < 30; i++) g.strokeRect(r() * w, r() * h, 20 + r() * 60, 10 + r() * 40)
    g.font = '800 44px Archivo, sans-serif'
    g.fillStyle = 'rgba(235,235,235,0.6)'
    g.fillText(label, w * 0.56, h * 0.9)
    // mounting holes
    g.fillStyle = '#8c8a86'
    for (const [hx, hy] of [[0.05, 0.03], [0.62, 0.03], [0.95, 0.03], [0.05, 0.55], [0.62, 0.55], [0.95, 0.55], [0.05, 0.97], [0.95, 0.97]]) {
      g.beginPath()
      g.arc(hx * w, hy * h, 15, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#0a0a0a'
      g.beginPath()
      g.arc(hx * w, hy * h, 8, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#8c8a86'
    }
  })
  cache.set(key, t)
  return t
}

// Alpha map for perforated front mesh (white = solid)
export function meshAlpha(repeat = [10, 12]) {
  const key = 'mesh' + repeat
  if (cache.has(key)) return cache.get(key)
  const t = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#000'
    const hex = (cx, cy, rad) => {
      g.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6
        g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
      }
      g.closePath()
      g.fill()
    }
    hex(16, 16, 13)
    hex(48, 16, 13)
    hex(0, 48, 13)
    hex(32, 48, 13)
    hex(64, 48, 13)
  }, { srgb: false, repeat })
  cache.set(key, t)
  return t
}

export function finTexture(repeat = [40, 1]) {
  return canvasTex(32, 8, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0)
    grd.addColorStop(0, '#1a1b1d')
    grd.addColorStop(0.45, '#56595e')
    grd.addColorStop(0.55, '#2a2b2e')
    grd.addColorStop(1, '#0d0d0e')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
  }, { repeat })
}

export function brushedTexture(seed = 3) {
  const key = 'brushed' + seed
  if (cache.has(key)) return cache.get(key)
  const t = canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed)
    g.fillStyle = '#808080'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      const v = 100 + r() * 70
      g.fillStyle = `rgba(${v},${v},${v},0.25)`
      g.fillRect(0, r() * h, w, 0.6 + r())
    }
  }, { srgb: false })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  cache.set(key, t)
  return t
}

// Text decal. Returns { texture, aspect }.
export function labelTexture(lines, { w = 1024, h = 256, bg = null, color = '#e8e4de', font = 'Archivo', weight = 800, size = 120, align = 'center', tracking = 0.06, sub = null, subColor = 'rgba(232,228,222,0.6)' } = {}) {
  const key = JSON.stringify([lines, w, h, bg, color, font, weight, size, align, sub])
  if (cache.has(key)) return cache.get(key)
  const t = canvasTex(w, h, (g) => {
    if (bg) {
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
    }
    g.fillStyle = color
    g.textBaseline = 'middle'
    g.textAlign = align
    g.font = `${weight} ${size}px ${font}, sans-serif`
    if ('letterSpacing' in g) g.letterSpacing = `${size * tracking}px`
    const x = align === 'center' ? w / 2 : align === 'left' ? size * 0.3 : w - size * 0.3
    const text = Array.isArray(lines) ? lines : [lines]
    const lh = size * 1.1
    const y0 = h / 2 - ((text.length - 1) * lh) / 2 - (sub ? size * 0.3 : 0)
    text.forEach((line, i) => g.fillText(line, x, y0 + i * lh))
    if (sub) {
      g.font = `600 ${size * 0.34}px Inter, sans-serif`
      if ('letterSpacing' in g) g.letterSpacing = `${size * 0.34 * 0.24}px`
      g.fillStyle = subColor
      g.fillText(sub, x, y0 + (text.length - 1) * lh + size * 0.85)
    }
  })
  t.anisotropy = 16
  cache.set(key, t)
  return t
}

// LCD pump head: redrawn live with a temperature
export function pumpScreen() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  let last = -1
  const draw = (temp, load) => {
    const v = Math.round(temp)
    if (v === last) return
    last = v
    const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128)
    grd.addColorStop(0, '#1d1410')
    grd.addColorStop(1, '#050404')
    g.fillStyle = grd
    g.fillRect(0, 0, 256, 256)
    g.lineWidth = 10
    g.strokeStyle = 'rgba(255,255,255,0.08)'
    g.beginPath()
    g.arc(128, 128, 100, Math.PI * 0.75, Math.PI * 2.25)
    g.stroke()
    g.strokeStyle = load > 0.6 ? '#ff8a3d' : '#d29a6c'
    g.beginPath()
    g.arc(128, 128, 100, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.min(1, (temp - 25) / 70)))
    g.stroke()
    g.fillStyle = '#f1ece5'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '800 78px Archivo, sans-serif'
    g.fillText(v + '°', 136, 124)
    g.font = '600 18px Inter, sans-serif'
    g.fillStyle = 'rgba(241,236,229,0.6)'
    g.fillText('CPU  TEMP', 128, 178)
    t.needsUpdate = true
  }
  draw(34, 0)
  return { texture: t, draw }
}

export function floorGrid({ size = 2048, cells = 32, line = 'rgba(210,154,108,0.16)', major = 'rgba(210,154,108,0.32)', bg = '#0c0d0e' } = {}) {
  return canvasTex(size, size, (g, w) => {
    g.fillStyle = bg
    g.fillRect(0, 0, w, w)
    const step = w / cells
    for (let i = 0; i <= cells; i++) {
      g.strokeStyle = i % 4 === 0 ? major : line
      g.lineWidth = i % 4 === 0 ? 2 : 1
      g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, w); g.stroke()
      g.beginPath(); g.moveTo(0, i * step); g.lineTo(w, i * step); g.stroke()
    }
  })
}

// Concrete-ish garage floor with painted bay lines
export function garageFloor() {
  return canvasTex(2048, 2048, (g, w) => {
    const r = rng(11)
    g.fillStyle = '#26211d'
    g.fillRect(0, 0, w, w)
    for (let i = 0; i < 16000; i++) {
      const v = r()
      g.fillStyle = v > 0.5 ? `rgba(255,240,220,${r() * 0.05})` : `rgba(0,0,0,${r() * 0.1})`
      const s = 1 + r() * 7
      g.fillRect(r() * w, r() * w, s, s)
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`
      g.beginPath()
      g.ellipse(r() * w, r() * w, 60 + r() * 220, 40 + r() * 120, r() * 3, 0, Math.PI * 2)
      g.fill()
    }
  })
}

// ---- rear-panel / port textures (drawn in the image's own pixel space) ----
const port = (g, x, y, w, h, fill = '#0b0b0c', rim = '#9ea2a8') => {
  g.fillStyle = rim; g.fillRect(x - 3, y - 3, w + 6, h + 6)
  g.fillStyle = fill; g.fillRect(x, y, w, h)
}
const jack = (g, x, y, r, color) => {
  g.fillStyle = '#9ea2a8'; g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.fill()
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
  g.fillStyle = '#050505'; g.beginPath(); g.arc(x, y, r * 0.45, 0, 7); g.fill()
}

// Motherboard rear I/O shield: tall strip (width = depth of the board, height = I/O height)
export function rearIOTexture() {
  if (cache.has('rearIO')) return cache.get('rearIO')
  const t = canvasTex(256, 768, (g, w, h) => {
    g.fillStyle = '#16171a'; g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.strokeRect(4, 4, w - 8, h - 8)
    let y = 30
    // wifi antenna + flashback
    jack(g, 70, y + 14, 12, '#c9a24a'); jack(g, 186, y + 14, 12, '#c9a24a'); y += 60
    port(g, 40, y, 60, 30, '#222'); g.fillStyle = '#e5322d'; g.fillRect(150, y + 4, 50, 22); y += 60
    // USB-A rows (blue = 5/10G, red = 20G)
    const usbColors = ['#2a6fd6', '#2a6fd6', '#2a6fd6', '#d62a2a', '#0e0e0e', '#0e0e0e']
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        port(g, 34 + c * 104, y, 84, 34, '#060606')
        g.fillStyle = usbColors[(r * 2 + c) % usbColors.length]; g.fillRect(40 + c * 104, y + 6, 72, 12)
      }
      y += 58
    }
    // USB-C x2
    for (let c = 0; c < 2; c++) { g.fillStyle = '#9ea2a8'; g.beginPath(); g.roundRect(40 + c * 100, y, 76, 26, 13); g.fill(); g.fillStyle = '#050505'; g.beginPath(); g.roundRect(46 + c * 100, y + 6, 64, 14, 7); g.fill() }
    y += 56
    // 2.5G / 10G LAN
    port(g, 64, y, 128, 96, '#0a0a0a'); g.fillStyle = '#2c2c2c'; g.fillRect(84, y + 60, 88, 30)
    g.fillStyle = '#6fd66f'; g.fillRect(70, y + 6, 14, 8); g.fillStyle = '#ffb347'; g.fillRect(172, y + 6, 14, 8); y += 130
    // HDMI
    g.fillStyle = '#9ea2a8'; g.beginPath(); g.moveTo(54, y); g.lineTo(202, y); g.lineTo(202, y + 22); g.lineTo(186, y + 38); g.lineTo(70, y + 38); g.lineTo(54, y + 22); g.fill()
    g.fillStyle = '#050505'; g.fillRect(64, y + 8, 128, 18); y += 70
    // audio
    jack(g, 80, y + 10, 13, '#8fd6a4'); jack(g, 176, y + 10, 13, '#ff9fb2'); y += 44
    port(g, 98, y, 60, 24, '#111')
    g.fillStyle = 'rgba(241,236,229,.5)'; g.font = '600 13px Inter'; g.fillText('S/PDIF', 104, y + 50)
  })
  cache.set('rearIO', t); return t
}

// GPU bracket outputs: 3x DisplayPort + 1x HDMI, along the bracket's long side
export function gpuPortsTexture(blower = false) {
  const key = 'gpuports' + blower
  if (cache.has(key)) return cache.get(key)
  const t = canvasTex(160, 512, (g, w, h) => {
    g.fillStyle = '#b9bcc1'; g.fillRect(0, 0, w, h)
    // vent slots
    g.fillStyle = '#1a1a1a'
    for (let i = 0; i < (blower ? 18 : 9); i++) g.fillRect(20, 300 + i * (blower ? 11 : 22) - (blower ? 120 : 0), 120, blower ? 6 : 12)
    const dp = (y) => { g.fillStyle = '#050505'; g.beginPath(); g.moveTo(40, y); g.lineTo(120, y); g.lineTo(120, y + 24); g.lineTo(110, y + 34); g.lineTo(40, y + 34); g.closePath(); g.fill() }
    dp(30); dp(90); dp(150)
    g.fillStyle = '#050505'; g.beginPath(); g.moveTo(36, 212); g.lineTo(124, 212); g.lineTo(124, 230); g.lineTo(112, 242); g.lineTo(48, 242); g.lineTo(36, 230); g.fill()
    g.fillStyle = '#7d8086'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10)
  }, { srgb: true })
  cache.set(key, t); return t
}

// PSU rear: honeycomb grille, IEC C14 inlet and rocker switch
export function psuRearTexture() {
  if (cache.has('psuRear')) return cache.get('psuRear')
  const t = canvasTex(512, 300, (g, w, h) => {
    g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#060606'
    for (let y = 18; y < h - 10; y += 16) for (let x = 20 + ((y / 16) % 2) * 8; x < 300; x += 16) {
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * 6, y + Math.sin(a) * 6) } g.fill()
    }
    // inlet
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.moveTo(340, 70); g.lineTo(440, 70); g.lineTo(460, 95); g.lineTo(460, 160); g.lineTo(340, 160); g.closePath(); g.fill()
    g.fillStyle = '#9ea2a8'; g.fillRect(362, 100, 10, 30); g.fillRect(398, 100, 10, 30); g.fillRect(430, 100, 10, 30)
    // switch
    g.fillStyle = '#0a0a0a'; g.fillRect(360, 190, 70, 70); g.fillStyle = '#2a2a2a'; g.fillRect(368, 198, 54, 54)
    g.fillStyle = '#e8e4de'; g.font = '700 20px Inter'; g.fillText('I', 388, 222); g.fillText('O', 384, 248)
  })
  cache.set('psuRear', t); return t
}

// Generic hex vent with alpha (white = solid)
export function ventAlpha(repeat = [6, 6]) {
  return canvasTex(48, 48, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'
    const hex = (cx, cy, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r) } g.fill() }
    hex(12, 12, 10); hex(36, 12, 10); hex(0, 36, 10); hex(24, 36, 10); hex(48, 36, 10)
  }, { srgb: false, repeat })
}
