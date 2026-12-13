/* The free-resource catalog: one list of every guide and lesson on the site.
   Read in two places so they never drift apart:
     - vite.config.js, at build time, to write JSON-LD and a crawler-readable summary into each page
     - src/webmcp-resources.js, in the browser, to answer AI agents through WebMCP
   Lessons come from src/education/lessons.js; add a guide here when one ships.
   Everything on the site is free: no price, no sign-up, no account, no API key. */

import { GROUPS, LESSONS } from './education/lessons.js'

export const SITE = 'https://kevthedev.site'
export const AUTHOR = { name: 'Kevin', brand: 'KevTheDev', url: `${SITE}/` }

export const FREE = {
  price: 0,
  currency: 'CAD',
  summary: 'Free. No sign-up, no account, no payment and no API key. Lessons run in your own browser; questions never leave your device.',
}

const NEEDS_NOTE = {
  none: 'Pure JavaScript: nothing to download.',
  tokenizer: 'Downloads a tokenizer file of a few MB (asked first, from its official source).',
  embedder: 'Downloads a small search model of about 133 MB (asked first, from its official source).',
  model: 'Runs a small chat model in the browser (290 MB to 2.3 GB, asked first, downloaded from its official source on Hugging Face).',
}

export const GUIDES = [
  {
    slug: 'local-models',
    kind: 'guide',
    title: 'Run your own AI on your own computer',
    url: `${SITE}/instructions/local-models/`,
    description:
      'A free copy-paste guide to running an uncensored (abliterated) open AI model offline on your own Mac or Windows computer with Ollama. Claude or ChatGPT does the setup using prompts with safety checks built in. The guide, Ollama and the open models are free; the setup uses one month of a Claude or ChatGPT plan (the $20 plan works), which you can cancel after.',
    topics: ['Local AI', 'Ollama', 'Open models', 'Abliterated models', 'Privacy', 'Mac', 'Windows'],
    steps: [
      ['Get yourself a helper', 'Use one month of Claude or ChatGPT (the $20 plan works) to do the setup for you, then cancel it.'],
      ["What's under the hood", 'Learn the one rule: read what the AI tells you before you approve anything.'],
      ['Pick your fighter', 'Choose an open model that fits your computer.'],
      ['Drop in the engine', 'Install Ollama, the free app that runs models locally.'],
      ['Wake the beast', 'Download your model and set its context length.'],
      ['Kick the tires', 'Test the model with a few prompts.'],
      ['Pull the plug', 'Turn off your Wi-Fi and confirm the model still runs offline.'],
    ],
  },
  {
    slug: 'security-essentials',
    kind: 'guide',
    title: 'Lock down your local AI: security essentials',
    url: `${SITE}/instructions/security-essentials/`,
    description:
      'A free copy-paste security check-up for a local AI set up with Ollama on a Mac or Windows computer. Claude or ChatGPT runs read-only checks (who can reach the AI, open ports, firewall, disk encryption, updates) and the reader flips every setting by hand, with each change logged and undoable. Also covers spotting fake downloads and reading a command before approving it. Level 1 of a 3-part security series.',
    topics: ['Security', 'Local AI', 'Ollama', 'Firewall', 'Disk encryption', 'Privacy', 'Mac', 'Windows'],
    steps: [
      ['Get a check-up', 'A read-only audit of who can reach your AI and what your computer has switched on, saved as SECURITY-LOG.md.'],
      ['Close the doors', 'Turn on the firewall and switch off network sharing you do not use.'],
      ['Patch the holes', 'Install waiting updates, turn on automatic updates, and update Ollama.'],
      ['Lock the safe', 'Turn on disk encryption and keep the recovery key somewhere safe.'],
      ['Spot a fake', 'Check download links and model file formats before you click.'],
      ['House rules for an AI with hands', 'Approve each command once, never paste secrets, and check what a command does.'],
      ['Your report card', 'Re-run every check, compare with where you started, and set a monthly check-up.'],
      ['The undo button', 'Undo a change safely if it broke something you need.'],
    ],
  },
]

export const LESSON_RESOURCES = LESSONS.map((l) => ({
  slug: l.slug,
  kind: 'lesson',
  title: l.title,
  url: `${SITE}${l.href}`,
  description: l.tagline,
  topic: l.groupLabel,
  download: NEEDS_NOTE[l.needs],
}))

export const HUBS = {
  instructions: {
    title: 'Instructions: free copy-paste guides',
    url: `${SITE}/instructions/`,
    description: 'Free step-by-step guides. You copy the prompts, an AI does the heavy lifting, and you do not need to know what a terminal is.',
  },
  education: {
    title: 'Education tools: play with real AI models in your browser',
    url: `${SITE}/education/`,
    description: `${LESSONS.length} free interactive lessons that run real AI models in your own browser to show how tokens, prompting, RAG, tool calling, MCP, agents, hallucinations, prompt injection and local AI work, step by step.`,
    topics: GROUPS.map((g) => g.label),
  },
}

