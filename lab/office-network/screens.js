// What every screen in the office is showing, drawn into canvas textures. Each person's monitor shows the app
// they are actually using (Ledgerly, the bank, the file share, a spreadsheet, mail) and, when the network breaks,
// the exact error that person would be staring at. Pure 2D canvas; no DOM.

const F = { sans: 'Inter Tight, system-ui, sans-serif', mono: 'JetBrains Mono, ui-monospace, monospace' }
const OK = '#2fbf71', WARN = '#f0a93b', BAD = '#ef5446'

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }
function text(ctx, s, x, y, size, color, weight = 500, font = F.sans, align = 'left') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(s, x, y); ctx.textAlign = 'left'
}
function bars(ctx, x, y, w, h, n, color, seed = 1) {
  for (let i = 0; i < n; i++) {
    const v = 0.3 + (((seed * 9301 + i * 49297) % 233280) / 233280) * 0.7
    ctx.fillStyle = color
    ctx.fillRect(x + (i * w) / n + 2, y + h - h * v, w / n - 4, h * v)
  }
}

// ---------------- desktop chrome ----------------
function wallpaper(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#1d2b45'); g.addColorStop(0.55, '#2c4867'); g.addColorStop(1, '#b9875f')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
}
function netGlyph(ctx, x, y, s, state, wifi) {
  const col = state === 'ok' ? '#e8eef6' : state === 'warn' ? WARN : BAD
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.14)
  if (wifi) {
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(x, y + s * 0.45, i * s * 0.22, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke() }
  } else {
    ctx.strokeRect(x - s * 0.4, y - s * 0.35, s * 0.8, s * 0.55); ctx.beginPath(); ctx.moveTo(x, y + s * 0.2); ctx.lineTo(x, y + s * 0.42); ctx.stroke()
  }
  if (state !== 'ok') {
    ctx.fillStyle = state === 'warn' ? WARN : BAD
    ctx.beginPath(); ctx.arc(x + s * 0.38, y + s * 0.3, s * 0.24, 0, 7); ctx.fill()
    ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1.2, s * 0.08)
    ctx.beginPath(); ctx.moveTo(x + s * 0.28, y + s * 0.2); ctx.lineTo(x + s * 0.48, y + s * 0.4); ctx.moveTo(x + s * 0.48, y + s * 0.2); ctx.lineTo(x + s * 0.28, y + s * 0.4); ctx.stroke()
  }
}
function taskbar(ctx, w, h, v) {
  const tb = Math.round(h * 0.075)
  ctx.fillStyle = 'rgb(16 20 28 / 0.92)'; ctx.fillRect(0, h - tb, w, tb)
  // start + pinned apps
  ctx.fillStyle = '#5aa9ff'; rr(ctx, 12, h - tb + tb * 0.22, tb * 0.56, tb * 0.56, 4); ctx.fill()
  const apps = ['#e8a33d', '#2f7de1', '#2fbf71', '#9b6cf0']
  apps.forEach((c, i) => { ctx.fillStyle = c; rr(ctx, 26 + tb * 0.56 + i * tb * 0.8, h - tb + tb * 0.26, tb * 0.48, tb * 0.48, 3); ctx.fill() })
  netGlyph(ctx, w - tb * 2.6, h - tb * 0.55, tb * 0.55, v.net, v.wifi)
  text(ctx, v.clock ?? '09:41', w - 12, h - tb * 0.34, tb * 0.36, '#dfe6ef', 500, F.sans, 'right')
  return tb
}
/** A window with a title bar; returns the content rect. */
function win(ctx, x, y, w, h, title, accent = '#f4f5f7') {
  ctx.save()
  ctx.shadowColor = 'rgb(0 0 0 / 0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6
  ctx.fillStyle = '#ffffff'; rr(ctx, x, y, w, h, 8); ctx.fill()
  ctx.restore()
  ctx.fillStyle = accent; rr(ctx, x, y, w, 30, [8, 8, 0, 0]); ctx.fill()
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 16 + i * 16, y + 15, 5, 0, 7); ctx.fill() })
  text(ctx, title, x + w / 2, y + 20, 13, '#4a5160', 600, F.sans, 'center')
  return { x, y: y + 30, w, h: h - 30 }
}
/** Browser window with a tab and a URL bar. */
function browser(ctx, x, y, w, h, url, tab) {
  const r = win(ctx, x, y, w, h, tab, '#eceef2')
  ctx.fillStyle = '#f7f8fa'; ctx.fillRect(r.x, r.y, r.w, 32)
  ctx.fillStyle = '#ffffff'; rr(ctx, r.x + 70, r.y + 6, r.w - 90, 20, 10); ctx.fill()
  ctx.strokeStyle = '#dfe2e8'; ctx.lineWidth = 1; ctx.stroke()
  text(ctx, '⟵  ⟶  ↻', r.x + 10, r.y + 21, 12, '#8a909c', 500)
  text(ctx, url, r.x + 84, r.y + 20, 12, '#3b4250', 500, F.mono)
  return { x: r.x, y: r.y + 32, w: r.w, h: r.h - 32 }
}

