// The machine card: what one machine on the map is, outside the step-by-step journey.
// Opened by clicking a machine's label. Same panel, same detail levels, its own content.
import { NODES, STEPS } from './shared/journey.js'
import { MACHINES } from './shared/machines.js'
import { NODE_PLAIN, BASIC } from './shared/basic.js'
import { esc } from './theme.js'

const $ = (id) => document.getElementById(id)

// the steps a machine takes part in: where the camera stops at it first, then the ones it just relays
export function machineSteps(id) {
  const all = STEPS.map((s, i) => ({ s, i })).filter(({ s }) => s.path.includes(id))
  let main = all.filter(({ s }) => s.focus === id)
  if (!main.length) main = all.slice(0, 4)
  return { main, others: all.length - main.length }
}

const list = (items, cls = 'm-does') => `<ul class="${cls}">${items.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`

export function renderMachine(id, { level = 'standard', accent = '#d29a6c', back = 'Back to the journey' } = {}) {
  const n = NODES.find((x) => x.id === id)
  const m = MACHINES[id]
  const basic = level === 'basic', engineer = level === 'engineer'
  const idx = NODES.indexOf(n)
  const pl = NODE_PLAIN[id] ?? n

  $('panel').style.setProperty('--chap', accent)
  $('m-back-txt').textContent = back
  $('m-count').textContent = `${String(idx + 1).padStart(2, '0')} / ${String(NODES.length).padStart(2, '0')}`
  $('m-head').innerHTML = `
    <div class="p-meta"><span class="chap"><span class="dot"></span>${esc(m.role)}</span>${basic ? '' : `<span class="tag">${esc(n.city)}</span>`}</div>
    <h2 id="m-title" tabindex="-1">${esc(basic ? pl.label : n.label)}</h2>
    ${basic && pl.sub.toLowerCase() === m.role.toLowerCase() ? '' : `<p class="p-time ${basic ? '' : 'mono'}">${esc(basic ? pl.sub : n.sub)}</p>`}`
  $('m-what').textContent = basic ? m.basic.what : m.standard.what

  let h = ''
  if (basic) {
    h += `<div class="analogy"><span class="eyebrow">Think of it like</span><p>${esc(m.basic.analogy)}</p></div>`
    h += `<section><p class="eyebrow">What it does</p>${list(m.basic.does)}</section>`
  } else {
    h += `<section><p class="eyebrow">What it does</p>${list(m.standard.does)}</section>`
    h += `<div class="why m-real"><span class="eyebrow">In real life</span><p>${esc(m.standard.real)}</p></div>`
  }
  if (engineer) {
    const e = m.engineer
    h += `<section><p class="eyebrow">Spec sheet</p><dl class="m-specs">${e.specs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="mono">${esc(v)}</dd></div>`).join('')}</dl></section>`
    h += `<section class="p-deep"><p class="eyebrow">Under the hood</p><ul>${e.deep.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></section>`
    h += `<section><p class="eyebrow">Try it yourself</p><div class="term"><div class="term-bar"><span></span><span></span><span></span><button type="button" class="copy" data-copy="${esc(e.cli.cmd)}" aria-label="Copy command">Copy</button></div><pre class="mono"><code><span class="ps">$</span> ${esc(e.cli.cmd)}
<span class="out">${esc(e.cli.out)}</span></code></pre></div></section>`
  }

  // the bridge back into the journey
  const { main, others } = machineSteps(id)
  h += `<section class="m-journey"><p class="eyebrow">${basic ? 'See it in action' : 'In the journey'}</p>
    <ol class="m-steps">${main.map(({ s, i }) => `<li><button type="button" data-step="${i}">
      <span class="n mono">${String(i + 1).padStart(2, '0')}</span>
      <span class="t">${esc(basic ? BASIC[s.id]?.title ?? s.title : s.title)}</span>
      <span class="go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span></button></li>`).join('')}</ol>
    ${others > 0 ? `<p class="m-note">${basic ? `It also passes the message along in ${others} other step${others > 1 ? 's' : ''}.` : `Also relays traffic in ${others} other step${others > 1 ? 's' : ''}.`}</p>` : ''}
  </section>`

  if (basic && m.basic.words?.length) h += `<section><p class="eyebrow">Words to know</p><dl class="words">${m.basic.words.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section>`

  $('m-body').innerHTML = h
}
