/* What can this device run? WebGPU, shader-f16, memory hints and screen size -> a tier.
   Cheap: no AI library is loaded here. The result is cached for the page. */

import { TIERS } from './models.config.js'

let cached = null
let pending = null
const TIER_KEY = 'edu-tier'

/**
 * @returns {Promise<{webgpu:boolean, f16:boolean, mobile:boolean, deviceMemory:number|null,
 *   maxBufferMB:number|null, adapter:string, tier:'full'|'standard'|'light'|'replay', autoTier:string, reason:string,
 *   crossOriginIsolated:boolean, cores:number|null}>}
 */
export function detect() {
  // Cache the promise, not the result, so concurrent callers share one object.
  return (pending ??= probe())
}

async function probe() {
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || // iPadOS pretends to be a Mac
    Math.min(screen.width, screen.height) < 600
  const deviceMemory = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null
  const out = { webgpu: false, f16: false, mobile, deviceMemory, maxBufferMB: null, adapter: '', tier: 'replay', autoTier: 'replay', reason: '',
    // Multithreaded WebAssembly (wllama uses up to hardwareConcurrency / 2 threads) needs a
    // cross-origin isolated page (COOP + COEP headers); without it the chat model runs on one thread.
    crossOriginIsolated: !!globalThis.crossOriginIsolated, cores: navigator.hardwareConcurrency || null }

  if (!('gpu' in navigator)) {
    out.reason = "This browser doesn't support WebGPU, which the chat models need."
    return (cached = out)
  }
  let adapter = null
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  } catch {}
  if (!adapter) {
    out.reason = "This browser has WebGPU switched off or blocked for this device's graphics chip."
    return (cached = out)
  }
  out.webgpu = true
  out.f16 = adapter.features.has('shader-f16')
  out.maxBufferMB = Math.round(adapter.limits.maxBufferSize / 2 ** 20)
  try {
    const info = adapter.info || (await adapter.requestAdapterInfo?.())
    out.adapter = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ')
  } catch {}

  let tier = 'standard'
  if (mobile) tier = 'light'
  else if (deviceMemory !== null && deviceMemory <= 4) tier = 'light'
  else if (out.maxBufferMB !== null && out.maxBufferMB < 1024) tier = 'light'
  else if (/apple|nvidia|amd|ati/i.test(out.adapter) && (deviceMemory === null || deviceMemory >= 8) && out.maxBufferMB >= 2048) tier = 'full'
  // Apple Silicon reports no deviceMemory in Safari; its unified memory handles the Full tier well.
  // autoTier is the biggest model this device should handle. Lessons still start on Light
  // (smallest download); visitors can pick a bigger one on any download card.
  out.autoTier = tier
  out.tier = getTierOverride() || 'light'
  out.reason = mobile ? 'Phones and tablets get the Light model so the tab has room to breathe.' : ''
  return (cached = out)
}

/** User picked another tier in a dropdown: remember it for every lesson. */
export function setTierOverride(tier) {
  try {
    if (tier && TIERS[tier]) localStorage.setItem(TIER_KEY, tier)
    else localStorage.removeItem(TIER_KEY)
  } catch {}
  if (cached && cached.webgpu) cached.tier = tier && TIERS[tier] ? tier : 'light'
}

export function getTierOverride() {
  try {
    const t = localStorage.getItem(TIER_KEY)
    return t && TIERS[t] ? t : null
  } catch {
    return null
  }
}
