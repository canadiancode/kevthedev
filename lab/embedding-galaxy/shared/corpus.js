// The Embedding Galaxy's vocabulary and toy embedding model.
//
// Real embedding models (all-MiniLM-L6-v2, OpenAI text-embedding-3, …) produce 384–3072 numbers per text,
// and no single number has a human name. To make "meaning → numbers" visible, this toy model gives every word
// 24 *named* dimensions ("meaning dials": animal, royalty, food, …) plus 8 unnamed "latent" dimensions, like
// the unreadable ones a real model has. The maths downstream (cosine similarity, nearest neighbours, mean
// pooling, chunking, top-k search) is exactly what a real vector database does; only the vectors are hand-made.

export const DIALS = [
  { key: 'living', label: 'Living', hint: 'is it alive?' },
  { key: 'animal', label: 'Animal', hint: 'is it an animal?' },
  { key: 'pet', label: 'Pet', hint: 'lives with people' },
  { key: 'wild', label: 'Wild', hint: 'lives in the wild' },
  { key: 'food', label: 'Food', hint: 'can you eat or drink it?' },
  { key: 'sweet', label: 'Sweet', hint: 'tastes sweet' },
  { key: 'person', label: 'Person', hint: 'is it a human?' },
  { key: 'royal', label: 'Royalty', hint: 'crowns and castles' },
  { key: 'male', label: 'Male', hint: 'masculine' },
  { key: 'female', label: 'Female', hint: 'feminine' },
  { key: 'young', label: 'Young', hint: 'a baby or child' },
  { key: 'vehicle', label: 'Vehicle', hint: 'carries you places' },
  { key: 'fast', label: 'Speed', hint: 'moves quickly' },
  { key: 'tech', label: 'Tech', hint: 'computers and code' },
  { key: 'happy', label: 'Happy', hint: 'good feeling' },
  { key: 'sad', label: 'Unhappy', hint: 'bad feeling' },
  { key: 'nature', label: 'Nature', hint: 'outdoors, plants, land' },
  { key: 'water', label: 'Water', hint: 'wet, sea, rivers' },
  { key: 'sport', label: 'Sport', hint: 'games and exercise' },
  { key: 'money', label: 'Money', hint: 'buying and paying' },
  { key: 'big', label: 'Size', hint: 'big vs small' },
  { key: 'place', label: 'Place', hint: 'somewhere you go' },
  { key: 'music', label: 'Music', hint: 'sound and song' },
  { key: 'sky', label: 'Sky', hint: 'weather, air, space' },
]
export const LATENT = 8
export const DIM = DIALS.length + LATENT // 32
const DI = Object.fromEntries(DIALS.map((d, i) => [d.key, i]))

// Constellations (clusters). Colours are tuned to read as star colours: blue-white, gold, rose, …
export const CLUSTERS = {
  animals: { label: 'Animals', hex: '#ffb46b', base: { living: 1, animal: 1 } },
  food: { label: 'Food & drink', hex: '#ff7a8a', base: { food: 1 } },
  people: { label: 'People', hex: '#f4e6c8', base: { living: 1, person: 1 } },
  vehicles: { label: 'Vehicles', hex: '#7fb6ff', base: { vehicle: 1, fast: 0.4 } },
  tech: { label: 'Technology', hex: '#7fe7e0', base: { tech: 1 } },
  feelings: { label: 'Feelings', hex: '#e39bff', base: {} },
  nature: { label: 'Nature & sky', hex: '#9be38f', base: { nature: 0.8 } },
  sport: { label: 'Sport', hex: '#ffe066', base: { sport: 1, fast: 0.3 } },
  money: { label: 'Money', hex: '#c8d98a', base: { money: 1 } },
  music: { label: 'Music', hex: '#ff9ed1', base: { music: 1, happy: 0.2 } },
  places: { label: 'Places', hex: '#b9a6ff', base: { place: 1 } },
}

