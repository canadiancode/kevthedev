// The step panel: chapter + layer tags, title, the story at the chosen level (Basic / Standard / Engineer),
// the message exchange as a ladder diagram, a traceroute table and a terminal block.
import { STEPS, TOTAL_MS } from './shared/journey.js'
import { OSI_NAMES, chapterColor, esc, LAYER_COLORS, applyInlineStyles } from './theme.js'
import { BASIC, LAYER_PLAIN, LAYER_PLAIN_STEP } from './shared/basic.js'
import { packetFor } from './shared/journey.js'
import { layers } from './shared/packets.js'

const $ = (id) => document.getElementById(id)

function exchangeHTML(ex) {
  if (!ex?.length) return ''
  let h = `<p class="eyebrow">Message exchange</p>
    <div class="ladder" role="list">
      <div class="ends" aria-hidden="true"><span>Your laptop</span><span>Server</span></div>`
  ex.forEach((m, i) => {
    const right = m.dir === '→'
    const enc = /^\{.*\}$/.test(m.label)
    h += `<div class="msg ${right ? 'out' : 'in'}" role="listitem" data-css="--i:${i}">
      <div class="wire" aria-hidden="true"><span class="line"></span><span class="head"></span></div>
      <div class="txt"><b>${enc ? '<svg class="lock" viewBox="0 0 12 14" role="img" aria-label="Encrypted"><rect x="1.5" y="6" width="9" height="7" rx="1.6"/><path d="M3.6 6V4.3a2.4 2.4 0 0 1 4.8 0V6"/></svg>' : ''}${esc(m.label)}</b><small class="mono">${esc(m.detail)}</small></div>
      <span class="sr">${right ? 'Laptop to server' : 'Server to laptop'}</span>
    </div>`
  })
  return h + '</div>'
}

function hopsHTML(hops) {
  if (!hops?.length) return ''
  const max = Math.max(...hops.map((x) => x.ms))
  let h = `<p class="eyebrow">Traceroute</p><table class="hops"><thead><tr><th scope="col">#</th><th scope="col">Host</th><th scope="col" class="r">RTT</th></tr></thead><tbody>`
  for (const x of hops) {
    h += `<tr><td class="mono n">${x.n}</td><td><span class="mono host">${esc(x.host)}</span><small>${esc(x.note)}</small></td>
      <td class="r"><span class="mono">${x.ms.toFixed(1)} ms</span><span class="bar" data-css="--w:${(x.ms / max) * 100}%"></span></td></tr>`
  }
  return h + '</tbody></table>'
}

function cliHTML(cli) {
  if (!cli) return ''
  return `<p class="eyebrow">Try it yourself</p>
    <div class="term">
      <div class="term-bar"><span></span><span></span><span></span><button type="button" class="copy" data-copy="${esc(cli.cmd)}" aria-label="Copy command">Copy</button></div>
      <pre class="mono"><code><span class="ps">$</span> ${esc(cli.cmd)}
<span class="out">${esc(cli.out)}</span></code></pre>
    </div>`
}

export const plainLayer = (stepId, layer) => LAYER_PLAIN_STEP[stepId]?.[layer] ?? LAYER_PLAIN[layer] ?? { name: layer, line: '' }

// Basic level: what is being sent, as nested envelopes (outermost first).
function envelopesHTML(step) {
  const wire = packetFor(step, 'wire')
  if (!wire) return ''
  const list = layers(wire).map((l) => l.layer)
  const inner = step.inner ? layers(packetFor(step, 'inner')).map((l) => l.layer) : []
  const card = (layer, depth, sealed) => {
    const p = plainLayer(step.id, layer)
    return `<li class="env" data-css="--d:${depth};--lc:${LAYER_COLORS[layer] ?? '#d29a6c'}">
      <span class="sw" aria-hidden="true"></span>
      <div><b>${esc(p.name)}${sealed ? ' <em>sealed inside the locked box</em>' : ''}</b><span>${esc(p.line)}</span></div>
    </li>`
  }
  let h = '<p class="eyebrow">What’s being sent</p><ol class="envs">'
  list.forEach((l, i) => { h += card(l, i, false) })
  inner.forEach((l, i) => { h += card(l, list.length + i, true) })
  return h + '</ol><p class="env-note">Each envelope sits inside the one above it. Devices along the way only read the outer envelopes they need.</p>'
}

function basicHTML(step) {
  const b = BASIC[step.id]
  if (!b) return ''
  return `<div class="analogy"><span class="eyebrow">Think of it like</span><p>${esc(b.analogy)}</p></div>
    <div class="why"><span class="eyebrow">Why it matters</span><p>${esc(b.why)}</p></div>
    ${envelopesHTML(step)}
    ${b.words?.length ? `<p class="eyebrow">Words to know</p><dl class="words">${b.words.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>` : ''}`
}

const thousandths = (ms) => (ms < 1 ? 'less than a thousandth of a second' : ms === 1 ? 'about a thousandth of a second' : `about ${ms} thousandths of a second`)

export function renderPanel(step, idx, { level = 'standard' } = {}) {
  const basic = level === 'basic'
  const engineer = level === 'engineer'
  const col = chapterColor(step.chapter)
  const panel = $('panel')
  panel.style.setProperty('--chap', col)
  $('p-chap').innerHTML = `<span class="dot"></span>${esc(step.chapter)}`
  $('p-layer').textContent = `${step.layer} · ${OSI_NAMES[step.layer] ?? ''}`
  $('p-layer').hidden = basic
  $('p-count').textContent = `${String(idx + 1).padStart(2, '0')} / ${STEPS.length}`
  $('p-title').textContent = basic ? BASIC[step.id]?.title ?? step.title : step.title
  const end = step.t + step.dur
  $('p-time').innerHTML = basic
    ? `<span>Step ${idx + 1} of ${STEPS.length}</span><span class="sep"></span><span>takes ${thousandths(step.dur)}</span>`
    : `<span>t = ${step.t} ms</span><span class="sep"></span><span>takes ${step.dur} ms</span><span class="sep"></span><span>${Math.round((end / TOTAL_MS) * 100)}% of the load</span>`
  $('p-simple').textContent = basic ? BASIC[step.id]?.story ?? step.simple : step.simple
  const pb = $('p-basic')
  pb.innerHTML = basic ? basicHTML(step) : ''
  applyInlineStyles(pb)
  pb.hidden = !basic
  const deep = $('p-deep')
  deep.querySelector('ul').innerHTML = step.deep.map((d) => `<li>${esc(d)}</li>`).join('')
  deep.hidden = !engineer
  $('p-exchange').innerHTML = basic ? '' : exchangeHTML(step.exchange)
  applyInlineStyles($('p-exchange'))
  $('p-exchange').hidden = basic || !step.exchange
  $('p-hops').innerHTML = basic ? '' : hopsHTML(step.hops)
  applyInlineStyles($('p-hops'))
  $('p-hops').hidden = basic || !step.hops
  $('p-cli').innerHTML = basic ? '' : cliHTML(step.cli)
  $('p-cli').hidden = basic
}

// copy buttons (delegated, survives re-render)
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.copy')
  if (!b) return
  try {
    await navigator.clipboard.writeText(b.dataset.copy)
    b.textContent = 'Copied'
  } catch {
    b.textContent = 'Select & copy'
  }
  setTimeout(() => { b.textContent = 'Copy' }, 1600)
})
