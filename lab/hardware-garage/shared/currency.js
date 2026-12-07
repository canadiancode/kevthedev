// Display currency. Catalog prices are US dollars; other currencies are converted at fixed,
// approximate rates (mid-2026). Local shelf prices also carry VAT/GST and regional pricing.
export const CURRENCIES = [
  { code: 'USD', label: 'US dollar', rate: 1 },
  { code: 'CAD', label: 'Canadian dollar', rate: 1.37 },
  { code: 'EUR', label: 'Euro', rate: 0.86 },
  { code: 'GBP', label: 'British pound', rate: 0.74 },
  { code: 'AUD', label: 'Australian dollar', rate: 1.53 },
  { code: 'NZD', label: 'New Zealand dollar', rate: 1.68 },
  { code: 'JPY', label: 'Japanese yen', rate: 147 },
  { code: 'CHF', label: 'Swiss franc', rate: 0.8 },
  { code: 'SEK', label: 'Swedish krona', rate: 9.5 },
  { code: 'INR', label: 'Indian rupee', rate: 86 },
  { code: 'MXN', label: 'Mexican peso', rate: 18.6 },
  { code: 'BRL', label: 'Brazilian real', rate: 5.5 },
]

const KEY = 'hg.currency'
const byRegion = { CA: 'CAD', GB: 'GBP', UK: 'GBP', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CH: 'CHF', SE: 'SEK', IN: 'INR', MX: 'MXN', BR: 'BRL' }
const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK']

function guess() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && CURRENCIES.some((c) => c.code === saved)) return saved
  } catch {}
  const region = (navigator.language || 'en-US').split('-')[1]?.toUpperCase()
  if (EURO.includes(region)) return 'EUR'
  return byRegion[region] || 'USD'
}

let current = CURRENCIES.find((c) => c.code === guess())
const fmtCache = new Map()

export const currency = () => current
export function setCurrency(code) {
  current = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0]
  try { localStorage.setItem(KEY, current.code) } catch {}
}
export function money(usd) {
  const c = current
  if (!fmtCache.has(c.code)) {
    fmtCache.set(c.code, new Intl.NumberFormat(undefined, { style: 'currency', currency: c.code, maximumFractionDigits: 0, minimumFractionDigits: 0 }))
  }
  // Round to a sensible step so converted prices don't look falsely precise
  const v = usd * c.rate
  const step = c.code === 'USD' ? 1 : v > 50000 ? 100 : v > 2000 ? 10 : 1
  return fmtCache.get(c.code).format(Math.round(v / step) * step)
}
