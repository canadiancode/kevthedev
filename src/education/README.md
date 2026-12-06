# Building an education lesson

Every lesson is one page at `/education/<slug>/` that runs entirely in the visitor's browser.
`src/education/lessons/tokens.js` is the reference lesson: copy its shape.

## Files

```
education/<slug>/index.html        page (copy education/tokens/index.html, change title/description/canonical/og)
src/education/lessons/<slug>.js    the lesson
public/edu/replays/<slug>/         recorded runs: <example>.<model>.json (made with ?record, never by hand)
```

Vite picks up `education/*/index.html` automatically. Don't edit `vite.config.js`, `lessons.js`
(the 26 lessons are already registered), `public/_headers` or the shared files below without asking.

Shared code (import, don't copy):

| File | What |
|---|---|
| `shell.js` | `mountLesson()`: header, topic sidebar, title, idea box, prev/next |
| `ui.js` | DOM helpers (stage cards, buttons, sliders, chips, code view, bars, chat bubbles) |
| `lesson.css` | styles for all of the above (`e-` classes), on top of `src/guide/guide.css` |
| `lessons.js` | registry: slug, title, tagline, group, `needs` |
| `ai/consent.js` | the ask-before-download card |
| `ai/llm.js` | chat model (wllama = llama.cpp in a worker, official GGUF files) |
| `ai/embed.js` | search model (bge-small, Transformers.js in a worker) |
| `ai/tokenizer.js` | real tokenizers (Transformers.js) |
| `ai/replay.js` | live/replay event sessions and `?record` |
| `ai/capabilities.js` | WebGPU / f16 / memory / mobile → tier |
| `ai/models.config.js` | every model ID, size, source and license (single source of truth) |

## The page

```html
<body>
  <noscript><p>This lesson runs in your browser and needs JavaScript.</p></noscript>
  <script type="module" src="/src/education/lessons/<slug>.js"></script>
</body>
```

Keep the `<head>` from tokens (fonts incl. JetBrains Mono, meta tags). No inline `<script>` or `style=""`:
the CSP blocks them. Set styles with classes or `el.style.x = ...` in JS.

## Shell

```js
import { mountLesson } from '../shell.js'
const { main, badge, headerExtra, lesson } = mountLesson({ slug: 'rag', idea: 'Trusted <b>HTML</b> for "The idea".' })
main.append(...)                       // your content
badge.set('live', 'Qwen2.5 0.5B')      // 'live' | 'replay' | 'idle' | 'none'
```

## UI helpers (`ui.js`)

```js
h(tag, attrs, ...children)            // element builder; attrs: class, text, html (trusted only), on<event>, dataset
esc(str), showWS(text), sleep(ms)
ideaBox(html), remember([html, ...])
stage({ num, title, explain, meta })  // -> { el, body, meta, explain, setIdle(bool) }
notice('info'|'warn'|'error'|'ok', html)
stats([{ value, label, big?, muted? }])                     // -> { el, set(list) }
button(label, { onClick, variant: 'primary'|'ghost'|'quiet', small, disabled })
examples(list, onPick, { label })                           // chip row; list of strings or { label, value }
slider({ label, min, max, step, value, format, onInput })   // -> { el, input, value, set(v) }
toggle(label, { checked, onChange })                        // -> { el, input }
textInput({ value, rows, placeholder, mono, onInput })      // textarea (rows>1) or input
modeBadge(mode, model)                                      // -> { el, set(mode, model) }
codeView(text, { title, collapsible, copy })                // escaped <pre> -> { el, pre, set(t), append(t) }
details(summary, textOrNode)
tokenChips(tokens, { showIds, empty })                      // tokens from tokenizer.tokenize()
barChart(rows, { format, max, onPick, showWhitespace })     // rows [{ label, value, note?, highlight? }] -> { el, set(rows) }
progressBar()                                               // -> { el, set(0..1) }
chatBubble(role, text, { name, meta })                      // -> { el, set, append, setMeta, setThinking }; assistant bubbles filter + label
aiText(text, { tag, class, label })                         // a model answer: output filter + "small AI model" label
modelText(el, text, { partial })                            // put model text in el through the filter (partial = while streaming)
aiLabel(), blockedNotice(category), promptBlocked(text)     // promptBlocked: check the visitor's prompt before generating
```

Layout classes: `e-row`, `e-cols`, `e-card`, `e-chat` (column of bubbles).
Model and user text always goes in through `textContent` (the helpers do this). Only use `html` for your own copy:
`html` goes through the `edu-html` Trusted Types policy (`trusted-types.js`), whose sanitizer keeps only b, strong,
i, em, code, br, a few span/mark classes and links to this site or a short host list. Anything else is shown as text.

## Downloads: always through the consent card

Nothing downloads without a click. Use the card; never call `llm.load()` / `embed.load()` / `tok.load()` on page load.

```js
import { consentCard } from '../ai/consent.js'
const card = consentCard({
  kind: 'model',            // 'model' | 'embedder' | 'tokenizer'
  target: 'auto',           // model only: 'auto' = device tier; or a key like 'qwen3-0.6b'
  replay: true,             // this lesson has recorded runs -> shows "Use the recorded run instead"
  onReady: (info) => {},    // loaded; info.name, info.fromCache, ...
  onReplay: () => {},       // visitor chose replay, or live isn't possible here
  onError: (err) => {},     // err.kind: 'oom' | 'device-lost' | 'no-webgpu' | 'network' | 'storage' | ...
})
main.append(card.el)
```

The card shows size, the privacy line, where the files come from (exact repo, original model, license,
an "Exactly what gets downloaded" list) and a delete button. Tokenizers and the embedder load straight from
cache on later visits; chat models ask for one click ("Load it").

**Rule: every download must have its source in `models.config.js`** (what it is, creator, license, the exact
repo URL, the original model's repo if it's a converted build, the runtime files). The card reads it from
`sourceInfo()`. Don't add a model, tokenizer or any other download without filling that in, and don't call a
repo "official" unless it's the creator's or the runtime project's own.

## Chat model (`ai/llm.js`)

One shared model per tier (Light Qwen3 0.6B, Standard Qwen3 1.7B, Full Qwen3 4B), so a download serves every lesson.
They run with wllama (llama.cpp in WebAssembly) from the GGUF files Qwen publishes itself. A model without a
"system" role can set `systemRole: false`; llm.js then folds system messages into the first user message.
`llm.json()` turns its JSON schema into a llama.cpp grammar (`ai/json-grammar.js`), because wllama ignores
`response_format`. Put every field the lesson needs in `required` (use `anyOf` for one shape per action):
the grammar lets the model skip anything optional.

```js
import * as llm from '../ai/llm.js'
await llm.load('auto', { onProgress, signal, contextWindow: 4096 })  // the consent card does this for you
llm.current()                     // { key, id, label, thinking, tier, contextWindow } or null

const r = await llm.chat(messages, {
  onToken: (delta, soFar, logprobs) => {},  // streaming
  max_tokens: 300, temperature: 0.7, top_p, stop, seed,
  logprobs: true, top_logprobs: 5,          // per-token odds (next-word lesson)
  enable_thinking: true,                    // Qwen3 only; default false
  signal,                                   // abort -> resolves with aborted: true, the partial text
})
// r: { content, thinking, answer, finish_reason, usage, logprobs, ms, model, aborted }

const { data, content, parseError } = await llm.json(messages, schema, { max_tokens: 300 })
// llm.json() sends the schema as response_format json_schema (llama.cpp grammar). Also describe the JSON in the prompt.

llm.splitThinking(text), llm.unload(), llm.isCached(target), llm.downloadState(target), llm.deleteDownloaded()
llm.ERROR_TEXT[err.kind]          // plain-language message for the fallback
```

Calls run one at a time. Always cap `max_tokens` (llm.js clamps it to 2048 and refuses prompts over
`contextWindow × 8` characters). `llm.unload()` also terminates the worker; switching tiers and `pagehide` do the same. Budget prompts for a 4096-token window (~4 characters a token).
On `oom` / `device-lost` / `crashed` the model is gone: switch to replay and show `ERROR_TEXT[kind]`.
The Light model can't think; for the thinking lesson use `target: 'qwen3-0.6b'` (THINKING_LIGHT_MODEL) on light devices.

## Search model (`ai/embed.js`)

```js
import * as embed from '../ai/embed.js'
await embed.load({ onProgress, signal })                  // via consentCard({ kind: 'embedder' })
const [q] = await embed.embed([question], { query: true }) // adds bge's query prefix
const vecs = await embed.embed(chunks)                     // passages: no prefix
embed.cosine(q, vecs[0])                                   // vectors are normalized
```

Runs on WASM (no WebGPU needed), so live search works on every device.

## Tokenizer (`ai/tokenizer.js`)

```js
import * as tok from '../ai/tokenizer.js'
await tok.load('qwen')                // via consentCard({ kind: 'tokenizer' }); ~7 MB
tok.tokenize(text)  // { tokens: [{ ids, text }], count, chars, words, vocab }; emoji/accents grouped, no "�"
tok.encode(text), tok.decode(ids), tok.countTokens(text)
```

It's the tokenizer of the Qwen chat models (Qwen2.5 and Qwen3 share it), so its counts match the models the lessons run.

## Live, replay and record (`ai/replay.js`)

Write the lesson as a stream of events drawn by one `render()` function, so live and recorded runs look identical.

```js
import { createSession, replayMissing } from '../ai/replay.js'
const session = createSession({ slug: 'rag', render, recordBar: someDiv })  // recordBar: shown in ?record mode

function render(ev, { mode, meta }) {        // mode 'live' | 'replay'; meta.modelLabel for the badge
  if (ev.type === 'prompt') promptView.set(ev.text)
  if (ev.type === 'token') bubble.append(ev.text)
}

// live
const emit = session.startLive({ example: 'battery-life', model: llm.current().key, input: { question } })
emit('prompt', { text: prompt })
await llm.chat(messages, { onToken: (d) => emit('token', { text: d }) })
session.endLive()

// replay
const meta = await session.play('battery-life')   // or { model: 'local' }, { speed: 2 }
if (!meta) main.append(replayMissing({ canGoLive }))
await session.available('battery-life')            // [{ model, modelLabel, device }]
```

- Events are plain JSON (`{ t, type, ...data }`). Put everything the renderer needs in them (prompt, rankings, raw output).
- `?record` on any lesson: run an example live, click "Save recording", put the file in `public/edu/replays/<slug>/`.
  File name `<example>.<model>.json`; `model` is a key from `CHAT_MODELS`, or `local` for Kevin's big local model.
- Always label a replay with the model that made it (`meta.modelLabel`, `meta.device`). A 35B replay must never pass for what the browser does.

## Rules

1. **Never fabricate model output.** No hand-written "example answers". If there's no recording, say so
   (`replayMissing()`) and offer live mode; without WebGPU, explain why live isn't possible.
2. **Lazy-load AI.** Never import `@wllama/wllama` or `@huggingface/transformers` directly; go through
   `llm.js` / `embed.js` / `tokenizer.js`, which import them only after a click. A replay-only visit loads none of it.
3. **Nothing the visitor types leaves the device.** No fetches with their text, no analytics, no URL params.
4. **Ask before every download** with the consent card, including small ones, and keep its source info accurate.
5. **Tags** (`needs` in `lessons.js`): `none` (pure JS), `tokenizer`, `embedder`, `model`.
6. **No `style=""` or inline scripts** (CSP). Mobile first: test at 375 px wide.
7. Voice: short, plain, friendly. Explain what each step shows, like the local CrackedGPT lessons.
8. **Every free-text model answer goes through the output filter** (`ai/output-filter.js`, word lists in
   `ai/output-filter-words.js`): check the prompt with `promptBlocked()`, stream with `streamGuard()` / `modelText(el, t, { partial: true })`,
   show the final text with `aiText()` / `modelText()`. Cap visitor input with `clampInput()` (2000 characters).
9. **Every model-chosen tool call is validated in code** with `validate()` / `validationMessage()` (`ai/validate-args.js`)
   against its schema, and tools stay simulated: no real network, files or storage. SQL goes through `lessons/sql-guard.js`.
10. **No live links or images from model text.** Show URLs as text; the data-leaks lesson only shows what *would* be fetched.

## Caveats

- WebGPU support varies (Firefox especially). The consent card detects it and handles "no WebGPU".
- The production build also emits a hashed copy of the ONNX Runtime .wasm into `assets/` (referenced inside
  ONNX Runtime's bundle; 14 MB, under the limit). At run time the copy in `/ort/` is the one used.
- Chat models are stored by wllama in OPFS (folder `cache`), not Cache Storage.
- ONNX Runtime uses the plain WASM build (aliased in `vite.config.js`) because the WebGPU build's .wasm is over
  Cloudflare's 25 MiB limit. The embedder doesn't need WebGPU.
- `scripts/copy-runtime.mjs` runs before `dev` and `build` and copies `wllama.wasm`, the wllama compat build
  (`public/wllama/compat/`, used by browsers without JSPI/relaxed SIMD such as Safari) and ONNX Runtime's .wasm from
  node_modules into `public/`. It fails on a version mismatch. Nothing is loaded from a CDN at run time.
- Every downloaded file has a `sha256` + `bytes` in `models.config.js`. wllama files are hashed in the worker after
  download (marker in OPFS `edu-verified/` skips the re-hash while name/size/lastModified match); Transformers.js files
  are hashed as they stream and again when read from the cache. A mismatch deletes the file and throws kind `integrity`.
  A Transformers.js file that isn't listed in `files` is blocked.

## Before changing a pinned model or runtime version

1. **Model file:** take the new commit from the maker's own repo (Qwen/, BAAI/; never a third-party conversion), read the
   license on that commit, then update `rev`, `bytes` and `sha256` in `models.config.js`. Get the sha256 from
   `https://huggingface.co/api/models/<repo>/paths-info/<rev>` (LFS oid) **and** confirm it by hashing the real file
   (`curl -sL <resolve url> | shasum -a 256`). For Transformers.js models, list every fetched file in `files`.
2. **Runtime (wllama, wllama-compat, transformers, onnxruntime-web):** exact versions only in `package.json`, `npm install`,
   check the release notes for new CDN defaults (wllama's `setCompat`, ORT `wasmPaths`), then `npm run build` (the copy
   script must pass) and look at the network tab: only this site, huggingface.co and *.hf.co.
3. **Run the checks:** `node scripts/edu-tests/run.mjs` and `node scripts/edu-tests/sha256.test.mjs`, then re-run every
   lesson live on the production build (`npm run build`, `wrangler pages dev dist`) with zero CSP / Trusted Types errors in
   the console and `crossOriginIsolated === true` on /education/.
4. **Home page:** if the inline `<script>` or `<style>` in `index.html` changed (or Vite minifies differently), recompute
   their sha256 from `dist/index.html` and update the `/*` CSP in `public/_headers`.
5. `npm audit` and read anything new.
6. **New lesson text:** the filter sweep in `run.mjs` must still report 0 hits on the site's own strings.
