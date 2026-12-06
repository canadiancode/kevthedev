/* Lesson: Tokens. A real tokenizer (Qwen2.5, shared by the Qwen chat models) cuts the
   visitor's text into tokens. Only the tokenizer file downloads (about 7 MB), after a click.
   Ported from Abliterated/webui (education_more.py tokens() + static/education-more.js). */

import { mountLesson } from '../shell.js'
import { h, stage, remember, examples, stats, toggle, textInput, tokenChips, codeView, notice } from '../ui.js'
import { consentCard } from '../ai/consent.js'
import * as tok from '../ai/tokenizer.js'
import { TOKENIZERS, DEFAULT_TOKENIZER, formatMB } from '../ai/models.config.js'

const EXAMPLES = [
  'Hello, world!',
  'strawberry',
  'unbelievably',
  'antidisestablishmentarianism',
  '1234567 + 7654321 = 8888888',
  'Cat cat CAT cAt',
  'Hej! Hur mår du idag?',
  'こんにちは、元気ですか？',
  'I love 🍕 and 🎉',
  'def add(a, b):\n    return a + b',
]

const state = { text: "How many r's are in the word strawberry?", showIds: false, ready: false }

const { main, badge } = mountLesson({
  slug: 'tokens',
  idea: "AI doesn't read letters or words. It reads <b>tokens</b>: common chunks of text, each with an ID number. Before the model sees anything you type, your text is cut into tokens.",
})

// 1 · Type anything ----------------------------------------------------------
const s1 = stage({
  num: 1,
  title: 'Type anything and watch it get cut up',
  explain: 'This is the real tokenizer of the Qwen models used in these lessons. (Every model family has its own, so a Gemma or Llama model would cut the same text a little differently.) Each colored box is one token. A <span class="e-ws">·</span> is a space that belongs to the token.',
})
const input = textInput({ value: state.text, rows: 3, mono: true, onInput: (v) => { state.text = v; schedule() } })
const counts = stats([])
const ids = toggle("Show each token's ID number", { onChange: (on) => { state.showIds = on; draw() } })
const out = h('div', { class: 'e-tok-out' })
s1.body.append(
  input,
  examples(EXAMPLES, (v) => { input.value = state.text = v; draw() }),
  counts.el,
  ids.el,
  out,
)

// 2 · What the model receives -------------------------------------------------
const s2 = stage({
  num: 2,
  title: 'What the model actually receives',
  explain: 'Just a list of numbers. The model learned what each number tends to mean from reading huge amounts of text.',
})
const numbers = codeView('')
s2.body.append(numbers.el)

// 3 · Why it matters ----------------------------------------------------------
const s3 = stage({ num: 3, title: 'Why this matters' })
s3.body.append(h('div', { class: 'e-cols' },
  h('div', { class: 'e-card', html: '<b>Cost and limits are counted in tokens.</b> AI services charge per token, and every model can only hold so many tokens at once (its "context window"). In English, one token is about ¾ of a word.' }),
  h('div', { class: 'e-card', html: '<b>Counting letters is hard for AI.</b> Try "strawberry": the model sees a couple of chunks, not s-t-r-a-w-b-e-r-r-y, so "how many r\'s?" is a surprisingly tricky question.' }),
  h('div', { class: 'e-card', html: '<b>Other languages and emoji use more tokens.</b> Try the Swedish and Japanese examples, or emoji. The same meaning can cost 2 to 3 times as many tokens.' }),
  h('div', { class: 'e-card', html: '<b>Small changes matter.</b> "Cat", " cat" and "CAT" are different tokens. A space in front of a word is usually part of its token.' }),
))

// The tokenizer only downloads after a click. Until then, the stages wait.
const consent = consentCard({
  kind: 'tokenizer',
  title: 'Download the tokenizer',
  onReady: (info) => {
    state.ready = true
    state.vocab = info.vocab
    badge.set('live', info.label)
    s1.meta.textContent = info.vocab ? `${info.label} · ${info.vocab.toLocaleString()} different tokens` : info.label
    draw()
  },
  onDeleted: () => {
    state.ready = false
    badge.set('idle')
    s1.meta.textContent = ''
    draw()
  },
})

main.append(
  consent.el,
  s1.el,
  s2.el,
  s3.el,
  remember([
    'A token is a chunk of text: a word, part of a word, a symbol or a space.',
    'The model only ever sees token ID numbers.',
    'Prices and memory limits are counted in tokens, not words.',
    'Odd AI mistakes (spelling, counting letters, maths on long numbers) often come from tokens.',
  ]),
)

let timer = null
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(draw, 120)
}

function draw() {
  s1.setIdle(!state.ready)
  s2.setIdle(!state.ready)
  if (!state.ready) {
    counts.set([])
    out.replaceChildren(notice('info', `Download the tokenizer above (about ${formatMB(TOKENIZERS[DEFAULT_TOKENIZER].downloadMB)}, once) to see your text cut into tokens.`))
    numbers.set('[ … ]')
    return
  }
  const r = tok.tokenize(state.text)
  counts.set([
    { value: r.chars, label: 'characters' },
    { value: r.words, label: 'words' },
    { value: r.count, label: 'tokens', big: true },
    { label: `${r.count ? (r.chars / r.count).toFixed(1) : '0'} characters per token`, muted: true },
  ])
  out.replaceChildren(tokenChips(r.tokens, { showIds: state.showIds }))
  numbers.set(`[${r.tokens.flatMap((t) => t.ids).join(', ')}]`)
}

draw()
