import { money } from './currency.js'
// Hardware Garage — the stats engine. Pure functions: build in, numbers + issues out.
// Token speed is memory-bandwidth bound: every generated token reads the model's active weights once.
import { MODELS, resolve } from './catalog.js'

const GPU_EFF = 0.65 // share of peak VRAM bandwidth llama.cpp-style inference actually reaches
const RAM_EFF = 0.62
const GPU_OVERHEAD_GB = 0.9 // CUDA/ROCm context + compute buffers, per card
const KWH_PRICE = 0.16

export function ramBandwidth(r) {
  const channels = Math.min(r.cpu.channels, r.board.channels)
  let mt = Math.min(r.ram.mt, r.cpu.maxMT)
  if (r.ram.type === 'DDR5' && r.ram.sticks === 4) mt = Math.min(mt, 5600) // 2 DIMMs per channel downclocks
  return (channels * 8 * mt) / 1000 // GB/s
}

export function modelRun(r, m, ramBW = ramBandwidth(r)) {
  const gpus = r.gpus
  const usable = gpus.reduce((s, g) => s + Math.max(0, g.vram - GPU_OVERHEAD_GB), 0)
  const need = m.sizeGB + m.kvGB
  const ramFree = r.ram.gb * 0.85 - 6 // OS + apps
  if (need > usable + Math.max(0, ramFree)) {
    return { fits: false, mode: 'no', tps: 0, gpuShare: 0, need }
  }
  // Layer split: each card holds a share proportional to its VRAM; tokens pass through cards in sequence.
  let gpuShare = usable > 0 ? Math.min(1, usable / need) : 0
  let t = 0
  if (gpuShare > 0) {
    for (const g of gpus) {
      const share = Math.max(0, g.vram - GPU_OVERHEAD_GB) / usable
      t += (m.activeGB * gpuShare * share) / (g.bw * GPU_EFF)
    }
    t *= 1 + 0.06 * (gpus.length - 1) // hop cost between cards
  }
  if (gpuShare < 1) {
    // MoE offload keeps attention + shared experts on GPU, so the CPU side reads less than its weight share
    const cpuBytes = m.activeGB * (1 - gpuShare) * (m.moe && gpuShare > 0 ? 0.8 : 1)
    t += cpuBytes / (ramBW * RAM_EFF)
    t += 0.004 // sync per token
  }
  const tps = 1 / (t + 0.0012) // fixed per-token cost: kernel launches, sampling
  // Prefill (prompt reading) is compute bound
  const tflops = gpus.reduce((s, g) => s + g.tflops, 0)
  const cpuTflops = r.cpu.cores * 0.12
  const effTflops = gpuShare >= 1 ? tflops * 0.35 : gpuShare > 0 ? (tflops * 0.35) * 0.55 : cpuTflops
  const prefill = (effTflops * 1e12) / (2 * m.active * 1e9)
  const mode = gpuShare >= 1 ? 'gpu' : gpuShare > 0 ? 'split' : 'cpu'
  return { fits: true, mode, tps, gpuShare, need, prefill: Math.min(prefill, 20000) }
}