// ---------------- apps ----------------
function ledgerly(ctx, r, v) {
  ctx.fillStyle = '#0f3d34'; ctx.fillRect(r.x, r.y, r.w, 34)
  text(ctx, 'Ledgerly', r.x + 14, r.y + 23, 16, '#e7fff6', 700)
  text(ctx, 'Invoices  ·  Bills  ·  Reports  ·  Payroll', r.x + 110, r.y + 22, 12, '#9fd9c4', 500)
  ctx.fillStyle = '#f3f6f5'; ctx.fillRect(r.x, r.y + 34, 120, r.h - 34)
  ;['Dashboard', 'Invoices', 'Clients', 'Bank feeds', 'Reports', 'VAT'].forEach((s, i) => text(ctx, s, r.x + 14, r.y + 62 + i * 24, 12, i === 1 ? '#0f3d34' : '#6b7480', i === 1 ? 700 : 500))
  const x0 = r.x + 136
  text(ctx, 'Invoices · April', x0, r.y + 62, 16, '#18201e', 700)
  const cols = ['No.', 'Client', 'Due', 'Amount', 'Status']
  const cx = [0, 60, 210, 290, 380]
  cols.forEach((c, i) => text(ctx, c, x0 + cx[i], r.y + 88, 11, '#8a929c', 600))
  const rows = [['0412', 'Harbour Bakery', '30 Apr', '£2,480.00', 'Paid'], ['0413', 'Moss & Pike', '02 May', '£1,150.00', 'Sent'], ['0414', 'Northgate Dental', '04 May', '£3,920.50', 'Draft'], ['0415', 'Larch Studio', '06 May', '£640.00', 'Sent'], ['0416', 'Kiln Coffee', '09 May', '£1,775.25', 'Overdue'], ['0417', 'Avery Joinery', '12 May', '£905.00', 'Draft']]
  rows.forEach((row, j) => {
    const y = r.y + 110 + j * 24
    if (y > r.y + r.h - 10) return
    if (j % 2) { ctx.fillStyle = '#f7f9f8'; ctx.fillRect(x0 - 6, y - 15, r.w - 142, 24) }
    row.forEach((c, i) => {
      if (i === 4) { const col = c === 'Paid' ? '#1f9d62' : c === 'Overdue' ? '#d6453a' : c === 'Draft' ? '#8a929c' : '#2f7de1'; ctx.fillStyle = col + '22'; rr(ctx, x0 + cx[i] - 4, y - 13, 62, 18, 9); ctx.fill(); text(ctx, c, x0 + cx[i] + 4, y, 11, col, 600) }
      else text(ctx, c, x0 + cx[i], y, 12, '#26302d', i === 3 ? 600 : 500, i === 0 || i === 3 ? F.mono : F.sans)
    })
  })
  if (v.cursorRow != null) { ctx.strokeStyle = '#2f7de1'; ctx.lineWidth = 2; ctx.strokeRect(x0 - 6, r.y + 95 + v.cursorRow * 24, r.w - 142, 24) }
}
function bank(ctx, r) {
  ctx.fillStyle = '#10264d'; ctx.fillRect(r.x, r.y, r.w, 38)
  text(ctx, 'NorthBank Business', r.x + 14, r.y + 25, 15, '#ffffff', 700)
  text(ctx, 'Payments  ·  Payroll runs  ·  Statements', r.x + r.w - 14, r.y + 24, 11, '#a9bde0', 500, F.sans, 'right')
  const cards = [['Current account', '£84,212.60'], ['Payroll account', '£41,900.00'], ['Tax reserve', '£18,450.00']]
  const cw = (r.w - 56) / 3
  cards.forEach(([a, b], i) => {
    const x = r.x + 14 + i * (cw + 14)
    ctx.fillStyle = '#f3f6fb'; rr(ctx, x, r.y + 52, cw, 62, 8); ctx.fill()
    text(ctx, a, x + 12, r.y + 74, 11, '#5d6b82', 600)
    text(ctx, b, x + 12, r.y + 100, 17, '#10264d', 700, F.mono)
  })
  text(ctx, 'Payroll run · 28 staff · due Fri', r.x + 14, r.y + 140, 13, '#10264d', 700)
  ctx.fillStyle = '#e8edf6'; ctx.fillRect(r.x + 14, r.y + 150, r.w - 28, 8)
  ctx.fillStyle = '#2f7de1'; ctx.fillRect(r.x + 14, r.y + 150, (r.w - 28) * 0.72, 8)
  bars(ctx, r.x + 14, r.y + 170, r.w - 28, Math.max(20, r.h - 182), 14, '#c9d6ee', 7)
}
function files(ctx, r) {
  ctx.fillStyle = '#f6f7f9'; ctx.fillRect(r.x, r.y, r.w, 30)
  text(ctx, '\\\\files.cedar.lan\\Clients\\2026', r.x + 12, r.y + 20, 12, '#38404d', 500, F.mono)
  ctx.fillStyle = '#f3f4f6'; ctx.fillRect(r.x, r.y + 30, 130, r.h - 30)
  ;['Quick access', 'Desktop', 'Documents', 'Clients (S:)', 'Templates (T:)', 'Scans'].forEach((s, i) => text(ctx, s, r.x + 12, r.y + 56 + i * 22, 12, i === 3 ? '#1f5fbf' : '#5b6370', i === 3 ? 700 : 500))
  const items = ['Avery Joinery', 'Harbour Bakery', 'Kiln Coffee', 'Larch Studio', 'Moss & Pike', 'Northgate Dental', 'Year-end pack.xlsx', 'Engagement letter.docx']
  items.forEach((s, i) => {
    const col = i % 2, row = Math.floor(i / 2)
    const x = r.x + 146 + col * ((r.w - 160) / 2), y = r.y + 50 + row * 34
    if (y > r.y + r.h - 12) return
    const isFile = s.includes('.')
    ctx.fillStyle = isFile ? (s.endsWith('xlsx') ? '#1f9d62' : '#2f7de1') : '#f2b84b'
    rr(ctx, x, y - 14, 20, 16, 3); ctx.fill()
    text(ctx, s, x + 28, y, 12, '#2a313c', 500)
  })
}
function sheet(ctx, r, seed = 3) {
  ctx.fillStyle = '#1f7a4d'; ctx.fillRect(r.x, r.y, r.w, 26)
  text(ctx, 'Year-end pack.xlsx', r.x + 12, r.y + 18, 12, '#e9fff3', 600)
  const cw = 64, rh = 18
  ctx.strokeStyle = '#e3e6ea'; ctx.lineWidth = 1
  for (let y = r.y + 26; y < r.y + r.h; y += rh) { ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke() }
  for (let x = r.x + 30; x < r.x + r.w; x += cw) { ctx.beginPath(); ctx.moveTo(x, r.y + 26); ctx.lineTo(x, r.y + r.h); ctx.stroke() }
  let k = seed
  for (let row = 1; row < (r.h - 26) / rh - 1; row++) {
    for (let c = 0; c < (r.w - 30) / cw - 1; c++) {
      k = (k * 9301 + 49297) % 233280
      if (row === 1) { text(ctx, ['Account', 'Q1', 'Q2', 'Q3', 'Q4', 'Total', 'Var'][c] ?? '', r.x + 34 + c * cw, r.y + 26 + row * rh - 5, 11, '#1b2430', 700); continue }
      if (c === 0) { text(ctx, ['Revenue', 'COGS', 'Wages', 'Rent', 'Software', 'Travel', 'Insurance', 'Utilities', 'Training', 'Misc'][row % 10], r.x + 34, r.y + 26 + row * rh - 5, 11, '#38414d', 500); continue }
      text(ctx, (k % 90000 / 10).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ','), r.x + 34 + c * cw + cw - 10, r.y + 26 + row * rh - 5, 11, '#38414d', 500, F.mono, 'right')
    }
  }
}
function mail(ctx, r) {
  ctx.fillStyle = '#0f5cc0'; ctx.fillRect(r.x, r.y, r.w, 28)
  text(ctx, 'Inbox · reception@cedar.example', r.x + 12, r.y + 19, 12, '#ffffff', 600)
  const msgs = [['Harbour Bakery', 'Re: 10:00 meeting today'], ['Courier', 'Parcel left at front desk'], ['Priya Shah', 'New starter Monday: desk + login'], ['Lakeshore Fibre', 'Your April bill is ready'], ['Moss & Pike', 'Signed engagement letter'], ['Building mgmt', 'Fire alarm test Thursday 11:00']]
  msgs.forEach(([a, b], i) => {
    const y = r.y + 48 + i * 34
    if (y > r.y + r.h - 8) return
    if (i === 0) { ctx.fillStyle = '#eaf2ff'; ctx.fillRect(r.x, y - 18, r.w, 34) }
    text(ctx, a, r.x + 14, y, 12, '#18202c', i < 2 ? 700 : 500)
    text(ctx, b, r.x + 14, y + 13, 11, '#6b7380', 500)
  })
}
function news(ctx, r) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h)
  text(ctx, 'The Daily Ledger', r.x + 10, r.y + 22, 14, '#111', 700)
  ctx.fillStyle = '#c9b49a'; ctx.fillRect(r.x + 10, r.y + 32, r.w - 20, r.h * 0.28)
  for (let i = 0; i < 7; i++) { ctx.fillStyle = '#d8dbe0'; ctx.fillRect(r.x + 10, r.y + 44 + r.h * 0.28 + i * 14, (r.w - 20) * (i % 3 === 2 ? 0.6 : 0.95), 7) }
}
function slides(ctx, w, h) {
  ctx.fillStyle = '#f8f6f2'; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#1d3b33'; ctx.fillRect(0, 0, w, 6)
  text(ctx, 'Harbour Bakery · year-end review', 32, 54, 30, '#1b1f1d', 700)
  text(ctx, 'Revenue up 18% · margin steady at 31%', 32, 88, 18, '#5d675f', 500)
  bars(ctx, 40, 120, w * 0.55, h - 160, 8, '#2f7d64', 11)
  ctx.strokeStyle = '#c9c2b6'; ctx.beginPath(); ctx.moveTo(40, h - 40); ctx.lineTo(40 + w * 0.55, h - 40); ctx.stroke()
  ;['Cash flow healthy', 'VAT return filed', 'Payroll: 9 staff', 'Next: Q2 forecast'].forEach((s, i) => { ctx.fillStyle = '#2f7d64'; ctx.beginPath(); ctx.arc(w * 0.66, 140 + i * 40, 5, 0, 7); ctx.fill(); text(ctx, s, w * 0.66 + 16, 146 + i * 40, 17, '#26302b', 500) })
  text(ctx, 'Cedar & Co.', w - 24, h - 18, 13, '#8a8f88', 600, F.sans, 'right')
}

