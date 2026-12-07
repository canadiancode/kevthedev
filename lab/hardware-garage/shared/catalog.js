// Hardware Garage — parts catalog.
// Prices are US dollars from the maker or a named source (see each part's `src`), checked December 2026.
// Bandwidth / VRAM / TDP / slot widths are the published specs for each part.

export const CATEGORIES = [
  { id: 'case', label: 'Chassis', short: 'Case' },
  { id: 'board', label: 'Motherboard', short: 'Board' },
  { id: 'cpu', label: 'Processor', short: 'CPU' },
  { id: 'cooler', label: 'Cooling', short: 'Cooler' },
  { id: 'ram', label: 'Memory', short: 'RAM' },
  { id: 'gpu', label: 'Graphics', short: 'GPU' },
  { id: 'storage', label: 'Storage', short: 'SSD' },
  { id: 'psu', label: 'Power', short: 'PSU' },
]

// Every part is a real product. `url` is the maker's own product page; `src` says what the price is.
export const CASES = [
  {
    id: 'mid', name: 'Lian Li LANCOOL 216', tier: 1, price: 129, src: 'street', url: 'https://lian-li.com/product/lancool-216/',
    slots: 7, maxGpuCm: 39.2, coolerMm: 180, boards: ['ATX'], radiators: [240, 360],
    dims: { w: 4.6, h: 4.8, d: 2.3 }, front: 'mesh', fans: 3,
    blurb: 'Mesh front with two 160 mm intakes. 360 mm radiator up top, cards to 392 mm.',
  },
  {
    id: 'full', name: 'Lian Li O11 Dynamic EVO XL', tier: 2, price: 230, src: 'launch MSRP', url: 'https://lian-li.com/product/o11-dynamic-evo-xl/',
    slots: 8, maxGpuCm: 46, coolerMm: 167, boards: ['ATX', 'E-ATX'], radiators: [240, 360, 420],
    dims: { w: 5.2, h: 5.6, d: 2.5 }, front: 'glass', fans: 3,
    blurb: 'Panoramic glass, 420 mm radiators on top, side or bottom, eight slots.',
  },
  {
    id: 'ws', name: 'Phanteks Enthoo Pro 2 Server', tier: 3, price: 288, src: 'street', url: 'https://phanteks.com/product/enthoo-pro-2-server-edition-tg/',
    slots: 11, maxGpuCm: 50.3, coolerMm: 185, boards: ['ATX', 'E-ATX', 'CEB', 'EEB'], radiators: [240, 360, 420],
    dims: { w: 5.8, h: 6.2, d: 2.75 }, front: 'mesh', fans: 4,
    blurb: 'Eleven slots and SSI-EEB support. Built for four-card inference rigs.',
  },
  // ---- more cases (Dec 2026 research). Only top-mounted radiators are modelled. Dims are length × height × width in decimetres.
  { id: 'northxl', name: 'Fractal Design North XL', tier: 1, price: 156, src: 'street (Newegg sale)', url: 'https://www.fractal-design.com/products/cases/north/north-xl/', slots: 7, maxGpuCm: 41.3, coolerMm: 185, boards: ['mATX', 'ATX', 'E-ATX'], radiators: [240, 280, 360],
    dims: { w: 5.03, h: 5.09, d: 2.4 }, front: 'mesh', fans: 3, blurb: 'Walnut slats over mesh. Quiet, big, and very good looking.' },
  { id: 'torrent', name: 'Fractal Design Torrent', tier: 2, price: 205, src: 'street (Newegg)', url: 'https://www.fractal-design.com/products/cases/torrent/torrent/', slots: 7, maxGpuCm: 46.1, coolerMm: 188, boards: ['mATX', 'ATX', 'E-ATX', 'CEB', 'EEB'], radiators: [],
    dims: { w: 5.44, h: 5.3, d: 2.42 }, front: 'mesh', fans: 2, blurb: 'Two 180 mm fans blast the GPUs. No top radiator mount: air coolers here (front radiators are not modelled).' },
  { id: 'meshify2xl', name: 'Fractal Design Meshify 2 XL', tier: 2, price: 220, src: 'street (Newegg)', url: 'https://www.fractal-design.com/products/cases/meshify/meshify-2-xl/', slots: 9, maxGpuCm: 53, coolerMm: 185, boards: ['mATX', 'ATX', 'E-ATX', 'CEB', 'EEB'], radiators: [240, 280, 360, 420],
    dims: { w: 6.0, h: 5.66, d: 2.4 }, front: 'mesh', fans: 2, blurb: 'Nine slots and SSI-EEB for under $250. The budget multi-GPU tower.' },
  { id: 'h9flow', name: 'NZXT H9 Flow', tier: 1, price: 170, src: 'NZXT store', url: 'https://nzxt.com/products/h9-flow', slots: 7, maxGpuCm: 45.9, coolerMm: 165, boards: ['mATX', 'ATX', 'E-ATX'], radiators: [240, 280, 360, 420],
    dims: { w: 4.81, h: 5.06, d: 3.15 }, front: 'glass', fans: 3, blurb: 'Dual-chamber fishbowl. 420 mm on top, cards to 459 mm.' },
  { id: 'c9000d', name: 'Corsair 9000D RGB AIRFLOW', tier: 3, price: 520, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/pc-cases/cc-9011274-ww/9000d-rgb-airflow-super-full-tower-pc-case-white-cc-9011274-ww', slots: 8, maxGpuCm: 40, coolerMm: 180, boards: ['mATX', 'ATX', 'E-ATX', 'EEB'], radiators: [240, 280, 360, 420, 480],
    dims: { w: 6.98, h: 6.98, d: 3.07 }, front: 'mesh', fans: 0, blurb: 'A 37 kg super tower with 480 mm radiators. Corsair’s manual says 400 mm cards, the web page says 580; we use 400.' },
]

