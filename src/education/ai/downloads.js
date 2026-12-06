/* "Your downloads" bar, shown in the footer of /education and every lesson: how much this site has
   stored in the browser, and one button that deletes every downloaded model (chat models, search
   model, tokenizers). Works on its own: it only touches Cache Storage, IndexedDB and the private file
   storage (OPFS, where the chat models live), so the hub page doesn't load any AI code just to show it.

   import { downloadsBar } from './ai/downloads.js'
   footer.append(downloadsBar()) */

import './downloads.css'
import { VERIFIED_DIR } from './sha256.js'

const isOurs = (name) => name.startsWith('webllm') || name === 'transformers-cache'

/** The chat models' folder in the browser's private file storage (OPFS), or null. */
async function chatModelDir() {
  try {
    return await (await navigator.storage.getDirectory()).getDirectoryHandle('cache')
  } catch {
    return null
  }
}

/** Are there any downloaded model files? */
async function hasDownloads() {
  const dir = await chatModelDir()
  if (dir) for await (const _ of dir.keys()) return true
  try {
    for (const name of await caches.keys()) {
      if (!isOurs(name)) continue
      if ((await (await caches.open(name)).keys()).length) return true
    }
  } catch {}
  return false
}

async function usedMB() {
  try {
    const { usage } = await navigator.storage.estimate()
    return usage ? usage / 1e6 : 0
  } catch {
    return 0
  }
}

const fmt = (mb) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.max(1, Math.round(mb))} MB`)

/** Delete every model file this site downloaded. Open lessons need a reload afterwards. */
export async function deleteAllDownloads() {
  // 'cache': the chat models (wllama). VERIFIED_DIR: the "this file matched its SHA-256" markers.
  const root = await navigator.storage.getDirectory().catch(() => null)
  for (const dir of ['cache', VERIFIED_DIR]) {
    try {
      await root?.removeEntry(dir, { recursive: true })
    } catch {}
  }
  const names = await caches.keys().catch(() => [])
  await Promise.all(names.filter(isOurs).map((n) => caches.delete(n)))
  if (indexedDB.databases) {
    const dbs = await indexedDB.databases().catch(() => [])
    await Promise.all(dbs.filter((d) => d.name?.startsWith('webllm')).map((d) => new Promise((done) => {
      const r = indexedDB.deleteDatabase(d.name)
      r.onsuccess = r.onerror = r.onblocked = () => done()
    })))
  }
}

export function downloadsBar() {
  const el = document.createElement('div')
  el.className = 'e-dl'
  const text = document.createElement('p')
  text.className = 'e-dl-text'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'e-dl-btn'
  btn.textContent = 'Delete all downloaded models'
  el.append(text, btn)

  async function draw() {
    const any = await hasDownloads()
    const mb = any ? await usedMB() : 0
    text.replaceChildren()
    const b = document.createElement('b')
    b.textContent = 'Your downloads: '
    text.append(b, any
      ? `AI models from these lessons are stored in this browser (about ${fmt(mb)}). They stay on your device and only this site can use them.`
      : 'No AI models stored in this browser. Anything you download in a lesson stays on your device until you delete it here.')
    btn.disabled = !any
  }

  btn.addEventListener('click', async () => {
    if (!confirm('Delete every AI model these lessons downloaded to this browser? You can download them again any time.')) return
    btn.disabled = true
    btn.textContent = 'Deleting…'
    await deleteAllDownloads()
    // Lessons may still have a model loaded in memory: reload so every card starts fresh.
    sessionStorage.setItem('e-dl-deleted', '1')
    location.reload()
  })

  if (sessionStorage.getItem('e-dl-deleted')) {
    sessionStorage.removeItem('e-dl-deleted')
    const done = document.createElement('p')
    done.className = 'e-dl-done'
    done.setAttribute('role', 'status')
    done.textContent = 'Deleted. All downloaded models are gone from this browser.'
    el.append(done)
  }

  draw()
  return el
}