// Each entry: [word, cluster, dials]. Dials on top of the cluster's base. 0–1 (negative allowed, rarely).
const W = [
  // animals
  ['dog', 'animals', { pet: 1, happy: 0.25, big: 0.4 }],
  ['puppy', 'animals', { pet: 1, young: 1, happy: 0.4, big: 0.15 }],
  ['cat', 'animals', { pet: 1, big: 0.25 }],
  ['kitten', 'animals', { pet: 1, young: 1, happy: 0.3, big: 0.1 }],
  ['hamster', 'animals', { pet: 0.9, big: 0.05 }],
  ['parrot', 'animals', { pet: 0.7, wild: 0.3, sky: 0.5, music: 0.15 }],
  ['goldfish', 'animals', { pet: 0.8, water: 0.9, big: 0.05 }],
  ['wolf', 'animals', { wild: 1, nature: 0.5, big: 0.5, fast: 0.4 }],
  ['lion', 'animals', { wild: 1, royal: 0.35, male: 0.3, big: 0.75, fast: 0.4 }],
  ['tiger', 'animals', { wild: 1, big: 0.75, fast: 0.5 }],
  ['elephant', 'animals', { wild: 1, big: 1, nature: 0.3 }],
  ['bear', 'animals', { wild: 1, big: 0.85, nature: 0.5 }],
  ['fox', 'animals', { wild: 0.9, nature: 0.5, big: 0.3, fast: 0.4 }],
  ['eagle', 'animals', { wild: 1, sky: 0.9, fast: 0.6, big: 0.4 }],
  ['shark', 'animals', { wild: 1, water: 1, big: 0.7, fast: 0.5, sad: 0.15 }],
  ['whale', 'animals', { wild: 0.9, water: 1, big: 1 }],
  ['dolphin', 'animals', { wild: 0.8, water: 1, happy: 0.35, big: 0.5 }],
  ['horse', 'animals', { pet: 0.4, wild: 0.3, fast: 0.7, big: 0.75, vehicle: 0.2, sport: 0.2 }],
  // food & drink
  ['apple', 'food', { sweet: 0.5, nature: 0.35, living: 0.2 }],
  ['banana', 'food', { sweet: 0.6, nature: 0.3, living: 0.2 }],
  ['strawberry', 'food', { sweet: 0.8, nature: 0.3, living: 0.2, female: 0.05 }],
  ['bread', 'food', {}],
  ['cheese', 'food', {}],
  ['pizza', 'food', { happy: 0.25, place: 0.05 }],
  ['burger', 'food', { happy: 0.2, fast: 0.25 }],
  ['pasta', 'food', {}],
  ['sushi', 'food', { water: 0.4 }],
  ['soup', 'food', { water: 0.35 }],
  ['salad', 'food', { nature: 0.3 }],
  ['cake', 'food', { sweet: 1, happy: 0.4 }],
  ['chocolate', 'food', { sweet: 1, happy: 0.35 }],
  ['cookie', 'food', { sweet: 0.9, happy: 0.25, young: 0.15 }],
  ['candy', 'food', { sweet: 1, young: 0.3, happy: 0.3 }],
  ['coffee', 'food', { water: 0.4, fast: 0.2 }],
  ['tea', 'food', { water: 0.45, happy: 0.1 }],
  // people
  ['man', 'people', { male: 1 }],
  ['woman', 'people', { female: 1 }],
  ['boy', 'people', { male: 1, young: 1 }],
  ['girl', 'people', { female: 1, young: 1 }],
  ['baby', 'people', { young: 1.1, happy: 0.2, big: -0.2 }],
  ['king', 'people', { royal: 1, male: 1, money: 0.25 }],
  ['queen', 'people', { royal: 1, female: 1, money: 0.25 }],
  ['prince', 'people', { royal: 1, male: 1, young: 0.7, money: 0.2 }],
  ['princess', 'people', { royal: 1, female: 1, young: 0.7, money: 0.2 }],
  ['father', 'people', { male: 1, happy: 0.1 }],
  ['mother', 'people', { female: 1, happy: 0.1 }],
  ['doctor', 'people', { place: 0.1, money: 0.15 }],
  ['teacher', 'people', { young: 0.2 }],
  ['chef', 'people', { food: 0.6 }],
  ['programmer', 'people', { tech: 0.8 }],
  ['friend', 'people', { happy: 0.5 }],
  // vehicles
  ['car', 'vehicles', { fast: 0.6, big: 0.4 }],
  ['truck', 'vehicles', { big: 0.85, fast: 0.3 }],
  ['bus', 'vehicles', { big: 0.85, place: 0.1 }],
  ['bicycle', 'vehicles', { sport: 0.5, nature: 0.15, fast: 0.3 }],
  ['motorcycle', 'vehicles', { fast: 0.8, big: 0.3 }],
  ['train', 'vehicles', { big: 0.9, fast: 0.6 }],
  ['airplane', 'vehicles', { sky: 1, fast: 0.9, big: 0.9 }],
  ['rocket', 'vehicles', { sky: 1, fast: 1, tech: 0.5, big: 0.8 }],
  ['boat', 'vehicles', { water: 1, big: 0.35 }],
  ['ship', 'vehicles', { water: 1, big: 1 }],
  // tech
  ['computer', 'tech', { big: 0.2 }],
  ['laptop', 'tech', { big: 0.1 }],
  ['phone', 'tech', { music: 0.1, big: 0.02 }],
  ['internet', 'tech', { place: 0.2 }],
  ['software', 'tech', {}],
  ['database', 'tech', { money: 0.05 }],
  ['server', 'tech', { big: 0.3, place: 0.1 }],
  ['robot', 'tech', { person: 0.3, living: -0.1 }],
  ['algorithm', 'tech', {}],
  ['keyboard', 'tech', { music: 0.25 }],
  ['ai', 'tech', { person: 0.25 }],
  ['code', 'tech', {}],
  // feelings
  ['happy', 'feelings', { happy: 1 }],
  ['joy', 'feelings', { happy: 1, music: 0.1 }],
  ['love', 'feelings', { happy: 0.9, person: 0.2 }],
  ['excited', 'feelings', { happy: 0.85, fast: 0.4 }],
  ['calm', 'feelings', { happy: 0.5, nature: 0.25, water: 0.15 }],
  ['sad', 'feelings', { sad: 1 }],
  ['angry', 'feelings', { sad: 0.85, fast: 0.3 }],
  ['lonely', 'feelings', { sad: 0.9, person: 0.15 }],
  ['afraid', 'feelings', { sad: 0.8, wild: 0.15 }],
  ['tired', 'feelings', { sad: 0.5 }],
  // nature & sky
  ['tree', 'nature', { living: 0.7, big: 0.6 }],
  ['forest', 'nature', { living: 0.6, wild: 0.4, big: 0.8, place: 0.4 }],
  ['flower', 'nature', { living: 0.7, sweet: 0.25, happy: 0.25, female: 0.1 }],
  ['mountain', 'nature', { big: 1, place: 0.4, sky: 0.3 }],
  ['river', 'nature', { water: 1, place: 0.2 }],
  ['ocean', 'nature', { water: 1, big: 1, place: 0.3 }],
  ['rain', 'nature', { water: 0.8, sky: 0.8, sad: 0.2 }],
  ['snow', 'nature', { water: 0.4, sky: 0.7, happy: 0.1 }],
  ['storm', 'nature', { sky: 1, water: 0.5, sad: 0.4, fast: 0.4 }],
  ['sun', 'nature', { sky: 1, happy: 0.4, big: 0.6, nature: -0.4 }],
  ['moon', 'nature', { sky: 1, big: 0.5, nature: -0.4 }],
  ['star', 'nature', { sky: 1, big: 0.4, nature: -0.4 }],
  ['cloud', 'nature', { sky: 1, water: 0.35, nature: -0.3 }],
  // sport
  ['soccer', 'sport', { person: 0.2 }],
  ['basketball', 'sport', { person: 0.2 }],
  ['tennis', 'sport', {}],
  ['swimming', 'sport', { water: 0.9 }],
  ['running', 'sport', { fast: 0.7, nature: 0.1 }],
  ['goal', 'sport', { happy: 0.3 }],
  ['team', 'sport', { person: 0.5 }],
  // money
  ['money', 'money', {}],
  ['bank', 'money', { place: 0.4, big: 0.2 }],
  ['price', 'money', {}],
  ['salary', 'money', { person: 0.2, happy: 0.1 }],
  ['cash', 'money', {}],
  ['rich', 'money', { happy: 0.2, royal: 0.25 }],
  ['budget', 'money', { sad: 0.05 }],
  // music
  ['guitar', 'music', {}],
  ['piano', 'music', { big: 0.4 }],
  ['song', 'music', { happy: 0.3 }],
  ['drum', 'music', { fast: 0.2 }],
  ['concert', 'music', { place: 0.5, person: 0.3, happy: 0.4 }],
  ['singer', 'music', { person: 0.9, living: 0.8 }],
  // places
  ['city', 'places', { big: 0.8, person: 0.1 }],
  ['village', 'places', { nature: 0.35, big: 0.2 }],
  ['school', 'places', { young: 0.6, person: 0.15 }],
  ['hospital', 'places', { person: 0.25, sad: 0.25 }],
  ['kitchen', 'places', { food: 0.6 }],
  ['restaurant', 'places', { food: 0.75, money: 0.25, happy: 0.2 }],
  ['castle', 'places', { royal: 0.9, big: 0.8 }],
  ['airport', 'places', { vehicle: 0.5, sky: 0.5, big: 0.6 }],
  ['beach', 'places', { water: 0.8, nature: 0.5, happy: 0.35 }],
  ['park', 'places', { nature: 0.75, happy: 0.25, pet: 0.15 }],
  ['zoo', 'places', { animal: 0.75, wild: 0.5, young: 0.2 }],
  ['cafe', 'places', { food: 0.7, money: 0.15, happy: 0.2 }],
  ['office', 'places', { tech: 0.35, money: 0.3, person: 0.2 }],
]