export const BOARDS = [
  {
    id: 'b650', name: 'ASUS TUF GAMING B650-PLUS WIFI', tier: 1, price: 184, src: 'street', url: 'https://www.asus.com/us/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b650-plus-wifi/',
    socket: 'AM5', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 0, lanes: 16, gen: 4 }, { pos: 3, lanes: 4, gen: 4 }], m2: 3, w: 2.44, h: 3.05,
    blurb: 'One full-speed Gen 4 x16 slot. The second slot runs at x4 through the chipset.',
  },
  {
    id: 'x870e', name: 'ASUS ProArt X870E-CREATOR WIFI', tier: 2, price: 524, src: 'street', url: 'https://www.asus.com/us/motherboards-components/motherboards/proart/proart-x870e-creator-wifi/',
    socket: 'AM5', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 0, lanes: 8, gen: 5 }, { pos: 3, lanes: 8, gen: 5 }], m2: 4, w: 2.44, h: 3.05,
    blurb: 'Splits the CPU lanes x8/x8 so two GPUs both get Gen 5. Slot 2 drops to x4 if M.2_2 is used.',
  },
  {
    id: 'z890', name: 'ASUS ProArt Z890-CREATOR WIFI', tier: 2, price: 490, src: 'street', url: 'https://www.asus.com/us/motherboards-components/motherboards/proart/proart-z890-creator-wifi/',
    socket: 'LGA1851', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 0, lanes: 8, gen: 5 }, { pos: 3, lanes: 8, gen: 5 }], m2: 4, w: 2.44, h: 3.05,
    blurb: 'Intel platform. Gen 5 x16 on one card, or x8/x8 across two.',
  },
  {
    id: 'trx50', name: 'ASUS Pro WS TRX50-SAGE WIFI', tier: 3, price: 930, src: 'street', url: 'https://www.asus.com/us/motherboards-components/motherboards/workstation/pro-ws-trx50-sage-wifi/',
    socket: 'sTR5', form: 'CEB', ramType: 'RDIMM', dimms: 4, maxRamGB: 1024, channels: 4,
    pcie: [{ pos: 0, lanes: 16, gen: 5 }, { pos: 2, lanes: 16, gen: 5 }, { pos: 4, lanes: 8, gen: 5 }, { pos: 6, lanes: 16, gen: 4 }], m2: 4, w: 3.05, h: 3.3,
    blurb: 'Four GPU-ready slots and quad-channel registered memory. The real workstation tier.',
  },
  // ---- more boards (Dec 2026 research). Slot positions are read from the makers' manuals, counted in 20.32 mm steps.
  { id: 'b850m', name: 'MSI MAG B850M MORTAR WIFI', tier: 1, price: 259, src: 'street (Newegg seller)', url: 'https://www.msi.com/Motherboard/MAG-B850M-MORTAR-WIFI', socket: 'AM5', form: 'mATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 0, lanes: 16, gen: 5 }, { pos: 3, lanes: 4, gen: 4 }], m2: 3, w: 2.43, h: 2.43, blurb: 'Micro-ATX with Gen 5 x16. The second slot is a short chipset x4.' },
  { id: 'b850-elite', name: 'GIGABYTE B850 AORUS ELITE WIFI7', tier: 1, price: 179, src: 'street (Newegg sale)', url: 'https://www.gigabyte.com/Motherboard/B850-AORUS-ELITE-WIFI7-rev-1x', socket: 'AM5', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 0, lanes: 16, gen: 5 }, { pos: 5, lanes: 1, gen: 3 }, { pos: 6, lanes: 1, gen: 3 }], m2: 3, w: 2.44, h: 3.05, blurb: 'Gen 5 x16 for one card. The lower slots are only x1: fine for a second card with llama.cpp, slow to load.' },
  { id: 'b860-tom', name: 'MSI MAG B860 TOMAHAWK WIFI', tier: 1, price: 205, src: 'street (Newegg)', url: 'https://www.msi.com/Motherboard/MAG-B860-TOMAHAWK-WIFI', socket: 'LGA1851', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 1, lanes: 16, gen: 5 }, { pos: 6, lanes: 4, gen: 4 }], m2: 3, w: 2.44, h: 3.05, blurb: 'Budget Intel. One Gen 5 card plus a chipset x4 slot low down.' },
  { id: 'b850-tom', name: 'MSI MAG B850 TOMAHAWK MAX WIFI', tier: 1, price: 230, src: 'street (Newegg)', url: 'https://www.msi.com/Motherboard/MAG-B850-TOMAHAWK-MAX-WIFI', socket: 'AM5', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 1, lanes: 16, gen: 5 }, { pos: 6, lanes: 4, gen: 4 }], m2: 4, w: 2.44, h: 3.05, blurb: 'Popular mid-range AM5. A second card gets chipset x4 at the bottom.' },
  { id: 'x870e-taichi', name: 'ASRock X870E Taichi', tier: 3, price: 775, src: 'street (Newegg)', url: 'https://www.asrock.com/mb/AMD/X870E%20Taichi/index.asp', socket: 'AM5', form: 'E-ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 2, lanes: 8, gen: 5 }, { pos: 6, lanes: 8, gen: 5 }], m2: 4, w: 2.67, h: 3.05, blurb: 'x8/x8 four slots apart, so two three-slot cards fit. Needs an eight-slot case.' },
  { id: 'x870e-hero', name: 'ASUS ROG CROSSHAIR X870E HERO', tier: 3, price: 570, src: 'street (Newegg)', url: 'https://rog.asus.com/motherboards/rog-crosshair/rog-crosshair-x870e-hero/', socket: 'AM5', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 1, lanes: 8, gen: 5 }, { pos: 5, lanes: 8, gen: 5 }], m2: 5, w: 2.44, h: 3.05, blurb: 'x8/x8 for two big cards. Leave M.2_2 and M.2_3 empty or slot 2 drops out.' },
  { id: 'z890-ace', name: 'MSI MEG Z890 ACE', tier: 3, price: 620, src: 'street (Newegg)', url: 'https://www.msi.com/Motherboard/MEG-Z890-ACE', socket: 'LGA1851', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 1, lanes: 8, gen: 5 }, { pos: 5, lanes: 8, gen: 5 }, { pos: 6, lanes: 4, gen: 4 }], m2: 5, w: 2.44, h: 3.05, blurb: 'The best Intel board for two GPUs: x8/x8, four slots apart.' },
  { id: 'x870e-ace', name: 'MSI MEG X870E ACE MAX', tier: 3, price: 800, src: 'street (Newegg seller)', url: 'https://www.msi.com/Motherboard/MEG-X870E-ACE-MAX', socket: 'AM5', form: 'ATX', ramType: 'DDR5', dimms: 4, maxRamGB: 256, channels: 2,
    pcie: [{ pos: 1, lanes: 8, gen: 5 }, { pos: 5, lanes: 8, gen: 5 }, { pos: 6, lanes: 4, gen: 5 }], m2: 5, w: 2.44, h: 3.05, blurb: 'x8/x8 from the CPU with room for two three-slot cards. The second card overhangs: eight-slot case.' },
  { id: 'trx50-ws', name: 'ASRock TRX50 WS', tier: 3, price: 799, src: 'launch MSRP', url: 'https://www.asrock.com/mb/AMD/TRX50%20WS/index.asp', socket: 'sTR5', form: 'E-ATX', ramType: 'RDIMM', dimms: 4, maxRamGB: 1024, channels: 4,
    pcie: [{ pos: 0, lanes: 16, gen: 5 }, { pos: 3, lanes: 16, gen: 5 }, { pos: 5, lanes: 8, gen: 5 }, { pos: 6, lanes: 8, gen: 4 }], m2: 2, w: 2.77, h: 3.05, blurb: 'Cheaper Threadripper board. Two full x16 slots three apart, two x8 below.' },
  { id: 'wrx90', name: 'ASUS Pro WS WRX90E-SAGE SE', tier: 5, price: 1299, src: 'launch price', url: 'https://www.asus.com/motherboards-components/motherboards/workstation/pro-ws-wrx90e-sage-se/', socket: 'sTR5', proOnly: true, form: 'EEB', ramType: 'RDIMM', dimms: 8, maxRamGB: 2048, channels: 8,
    pcie: [{ pos: 0, lanes: 16, gen: 5 }, { pos: 2, lanes: 16, gen: 5 }, { pos: 4, lanes: 16, gen: 5 }, { pos: 6, lanes: 16, gen: 5 }], m2: 4, w: 3.05, h: 3.3, blurb: 'Seven x16 slots and eight memory channels. Four GPUs in slots 1/3/5/7 at full x16. Threadripper PRO only.' },
]

