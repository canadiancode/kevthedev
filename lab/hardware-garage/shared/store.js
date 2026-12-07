// Build state shared by every layout: current build, workload, stats, previous stats (for deltas),
// and "auto-match" so picking a Threadripper drags the right board, memory and cooler along with it.
import { CATALOG, BOARDS, CPUS, RAM, CASES, COOLERS, PSUS, PRESETS, DEFAULT_BUILD, cloneBuild, part, cpuFits } from './catalog.js'
import { compute, gpuLayout } from './engine.js'

const nearestTier = (list, tier) => [...list].sort((a, b) => Math.abs(a.tier - tier) - Math.abs(b.tier - tier) || a.price - b.price)[0]

export function autofix(b, changed) {
  const notes = []
  const n = cloneBuild(b)
  const note = (cat, from, to, why) => { if (from !== to) notes.push({ cat, msg: `${why} → ${part(cat, to).name}` }) }

  let boardSwapped = false
  if (changed === 'ram') {
    const ram = part('ram', n.ram)
    const board = part('board', n.board)
    if (ram.type !== board.ramType) {
      const nb = nearestTier(BOARDS.filter((x) => x.ramType === ram.type), board.tier)
      note('board', n.board, nb.id, `${ram.type === 'RDIMM' ? 'Registered memory' : 'Desktop DDR5'} needs a new board`)
      n.board = nb.id
      boardSwapped = true
    }
  }
  // socket
  {
    const cpu = part('cpu', n.cpu), board = part('board', n.board)
    if (!cpuFits(cpu, board)) {
      if (changed === 'board' || boardSwapped) {
        const nc = nearestTier(CPUS.filter((x) => cpuFits(x, board)), cpu.tier)
        note('cpu', n.cpu, nc.id, `${board.socket} board`)
        n.cpu = nc.id
      } else {
        const nb = nearestTier(BOARDS.filter((x) => cpuFits(cpu, x) && (x.ramType === part('ram', n.ram).type || !BOARDS.some((y) => cpuFits(cpu, y) && y.ramType === part('ram', n.ram).type))), board.tier)
        note('board', n.board, nb.id, `${cpu.socket} socket`)
        n.board = nb.id
      }
    }
  }
  const board = part('board', n.board)
  // memory type + slots
  {
    const ram = part('ram', n.ram)
    if (ram.type !== board.ramType || ram.sticks > board.dimms) {
      const nr = [...RAM.filter((x) => x.type === board.ramType && x.sticks <= board.dimms)].sort((a, b) => Math.abs(a.gb - ram.gb) - Math.abs(b.gb - ram.gb))[0]
      note('ram', n.ram, nr.id, `${board.name} memory`)
      n.ram = nr.id
    }
  }
  // case form factor
  {
    const cs = part('case', n.case)
    if (!cs.boards.includes(board.form)) {
      const nc = nearestTier(CASES.filter((x) => x.boards.includes(board.form) && x.slots >= Math.max(...board.pcie.map((p) => p.pos)) + 2), cs.tier) || nearestTier(CASES.filter((x) => x.boards.includes(board.form)), cs.tier)
      note('case', n.case, nc.id, `${board.form} board`)
      n.case = nc.id
    }
  }
  // a radiator the case can't mount, or a tower too tall for it: bring a bigger case
  if (changed === 'cooler') {
    const cl = part('cooler', n.cooler), cs = part('case', n.case)
    const fits = (x) => (!cl.rad || x.radiators.includes(cl.rad)) && !(cl.heightMm && x.coolerMm && cl.heightMm > x.coolerMm)
    if (!fits(cs)) {
      const nc = nearestTier(CASES.filter((x) => fits(x) && x.boards.includes(board.form) && x.slots >= cs.slots), cs.tier) || nearestTier(CASES.filter((x) => fits(x) && x.boards.includes(board.form)), cs.tier)
      if (nc) { note('case', n.case, nc.id, cl.rad ? `${cl.rad} mm radiator` : `${cl.heightMm} mm cooler`); n.case = nc.id }
    }
  }
  // cooler
  if (changed !== 'cooler') {
    const cpu = part('cpu', n.cpu), cs = part('case', n.case), cl = part('cooler', n.cooler)
    const tall = (x) => x.heightMm && cs.coolerMm && x.heightMm > cs.coolerMm
    if (!cl.sockets.includes(cpu.socket) || (cl.rad && !cs.radiators.includes(cl.rad)) || tall(cl) || (changed !== 'cooler' && cl.rating < cpu.tdp)) {
      const nc = [...COOLERS.filter((x) => x.sockets.includes(cpu.socket) && (!x.rad || cs.radiators.includes(x.rad)) && !tall(x))].sort((a, b) => (b.rating >= cpu.tdp) - (a.rating >= cpu.tdp) || a.price - b.price)[0]
      if (nc) { note('cooler', n.cooler, nc.id, `${cpu.name} cooling`); n.cooler = nc.id }
    }
  }
  // GPU count
  if (n.gpu.length > board.pcie.length) {
    n.gpu = n.gpu.slice(0, board.pcie.length)
    notes.push({ cat: 'gpu', msg: `${board.name} has ${board.pcie.length} GPU slot${board.pcie.length > 1 ? 's' : ''}, extra cards removed` })
  }
  // cards that only fit by covering another card's slot
  {
    const lay = gpuLayout({ board, gpus: n.gpu.map((id) => part('gpu', id)), case: part('case', n.case) })
    const fit = lay.findIndex((g) => g.collides)
    if (fit >= 0) {
      n.gpu = n.gpu.slice(0, fit + 1)
      notes.push({ cat: 'gpu', msg: `${board.name} only has room for ${fit + 1} of these card${fit ? 's' : ''}, extra cards removed` })
    }
  }
  // cards that hang past the case's slot openings: bring a taller case
  if (changed !== 'case' && n.gpu.length) {
    const lay = gpuLayout({ board, gpus: n.gpu.map((id) => part('gpu', id)), case: part('case', n.case) })
    const need = Math.max(...lay.map((g) => g.pos + Math.ceil(g.gpu.slots)))
    const longest = Math.max(...n.gpu.map((id) => part('gpu', id).lengthCm))
    const cs = part('case', n.case), cl = part('cooler', n.cooler)
    if (need > cs.slots || longest > cs.maxGpuCm) {
      const ok = (x) => x.slots >= need && x.maxGpuCm >= longest && x.boards.includes(board.form) && (!cl.rad || x.radiators.includes(cl.rad)) && !(cl.heightMm && x.coolerMm && cl.heightMm > x.coolerMm)
      const nc = nearestTier(CASES.filter(ok), cs.tier)
      if (nc) { note('case', n.case, nc.id, need > cs.slots ? `${need} slots of cards` : `${longest} cm card`); n.case = nc.id }
    }
  }
  // power
  if (changed !== 'psu') {
    const s = compute(n)
    const plugs = s.r.gpus.filter((g) => g.tdp > 250).length
    const psu = part('psu', n.psu)
    if (s.peakW > psu.watts || plugs > psu.gpuPlugs) {
      const np = [...PSUS].sort((a, b) => a.price - b.price).find((p) => p.watts >= s.peakW * 1.1 && p.gpuPlugs >= plugs) || [...PSUS].sort((a, b) => b.watts - a.watts)[0]
      note('psu', n.psu, np.id, `${s.peakW} W peak draw`)
      n.psu = np.id
    }
  }
  return { build: n, notes }
}

