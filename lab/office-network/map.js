// The network map: the same office flattened into a diagram. Boxes are devices, lines are cables and Wi-Fi.
// It only shows what you could see by looking (plugged in or not, switched on or not). Faults hidden in settings
// show up once you have sent a test across them: green where a test got through, red where one got stuck.
import { DEVICE, VLANS } from './shared/scenario.js'
import { esc, nameOf } from './shared/ui.js'

const VC = { 10: '#2f7de1', 20: '#c4900f', 30: '#2f9e5a' }
const W = { wide: [980, 590], tall: [450, 690] }

function positions(shape, net) {
  const P = {}
  if (shape === 'wide') {
    Object.assign(P, { isp: [80, 295], ont: [235, 295], fw: [390, 295], sw: [545, 295] })
    const col = ['ap-office', 'ap-lobby', 'nas', 'prn', 'pc-reception', 'pc-1', 'pc-2', 'pc-3', 'pc-4']
    col.forEach((id, i) => { P[id] = [735, 35 + i * 65] })
    const used = {}
    for (const id of ['lap-partner', 'phone-guest']) {
      const ap = net.s.links[id]?.ap
      const k = (used[ap] = (used[ap] ?? -1) + 1)
      P[id] = [905, (P[ap]?.[1] ?? 60) + k * 56]
    }
  } else {
    Object.assign(P, { isp: [225, 32], ont: [225, 94], fw: [225, 156], sw: [225, 224] })
    Object.assign(P, { 'ap-office': [112, 306], 'ap-lobby': [338, 306] })
    const used = {}
    for (const id of ['lap-partner', 'phone-guest']) {
      const ap = net.s.links[id]?.ap
      const k = (used[ap] = (used[ap] ?? -1) + 1)
      P[id] = [(P[ap]?.[0] ?? 112) + (k ? 120 * (ap === 'ap-lobby' ? -1 : 1) : 0), 372]
    }
    const rows = [['nas', 'prn'], ['pc-reception', 'pc-1'], ['pc-2', 'pc-3'], ['pc-4']]
    rows.forEach((r, i) => r.forEach((id, j) => { P[id] = [j ? 338 : 112, 452 + i * 70] }))
  }
  return P
}

// measured, not guessed, so a name is only squeezed when it really doesn't fit (squeezed glyphs look smudged)
const NAME_FONT = "500 14px 'Inter Tight', sans-serif", SUB_FONT = "400 11.5px 'JetBrains Mono', monospace"
let ctx2d = null
function measure(t, font) {
  ctx2d ??= document.createElement('canvas').getContext('2d')
  ctx2d.font = font
  return ctx2d.measureText(t).width
}