function issuesFor(r, b) {
  const out = []
  const err = (cat, msg) => out.push({ level: 'error', cat, msg })
  const warn = (cat, msg) => out.push({ level: 'warn', cat, msg })
  const ok = (cat, msg) => out.push({ level: 'ok', cat, msg })

  if (r.cpu.socket !== r.board.socket) err('cpu', `${r.cpu.name} needs an ${r.cpu.socket} board. ${r.board.name} is ${r.board.socket}.`)
  else if (r.board.proOnly && !r.cpu.pro) err('cpu', `${r.board.name} only takes Threadripper PRO processors.`)
  else ok('cpu', `${r.cpu.socket} socket matches`)
  if (!r.case.boards.includes(r.board.form)) err('case', `${r.board.form} board does not fit the ${r.case.name}.`)
  else ok('case', `${r.board.form} board fits`)
  if (r.ram.type !== r.board.ramType) err('ram', `${r.board.name} takes ${r.board.ramType === 'RDIMM' ? 'registered RDIMM' : 'regular DDR5'} memory.`)
  else if (r.ram.sticks > r.board.dimms) err('ram', `${r.ram.sticks} sticks, but only ${r.board.dimms} slots.`)
  else ok('ram', `${r.ram.sticks} of ${r.board.dimms} memory slots used`)
  if (!r.cooler.sockets.includes(r.cpu.socket)) err('cooler', `${r.cooler.name} has no ${r.cpu.socket} mount.`)
  else if (r.cooler.rating < r.cpu.tdp) warn('cooler', `${r.cooler.name} is rated ${r.cooler.rating} W, the CPU pulls up to ${r.cpu.tdp} W. Expect throttling.`)
  else ok('cooler', `Cooler handles ${r.cpu.tdp} W`)
  if (r.cooler.rad && !r.case.radiators.includes(r.cooler.rad)) err('cooler', `${r.case.name} has no ${r.cooler.rad} mm radiator mount.`)
  if (r.cooler.heightMm && r.case.coolerMm && r.cooler.heightMm > r.case.coolerMm) err('cooler', `${r.cooler.name} is ${r.cooler.heightMm} mm tall, the ${r.case.name} takes ${r.case.coolerMm} mm.`)

  // GPUs: slots, physical fit, lanes
  const layout = gpuLayout(r)
  if (r.gpus.length > r.board.pcie.length) err('gpu', `${r.board.name} has ${r.board.pcie.length} x16-length slots for ${r.gpus.length} cards.`)
  layout.forEach((g, i) => {
    if (g.collides) err('gpu', `Card ${i + 1} (${g.gpu.slots}-slot) physically blocks the next slot. Use a riser or thinner cards.`)
    if (g.pastCase) err('gpu', `Card ${i + 1} hangs past the ${r.case.slots} expansion slots of the case.`)
    if (g.gpu.lengthCm > r.case.maxGpuCm) err('gpu', `${g.gpu.name} is ${g.gpu.lengthCm} cm, the case takes ${r.case.maxGpuCm} cm.`)
    if (g.sandwich) warn('gpu', `Cards ${i + 1} and ${i + 2} are sandwiched with no air gap. The top card will run hot.`)
    if (g.lanes <= 4) warn('gpu', `Card ${i + 1} runs at x${g.lanes} through the chipset. Fine for inference, slow to load models.`)
  })
  const plugs = r.gpus.filter((g) => g.tdp > 250).length
  if (plugs > r.psu.gpuPlugs) err('psu', `${plugs} cards need a 12V-2x6 plug, the ${r.psu.name} has ${r.psu.gpuPlugs}.`)
  return out
}

export function gpuLayout(r) {
  // Each card goes in the next slot it doesn't physically cover, like a real build.
  // Only when no clear slot is left does a card get forced into a covered one (a collision).
  const slots = r.board.pcie
  const out = []
  let k = 0
  for (const gpu of r.gpus) {
    const prev = out.at(-1)
    const minPos = prev ? prev.pos + Math.ceil(prev.gpu.slots) : -1
    let j = k
    while (j < slots.length && slots[j].pos < minPos) j++
    let s
    if (j < slots.length) { s = slots[j]; k = j + 1 }
    else if (k < slots.length) { s = slots[k]; k++; prev.collides = true }
    else s = { pos: (prev?.pos ?? 0) + 2, lanes: 0, gen: 0, missing: true }
    out.push({ gpu, pos: s.pos, lanes: s.lanes, missing: !!s.missing, collides: false })
  }
  out.forEach((g, i) => {
    const next = out[i + 1]
    g.sandwich = !!(next && !g.collides && Math.ceil(g.gpu.slots) === next.pos - g.pos && g.gpu.style !== 'blower')
    g.pastCase = g.pos + Math.ceil(g.gpu.slots) > r.case.slots
  })
  return out
}