// ---------------- errors ----------------
function browserError(ctx, r, e) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h)
  const cx = r.x + r.w * 0.16, cy = r.y + r.h * 0.22
  ctx.fillStyle = '#9aa0a6'; rr(ctx, cx, cy, 34, 30, 4); ctx.fill()
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + 6, cy + 9, 22, 3); ctx.fillRect(cx + 6, cy + 16, 14, 3)
  text(ctx, e.title, cx, cy + 66, Math.min(24, r.w / 18), '#202124', 600)
  wrap(ctx, e.detail, cx, cy + 94, r.w * 0.68, 13, '#5f6368', 18)
  text(ctx, e.code ?? '', cx, r.y + r.h - 22, 11, '#80868b', 500, F.mono)
}
function dialog(ctx, w, h, e, tb) {
  const dw = Math.min(380, w * 0.7), dh = 150
  const x = (w - dw) / 2, y = (h - tb - dh) / 2
  const r = win(ctx, x, y, dw, dh, e.app ?? 'Network error')
  ctx.fillStyle = BAD; ctx.beginPath(); ctx.arc(r.x + 30, r.y + 32, 13, 0, 7); ctx.fill()
  text(ctx, '!', r.x + 30, r.y + 38, 16, '#fff', 800, F.sans, 'center')
  text(ctx, e.title, r.x + 54, r.y + 30, 14, '#1d2129', 700)
  wrap(ctx, e.detail, r.x + 54, r.y + 50, r.w - 70, 12, '#5a616d', 16)
  if (e.code) text(ctx, e.code, r.x + 54, r.y + r.h - 14, 10, '#8a909c', 500, F.mono)
}
function toastCard(ctx, w, h, tb, title, sub, state) {
  const tw = 250, th = 58, x = w - tw - 12, y = h - tb - th - 12
  ctx.fillStyle = 'rgb(28 32 42 / 0.96)'; rr(ctx, x, y, tw, th, 8); ctx.fill()
  ctx.fillStyle = state === 'warn' ? WARN : BAD; ctx.beginPath(); ctx.arc(x + 20, y + 22, 6, 0, 7); ctx.fill()
  text(ctx, title, x + 34, y + 26, 13, '#f2f4f8', 700)
  text(ctx, sub, x + 34, y + 44, 11, '#a5adbb', 500, F.mono)
}
function wrap(ctx, s, x, y, maxW, size, color, lh) {
  ctx.font = `500 ${size}px ${F.sans}`; ctx.fillStyle = color
  let line = '', yy = y
  for (const word of String(s ?? '').split(' ')) {
    const t = line ? line + ' ' + word : word
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = word; yy += lh } else line = t
  }
  if (line) ctx.fillText(line, x, yy)
}