// ---------- deterministic noise so every visit is identical ----------
export function rng(seed = 1) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const clusterLatent = Object.fromEntries(Object.keys(CLUSTERS).map((k) => { const r = rng(hash('c:' + k)); return [k, Array.from({ length: LATENT }, () => (r() - 0.5) * 0.9)] }))

export const normalize = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; return v.map((x) => x / n) }

// Raw (un-normalised) dials for a word: what Basic mode shows as "the recipe" before squashing to length 1.
function build(word, cluster, dials) {
  const v = new Array(DIM).fill(0)
  for (const [k, x] of Object.entries(CLUSTERS[cluster].base)) v[DI[k]] += x
  for (const [k, x] of Object.entries(dials)) v[DI[k]] += x
  const r = rng(hash(word))
  for (let i = 0; i < DIALS.length; i++) v[i] += (r() - 0.5) * 0.08 // tiny real-world fuzz on every dial
  for (let j = 0; j < LATENT; j++) v[DIALS.length + j] = clusterLatent[cluster][j] + (r() - 0.5) * 0.5
  return v
}

export const WORDS = W.map(([word, cluster, dials], id) => {
  const raw = build(word, cluster, dials)
  return { id, word, text: word, cluster, raw, vec: normalize(raw), kind: 'word' }
})
export const BY_WORD = new Map(WORDS.map((w) => [w.word, w]))