export function compute(build, workloadId = 'qwen32') {
  const r = resolve(build)
  const ramBW = ramBandwidth(r)
  const vram = r.gpus.reduce((s, g) => s + g.vram, 0)
  const price = r.case.price + r.board.price + r.cpu.price + r.cooler.price + r.ram.price + r.storage.price + r.psu.price + r.gpus.reduce((s, g) => s + g.price, 0)

  const gpuW = r.gpus.reduce((s, g) => s + g.tdp, 0)
  const baseW = 55 + r.ram.sticks * 5 + (r.cooler.kind === 'aio' ? 20 : 8) + r.case.fans * 3
  const inferenceW = Math.round(gpuW * 0.78 + r.cpu.tdp * 0.45 + baseW) // typical while generating
  const peakW = Math.round(gpuW + r.cpu.tdp + baseW)
  const spikeW = Math.round(gpuW * 1.35 + r.cpu.tdp + baseW)
  const wallW = Math.round(peakW / r.psu.eff)
  const psuLoad = peakW / r.psu.watts

  const runs = MODELS.map((m) => ({ model: m, ...modelRun(r, m, ramBW) }))
  const work = runs.find((x) => x.model.id === workloadId) || runs[3]
  const fastest = [...runs].reverse().find((x) => x.fits && x.mode === 'gpu' && x.tps >= 12)
  const biggest = [...runs].reverse().find((x) => x.fits && x.tps >= 2)
  const loadSec = work.fits ? work.model.sizeGB / ((Math.min(r.storage.read, 7000 + (r.storage.gen === 5 ? 6000 : 0)) / 1000) * 0.6) : 0

  const issues = issuesFor(r, build)
  if (peakW > r.psu.watts) issues.push({ level: 'error', cat: 'psu', msg: `Peak draw ${peakW} W is over the ${r.psu.watts} W supply.` })
  else if (spikeW > r.psu.watts * 1.1) issues.push({ level: 'warn', cat: 'psu', msg: `GPU power spikes reach ~${spikeW} W. Leave more headroom.` })
  else issues.push({ level: 'ok', cat: 'psu', msg: `${Math.round(psuLoad * 100)}% load at peak` })
  if (wallW > 1440) issues.push({ level: 'warn', cat: 'psu', msg: `Draws ~${wallW} W at the wall. A standard 15 A outlet tops out at 1440 W continuous.` })

  // thermals + noise
  const heat = peakW
  const thermalPenalty = gpuLayout(r).some((g) => g.sandwich) ? 6 : 0
  const noise = Math.round(26 + Math.log2(1 + heat / 150) * 6.5 * r.cooler.noise + thermalPenalty + r.gpus.filter((g) => g.style === 'blower').length * 2.2)

  const tier = classify(fastest, biggest, work)
  const errors = issues.filter((i) => i.level === 'error').length

  return {
    r, price, vram, ramGB: r.ram.gb, ramBW, gpuBW: r.gpus.length ? Math.min(...r.gpus.map((g) => g.bw)) : 0,
    inferenceW, peakW, spikeW, wallW, psuLoad, noise,
    runs, work, fastest, biggest, loadSec,
    costPerHour: (inferenceW / 1000) * KWH_PRICE,
    tokensPerKwh: work.fits ? Math.round((work.tps * 3600) / (inferenceW / 1000)) : 0,
    dollarsPerTps: work.fits && work.tps > 0 ? price / work.tps : Infinity,
    issues, errors, valid: errors === 0, tier,
    radar: radar({ work, biggest, price, inferenceW, noise, r }),
  }
}

function classify(fastest, biggest, work) {
  const big = biggest?.model.params || 0
  const fast = fastest?.model.params || 0
  if (fast >= 200 || big >= 600) return { letter: 'S', name: 'Datacenter at home' }
  if (fast >= 70 || big >= 230) return { letter: 'A', name: 'Frontier-class local' }
  if (fast >= 30 || big >= 110) return { letter: 'B', name: 'Serious workstation' }
  if (fast >= 14 || big >= 32) return { letter: 'C', name: 'Daily driver' }
  return { letter: 'D', name: 'Starter rig' }
}

const clamp01 = (x) => Math.max(0, Math.min(1, x))
function radar({ work, biggest, price, inferenceW, noise, r }) {
  const tps = work.fits ? work.tps : 0
  const free = r.board.pcie.length - r.gpus.length
  return [
    { key: 'speed', label: 'Speed', v: clamp01(Math.log10(1 + tps) / Math.log10(121)) },
    { key: 'capacity', label: 'Capacity', v: clamp01(Math.log10((biggest?.model.params || 1)) / Math.log10(671)) },
    { key: 'value', label: 'Value', v: clamp01(tps > 0 ? Math.log10(1 + (tps * 1000) / price) / Math.log10(41) : 0) },
    { key: 'efficiency', label: 'Efficiency', v: clamp01(tps > 0 ? Math.log10(1 + (tps * 100) / inferenceW) / Math.log10(31) : 0) },
    { key: 'quiet', label: 'Quiet', v: clamp01((52 - noise) / 24) },
    { key: 'expand', label: 'Headroom', v: clamp01(0.25 * free + 0.5 * clamp01(1 - (inferenceW / r.psu.watts))) },
  ]
}

export const fmt = {
  money: (n) => money(n),
  tps: (n) => (n >= 100 ? Math.round(n) : n >= 10 ? n.toFixed(0) : n.toFixed(1)),
  gb: (n) => (n >= 1000 ? (n / 1024).toFixed(1) + ' TB' : Math.round(n) + ' GB'),
}