const URL = { ledgerly: 'https://app.ledgerly.example/invoices', bank: 'https://business.northbank.example/payroll', news: 'https://news.example' }
const TAB = { ledgerly: 'Invoices · Ledgerly', bank: 'NorthBank Business', news: 'The Daily Ledger' }

/**
 * Draw a screen. view = { off, app, error:{title,detail,code,app}, net:'ok'|'warn'|'down', wifi, toast:{title,sub}, clock, seed }
 * kind: monitor | laptop | phone | printer | tv
 */
export function drawScreen(s, view) {
  const { ctx, c } = s
  const w = c.width, h = c.height
  ctx.save()
  ctx.clearRect(0, 0, w, h)
  if (view.off) { ctx.fillStyle = '#060709'; ctx.fillRect(0, 0, w, h); ctx.restore(); s.t.needsUpdate = true; return }
  if (s.kind === 'tv') { slides(ctx, w, h); ctx.restore(); s.t.needsUpdate = true; return }
  if (s.kind === 'printer') { printerPanel(ctx, w, h, view); ctx.restore(); s.t.needsUpdate = true; return }
  if (s.kind === 'phone') { phone(ctx, w, h, view); ctx.restore(); s.t.needsUpdate = true; return }

  wallpaper(ctx, w, h)
  const tb = taskbar(ctx, w, h, view)
  const pad = 14
  const area = { x: pad, y: pad, w: w - pad * 2, h: h - tb - pad * 2 }
  const e = view.error
  const app = view.app ?? 'sheet'
  if (app === 'ledgerly' || app === 'bank' || app === 'news') {
    const r = browser(ctx, area.x, area.y, area.w, area.h, URL[app], e ? (e.tab ?? 'Problem loading page') : TAB[app])
    if (e && e.where !== 'dialog') browserError(ctx, r, e)
    else if (app === 'ledgerly') ledgerly(ctx, r, view)
    else if (app === 'bank') bank(ctx, r)
    else news(ctx, r)
  } else if (app === 'files') {
    const r = win(ctx, area.x, area.y, area.w, area.h, 'File Explorer')
    files(ctx, r)
    if (e) dialog(ctx, w, h, { ...e, app: 'Network Error' }, tb)
  } else if (app === 'mail') {
    const r = win(ctx, area.x, area.y, area.w, area.h, 'Mail')
    mail(ctx, r)
  } else {
    const r = win(ctx, area.x, area.y, area.w, area.h, 'Excel')
    sheet(ctx, r, view.seed ?? 3)
  }
  if (e && e.where === 'dialog' && app !== 'files') dialog(ctx, w, h, e, tb)
  if (view.toast) toastCard(ctx, w, h, tb, view.toast.title, view.toast.sub, view.net)
  ctx.restore()
  s.t.needsUpdate = true
}