// ---------- tokenizer ----------
// Stopwords carry almost no meaning, so the toy model skips them (real models don't skip; attention learns to
// weight them low). Synonyms / plurals map to dictionary words so typing feels forgiving.
export const STOP = new Set('a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those i you he she we they me my your our their his her them us do does did can could will would should may might must have has had not no yes so than then there here what which who whom whose when where why how all any each few more most other some such only own same too very just about into over under again further once also up down out off am im dont doesnt isnt cant wont ill ive youre theyre lets get got let please one two'.split(' '))
const SYN = {
  dogs: 'dog', doggy: 'dog', canine: 'dog', pup: 'puppy', puppies: 'puppy', cats: 'cat', kitty: 'kitten', kittens: 'kitten', feline: 'cat',
  pets: 'dog', pet: 'dog', animal: 'dog', animals: 'zoo', wolves: 'wolf', lions: 'lion', tigers: 'tiger', bears: 'bear', birds: 'parrot', bird: 'parrot', fish: 'goldfish', fishes: 'goldfish',
  automobile: 'car', cars: 'car', vehicle: 'car', vehicles: 'car', bike: 'bicycle', bikes: 'bicycle', plane: 'airplane', planes: 'airplane', jet: 'airplane', flight: 'airplane', flights: 'airplane', trains: 'train', boats: 'boat', ships: 'ship', trucks: 'truck', buses: 'bus', parking: 'car', drive: 'car', driving: 'car',
  pc: 'computer', computers: 'computer', laptops: 'laptop', phones: 'phone', smartphone: 'phone', web: 'internet', online: 'internet', wifi: 'internet', app: 'software', apps: 'software', program: 'software', programs: 'software', coding: 'code', developer: 'programmer', engineer: 'programmer', robots: 'robot', booking: 'software', website: 'internet', email: 'internet', data: 'database', vector: 'database', vectors: 'database',
  glad: 'happy', cheerful: 'happy', fun: 'joy', loved: 'love', loving: 'love', thrilled: 'excited', peaceful: 'calm', quiet: 'calm', relax: 'calm', relaxing: 'calm', unhappy: 'sad', upset: 'sad', mad: 'angry', furious: 'angry', scared: 'afraid', fear: 'afraid', frightened: 'afraid', alone: 'lonely', sleepy: 'tired', welcome: 'friend', friendly: 'friend', friends: 'friend', kind: 'friend',
  trees: 'tree', woods: 'forest', flowers: 'flower', garden: 'flower', mountains: 'mountain', hills: 'mountain', rivers: 'river', sea: 'ocean', oceans: 'ocean', rainy: 'rain', raining: 'rain', wet: 'rain', snowy: 'snow', stormy: 'storm', storms: 'storm', thunder: 'storm', lightning: 'storm', wind: 'storm', windy: 'storm', weather: 'cloud', sunny: 'sun', sunshine: 'sun', hot: 'sun', stars: 'star', space: 'rocket', sky: 'cloud', cloudy: 'cloud', outdoor: 'park', outdoors: 'park', outside: 'park',
  football: 'soccer', sports: 'team', sport: 'team', swim: 'swimming', pool: 'swimming', run: 'running', jog: 'running', jogging: 'running', exercise: 'running', game: 'team', games: 'team', match: 'soccer',
  dollars: 'money', dollar: 'money', pay: 'cash', paying: 'cash', paid: 'cash', cost: 'price', costs: 'price', prices: 'price', cheap: 'price', expensive: 'rich', wage: 'salary', wages: 'salary', card: 'bank', refund: 'money', refunds: 'money', fee: 'price', fees: 'price', ticket: 'price', tickets: 'price', tip: 'cash', tips: 'cash',
  music: 'song', songs: 'song', sing: 'singer', singing: 'singer', band: 'concert', live: 'concert', gig: 'concert', guitars: 'guitar', drums: 'drum', jazz: 'piano', dance: 'concert',
  town: 'city', cities: 'city', schools: 'school', hospitals: 'hospital', restaurants: 'restaurant', cafes: 'cafe', coffeeshop: 'cafe', palace: 'castle', beaches: 'beach', parks: 'park', zoos: 'zoo', home: 'village', house: 'village', building: 'office', work: 'office', job: 'office', staff: 'team', shop: 'cafe', store: 'cafe', menu: 'restaurant',
  kings: 'king', queens: 'queen', royal: 'king', crown: 'queen', men: 'man', women: 'woman', boys: 'boy', girls: 'girl', kids: 'boy', kid: 'boy', child: 'baby', children: 'baby', babies: 'baby', mom: 'mother', mum: 'mother', dad: 'father', parents: 'mother', parent: 'mother', guest: 'friend', guests: 'friend', visitor: 'friend', visitors: 'friend', customer: 'friend', customers: 'friend', people: 'team', person: 'man', cook: 'chef', cooks: 'chef', doctors: 'doctor', vet: 'doctor', teachers: 'teacher', nurse: 'doctor',
  apples: 'apple', bananas: 'banana', berries: 'strawberry', fruit: 'apple', fruits: 'apple', cakes: 'cake', cookies: 'cookie', sweets: 'candy', dessert: 'cake', desserts: 'cake', sandwich: 'bread', sandwiches: 'bread', toast: 'bread', burgers: 'burger', pizzas: 'pizza', noodles: 'pasta', drink: 'tea', drinks: 'tea', espresso: 'coffee', latte: 'coffee', food: 'pasta', meal: 'soup', meals: 'soup', lunch: 'salad', dinner: 'pasta', breakfast: 'bread', eat: 'pasta', eating: 'pasta', snack: 'cookie', snacks: 'cookie', vegan: 'salad', vegetables: 'salad', milk: 'cheese', icecream: 'candy',
}
const stem = (t) => {
  if (BY_WORD.has(t)) return t
  if (SYN[t]) return SYN[t]
  for (const s of ['ies', 'es', 's', 'ing', 'ed', 'ly']) if (t.length > s.length + 2 && t.endsWith(s)) {
    const b = t.slice(0, -s.length)
    if (BY_WORD.has(b)) return b
    if (SYN[b]) return SYN[b]
    if (s === 'ies' && BY_WORD.has(b + 'y')) return b + 'y'
    if (BY_WORD.has(b + 'e')) return b + 'e'
  }
  return null
}