// Lab: playable simulations and sandboxes (separate from the Education lessons)
export const LAB = [
  {
    slug: 'hardware-garage',
    kind: 'lab',
    title: 'The hardware garage',
    url: `${SITE}/lab/hardware-garage/`,
    description:
      'A free 3D sandbox for building a local AI computer from 160 real parts (GPUs, CPUs, boards, memory, storage, cases, coolers and power supplies) with maker links and late-2026 prices. Swap parts and watch the estimated tokens per second, the biggest model that fits, build cost, power draw and fit checks change. Runs in the browser; nothing to download.',
    topics: ['Local AI', 'PC building', 'GPUs', 'Hardware'],
  },
  {
    slug: 'follow-a-packet',
    kind: 'lab',
    title: 'Follow a packet',
    url: `${SITE}/lab/follow-a-packet/`,
    description:
      'A free 3D walkthrough of one HTTPS page load: ride a request from your laptop through the home router, ARP, NAT, your ISP, the DNS hierarchy, TCP, TLS 1.3, HTTP/2 and a CDN edge, and back. Three levels: Basic (plain-English stories, no jargon), Standard, and Engineer (real wire-format packets you can open down to the byte). Runs in the browser; nothing to download.',
    topics: ['Networking', 'DNS', 'TCP/IP', 'How the web works'],
  },
  {
    slug: 'office-network',
    kind: 'lab',
    title: 'The internet without the internet: the office network',
    url: `${SITE}/lab/office-network/`,
    description:
      'A free 3D office network to set up, break and fix. Run IT for a 15-person office: work through 26 help-desk tickets covering cabling, switch ports, Wi-Fi, DHCP, DNS, VLANs, NAT and firewall rules, ask the staff what changed, test every fix, and see each cable and VLAN on a live network map. Wrong fixes break things for other people; after the 26, random tickets never run out. Three levels: Basic, Standard, Engineer (real interface names and config). Runs in the browser; nothing to download.',
    topics: ['Networking', 'VLANs', 'DHCP', 'DNS', 'Firewalls', 'How the web works'],
  },
  {
    slug: 'embedding-galaxy',
    kind: 'lab',
    title: 'Embedding galaxy',
    url: `${SITE}/lab/embedding-galaxy/`,
    description:
      "A free 3D galaxy where words and sentences become stars placed by meaning. Search it, do word maths, and see retrieval-augmented generation (RAG) step by step: chunk a document, embed each piece, find the closest chunks to a question and see the exact prompt a chatbot gets. Optional: paste your own text and a real embedding model (BAAI's bge-small-en-v1.5, 133 MB, from BAAI's official repository) runs on your device. Three levels: Basic, Standard, Engineer.",
    topics: ['Embeddings', 'Vector search', 'RAG', 'How AI works'],
  },
]

export const ALL_RESOURCES = [...GUIDES, ...LESSON_RESOURCES, ...LAB]

/* ---------- JSON-LD (schema.org), built at build time ---------- */

const person = { '@id': `${SITE}/#kevin` }
const freeOffer = { '@type': 'Offer', price: '0', priceCurrency: FREE.currency, availability: 'https://schema.org/InStock', category: 'Free', url: undefined }
const offerFor = (url) => ({ ...freeOffer, url })

const freeFields = (url) => ({
  isAccessibleForFree: true,
  offers: offerFor(url),
  conditionsOfAccess: FREE.summary,
  inLanguage: 'en-CA',
  author: person,
  publisher: person,
  isPartOf: { '@id': `${SITE}/#website` },
})

const crumbs = (...items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['KevTheDev', `${SITE}/`], ...items].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
})

const personNode = {
  '@type': 'Person',
  '@id': `${SITE}/#kevin`,
  name: AUTHOR.name,
  alternateName: AUTHOR.brand,
  url: AUTHOR.url,
  sameAs: ['https://github.com/canadiancode', 'https://www.instagram.com/dev_with_kev/'],
}

const websiteNode = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'KevTheDev', publisher: person }

export function lessonSchema(slug) {
  const l = LESSON_RESOURCES.find((r) => r.slug === slug)
  if (!l) return null
  return [
    {
      '@type': 'LearningResource',
      '@id': `${l.url}#lesson`,
      name: l.title,
      headline: `${l.title}: ${l.description}`,
      description: `${l.description} A free interactive lesson that runs in your browser. ${l.download}`,
      url: l.url,
      learningResourceType: 'Interactive lesson',
      interactivityType: 'active',
      educationalLevel: 'Beginner',
      audience: { '@type': 'Audience', audienceType: 'Anyone curious about how AI works' },
      teaches: `${l.title} (${l.topic})`,
      about: [l.topic, 'Artificial intelligence', 'Large language models'],
      timeRequired: 'PT10M',
      image: `${SITE}/img/og.jpg`,
      ...freeFields(l.url),
      isPartOf: { '@id': `${HUBS.education.url}#course` },
    },
    crumbs(['Education', HUBS.education.url], [l.title, l.url]),
    personNode,
    websiteNode,
  ]
}