export function createStore({ build = DEFAULT_BUILD, workload = 'qwen32', autoMatch = true } = {}) {
  const subs = new Set()
  const state = {
    build: cloneBuild(build),
    workload,
    autoMatch,
    stats: compute(build, workload),
    prev: null,
    notes: [],
    changed: [],
  }
  const emit = (changed) => { state.changed = changed; subs.forEach((f) => f(state)) }
  const history = []
  function commit(nb, changed, notes = [], record = true) {
    if (record) { history.push(cloneBuild(state.build)); if (history.length > 60) history.shift() }
    state.prev = state.stats
    state.build = nb
    state.notes = notes
    state.stats = compute(nb, state.workload)
    emit(changed)
  }
  return {
    state,
    on(f) { subs.add(f); f(state); return () => subs.delete(f) },
    set(cat, id) {
      let nb = cloneBuild(state.build)
      if (cat === 'gpu') {
        const count = Math.max(1, state.build.gpu.length)
        nb.gpu = id === 'none' ? [] : Array(count).fill(id)
      } else nb[cat] = id
      let notes = []
      if (state.autoMatch) ({ build: nb, notes } = autofix(nb, cat))
      commit(nb, [cat, ...notes.map((x) => x.cat)], notes)
    },
    setGpuCount(count) {
      const id = state.build.gpu[0]
      if (!id) return
      let nb = cloneBuild(state.build)
      nb.gpu = Array(count).fill(id)
      let notes = []
      if (state.autoMatch) ({ build: nb, notes } = autofix(nb, 'gpu'))
      commit(nb, ['gpu', ...notes.map((x) => x.cat)], notes)
    },
    setWorkload(id) {
      state.workload = id
      state.prev = state.stats
      state.stats = compute(state.build, id)
      state.notes = []
      emit(['workload'])
    },
    preset(name) { commit(cloneBuild(PRESETS[name]), ['all']) },
    load(build) { commit(cloneBuild(build), ['all']) },
    undo() { if (!history.length) return false; commit(history.pop(), ['undo'], [], false); return true },
    canUndo: () => history.length > 0,
    setAutoMatch(v) { state.autoMatch = v },
    // what the stats would be with one part swapped (for picker deltas)
    preview(cat, id) {
      let nb = cloneBuild(state.build)
      if (cat === 'gpu') nb.gpu = id === 'none' ? [] : Array(Math.max(1, state.build.gpu.length)).fill(id)
      else nb[cat] = id
      let notes = []
      if (state.autoMatch) ({ build: nb, notes } = autofix(nb, cat))
      return { stats: compute(nb, state.workload), notes, build: nb }
    },
    options: (cat) => CATALOG[cat],
  }
}
