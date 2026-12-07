// Visual language shared by the 3D world and the DOM overlay: one colour per protocol layer,
// one per chapter, one accent per machine.

export const LAYER_COLORS = {
  Ethernet: '#d29a6c',
  ARP: '#e9c46a',
  IPv4: '#ff8a3d',
  UDP: '#f08fa0',
  TCP: '#e5534b',
  TLS: '#7fd18b',
  DNS: '#c5d86d',
  'HTTP/2': '#f6c9a4',
}
export const LAYER_SHORT = { Ethernet: 'ETH', ARP: 'ARP', IPv4: 'IPv4', UDP: 'UDP', TCP: 'TCP', TLS: 'TLS', DNS: 'DNS', 'HTTP/2': 'H2' }
export const LAYER_SLUG = { Ethernet: 'eth', ARP: 'arp', IPv4: 'ip', UDP: 'udp', TCP: 'tcp', TLS: 'tls', DNS: 'dns', 'HTTP/2': 'h2' }

export const OSI_NAMES = { L2: 'Data link', L3: 'Network', L4: 'Transport', L6: 'Presentation', L7: 'Application' }

export const CHAPTER_COLORS = {
  Browser: '#f1ece5',
  DNS: '#c5d86d',
  'Local network': '#d29a6c',
  Internet: '#ff8a3d',
  Connection: '#e5534b',
  Security: '#7fd18b',
  HTTP: '#f6c9a4',
  Server: '#e9c46a',
}
export const chapterColor = (c) => CHAPTER_COLORS[c] ?? '#d29a6c'

export const NODE_ACCENT = {
  laptop: '#f1ece5',
  router: '#d29a6c',
  isp: '#ff8a3d',
  ixp: '#e9c46a',
  resolver: '#7fd18b',
  root: '#c5d86d',
  tld: '#d6e08f',
  auth: '#e3e9ad',
  edge: '#f07a52',
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// The site's Content-Security-Policy has no 'unsafe-inline' for styles, so style="..." attributes written
// into innerHTML are blocked. Templates write data-css="..." instead; call this right after injecting the
// markup to apply it through the CSSOM, which the CSP allows.
export function applyInlineStyles(root) {
  for (const n of root.querySelectorAll('[data-css]')) {
    n.style.cssText = n.dataset.css
    n.removeAttribute('data-css')
  }
}