function phone(ctx, w, h, v) {
  ctx.fillStyle = '#0b0c0f'; ctx.fillRect(0, 0, w, h)
  // status bar
  text(ctx, v.clock ?? '9:41', 14, 20, 13, '#fff', 600)
  netGlyph(ctx, w - 26, 9, 16, v.net, true)
  const r = { x: 6, y: 30, w: w - 12, h: h - 40 }
  ctx.fillStyle = '#f2f2f7'; rr(ctx, r.x, r.y, r.w, 22, 6); ctx.fill()
  text(ctx, v.error ? 'Safari' : 'news.example', r.x + r.w / 2, r.y + 15, 10, '#3a3a3c', 500, F.sans, 'center')
  const body = { x: r.x, y: r.y + 26, w: r.w, h: r.h - 26 }
  if (v.error) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(body.x, body.y, body.w, body.h)
    text(ctx, v.error.title, body.x + body.w / 2, body.y + body.h * 0.4, 12, '#1c1c1e', 700, F.sans, 'center')
    ctx.textAlign = 'left'
    wrap(ctx, v.error.detail, body.x + 10, body.y + body.h * 0.4 + 20, body.w - 20, 10, '#6c6c70', 13)
  } else news(ctx, body)
}

function printerPanel(ctx, w, h, v) {
  ctx.fillStyle = '#10151c'; ctx.fillRect(0, 0, w, h)
  const col = v.net === 'ok' ? OK : v.net === 'warn' ? WARN : BAD
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(24, 26, 8, 0, 7); ctx.fill()
  text(ctx, v.title ?? 'Ready', 42, 33, 20, '#e8eef5', 600)
  text(ctx, v.ip ?? '—', 16, 74, 16, '#9aa6b4', 500, F.mono)
  text(ctx, v.line2 ?? '', 16, 102, 15, '#9aa6b4', 500, F.mono)
  if (v.jobs) text(ctx, `${v.jobs} job${v.jobs > 1 ? 's' : ''} waiting`, 16, 128, 14, WARN, 600)
}

