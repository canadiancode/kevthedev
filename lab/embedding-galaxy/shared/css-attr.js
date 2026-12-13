// The site's Content-Security-Policy blocks inline style="" attributes. The panels are built as HTML strings,
// so their few per-element styles are written as data-css="…" instead, and applied here through the CSSOM
// (el.style), which the policy allows. Import once per page, before anything renders.
const apply = (el) => { el.style.cssText += ';' + el.getAttribute('data-css'); el.removeAttribute('data-css') }
const scan = (node) => {
  if (node.nodeType !== 1) return
  if (node.hasAttribute('data-css')) apply(node)
  for (const el of node.querySelectorAll('[data-css]')) apply(el)
}
new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) scan(n) })
  .observe(document.documentElement, { childList: true, subtree: true })
scan(document.documentElement)
