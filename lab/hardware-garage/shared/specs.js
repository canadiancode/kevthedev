// Human-readable spec lines for each part, used by every layout's picker.
export function specs(cat, p) {
  switch (cat) {
    case 'case': return [`${p.slots} slots`, `GPU ≤ ${p.maxGpuCm} cm`, `Rad ${p.radiators.at(-1)} mm`, p.boards.at(-1)]
    case 'board': return [p.socket, p.form, p.pcie.length > 1 ? p.pcie.map((s) => 'x' + s.lanes).join('/') : 'x16', `${p.dimms}× ${p.ramType === 'RDIMM' ? 'RDIMM' : 'DDR5'}`]
    case 'cpu': return [`${p.cores}C / ${p.threads}T`, `${p.tdp} W`, `${p.channels}-ch memory`, p.socket]
    case 'cooler': return [p.kind === 'aio' ? `${p.rad} mm AIO` : 'Air tower', `${p.rating} W rated`, p.sockets.join(' · ')]
    case 'ram': return [`${p.gb} GB`, `${p.sticks} sticks`, `${p.mt} MT/s`, p.type === 'RDIMM' ? 'ECC RDIMM' : 'UDIMM']
    case 'gpu': return p.id === 'none' ? ['CPU inference'] : [`${p.vram} GB`, `${(p.bw / 1000).toFixed(2)} TB/s`, `${p.tdp} W`, `${p.slots}-slot`, p.stack]
    case 'storage': return [`${p.tb} TB`, `${(p.read / 1000).toFixed(1)} GB/s`, `≈ ${Math.floor((p.tb * 1000) / 43)}× 70B models`]
    case 'psu': return [`${p.watts} W`, `${p.gpuPlugs}× 12V-2x6`, `${Math.round(p.eff * 100)}% eff.`]
  }
  return []
}