export const CPUS = [
  { id: 'r5-9600x', name: 'AMD Ryzen 5 9600X', tier: 1, price: 279, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-5-9600x.html', socket: 'AM5', cores: 6, threads: 12, tdp: 65, channels: 2, maxMT: 6000, boost: 5.4, blurb: 'Six fast cores. Plenty when the GPU does the work.' },
  { id: 'r7-9800x3d', name: 'AMD Ryzen 7 9800X3D', tier: 2, price: 479, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9800x3d.html', socket: 'AM5', cores: 8, threads: 16, tdp: 120, channels: 2, maxMT: 6000, boost: 5.2, blurb: 'Big cache, great for gaming on the same box.' },
  { id: 'r9-9950x', name: 'AMD Ryzen 9 9950X', tier: 3, price: 649, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-9-9950x.html', socket: 'AM5', cores: 16, threads: 32, tdp: 170, channels: 2, maxMT: 6000, boost: 5.7, blurb: 'Sixteen cores helps when part of the model spills into system RAM.' },
  { id: 'u9-285k', name: 'Intel Core Ultra 9 285K', tier: 3, price: 644, src: 'Intel RCP', url: 'https://www.intel.com/content/www/us/en/products/sku/241060/intel-core-ultra-9-processor-285k-36m-cache-up-to-5-70-ghz/specifications.html', socket: 'LGA1851', cores: 24, threads: 24, tdp: 250, channels: 2, maxMT: 6400, boost: 5.7, blurb: '24 cores and DDR5-6400 support.' },
  { id: 'tr-9970x', name: 'AMD Ryzen Threadripper 9970X', tier: 4, price: 2499, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/ryzen-threadripper/9000-series/amd-ryzen-threadripper-9970x.html', socket: 'sTR5', cores: 32, threads: 64, tdp: 350, channels: 4, maxMT: 6400, boost: 5.4, blurb: 'Quad-channel memory doubles CPU-side bandwidth for huge MoE models.' },
  // ---- more processors (Dec 2026 research). AMD desktop memory speed is the EXPO sweet spot, not the JEDEC rating.
  { id: 'r5-7600', name: 'AMD Ryzen 5 7600', tier: 1, price: 229, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-5-7600.html', socket: 'AM5', cores: 6, threads: 12, tdp: 65, channels: 2, maxMT: 6000, boost: 5.1, blurb: 'The cheapest way onto AM5. The GPU does the real work anyway.' },
  { id: 'u5-250kp', name: 'Intel Core Ultra 5 250K Plus', tier: 1, price: 219, src: 'Intel RCP', url: 'https://www.intel.com/content/www/us/en/products/sku/245694/intel-core-ultra-5-processor-250k-plus-30m-cache-up-to-5-30-ghz/specifications.html', socket: 'LGA1851', cores: 18, threads: 18, tdp: 159, channels: 2, maxMT: 7200, boost: 5.3, blurb: '18 cores for $219 and official DDR5-7200. The 2026 value pick.' },
  { id: 'r7-9700x', name: 'AMD Ryzen 7 9700X', tier: 1, price: 359, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9700x.html', socket: 'AM5', cores: 8, threads: 16, tdp: 65, channels: 2, maxMT: 6000, boost: 5.5, blurb: 'Eight Zen 5 cores at 65 W. Cool and quiet.' },
  { id: 'u7-270kp', name: 'Intel Core Ultra 7 270K Plus', tier: 2, price: 339, src: 'Intel RCP', url: 'https://www.intel.com/content/www/us/en/products/sku/245692/intel-core-ultra-7-processor-270k-plus-36m-cache-up-to-5-50-ghz/specifications.html', socket: 'LGA1851', cores: 24, threads: 24, tdp: 250, channels: 2, maxMT: 7200, boost: 5.5, blurb: '24 cores and DDR5-7200. Faster RAM helps when layers spill off the GPU.' },
  { id: 'r7-7800x3d', name: 'AMD Ryzen 7 7800X3D', tier: 2, price: 449, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-7-7800x3d.html', socket: 'AM5', cores: 8, threads: 16, tdp: 120, channels: 2, maxMT: 6000, boost: 5.0, blurb: 'Last generation’s gaming king. Worth it used.' },
  { id: 'r9-9900x', name: 'AMD Ryzen 9 9900X', tier: 2, price: 499, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-9-9900x.html', socket: 'AM5', cores: 12, threads: 24, tdp: 120, channels: 2, maxMT: 6000, boost: 5.6, blurb: 'Twelve cores at 120 W. A balanced middle.' },
  { id: 'r7-9850x3d', name: 'AMD Ryzen 7 9850X3D', tier: 2, price: 499, src: 'launch MSRP, approx.', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9850x3d.html', socket: 'AM5', cores: 8, threads: 16, tdp: 120, channels: 2, maxMT: 6000, boost: 5.6, blurb: 'The 2026 refresh of the 9800X3D. Best if this box games too.' },
  { id: 'r9-9950x3d', name: 'AMD Ryzen 9 9950X3D', tier: 3, price: 699, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-9-9950x3d.html', socket: 'AM5', cores: 16, threads: 32, tdp: 170, channels: 2, maxMT: 6000, boost: 5.7, blurb: 'Sixteen cores plus 3D cache. The do-everything desktop chip.' },
  { id: 'tr-9960x', name: 'AMD Ryzen Threadripper 9960X', tier: 4, price: 1499, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/ryzen-threadripper/9000-series/amd-ryzen-threadripper-9960x.html', socket: 'sTR5', cores: 24, threads: 48, tdp: 350, channels: 4, maxMT: 6400, boost: 5.4, blurb: 'The cheapest ticket to quad-channel memory and 80+ PCIe lanes.' },
  { id: 'pro-9975wx', name: 'AMD Threadripper PRO 9975WX', tier: 5, price: 4099, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/workstations/ryzen-threadripper/9000-wx-series/amd-ryzen-threadripper-pro-9975wx.html', socket: 'sTR5', pro: true, cores: 32, threads: 64, tdp: 350, channels: 8, maxMT: 6400, boost: 5.4, blurb: 'Eight memory channels and 128 PCIe 5.0 lanes. Runs at four channels on a TRX50 board.' },
  { id: 'tr-9980x', name: 'AMD Ryzen Threadripper 9980X', tier: 5, price: 4999, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/ryzen-threadripper/9000-series/amd-ryzen-threadripper-9980x.html', socket: 'sTR5', cores: 64, threads: 128, tdp: 350, channels: 4, maxMT: 6400, boost: 5.4, blurb: '64 cores. Great for compiling, but memory channels matter more for LLMs.' },
  { id: 'pro-9985wx', name: 'AMD Threadripper PRO 9985WX', tier: 5, price: 7999, src: 'launch MSRP', url: 'https://www.amd.com/en/products/processors/workstations/ryzen-threadripper/9000-wx-series/amd-ryzen-threadripper-pro-9985wx.html', socket: 'sTR5', pro: true, cores: 64, threads: 128, tdp: 350, channels: 8, maxMT: 6400, boost: 5.4, blurb: '64 cores, eight channels: about 400 GB/s for MoE layers kept in RAM.' },
]

export const COOLERS = [
  { id: 'air', name: 'Noctua NH-D15 G2', tier: 1, price: 150, src: 'MSRP', url: 'https://www.noctua.at/en/products/nh-d15-g2', kind: 'air', heightMm: 168, sockets: ['AM5', 'LGA1851'], rating: 250, rad: 0, noise: 1.0, blurb: 'Dual fin stack, two 140 mm fans. Quiet and never leaks.' },
  { id: 'aio360', name: 'ARCTIC Liquid Freezer III Pro 360', tier: 2, price: 125, src: 'launch MSRP', url: 'https://www.arctic.de/en/Liquid-Freezer-III-Pro-360/ACFRE00180A', kind: 'aio', sockets: ['AM5', 'LGA1851'], rating: 300, rad: 360, noise: 0.85, blurb: 'Three 120 mm fans on a top radiator.' },
  { id: 'aio420', name: 'ARCTIC Liquid Freezer III Pro 420', tier: 3, price: 149, src: 'MSRP', url: 'https://www.arctic.de/en/Liquid-Freezer-III-Pro-420/ACFRE00181A', kind: 'aio', sockets: ['AM5', 'LGA1851'], rating: 400, rad: 420, noise: 0.75, blurb: 'Three 140 mm fans. Overkill for AM5, which is the point.' },
  { id: 'tr-air', name: 'Noctua NH-U14S TR5-SP6', tier: 3, price: 130, src: 'MSRP', url: 'https://www.noctua.at/en/products/nh-u14s-tr5-sp6', kind: 'air', heightMm: 165, sockets: ['sTR5'], rating: 350, rad: 0, noise: 1.1, blurb: 'Full-coverage cold plate for the Threadripper heat spreader.' },
  // ---- more coolers (Dec 2026 research). Ratings marked "est." where the maker publishes none.
  { id: 'pa120se', name: 'Thermalright Peerless Assassin 120 SE', tier: 1, price: 48, src: 'street (Thermalright on Newegg)', url: 'https://www.thermalright.com/product/peerless-assassin-120-se/', kind: 'air', heightMm: 155, sockets: ['AM5', 'LGA1851'], rating: 220, rad: 0, noise: 1.05, blurb: 'The famous $50 dual tower. Punches far above its price (rating est.).' },
  { id: 'drp5', name: 'be quiet! Dark Rock Pro 5', tier: 2, price: 80, src: 'street (Newegg)', url: 'https://www.bequiet.com/en/cpucooler/4466', kind: 'air', heightMm: 168, sockets: ['AM5', 'LGA1851'], rating: 270, rad: 0, noise: 0.85, blurb: 'Black, silent, 270 W rated. Check the case clearance: 168 mm tall.' },
  { id: '4um', name: 'ARCTIC Freezer 4U-M Rev. 2', tier: 2, price: 53, src: 'street (Best Buy)', url: 'https://www.arctic.de/us/Freezer-4U-M-Rev.-2/ACFRE00133B', kind: 'air', heightMm: 145, sockets: ['sTR5'], rating: 350, rad: 0, noise: 1.2, blurb: 'Server-style push-pull tower rated 350 W. Cheap Threadripper cooling.' },
  { id: 'liqtech', name: 'Enermax LIQTECH XTR 360', tier: 4, price: 258, src: 'street (small retailer)', url: 'https://www.enermax.com/en/products/liqtech-xtr-360mm-liquid-cooler', kind: 'aio', sockets: ['sTR5'], rating: 550, rad: 360, noise: 0.95, blurb: 'Rated 550 W with a full-size cold plate. Built for Threadripper.' },
  { id: 'xe360tr5', name: 'SilverStone XE360-TR5', tier: 4, price: 422, src: 'street (Newegg)', url: 'https://www.silverstonetek.com/en/product/info/coolers/xe360_tr5/', kind: 'aio', sockets: ['sTR5'], rating: 400, rad: 360, noise: 1.0, blurb: 'Pump in the radiator, full-coverage block. Loud at full speed (rating est.).' },
  { id: 'aio240', name: 'ARCTIC Liquid Freezer III Pro 240', tier: 1, price: 83, src: 'ARCTIC store', url: 'https://www.arctic.de/us/Liquid-Freezer-III-Pro-240/ACFRE00178A', kind: 'aio', sockets: ['AM5', 'LGA1851'], rating: 250, rad: 240, noise: 0.95, blurb: 'Two 120 mm fans. Plenty for 65–120 W chips (rating est.).' },
  { id: 'nhu12a', name: 'Noctua NH-U12A', tier: 1, price: 100, src: 'launch MSRP', url: 'https://www.noctua.at/en/products/nh-u12a', kind: 'air', heightMm: 158, sockets: ['AM5', 'LGA1851'], rating: 200, rad: 0, noise: 0.9, blurb: 'Compact 120 mm tower that cools like a big one (rating est.).' },
  { id: 'titan360', name: 'Corsair iCUE LINK TITAN II 360 RX', tier: 2, price: 180, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/cpu-coolers/cw-9061037-ww/icue-link-titan-ii-360-rx-rgb-aio-liquid-cpu-cooler-cw-9061037-ww', kind: 'aio', sockets: ['AM5', 'LGA1851'], rating: 300, rad: 360, noise: 0.85, blurb: 'Daisy-chained RGB fans. Needs the iCUE LINK hub (rating est.).' },
  { id: 'kraken360', name: 'NZXT Kraken Elite 360', tier: 3, price: 280, src: 'NZXT store', url: 'https://nzxt.com/products/kraken-360-elite-aio', kind: 'aio', sockets: ['AM5', 'LGA1851'], rating: 300, rad: 360, noise: 0.85, blurb: 'A 2.7-inch LCD on the pump. Show your tok/s on it (rating est.).' },
]

// Memory prices are the makers' own store prices in late 2026, during the DRAM shortage.
export const RAM = [
  { id: 'd5-32', name: 'Corsair Vengeance RGB 32 GB DDR5-6000', tier: 1, price: 510, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/ddr5-ram/cmh32gx5m2e6000c36/vengeance-rgb-32gb-2x16gb-ddr5-dram-6000mt-s-c36-memory-kit-black-cmh32gx5m2e6000c36', type: 'DDR5', gb: 32, sticks: 2, mt: 6000, blurb: '2 × 16 GB, CL36. Fine if the model lives on the GPU.' },
  { id: 'd5-64', name: 'Corsair Vengeance RGB 64 GB DDR5-6000', tier: 2, price: 1314, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/memory/cmh64gx5m2b6000c30/vengeance-rgb-64gb-2x32gb-ddr5-dram-6000mt-s-cl30-memory-kit-black-cmh64gx5m2b6000c30', type: 'DDR5', gb: 64, sticks: 2, mt: 6000, blurb: '2 × 32 GB, CL30. The sweet spot for a single-GPU box.' },
  { id: 'd5-96', name: 'Corsair Vengeance RGB 96 GB DDR5-6400', tier: 2, price: 1596, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/memory/cmh96gx5m2b6400c32/vengeance-rgb-96gb-2x48gb-ddr5-dram-6400mt-s-cl32-memory-kit-black-cmh96gx5m2b6400c32', type: 'DDR5', gb: 96, sticks: 2, mt: 6400, blurb: '2 × 48 GB. Two sticks keep the speed high.' },
  { id: 'd5-128', name: 'Corsair Vengeance RGB 128 GB DDR5-5600', tier: 3, price: 2291, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/memory/cmh128gx5m4b5600c40/vengeance-rgb-128gb-4x32gb-ddr5-dram-5600mt-s-cl40-memory-kit-black-cmh128gx5m4b5600c40', type: 'DDR5', gb: 128, sticks: 4, mt: 5600, blurb: '4 × 32 GB. Four sticks run slower, but you can offload 70B.' },
  { id: 'd5-192', name: 'Corsair Vengeance RGB 192 GB DDR5-5200', tier: 4, price: 3039, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/memory/cmh192gx5m4b5200c38/vengeance-rgb-192gb-4x48gb-ddr5-dram-5200mhz-c38-memory-kit-black-cmh192gx5m4b5200c38', type: 'DDR5', gb: 192, sticks: 4, mt: 5200, blurb: '4 × 48 GB. Enough to load gpt-oss-120b in RAM alone.' },
  { id: 'r5-128', name: 'Kingston Server Premier 4 × 32 GB RDIMM', tier: 4, price: 4200, src: 'street, 4 × $1,050', url: 'https://www.kingston.com/en/memory/server-premier/ddr5-6400mts-ecc-registered-dimm', type: 'RDIMM', gb: 128, sticks: 4, mt: 6400, blurb: 'DDR5-6400 registered ECC, one stick per channel. Threadripper only.' },
  { id: 'r5-256', name: 'Kingston Server Premier 4 × 64 GB RDIMM', tier: 5, price: 9184, src: 'street, 4 × $2,296', url: 'https://www.kingston.com/en/memory/server-premier/ddr5-6400mts-ecc-registered-dimm', type: 'RDIMM', gb: 256, sticks: 4, mt: 6400, blurb: '256 GB quad-channel. With four 96 GB cards, DeepSeek-class models fit.' },
  // ---- more kits (Dec 2026 research). Street prices are US retail, checked Dec 1–6, 2026.
  { id: 'kf-32', name: 'Kingston FURY Beast RGB 32 GB DDR5-6000', tier: 1, price: 600, src: 'street (Amazon seller)', url: 'https://www.kingston.com/en/memory/search?partid=KF560C36BBE2AK2-32', type: 'DDR5', gb: 32, sticks: 2, mt: 6000, blurb: '2 × 16 GB, CL36. The cheapest way into DDR5 right now.' },
  { id: 'gs-32', name: 'G.Skill Flare X5 32 GB DDR5-6000 CL30', tier: 1, price: 660, src: 'street (Newegg)', url: 'https://www.gskill.com/product/165/396/1673491242/F5-6000J3038F16GX2-FX5', type: 'DDR5', gb: 32, sticks: 2, mt: 6000, blurb: '2 × 16 GB, low profile, tight CL30 timings for AM5.' },
  { id: 'kf-48cu', name: 'Kingston FURY Renegade 48 GB DDR5-8400 CUDIMM', tier: 2, price: 950, src: 'street est., often out of stock', url: 'https://www.kingston.com/en/memory/search?partid=KF584CU40RSK2-48', type: 'DDR5', gb: 48, sticks: 2, mt: 8400, cudimm: true, blurb: 'Clocked DIMMs for Core Ultra 200S. Runs at the CPU’s rated speed here; 8400 is an overclock.' },
  { id: 'cd-64', name: 'Corsair Dominator Titanium 64 GB DDR5-6000', tier: 2, price: 1385, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/memory/cmp64gx5m2b6000z30/dominator-titanium-rgb-64gb-2x32gb-ddr5-dram-6000mts-cl30-amd-expo-intel-xmp-memory-kit-grey-cmp64gx5m2b6000z30', type: 'DDR5', gb: 64, sticks: 2, mt: 6000, blurb: '2 × 32 GB, CL30. Premium heat spreaders, same speed as the Vengeance.' },
  { id: 'kf-96', name: 'Kingston FURY Renegade RGB 96 GB DDR5-6000', tier: 3, price: 2400, src: 'street (Newegg)', url: 'https://www.kingston.com/en/memory/search?partid=KF560C32RSAK2-96', type: 'DDR5', gb: 96, sticks: 2, mt: 6000, blurb: '2 × 48 GB, CL32. Two sticks, full speed.' },
  { id: 'gs-128', name: 'G.Skill Trident Z5 Neo RGB 128 GB DDR5-6000', tier: 4, price: 3900, src: 'street (Newegg)', url: 'https://www.gskill.com/product/165/390/1750123589/F5-6000J3444F64GX2-TZ5NR', type: 'DDR5', gb: 128, sticks: 2, mt: 6000, blurb: '128 GB in just two 64 GB sticks, so it keeps full speed. Needs a 2025 or newer BIOS.' },
  { id: 'gs-256', name: 'G.Skill Flare X5 256 GB DDR5-6000', tier: 5, price: 8000, src: 'street (Amazon seller)', url: 'https://www.gskill.com/product/165/396/1750237944/F5-6000J3644D64GX4-FX5', type: 'DDR5', gb: 256, sticks: 4, mt: 6000, blurb: '4 × 64 GB, the most a desktop board takes. Four sticks rarely hold 6000 in practice.' },
  { id: 'mi-r256', name: 'Micron 8 × 32 GB DDR5-6400 RDIMM', tier: 5, price: 14000, src: 'street, 8 × $1,750', url: 'https://www.micron.com/products/memory/dram-modules/rdimm/part-catalog/part-detail/mtc20f2085s1rc64br', type: 'RDIMM', gb: 256, sticks: 8, mt: 6400, blurb: 'Eight channels on Threadripper PRO: twice the CPU-side bandwidth of four sticks.' },
  { id: 'r5-384', name: 'Kingston Server Premier 4 × 96 GB RDIMM', tier: 5, price: 19996, src: 'street, 4 × $4,999', url: 'https://www.kingston.com/en/memory/server-premier/ddr5-6400mts-ecc-registered-dimm', type: 'RDIMM', gb: 384, sticks: 4, mt: 6400, blurb: '384 GB on four channels. 96 GB is the biggest RDIMM you can still order.' },
  { id: 'r5-512', name: 'Kingston Server Premier 8 × 64 GB RDIMM', tier: 5, price: 18368, src: 'street, 8 × $2,296', url: 'https://www.kingston.com/en/memory/server-premier/ddr5-6400mts-ecc-registered-dimm', type: 'RDIMM', gb: 512, sticks: 8, mt: 6400, blurb: '512 GB, eight channels. DeepSeek fits in RAM alone.' },
  { id: 'r5-768', name: 'Kingston Server Premier 8 × 96 GB RDIMM', tier: 5, price: 39992, src: 'street, 8 × $4,999', url: 'https://www.kingston.com/en/memory/server-premier/ddr5-6400mts-ecc-registered-dimm', type: 'RDIMM', gb: 768, sticks: 8, mt: 6400, blurb: '768 GB. The price of a car, in eight sticks.' },
]

// slots = physical width in expansion slots. bw = GB/s. tflops = dense FP16 tensor.
// GPU prices are maker MSRPs; late-2026 street prices often run far higher.
export const GPUS = [
  { id: 'none', name: 'No GPU (CPU only)', tier: 0, price: 0, vram: 0, bw: 0, tdp: 0, slots: 0, lengthCm: 0, tflops: 0, style: 'none', stack: '—', blurb: 'Runs everything from system RAM. Slow, but it works.' },
  { id: 'b580', name: 'Intel Arc B580 12GB', tier: 1, price: 249, src: 'Intel RCP', url: 'https://www.intel.com/content/www/us/en/products/sku/241598/intel-arc-b580-graphics/specifications.html', vram: 12, bw: 456, tdp: 190, slots: 2, lengthCm: 27.2, tflops: 58, style: 'dual', accent: 0x6fb7ff, stack: 'Vulkan / SYCL', blurb: 'Cheapest 12 GB card. Driver support for AI is still catching up.' },
  { id: '5060ti', name: 'NVIDIA RTX 5060 Ti 16GB', tier: 1, price: 429, src: 'MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5060-family/', vram: 16, bw: 448, tdp: 180, slots: 2, lengthCm: 24.0, tflops: 95, style: 'dual', accent: 0x7cff9b, stack: 'CUDA', blurb: '16 GB at an entry price. Runs 14B models comfortably. Partner cards only.' },
  { id: '3090', name: 'NVIDIA RTX 3090 24GB (used)', tier: 2, price: 849, src: 'used market', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3090-3090ti/', vram: 24, bw: 936, tdp: 350, slots: 3, lengthCm: 31.3, tflops: 71, style: 'triple', accent: 0xff8a3d, stack: 'CUDA', blurb: 'The used-market legend. 24 GB of fast memory for the price of a new mid-range card.' },
  { id: '5070ti', name: 'NVIDIA RTX 5070 Ti 16GB', tier: 2, price: 749, src: 'MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/', vram: 16, bw: 896, tdp: 300, slots: 3, lengthCm: 30.4, tflops: 176, style: 'triple', accent: 0x7cff9b, stack: 'CUDA', blurb: 'Fast, but 16 GB caps you at about 14B at good quality.' },
  { id: '7900xtx', name: 'AMD Radeon RX 7900 XTX 24GB', tier: 2, price: 999, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/7000-series/amd-radeon-rx-7900xtx.html', vram: 24, bw: 960, tdp: 355, slots: 2.5, lengthCm: 28.7, tflops: 123, style: 'triple', accent: 0xe5322d, stack: 'ROCm / Vulkan', blurb: '24 GB on AMD. Works with llama.cpp and Ollama, fewer tools than CUDA.' },
  { id: 'r9700', name: 'AMD Radeon AI PRO R9700 32GB', tier: 3, price: 1299, src: 'MSRP', url: 'https://www.amd.com/en/products/graphics/workstations/radeon-ai-pro/ai-9000-series/amd-radeon-ai-pro-r9700.html', vram: 32, bw: 640, tdp: 300, slots: 2, lengthCm: 28.0, tflops: 191, style: 'blower', accent: 0xe5322d, stack: 'ROCm', blurb: '32 GB blower card. Stacks four-wide in a workstation.' },
  { id: '4090', name: 'NVIDIA RTX 4090 24GB', tier: 3, price: 1599, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4090/', vram: 24, bw: 1008, tdp: 450, slots: 3, lengthCm: 30.4, tflops: 165, style: 'founders', accent: 0xffb347, stack: 'CUDA', blurb: 'Still a monster, but three slots wide makes it hard to pair. Discontinued.' },
  { id: '5090', name: 'NVIDIA RTX 5090 32GB', tier: 4, price: 1999, src: 'MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/', vram: 32, bw: 1792, tdp: 575, slots: 2, lengthCm: 30.4, tflops: 419, style: 'founders', accent: 0xd9dde2, stack: 'CUDA', blurb: '32 GB at 1.8 TB/s in a two-slot card. Fastest consumer card for local AI.' },
  { id: 'pro6000q', name: 'NVIDIA RTX PRO 6000 Max-Q 96GB', tier: 5, price: 8900, src: 'partner listing', url: 'https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000-max-q/', vram: 96, bw: 1792, tdp: 300, slots: 2, lengthCm: 26.7, tflops: 400, style: 'blower', accent: 0xd29a6c, stack: 'CUDA', blurb: '96 GB at 300 W in a blower. Four of these is 384 GB of VRAM.' },
  { id: 'pro6000', name: 'NVIDIA RTX PRO 6000 96GB', tier: 5, price: 8435, src: 'street', url: 'https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000/', vram: 96, bw: 1792, tdp: 600, slots: 2, lengthCm: 30.5, tflops: 500, style: 'founders', accent: 0xd29a6c, stack: 'CUDA', blurb: 'Full-power workstation Blackwell. 96 GB, 600 W.' },
  // ---- more cards (Dec 2026 research). Sizes for cards with no reference design are typical partner cards.
  { id: '3060', name: 'NVIDIA RTX 3060 12GB', tier: 1, price: 329, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3060-3060ti/', vram: 12, bw: 360, tdp: 170, slots: 2, lengthCm: 24.2, tflops: 51, style: 'dual', accent: 0x7cff9b, stack: 'CUDA', blurb: 'The classic budget 12 GB card. Avoid the 8 GB version. Discontinued.' },
  { id: 'b570', name: 'Intel Arc B570 10GB', tier: 1, price: 219, src: 'Intel launch MSRP', url: 'https://www.intel.com/content/www/us/en/products/sku/241676/intel-arc-b570-graphics/specifications.html', vram: 10, bw: 380, tdp: 150, slots: 2, lengthCm: 25.0, tflops: 101, style: 'dual', accent: 0x6fb7ff, stack: 'Vulkan / SYCL', blurb: 'Cheapest card here. 10 GB is tight: 7–8B models only.' },
  { id: 'a770', name: 'Intel Arc A770 16GB', tier: 1, price: 349, src: 'launch MSRP', url: 'https://www.intel.com/content/www/us/en/products/sku/229151/intel-arc-a770-graphics-16gb/specifications.html', vram: 16, bw: 560, tdp: 225, slots: 2, lengthCm: 26.7, tflops: 138, style: 'dual', accent: 0x6fb7ff, stack: 'Vulkan / SYCL', blurb: '16 GB and 560 GB/s for little money. Needs Resizable BAR. Discontinued.' },
  { id: '9060xt', name: 'AMD Radeon RX 9060 XT 16GB', tier: 1, price: 349, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9060xt.html', vram: 16, bw: 320, tdp: 160, slots: 2, lengthCm: 24.0, tflops: 103, style: 'dual', accent: 0xe5322d, stack: 'ROCm / Vulkan', blurb: '16 GB on a 128-bit bus. Fits 14B, but tokens come slowly.' },
  { id: '4060ti', name: 'NVIDIA RTX 4060 Ti 16GB', tier: 1, price: 499, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4060-4060ti/', vram: 16, bw: 288, tdp: 165, slots: 2, lengthCm: 25.0, tflops: 88, style: 'dual', accent: 0x7cff9b, stack: 'CUDA', blurb: '16 GB, but only 288 GB/s. The 5060 Ti replaced it. Discontinued.' },
  { id: 'p40', name: 'NVIDIA Tesla P40 24GB (used)', tier: 1, price: 230, src: 'used market', url: 'https://www.nvidia.com/content/dam/en-zz/Solutions/design-visualization/solutions/resources/documents1/nvidia-p40-datasheet.pdf', vram: 24, bw: 346, tdp: 250, slots: 2, lengthCm: 26.7, tflops: 12, style: 'passive', accent: 0x9aa3ad, stack: 'CUDA 12', blurb: '24 GB for pocket money. No fans: needs a 3D-printed blower shroud. EPS 8-pin power, no tensor cores.' },
  { id: 'mi50', name: 'AMD Instinct MI50 32GB (used)', tier: 1, price: 200, src: 'used, import sellers ($500+ on eBay)', vram: 32, bw: 1024, tdp: 300, slots: 2, lengthCm: 26.7, tflops: 26, style: 'passive', accent: 0xe5322d, stack: 'Vulkan / old ROCm', blurb: '32 GB of HBM2 at 1 TB/s from a retired server. No fans, deprecated ROCm. AMD has no product page for it.' },
  { id: '5070', name: 'NVIDIA RTX 5070 12GB', tier: 1, price: 549, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/', vram: 12, bw: 672, tdp: 250, slots: 2, lengthCm: 24.2, tflops: 123, style: 'founders', accent: 0xd9dde2, stack: 'CUDA', blurb: 'Quick, but 12 GB stops at about 14B.' },
  { id: '9070', name: 'AMD Radeon RX 9070 16GB', tier: 1, price: 549, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070.html', vram: 16, bw: 640, tdp: 220, slots: 2.5, lengthCm: 29.0, tflops: 145, style: 'triple', accent: 0xe5322d, stack: 'ROCm / Vulkan', blurb: 'Same memory as the XT at much lower power. Good value.' },
  { id: '4070s', name: 'NVIDIA RTX 4070 SUPER 12GB', tier: 1, price: 599, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4070-family/', vram: 12, bw: 504, tdp: 220, slots: 2, lengthCm: 24.4, tflops: 142, style: 'founders', accent: 0xd9dde2, stack: 'CUDA', blurb: 'Efficient 12 GB card. Discontinued.' },
  { id: '9070xt', name: 'AMD Radeon RX 9070 XT 16GB', tier: 2, price: 599, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070xt.html', vram: 16, bw: 640, tdp: 304, slots: 3, lengthCm: 32.0, tflops: 195, style: 'triple', accent: 0xe5322d, stack: 'ROCm / Vulkan', blurb: 'RDNA 4, supported by ROCm on Linux. Fast prompt processing for 16 GB.' },
  { id: '7800xt', name: 'AMD Radeon RX 7800 XT 16GB', tier: 1, price: 499, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/7000-series/amd-radeon-rx-7800-xt.html', vram: 16, bw: 624, tdp: 263, slots: 2.5, lengthCm: 26.7, tflops: 75, style: 'dual', accent: 0xe5322d, stack: 'Vulkan / ROCm', blurb: '16 GB with good bandwidth. ROCm support is unofficial; Vulkan works.' },
  { id: 'b60', name: 'Intel Arc Pro B60 24GB', tier: 1, price: 500, src: 'Intel guidance (partner cards)', url: 'https://www.intel.com/content/www/us/en/products/sku/243916/intel-arc-pro-b60-graphics/specifications.html', vram: 24, bw: 456, tdp: 200, slots: 2, lengthCm: 26.7, tflops: 98, style: 'blower', accent: 0x6fb7ff, stack: 'SYCL / Vulkan', blurb: 'Cheapest new 24 GB card. Blower, so four stack in a workstation.' },
  { id: '4070tis', name: 'NVIDIA RTX 4070 Ti SUPER 16GB', tier: 2, price: 799, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4070-family/', vram: 16, bw: 672, tdp: 285, slots: 3, lengthCm: 30.0, tflops: 176, style: 'triple', accent: 0x7cff9b, stack: 'CUDA', blurb: '16 GB Ada. Partner cards only. Discontinued.' },
  { id: '7900xt', name: 'AMD Radeon RX 7900 XT 20GB', tier: 2, price: 899, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/7000-series/amd-radeon-rx-7900xt.html', vram: 20, bw: 800, tdp: 315, slots: 2.5, lengthCm: 27.6, tflops: 103, style: 'triple', accent: 0xe5322d, stack: 'ROCm / Vulkan', blurb: '20 GB: just enough for 32B at Q3, or 24B at Q4.' },
  { id: '3090ti', name: 'NVIDIA RTX 3090 Ti 24GB (used)', tier: 2, price: 900, src: 'used market, est.', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3090-3090ti/', vram: 24, bw: 1008, tdp: 450, slots: 3, lengthCm: 33.6, tflops: 160, style: 'founders', accent: 0xd9dde2, stack: 'CUDA', blurb: '4090-class bandwidth, half the price, twice the heat. Supports NVLink.' },
  { id: '5080', name: 'NVIDIA RTX 5080 16GB', tier: 2, price: 999, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5080/', vram: 16, bw: 960, tdp: 360, slots: 2, lengthCm: 30.4, tflops: 225, style: 'founders', accent: 0xd9dde2, stack: 'CUDA', blurb: 'Very fast, but 16 GB. A 3090 holds bigger models for less.' },
  { id: '4080s', name: 'NVIDIA RTX 4080 SUPER 16GB', tier: 2, price: 999, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4080-family/', vram: 16, bw: 736, tdp: 320, slots: 3, lengthCm: 31.0, tflops: 209, style: 'founders', accent: 0xd9dde2, stack: 'CUDA', blurb: 'Big three-slot Founders card with 16 GB. Discontinued.' },
  { id: 'b60x2', name: 'Maxsun Arc Pro B60 Dual 48GB', tier: 3, price: 1200, src: 'street', url: 'https://www.maxsun.com/products/intel-arc-pro-b60-dual-48g-turbo', vram: 48, bw: 456, tdp: 400, slots: 2, lengthCm: 30.0, tflops: 197, style: 'blower', accent: 0x6fb7ff, stack: 'SYCL / Vulkan', blurb: 'Two 24 GB GPUs on one board. The slot must split x8/x8, and the model is split across both chips.' },
  { id: 'pro4000', name: 'NVIDIA RTX PRO 4000 Blackwell 24GB', tier: 3, price: 1550, src: 'channel price, est.', url: 'https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-4000/', vram: 24, bw: 672, tdp: 140, slots: 1, lengthCm: 24.1, tflops: 161, style: 'blower', accent: 0xd29a6c, stack: 'CUDA', blurb: 'Single slot, 140 W, 24 GB ECC. Pack lots of them in one board.' },
  { id: 'pro4500', name: 'NVIDIA RTX PRO 4500 Blackwell 32GB', tier: 4, price: 2600, src: 'channel price, est.', url: 'https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-4500/', vram: 32, bw: 896, tdp: 200, slots: 2, lengthCm: 26.7, tflops: 211, style: 'blower', accent: 0xd29a6c, stack: 'CUDA', blurb: '32 GB at 200 W in a blower. Cool and quiet four-wide.' },
  { id: 'a6000', name: 'NVIDIA RTX A6000 48GB (used)', tier: 4, price: 3500, src: 'used market, est.', url: 'https://www.nvidia.com/en-us/products/workstations/rtx-a6000/', vram: 48, bw: 768, tdp: 300, slots: 2, lengthCm: 26.7, tflops: 155, style: 'blower', accent: 0xd29a6c, stack: 'CUDA', blurb: '48 GB Ampere. Two with NVLink are a classic 70B rig.' },
  { id: 'w7900', name: 'AMD Radeon PRO W7900 48GB', tier: 4, price: 3999, src: 'launch MSRP', url: 'https://www.amd.com/en/products/graphics/workstations/radeon-pro/w7900.html', vram: 48, bw: 864, tdp: 295, slots: 3, lengthCm: 28.0, tflops: 123, style: 'blower', accent: 0xe5322d, stack: 'ROCm', blurb: '48 GB with official ROCm support. A two-slot version also exists.' },
  { id: 'pro5000', name: 'NVIDIA RTX PRO 5000 Blackwell 48GB', tier: 4, price: 4500, src: 'channel price, est.', url: 'https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-5000/', vram: 48, bw: 1344, tdp: 300, slots: 2, lengthCm: 26.7, tflops: 258, style: 'blower', accent: 0xd29a6c, stack: 'CUDA', blurb: '48 GB at 1.3 TB/s. A 72 GB version is also sold.' },
  { id: '6000ada', name: 'NVIDIA RTX 6000 Ada 48GB', tier: 5, price: 6800, src: 'launch MSRP', url: 'https://www.nvidia.com/en-us/products/workstations/rtx-6000/', vram: 48, bw: 960, tdp: 300, slots: 2, lengthCm: 26.7, tflops: 364, style: 'blower', accent: 0xd29a6c, stack: 'CUDA', blurb: 'Last generation flagship. The PRO 6000 has twice the memory for a bit more.' },

]

// Storage prices are Samsung's own store prices in late 2026, during the NAND shortage.
export const STORAGE = [
  { id: 'n1', name: 'Samsung 990 PRO 1TB', tier: 1, price: 320, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/990-pro-pcie-4-0-nvme-ssd-2tb-sku-mz-v9p1t0b-am/', tb: 1, read: 7450, gen: 4, blurb: 'Holds a handful of mid-size models.' },
  { id: 'n2', name: 'Samsung 990 PRO 2TB', tier: 2, price: 640, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/990-pro-pcie-4-0-nvme-ssd-1tb-sku-mz-v9p2t0b-am/', tb: 2, read: 7450, gen: 4, blurb: 'Room for a real model library.' },
  { id: 'n4', name: 'Samsung 990 PRO 4TB', tier: 3, price: 800, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/990-pro-pcie-4-0-nvme-ssd-4tb-sku-mz-v9p4t0b-am/', tb: 4, read: 7450, gen: 4, blurb: 'Keep every quant you ever tried.' },
  { id: 'n4g5', name: 'Samsung 9100 PRO 4TB', tier: 4, price: 1360, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/9100-pro-nvme-ssd-sku-mz-vap4t0b-am/', tb: 4, read: 14800, gen: 5, blurb: 'Gen 5, twice the read speed. Big models load in seconds.' },
  { id: 'n8', name: 'WD_BLACK SN850X 8TB', tier: 4, price: 849, src: 'launch MSRP', url: 'https://www.sandisk.com/products/ssd/internal-ssd/wd-black-sn850x-nvme-ssd?sku=WDS800T2X0E', tb: 8, read: 7200, gen: 4, blurb: 'For the person who mirrors half of Hugging Face.' },
  // ---- more drives (Dec 2026 research)
  { id: 'n1g5', name: 'Samsung 9100 PRO 1TB', tier: 1, price: 340, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/9100-pro-nvme-ssd-sku-mz-vap1t0b-am/', tb: 1, read: 14700, gen: 5, blurb: 'Gen 5 speed in the smallest size.' },
  { id: 't710', name: 'Crucial T710 2TB', tier: 2, price: 400, src: 'street', url: 'https://www.crucial.com/ssd/t710/ct2000t710ssd8', tb: 2, read: 14500, gen: 5, blurb: 'Fast Gen 5 at a fair price. Crucial is leaving the consumer market, so this is end-of-line stock.' },
  { id: 'sn5000', name: 'WD Blue SN5000 4TB', tier: 2, price: 555, src: 'street', url: 'https://www.sandisk.com/products/ssd/internal-ssd/wd-blue-sn5000-nvme-ssd?sku=WDS400T4B0E-00BKY0', tb: 4, read: 5500, gen: 4, blurb: 'Cheap QLC. Fine for storing models, slower to load them.' },
  { id: 'n2g5', name: 'Samsung 9100 PRO 2TB', tier: 2, price: 680, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/9100-pro-nvme-ssd-sku-mz-vap2t0b-am/', tb: 2, read: 14700, gen: 5, blurb: 'Gen 5 with room for a real model library.' },
  { id: 'sn8100', name: 'WD_BLACK SN8100 4TB', tier: 3, price: 700, src: 'street', url: 'https://www.sandisk.com/products/ssd/internal-ssd/wd-black-sn8100-ssd?sku=WDS400T1X0M-00CMT0', tb: 4, read: 14900, gen: 5, blurb: 'Fastest drive here at 14.9 GB/s, and cheaper than the Samsung.' },
  { id: 'fc530r', name: 'Seagate FireCuda 530R 4TB', tier: 3, price: 899, src: 'street est.', url: 'https://www.seagate.com/support/internal-hard-drives/ssd/firecuda-530r-ssd/', tb: 4, read: 7400, gen: 4, blurb: 'Gen 4 with huge endurance: 5,050 TB written.' },
  { id: 'fury-g5', name: 'Kingston FURY Renegade G5 4TB', tier: 4, price: 1172, src: 'street (Newegg seller)', url: 'https://www.kingston.com/en/ssd/gaming/kingston-fury-renegade-g5-nvme-m2-ssd', tb: 4, read: 14800, gen: 5, blurb: 'Gen 5 with DRAM cache. Prices are all over the place right now.' },
  { id: 'rocket5', name: 'Sabrent Rocket 5 4TB', tier: 4, price: 1400, src: 'Sabrent store', url: 'https://sabrent.com/products/sb-rkt5-4tb', tb: 4, read: 14000, gen: 5, blurb: 'Gen 5 from the enthusiast favourite.' },
  { id: 'n8g5', name: 'Samsung 9100 PRO 8TB', tier: 5, price: 2720, src: 'Samsung store', url: 'https://www.samsung.com/us/memory-storage/nvme-ssd/9100-pro-nvme-ssd-sku-mz-vap8t0b-am/', tb: 8, read: 14800, gen: 5, blurb: 'Biggest Gen 5 consumer drive. Every model you will ever want, loaded fast.' },
]

export const PSUS = [
  { id: 'p750', name: 'Corsair RM750x', tier: 1, price: 135, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/psu/cp-9020285-na/rmx-series-rm750x-fully-modular-power-supply-cp-9020285-na', watts: 750, eff: 0.9, gpuPlugs: 1, blurb: 'ATX 3.1, one 12V-2x6 plug. Single mid-range card.' },
  { id: 'p1000', name: 'Corsair RM1000x', tier: 2, price: 170, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/psu/cp-9020271-na/rmx-series-rm1000x-fully-modular-power-supply-cp-9020271-na', watts: 1000, eff: 0.9, gpuPlugs: 1, blurb: 'The safe pick for one big card.' },
  { id: 'p1300', name: 'Corsair HX1500i', tier: 3, price: 320, src: 'Corsair store', url: 'https://www.corsair.com/us/en/p/psu/cp-9020309-na/hx1500i-fully-modular-ultra-low-noise-platinum-atx-1500-watt-pc-power-supply-cp-9020309-na', watts: 1500, eff: 0.92, gpuPlugs: 2, blurb: 'Two 12V-2x6 plugs. Two high-end cards with headroom for spikes.' },
  { id: 'p1600', name: 'Seasonic PRIME TX-1600 Noctua Edition', tier: 4, price: 569, src: 'MSRP', url: 'https://seasonic.com/product/prime-tx-1600-noctua-edition/', watts: 1600, eff: 0.94, gpuPlugs: 2, blurb: 'Titanium. Near the limit of a standard 120 V outlet (1300 W at 100 V).' },
  { id: 'p2200', name: 'Seasonic PRIME PX-2200', tier: 5, price: 500, src: 'MSRP outside the US', url: 'https://seasonic.com/atx3-prime-px-2200/', watts: 2200, eff: 0.93, gpuPlugs: 4, blurb: '200–240 V only, C19 inlet. Not sold in the US. Two native 12V-2x6 plus two adapters.' },
  // ---- more power supplies (Dec 2026 research)
  { id: 'p850', name: 'Corsair RM850x', tier: 1, price: 140, src: 'Corsair store (sale)', url: 'https://www.corsair.com/us/en/p/psu/cp-9020270-na/rmx-series-rm850x-fully-modular-power-supply-cp-9020270-na', watts: 850, eff: 0.9, gpuPlugs: 1, blurb: 'ATX 3.1, one 12V-2x6. Right-sized for a 5070 Ti class card.' },
  { id: 'focus1000', name: 'Seasonic FOCUS GX-1000', tier: 2, price: 190, src: 'launch MSRP', url: 'https://seasonic.com/focus-gx-atx-3-1/', watts: 1000, eff: 0.9, gpuPlugs: 1, blurb: 'Compact 140 mm, ATX 3.1, ten-year warranty.' },
  { id: 'hx1200i', name: 'Corsair HX1200i', tier: 3, price: 280, src: 'Corsair store (sale)', url: 'https://www.corsair.com/us/en/p/psu/cp-9020307-na/hx1200i-fully-modular-ultra-low-noise-platinum-atx-1200-watt-pc-power-supply-cp-9020307-na', watts: 1200, eff: 0.92, gpuPlugs: 2, blurb: 'Two 12V-2x6 plugs. Two cards only if they are power-limited.' },
  { id: 'vertex1200', name: 'Seasonic VERTEX GX-1200', tier: 3, price: 250, src: 'street (Micro Center)', url: 'https://seasonic.com/vertex-gx/', watts: 1200, eff: 0.9, gpuPlugs: 1, blurb: 'ATX 3.1, one 12V-2x6. Plenty for one 5090 with headroom.' },
  { id: 'leadex1700', name: 'Super Flower LEADEX TITANIUM 1700W', tier: 4, price: 410, src: 'street (Newegg)', url: 'https://www.super-flower.com.tw/products-detail/LEADEX-TI/', watts: 1700, eff: 0.94, gpuPlugs: 2, blurb: 'Titanium, two native 12V-2x6 plus six PCIe 8-pin. The most watts you can pull from 120 V.' },
  { id: 'dpp13', name: 'be quiet! Dark Power Pro 13 1600W', tier: 4, price: 450, src: 'street (Newegg)', url: 'https://www.bequiet.com/en-row/products/dark-power-pro-13-1600w', watts: 1600, eff: 0.94, gpuPlugs: 2, blurb: 'Titanium, two 12V-2x6 that share a 1000 W budget.' },
  { id: 'thor1600', name: 'ASUS ROG Thor 1600W Titanium III', tier: 5, price: 830, src: 'street (Amazon)', url: 'https://rog.asus.com/power-supply-units/rog-thor/rog-thor-1600t3-gaming/', watts: 1600, eff: 0.94, gpuPlugs: 2, blurb: 'GaN, OLED wattage display. Drops to 1300 W on 100–115 V.' },
  { id: 'tt2000', name: 'Thermaltake Toughpower i2000W', tier: 5, price: 732, src: 'EU only: €629.90 Thermaltake store', url: 'https://www.thermaltake.com/toughpower-i2000w.html', watts: 2000, eff: 0.92, gpuPlugs: 4, blurb: 'Four native 12V-2x6 on a single rail. 230 V only; not for US outlets.' },
  { id: 'ws3000', name: 'Corsair WS3000', tier: 5, price: 600, src: 'MSRP', url: 'https://www.corsair.com/us/en/p/psu/cp-9020312-na/ws3000-3000w-atx-3-1-fully-modular-workstation-power-supply-cp-9020312-na', watts: 3000, eff: 0.92, gpuPlugs: 4, blurb: '3,000 W, four native 12V-2x6. Needs a 230 V, 16 A circuit and a C19 cable.' },
]

// Workloads: Q4 GGUF-ish sizes. activeGB = bytes read per generated token (MoE reads only active experts).
export const MODELS = [
  { id: 'llama8', name: 'Llama 3.1 8B', short: '8B', params: 8, active: 8, sizeGB: 4.9, activeGB: 4.9, kvGB: 1.0, moe: false },
  { id: 'qwen14', name: 'Qwen3 14B', short: '14B', params: 14.8, active: 14.8, sizeGB: 9.0, activeGB: 9.0, kvGB: 1.5, moe: false },
  { id: 'qwen32', name: 'Qwen3 32B', short: '32B', params: 32.8, active: 32.8, sizeGB: 19.8, activeGB: 19.8, kvGB: 2.0, moe: false },
  { id: 'llama70', name: 'Llama 3.3 70B', short: '70B', params: 70.6, active: 70.6, sizeGB: 42.5, activeGB: 42.5, kvGB: 2.5, moe: false },
  { id: 'gptoss120', name: 'gpt-oss-120b', short: '120B MoE', params: 117, active: 5.1, sizeGB: 63, activeGB: 3.2, kvGB: 1.5, moe: true },
  { id: 'qwen235', name: 'Qwen3 235B-A22B', short: '235B MoE', params: 235, active: 22, sizeGB: 142, activeGB: 13.5, kvGB: 4, moe: true },
  { id: 'ds671', name: 'DeepSeek V3.1 671B', short: '671B MoE', params: 671, active: 37, sizeGB: 404, activeGB: 22, kvGB: 6, moe: true },
]

export const CATALOG = { case: CASES, board: BOARDS, cpu: CPUS, cooler: COOLERS, ram: RAM, gpu: GPUS, storage: STORAGE, psu: PSUS }
// Shop order: stage, then price ("No GPU" stays first). ATX cases also take micro-ATX boards.
for (const list of Object.values(CATALOG)) list.sort((a, b) => (b.id === 'none') - (a.id === 'none') || a.tier - b.tier || a.price - b.price)
for (const c of CASES) if (c.boards.includes('ATX') && !c.boards.includes('mATX')) c.boards.unshift('mATX')

export const PRESETS = {
  starter: { case: 'mid', board: 'b650', cpu: 'r5-9600x', cooler: 'air', ram: 'd5-32', gpu: ['5060ti'], storage: 'n1', psu: 'p750' },
  enthusiast: { case: 'mid', board: 'x870e', cpu: 'r9-9950x', cooler: 'aio360', ram: 'd5-96', gpu: ['5090'], storage: 'n2', psu: 'p1300' },
  dual: { case: 'full', board: 'x870e', cpu: 'r9-9950x', cooler: 'aio360', ram: 'd5-128', gpu: ['3090', '3090'], storage: 'n4', psu: 'p1300' },
  workstation: { case: 'ws', board: 'trx50', cpu: 'tr-9970x', cooler: 'tr-air', ram: 'r5-256', gpu: ['pro6000q', 'pro6000q', 'pro6000q', 'pro6000q'], storage: 'n8', psu: 'p2200' },
}

export const DEFAULT_BUILD = PRESETS.enthusiast

// A CPU fits a board when the socket matches; WRX90 boards also need a Threadripper PRO.
export const cpuFits = (cpu, board) => cpu.socket === board.socket && (!board.proOnly || !!cpu.pro)

export function part(cat, id) {
  return CATALOG[cat].find((p) => p.id === id)
}

export function resolve(build) {
  return {
    case: part('case', build.case),
    board: part('board', build.board),
    cpu: part('cpu', build.cpu),
    cooler: part('cooler', build.cooler),
    ram: part('ram', build.ram),
    gpus: build.gpu.map((id) => part('gpu', id)).filter((g) => g && g.id !== 'none'),
    storage: part('storage', build.storage),
    psu: part('psu', build.psu),
  }
}

export const cloneBuild = (b) => ({ ...b, gpu: [...b.gpu] })
