/* Back links: return to the exact page (and scroll spot) people came from ---- */
// Came from somewhere on this site? Go back in history so the home page restores where they were.
// Came from Instagram, Google or a fresh tab? The plain href="/" takes them to the home page.

export function wireBackLinks() {
  document.querySelectorAll('[data-back]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
      let fromHere = false
      try {
        const ref = document.referrer && new URL(document.referrer)
        fromHere = !!ref && ref.origin === location.origin && ref.pathname !== location.pathname
      } catch (err) {}
      if (fromHere && history.length > 1) {
        e.preventDefault()
        history.back()
      }
    })
  })
}