const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`)

/** Edges a trace walked, and where it stopped. */
export function traceMarks(walk, ok, failAt) {
  const edges = new Map(), nodes = new Map()
  for (let i = 1; i < walk.length; i++) if (walk[i] !== walk[i - 1]) edges.set(key(walk[i - 1], walk[i]), 'ok')
  for (const n of walk) nodes.set(n, 'ok')
  if (!ok && failAt) {
    nodes.set(failAt, 'bad')
    const i = walk.lastIndexOf(failAt)
    if (i > 0) edges.set(key(walk[i - 1], failAt), 'bad')
  }
  return { edges, nodes }
}

/**
 * Draw the map. `seen` is everything tested this ticket ({edges, nodes} of 'ok' | 'bad'), `last` is the most recent
 * trace's marks (drawn on top), `sel` the selected device.
 */
export function renderMap(el, net, { level = 'standard', seen, last, sel, health }) {
  const shape = el.clientWidth / Math.max(1, el.clientHeight) < 1 ? 'tall' : 'wide'
  const [vw, vh] = W[shape]
  const P = positions(shape, net)
  const nodeW = shape === 'wide' ? 140 : 190, nodeH = shape === 'wide' ? 50 : 46
  const wires = net.wires()
  const anchor = (id, toward) => {
    const [x, y] = P[id]
    if (shape === 'wide') return toward === 'r' ? [x + nodeW / 2, y] : [x - nodeW / 2, y]
    return toward === 'r' ? [x, y + nodeH / 2] : [x, y - nodeH / 2]
  }
  const curve = (a, b) => {
    const [x1, y1] = a, [x2, y2] = b
    if (shape === 'wide') { const mx = (x1 + x2) / 2; return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` }
    const my = (y1 + y2) / 2
    return `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`
  }
  // the device that sits further down the chain is the "child" end of a wire
  const ORDER = ['isp', 'ont', 'fw', 'sw', 'ap-office', 'ap-lobby']
  const rank = (id) => (ORDER.includes(id) ? ORDER.indexOf(id) : 9)
  let edgesSvg = '', marksSvg = '', labelsSvg = ''
  for (const w of wires) {
    let a = w.a, b = w.b
    if (rank(a) > rank(b)) [a, b] = [b, a]
    if (!P[a] || !P[b]) continue
    const from = anchor(a, 'r'), to = anchor(b, 'l')
    const k = key(a, b)
    const vl = w.vlans ?? []
    const col = w.kind === 'fibre' || (a === 'ont' && b === 'fw') ? '#e06d1f' : vl.length === 1 ? VC[vl[0]] ?? '#8f877d' : '#4a4540'
    if (w.unplugged) {
      // a loose cable hanging off the device
      const [x, y] = to
      const stub = shape === 'wide' ? `M${x},${y} l-34,10` : `M${x},${y} l10,-30`
      edgesSvg += `<path d="${stub}" class="m-wire loose"/><circle cx="${shape === 'wide' ? x - 34 : x + 10}" cy="${shape === 'wide' ? y + 10 : y - 30}" r="3.5" class="m-plug"/>`
      labelsSvg += `<text x="${shape === 'wide' ? x - 40 : x + 16}" y="${shape === 'wide' ? y + 26 : y - 30}" class="m-note${shape === 'wide' ? ' end' : ''}">${esc(['unplugged', 'unplugged', 'no link'][['basic', 'standard', 'engineer'].indexOf(level)])}</text>`
      continue
    }
    const d = curve(from, to)
    const cls = w.kind === 'wifi' ? ' wifi' : w.kind === 'trunk' || vl.length > 1 ? ' trunk' : ''
    edgesSvg += `<path d="${d}" class="m-wire${cls}${w.up ? '' : ' down'}" data-c="${col}"/>`
    const s = last?.edges.get(k) ?? seen?.edges.get(k)
    if (s) marksSvg += `<path d="${d}" class="m-mark ${s}${last?.edges.has(k) ? ' last' : ''}"/>`
    if (w.port && b !== 'sw' && level !== 'basic') {
      // at the device end of the cable, where the labels have room
      const [x, y] = shape === 'wide' ? [to[0] - 6, to[1] - 5] : [to[0] + 6, to[1] - 8]
      const port = level === 'engineer' ? `Gi1/0/${w.port}` : `port ${w.port}`
      labelsSvg += `<text x="${x}" y="${y}" class="m-port${shape === 'wide' ? ' end' : ''}">${port}</text>`
    }
  }
  // squeeze a long name into its box rather than let it run out of it
  const fit = (t, font) => (measure(t, font) > nodeW - 34 ? ` textLength="${nodeW - 34}" lengthAdjust="spacingAndGlyphs"` : '')
  let nodesSvg = ''
  for (const [id, [x, y]] of Object.entries(P)) {
    const d = DEVICE[id]
    if (!d) continue
    const h = health?.[id]?.state ?? 'ok'
    const mark = last?.nodes.get(id) ?? seen?.nodes.get(id)
    const cfg = net.s.hosts[id] ? net.config(id) : null
    const sub = level === 'basic' ? (d.user?.split(' · ')[0] ?? d.plain) : id === 'isp' ? 'Lakeshore Fibre' : cfg?.ip ? `${cfg.ip}${cfg.vlan && level === 'engineer' ? ` · v${cfg.vlan}` : ''}` : d.host
    const vlanCol = cfg?.vlan ? VC[cfg.vlan] : null
    nodesSvg += `<g class="m-node${sel === id ? ' sel' : ''}${mark ? ` ${mark}` : ''}" data-id="${id}" transform="translate(${x - nodeW / 2},${y - nodeH / 2})" tabindex="0" role="button" aria-label="${esc(nameOf(id, level))}">
      <rect width="${nodeW}" height="${nodeH}" rx="10"/>
      ${vlanCol ? `<rect class="m-vlan" x="0" y="8" width="3.5" height="${nodeH - 16}" rx="1.75" data-fill="${vlanCol}"/>` : ''}
      <circle class="m-dot ${h}" cx="14" cy="${nodeH / 2}" r="4"/>
      <text x="26" y="21" class="m-name"${fit(nameOf(id, level), NAME_FONT)}>${esc(nameOf(id, level))}</text>
      <text x="26" y="38" class="m-sub"${fit(sub ?? '', SUB_FONT)}>${esc(sub ?? '')}</text>
      ${mark === 'bad' ? `<g class="m-x" transform="translate(${nodeW - 14},${-6})"><circle r="9"/><path d="M-3.5,-3.5 L3.5,3.5 M3.5,-3.5 L-3.5,3.5"/></g>` : ''}
    </g>`
  }
  const legend = Object.values(VLANS).map((v) => `<span><i data-bg="${VC[v.id]}"></i>${esc(level === 'basic' ? v.plain : `${v.id} ${v.name}`)}</span>`).join('') +
    `<span><i class="trunk"></i>${esc(['Shared cable', 'Trunk', 'trunk'][['basic', 'standard', 'engineer'].indexOf(level)])}</span>` +
    `<span><i class="wifi"></i>Wi-Fi</span>` +
    `<span><i class="okm"></i>${esc(['A test got through', 'Tested: OK', 'trace ok'][['basic', 'standard', 'engineer'].indexOf(level)])}</span>` +
    `<span><i class="badm"></i>${esc(['A test got stuck here', 'Tested: failed here', 'trace fail'][['basic', 'standard', 'engineer'].indexOf(level)])}</span>`
  el.querySelector('.m-svg').innerHTML = `<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid meet">${edgesSvg}${marksSvg}${labelsSvg}${nodesSvg}</svg>`
  el.querySelector('.m-legend').innerHTML = legend
  // colours go on through the CSSOM: the live site's Content-Security-Policy blocks inline style="" attributes
  for (const e of el.querySelectorAll('[data-c]')) e.style.setProperty('--c', e.dataset.c)
  for (const e of el.querySelectorAll('[data-fill]')) e.style.fill = e.dataset.fill
  for (const e of el.querySelectorAll('[data-bg]')) e.style.background = e.dataset.bg
}