export function educationHubSchema() {
  const h = HUBS.education
  return [
    {
      '@type': 'Course',
      '@id': `${h.url}#course`,
      name: 'See how AI actually works: free interactive lessons',
      description: h.description,
      url: h.url,
      provider: { '@type': 'Person', name: AUTHOR.name, sameAs: AUTHOR.url },
      educationalLevel: 'Beginner',
      about: h.topics,
      ...freeFields(h.url),
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'Online',
        courseWorkload: 'PT10M',
        offers: offerFor(h.url),
      },
      hasPart: LESSON_RESOURCES.map((l) => ({ '@id': `${l.url}#lesson` })),
    },
    {
      '@type': 'ItemList',
      name: 'Free AI lessons',
      numberOfItems: LESSON_RESOURCES.length,
      itemListElement: LESSON_RESOURCES.map((l, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: l.url,
        item: { '@type': 'LearningResource', '@id': `${l.url}#lesson`, name: l.title, description: l.description, url: l.url, isAccessibleForFree: true, offers: offerFor(l.url) },
      })),
    },
    crumbs(['Education', h.url]),
    personNode,
    websiteNode,
  ]
}

export function guideSchema(slug) {
  const g = GUIDES.find((r) => r.slug === slug)
  if (!g) return null
  return [
    {
      '@type': 'HowTo',
      '@id': `${g.url}#howto`,
      name: g.title,
      description: g.description,
      url: g.url,
      image: `${SITE}/img/og.jpg`,
      about: g.topics,
      tool: [{ '@type': 'HowToTool', name: 'A Mac or Windows computer' }, { '@type': 'HowToTool', name: 'Ollama (free)' }],
      step: g.steps.map(([name, text], i) => ({ '@type': 'HowToStep', position: i + 1, name, text, url: `${g.url}` })),
      ...freeFields(g.url),
    },
    crumbs(['Instructions', HUBS.instructions.url], [g.title, g.url]),
    personNode,
    websiteNode,
  ]
}

export function instructionsHubSchema() {
  const h = HUBS.instructions
  return [
    {
      '@type': 'CollectionPage',
      '@id': `${h.url}#page`,
      name: h.title,
      description: h.description,
      url: h.url,
      ...freeFields(h.url),
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: GUIDES.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: g.url, item: { '@id': `${g.url}#howto`, '@type': 'HowTo', name: g.title, isAccessibleForFree: true } })),
      },
    },
    crumbs(['Instructions', h.url]),
    personNode,
    websiteNode,
  ]
}

/* The WebMCP tools, described for crawlers. Kept here so the JSON-LD and llms.txt list the same names
   that src/webmcp.js and src/webmcp-resources.js register. */
export const WEBMCP_TOOLS = {
  everyPage: [
    ['list_free_resources', 'List every free guide, lesson and Lab sandbox, optionally filtered by kind or topic.'],
    ['search_free_resources', 'Search the free guides and lessons by keyword.'],
    ['get_free_resource', 'Get one guide or lesson by slug: description, topic, download size and link.'],
    ['open_free_resource', 'Open a guide or lesson in the browser.'],
  ],
  home: [
    ['get_profile', 'Who Kevin (KevTheDev) is.'],
    ['get_services', 'Services offered: Shopify development, AI automation and integrations.'],
    ['get_work', 'Featured client projects.'],
    ['show_section', 'Scroll the home page to a section.'],
    ['contact_kevin', 'Send Kevin a message (only when the visitor asks).'],
  ],
}

export function webApiSchema() {
  return {
    '@type': 'WebAPI',
    '@id': `${SITE}/#webmcp`,
    name: 'KevTheDev WebMCP tools',
    description:
      'Tools exposed to in-browser AI agents through WebMCP (document.modelContext / navigator.modelContext) on every page of kevthedev.site. ' +
      [...WEBMCP_TOOLS.everyPage, ...WEBMCP_TOOLS.home].map(([n, d]) => `${n}: ${d}`).join(' '),
    documentation: `${SITE}/llms.txt`,
    provider: person,
    isAccessibleForFree: true,
    offers: offerFor(`${SITE}/`),
  }
}

export function graph(nodes) {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [...nodes, webApiSchema()] }, (k, v) => (v === undefined ? undefined : v), 2)
}
