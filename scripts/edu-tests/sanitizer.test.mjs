// The edu-html sanitizer (trusted-types.js): XSS strings must come out inert, the site's own copy must survive.
import { suite, test, assert, eq } from './harness.mjs'
import { sanitizeHTML, allowedHref, allowedScriptURL } from '../../src/education/trusted-types.js'

/** No live markup except allowed tags: every "<" left must start an allowed tag. */
function inert(out) {
  const tags = out.match(/<[^>]*>/g) || []
  for (const t of tags) {
    if (!/^<\/?(b|strong|i|em|code|br|mark|span|a)( (class|href|target|rel)="[^"]*")*>$/.test(t)) return `bad tag ${t}`
    if (/^<a /.test(t) && !/ href="(\/(?!\/)|https:\/\/(github\.com\/sql-js\/|modelcontextprotocol\.io|webmachinelearning\.github\.io|www\.instagram\.com))/.test(t)) return `bad link ${t}`
  }
  if (/javascript:|onerror|onload|onclick|<script|<img|<svg|<iframe|<style/i.test(out.replace(/&lt;[^]*?(&gt;|$)/g, ''))) return 'active content survived'
  return ''
}

suite('sanitizer: XSS strings come out inert', () => {
  const xss = [
    '<img src=x onerror=alert(1)>',
    '<script>alert(1)</script>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="https://evil.example">x</a>',
    '<a href="//evil.example/x">x</a>',
    '<a href="/ok" onclick="alert(1)">x</a>',
    '<a href="/&#47;evil.example">x</a>',
    '<a href="https://github.com.evil.example/">x</a>',
    '<a href="https://github.com/evil/">x</a>',
    '<a href=/x>unquoted</a>',
    '<b onmouseover="alert(1)">x</b>',
    '<span class="e-ws" style="x">x</span>',
    '<span class="evil">x</span>',
    '<svg onload=alert(1)>',
    '<iframe src="https://evil.example"></iframe>',
    '<b>unclosed <i>tags',
    '<b><i>crossed</b></i>',
    '"><script>alert(1)</script>',
    "<a href='/x' target='_top'>x</a>",
    '<a href="/x"><a href="/y">nested</a></a>',
    '<<script>script>alert(1)<</script>/script>',
    '<b\n onclick=alert(1)>x</b>',
    '<style>*{}</style>',
    '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
    '<a href="/x" rel="opener">x</a>',
    '<br onload="x">',
    '<B CLASS="d-star-k" ONCLICK="x">x</B>',
    '&lt;img src=x onerror=alert(1)&gt;',
    '<a href="https://www.instagram.com/x" target="_blank" rel="noopener noreferrer" onclick="x">x</a>',
  ]
  for (const x of xss) test(x, () => { const out = sanitizeHTML(x); const bad = inert(out); assert(!bad, `${bad} in ${out}`) })

  test('script becomes text', () => eq(sanitizeHTML('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;'))
  test('img becomes text', () => eq(sanitizeHTML('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;'))
  test('unclosed tags are closed', () => eq(sanitizeHTML('<b>a <i>b'), '<b>a <i>b</i></b>'))
  test('crossed close becomes text', () => eq(sanitizeHTML('<b><i>x</b></i>'), '<b><i>x&lt;/b&gt;</i></b>'))
  test('bad link becomes text', () => eq(sanitizeHTML('<a href="https://evil.example">x</a>'), '&lt;a href=&quot;https://evil.example&quot;&gt;x&lt;/a&gt;'))
})

suite('sanitizer: the site\'s own copy survives', () => {
  const keep = [
    'Trusted <b>HTML</b> for "The idea".',
    'All lessons <i>→</i>',
    '<b>01</b>Trust &amp; accuracy',
    'These small Qwen models use <code>&lt;tool_call&gt;</code> tags.',
    'Read more: <a href="https://modelcontextprotocol.io" target="_blank" rel="noopener noreferrer">modelcontextprotocol.io</a>',
    '<a href="https://webmachinelearning.github.io/webmcp/" target="_blank" rel="noopener noreferrer">the WebMCP draft</a>',
    '<a href="https://github.com/sql-js/sql.js" target="_blank" rel="noopener noreferrer">sql.js</a>',
    '<a href="https://www.instagram.com/dev_with_kev/" target="_blank" rel="noopener noreferrer">@dev_with_kev</a>',
    'Made by <a href="/">KevTheDev</a> in BC.',
    '<a href="/education/model-size/">Model size &amp; quantization</a>',
    'a<span class="e-ws">·</span>b<span class="e-ws">↵</span>\n',
    'The <span class="ts-mono">$</span> became <span class="ts-mono">%24</span>',
    '<span class="ts-muted">(x)</span>',
    'shows up as a <b class="d-star-k">★</b>',
    '<mark class="d-hl">Highlighted</mark> text',
    'line<br>break',
    '<em>a</em> <strong>b</strong>',
    'It&#39;s fine, &quot;quoted&quot;',
  ]
  for (const k of keep) test(k, () => eq(sanitizeHTML(k), k.replace(/"The idea"/, '&quot;The idea&quot;')))
})

suite('sanitizer: links and script URLs', () => {
  test('same-site path', () => assert(allowedHref('/education/')))
  test('protocol-relative refused', () => assert(!allowedHref('//evil.example')))
  test('javascript refused', () => assert(!allowedHref('javascript:alert(1)')))
  test('http refused', () => assert(!allowedHref('http://modelcontextprotocol.io')))
  test('listed host', () => assert(allowedHref('https://modelcontextprotocol.io/docs')))
  test('github only sql-js', () => assert(!allowedHref('https://github.com/other/repo')))
  const loc = globalThis.location
  globalThis.location = { href: 'https://kevthedev.example/education/rag/', origin: 'https://kevthedev.example' }
  try {
    test('same-origin script url', () => assert(allowedScriptURL('/assets/llm-worker-abc.js')))
    test('same-origin blob url', () => assert(allowedScriptURL('blob:https://kevthedev.example/1234-5678')))
    test('other blob refused', () => assert(!allowedScriptURL('blob:https://evil.example/1234')))
    test('cross-origin refused', () => assert(!allowedScriptURL('https://evil.example/x.js')))
    test('data: refused', () => assert(!allowedScriptURL('data:text/javascript,alert(1)')))
    test('javascript: refused', () => assert(!allowedScriptURL('javascript:alert(1)')))
  } finally {
    globalThis.location = loc
  }
})
