// Packet inspector: a proportional byte bar, expandable layers with every header field, and a hex dump.
// Hovering a field lights its bytes; hovering a byte names its field. Layer hovers are reported out so
// the 3D shells can glow in sync.
import { layers, fieldAt, hexRows, OSI } from './shared/packets.js'
import { STEPS, packetFor } from './shared/journey.js'
import { LAYER_SLUG, esc, applyInlineStyles } from './theme.js'

const slug = (l) => LAYER_SLUG[l] ?? 'x'

export function createInspector(root, { onLayerHover = () => {}, onViewChange = () => {}, onHoldChange = () => {} } = {}) {
  let pkt = null, step = null, view = 'wire', hold = false, lastOpts = {}
  let byteEls = [], ascEls = [], fieldEls = [], hexBox = null, readout = null, lit = []

  function clearLit() { for (const e of lit) e.classList.remove('hl'); lit = [] }
  function lightRange(start, len, cls = 'hl') {
    clearLit()
    for (let i = start; i < start + len; i++) {
      if (byteEls[i]) { byteEls[i].classList.add(cls); lit.push(byteEls[i]) }
      if (ascEls[i]) { ascEls[i].classList.add(cls); lit.push(ascEls[i]) }
    }
  }
  function scrollHexTo(i) {
    if (!hexBox) return
    const row = hexBox.children[Math.floor(i / 16)]
    if (!row) return
    const top = row.offsetTop - hexBox.offsetTop
    if (top < hexBox.scrollTop || top > hexBox.scrollTop + hexBox.clientHeight - 24) hexBox.scrollTo({ top: Math.max(0, top - 36), behavior: 'smooth' })
  }
  function describe(f) {
    const range = f.len > 1 ? `bytes ${f.start}–${f.start + f.len - 1}` : `byte ${f.start}`
    return `<span class="rl L-${slug(f.layer)}">${esc(f.layer)}</span><span class="rn">${esc(f.name)}</span><span class="rv">${esc(f.value)}</span><span class="rr">${range} · ${f.len} B</span>`
  }
  function setReadout(html) { if (readout) readout.innerHTML = html || '<span class="hint">Hover a byte or a field to link them.</span>' }

  function render(s, opts = {}) {
    const { engineer = false } = opts
    lastOpts = opts
    step = s
    if (!s.packet) { root.innerHTML = ''; root.hidden = true; pkt = null; return }
    root.hidden = false
    const hasInner = !!s.inner
    if (!hasInner) view = 'wire'
    pkt = packetFor(s, view)
    const L = layers(pkt)
    const total = pkt.bytes.length
    const highlight = new Set(s.highlight ?? [])
    const prev = s.diffFrom ? packetFor(STEPS.find((x) => x.id === s.diffFrom), 'wire') : null
    const prevStep = s.diffFrom ? STEPS.find((x) => x.id === s.diffFrom) : null

    let h = `<header class="insp-head">
      <div><p class="eyebrow">Packet inspector</p><h3>${view === 'inner' ? 'Decrypted' : 'On the wire'} · <span class="mono">${total} bytes</span></h3></div>
      <div class="insp-tools">
        ${hasInner ? `<div class="seg" role="group" aria-label="Packet view">
          <button type="button" data-view="wire" aria-pressed="${view === 'wire'}">Wire</button>
          <button type="button" data-view="inner" aria-pressed="${view === 'inner'}">Decrypted</button>
        </div>` : ''}
        <button type="button" class="chip-btn" data-hold aria-pressed="${hold}" title="Keep the layers peeled apart in 3D">${hold ? 'Layers open' : 'Peel layers'}</button>
      </div>
    </header>`
    if (prevStep) h += `<p class="diffnote"><span class="dot"></span>Fields marked <em>changed</em> differ from the packet in “${esc(prevStep.title)}”.</p>`
    // byte bar
    h += '<div class="bytebar" role="list" aria-label="Bytes per layer">'
    for (const l of L) {
      const pct = (l.len / total) * 100
      h += `<div role="listitem" class="bb L-${slug(l.layer)}" data-layer="${esc(l.layer)}" data-css="flex-grow:${l.len}" title="${esc(l.layer)}: ${l.len} bytes">${pct > 11 ? `<span>${esc(l.layer)} <i>${l.len}</i></span>` : ''}</div>`
    }
    h += '</div>'
    // layers
    h += '<div class="layers">'
    const indexOf = new Map(pkt.fields.map((f, i) => [f, i]))
    for (const l of L) {
      const hasKey = l.fields.some((f) => highlight.has(f.name))
      const open = engineer || hasKey
      const osi = OSI[l.layer]
      h += `<div class="layer L-${slug(l.layer)}${open ? ' open' : ''}" data-layer="${esc(l.layer)}">
        <button type="button" class="layer-row" aria-expanded="${open}">
          <span class="sw"></span><b>${esc(l.layer)}</b><span class="osi">L${osi}</span>
          <span class="rng mono">${l.start}–${l.start + l.len - 1}</span><span class="len mono">${l.len} B</span><span class="chev" aria-hidden="true"></span>
        </button>
        <div class="fields">`
      for (const f of l.fields) {
        const i = indexOf.get(f)
        const key = highlight.has(f.name)
        const before = prev?.fields.find((p) => p.layer === f.layer && p.name === f.name)
        const changed = before && before.value !== f.value
        h += `<div class="field${key ? ' key' : ''}${changed ? ' changed' : ''}" data-fi="${i}" tabindex="0">
          <span class="fn">${esc(f.name)}${changed ? '<em>changed</em>' : ''}</span>
          <span class="fv mono">${esc(f.value)}${changed ? `<s>was ${esc(before.value)}</s>` : ''}</span>
          ${f.note ? `<p class="note">${esc(f.note)}</p>` : ''}
        </div>`
      }
      h += '</div></div>'
    }
    h += '</div>'
    // hex
    const byteLayer = new Array(total).fill('x')
    for (const l of L) for (let i = l.start; i < l.start + l.len; i++) byteLayer[i] = slug(l.layer)
    h += '<div class="hex-wrap"><div class="readout" aria-live="off"></div><div class="hex mono" tabindex="0" aria-label="Hex dump">'
    for (const r of hexRows(pkt)) {
      let b = '', a = ''
      for (const x of r.bytes) {
        b += `<span data-i="${x.i}" class="L-${byteLayer[x.i]}">${x.h}</span>`
        a += `<span data-i="${x.i}" class="L-${byteLayer[x.i]}">${esc(x.c)}</span>`
      }
      h += `<div class="hr"><span class="ho">${r.offset}</span><span class="hb">${b}</span><span class="ha">${a}</span></div>`
    }
    h += '</div></div>'
    root.innerHTML = h
    applyInlineStyles(root)

    hexBox = root.querySelector('.hex')
    readout = root.querySelector('.readout')
    byteEls = []; ascEls = []
    for (const e of root.querySelectorAll('.hb span')) byteEls[+e.dataset.i] = e
    for (const e of root.querySelectorAll('.ha span')) ascEls[+e.dataset.i] = e
    fieldEls = [...root.querySelectorAll('.field')]
    lit = []
    setReadout('')
  }

  // ---- delegated interaction ----
  let litField = null
  function focusField(i, scroll) {
    const f = pkt?.fields[i]
    if (!f) return
    lightRange(f.start, f.len)
    if (scroll) scrollHexTo(f.start)
    setReadout(describe(f))
    if (litField) litField.classList.remove('hot')
    litField = fieldEls.find((e) => +e.dataset.fi === i) ?? null
    litField?.classList.add('hot')
    onLayerHover(f.layer)
  }
  function clearAll() {
    clearLit()
    if (litField) litField.classList.remove('hot')
    litField = null
    setReadout('')
    onLayerHover(null)
  }

  root.addEventListener('pointerover', (e) => {
    if (!pkt) return
    const byte = e.target.closest('[data-i]')
    if (byte) {
      const f = fieldAt(pkt, +byte.dataset.i)
      if (f) focusField(pkt.fields.indexOf(f), false)
      else { clearAll(); lightRange(+byte.dataset.i, 1) }
      return
    }
    const field = e.target.closest('.field')
    if (field) return focusField(+field.dataset.fi, true)
    const lay = e.target.closest('.layer-row, .bb')
    if (lay) {
      const name = (lay.closest('[data-layer]')).dataset.layer
      const g = layers(pkt).find((x) => x.layer === name)
      if (g) { lightRange(g.start, g.len); scrollHexTo(g.start); setReadout(`<span class="rl L-${slug(name)}">${esc(name)}</span><span class="rn">whole layer</span><span class="rr">bytes ${g.start}–${g.start + g.len - 1} · ${g.len} B</span>`) }
      onLayerHover(name)
    }
  })
  root.addEventListener('pointerleave', clearAll)
  root.addEventListener('focusin', (e) => {
    const field = e.target.closest('.field')
    if (field) focusField(+field.dataset.fi, true)
  })
  root.addEventListener('click', (e) => {
    const row = e.target.closest('.layer-row')
    if (row) {
      const lay = row.parentElement
      const open = !lay.classList.contains('open')
      lay.classList.toggle('open', open)
      row.setAttribute('aria-expanded', String(open))
      return
    }
    const v = e.target.closest('[data-view]')
    if (v && v.dataset.view !== view) { view = v.dataset.view; render(step, lastOpts); onViewChange(view); return }
    if (e.target.closest('[data-hold]')) {
      hold = !hold
      const b = root.querySelector('[data-hold]')
      b.setAttribute('aria-pressed', String(hold))
      b.textContent = hold ? 'Layers open' : 'Peel layers'
      onHoldChange(hold)
    }
  })

  return {
    render(s, opts) { if (s !== step) view = 'wire'; render(s, opts); return view },
    get view() { return view },
    get packet() { return pkt },
    get hold() { return hold },
  }
}