// Split text into tokens and say what the model does with each one.
// kind: 'word' (in the dictionary), 'stop' (skipped filler), 'unknown' (no star for it: tiny hashed vector).
export function tokenize(text) {
  const out = []
  const re = /[A-Za-z][A-Za-z']*|\d+/g
  let m
  while ((m = re.exec(text))) {
    const raw = m[0], t = raw.toLowerCase().replace(/'/g, '')
    if (STOP.has(t)) { out.push({ raw, t, kind: 'stop', start: m.index }); continue }
    const lemma = stem(t)
    if (lemma) out.push({ raw, t, kind: 'word', lemma, ref: BY_WORD.get(lemma), start: m.index })
    else out.push({ raw, t, kind: 'unknown', start: m.index, id: 1000 + (hash(t) % 29000) })
  }
  return out
}

// Fake-but-stable token ids, so Engineer mode can show "text → ids → vectors" like a real tokenizer would.
export const tokenId = (tok) => tok.kind === 'word' ? 2000 + tok.ref.id * 37 % 28000 : tok.kind === 'stop' ? 100 + (hash(tok.t) % 900) : tok.id

function unknownVec(t) { const r = rng(hash('u:' + t)); return Array.from({ length: DIM }, () => (r() - 0.5) * 0.25) }

// Embed any text: mean-pool the vectors of its words (what sentence-transformers do after the transformer),
// then normalise to length 1. Returns the vector plus the tokens and how much each one contributed.
export function embed(text) {
  const tokens = tokenize(text)
  const sum = new Array(DIM).fill(0)
  let n = 0
  for (const tk of tokens) {
    if (tk.kind === 'stop') continue
    const v = tk.kind === 'word' ? tk.ref.vec : unknownVec(tk.t)
    const w = tk.kind === 'word' ? 1 : 0.35
    for (let i = 0; i < DIM; i++) sum[i] += v[i] * w
    n += w
  }
  if (!n) return { vec: null, tokens, raw: sum }
  const raw = sum.map((x) => x / n)
  return { vec: normalize(raw), tokens, raw }
}

// Which named dials dominate a vector (for "why is this star here?" explanations).
export function topDials(vec, k = 3) {
  return DIALS.map((d, i) => ({ ...d, i, v: vec[i] })).sort((a, b) => b.v - a.v).slice(0, k).filter((d) => d.v > 0.05)
}
