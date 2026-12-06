# kevthedev

Personal site for [kevthedev.site](https://kevthedev.site) — Vite + Three.js + GSAP, hosted on Cloudflare Pages.

## Develop

```bash
npm install
npm run dev          # Vite dev server (no /api/contact)
```

The contact form posts to Web3Forms; its public access key is in `src/contact.js`.

## Structure

- `index.html` — page markup: film, digital terrain, and content sections
- `src/film.js` — scroll-scrubbed opening film (WebP frame sequence on a canvas)
- `src/digital.js` — Three.js terrain: snow → points → wireframe mountains + red route
- `src/sections.js` — GSAP reveals, nav state, hobbies/process line animations
- `src/contact.js` — contact form, sent via Web3Forms to the address set on the Web3Forms key
- `src/catalog.js` — the list of every free guide and lesson; feeds the JSON-LD and the WebMCP tools
- `src/webmcp-resources.js` — WebMCP tools on every page (list / search / get / open free resources)
- `src/webmcp.js` — home-page WebMCP tools (profile, services, work, contact) plus the resource tools
- `vite.config.js` `seo()` plugin — writes schema.org JSON-LD (all marked free), social tags and a no-JS lesson summary into every page at build time
- `public/llms.txt`, `robots.txt`, `sitemap.xml` — crawler and AI-agent summaries (AI crawlers explicitly allowed)
- `public/film/` — generated film frames (`lg` 16:9 desktop, `sm` 9:16 phones)
- `public/img/` — section imagery
- `scripts/build-film.sh` — rebuilds `public/film/` from the approved clips in `raw/video/v1`
- `raw/film-manifest.md` — Higgsfield job IDs for every keyframe and clip

`raw/reference/`, `raw/keyframes/` and `raw/video/` are git-ignored (personal photos
and large generated media).

## Deploy

Cloudflare Pages builds `main` automatically: build command `npm run build`, output `dist`.
`www.kevthedev.site` 301-redirects to `kevthedev.site` via a zone Redirect Rule.
