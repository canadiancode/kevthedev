// "Where do the numbers come from?" — learning word vectors by counting, with no neural network.
// 1. A small library of plain sentences (editable by the reader).
// 2. Slide a window over each sentence and count which words appear near which (a co-occurrence table).
// 3. Re-weight the counts with PPMI so common words like "very" stop dominating.
// 4. Squash the wide table down to a few columns with SVD (this is LSA, 1990).
// Every number here is computed from the text at runtime. Nothing about meaning is typed in by hand.

export const LIBRARY = `
I fed the dog this morning.
I fed the cat this morning.
The dog sleeps on the sofa.
The cat sleeps on the sofa.
We took the dog to the vet.
We took the cat to the vet.
The vet checked the dog and its fur.
The vet checked the cat and its fur.
My dog is a friendly pet.
My cat is a friendly pet.
The puppy chased a ball in the garden.
The kitten chased a ball of string.
The puppy drinks milk and sleeps a lot.
The kitten drinks milk and sleeps a lot.
A puppy grows into a dog.
A kitten grows into a cat.
The dog wagged its tail at the vet.
The cat flicked its tail at the vet.
Our pet dog has soft brown fur.
Our pet cat has soft grey fur.
The dog barked at the postman.
The cat purred on my lap.
We feed the pet twice a day.
A dog is an animal.
A cat is an animal.
A horse is a big animal.
A lion is a wild animal.
The tiger is a wild animal with striped fur.
The wolf is a wild animal that hunts at night.
The zoo keeper fed every animal.
The vet looked after the sick animal.
The horse ate hay in the field.
The farmer fed the horse and the dog.
The lion slept in the sun at the zoo.
The tiger paced around the zoo.
We saw a lion and a tiger at the zoo.
The wolf howled at night in the forest.
A wild wolf has thick grey fur.
The horse has a long tail and a soft nose.
Every animal at the zoo needs food and water.
The children fed the horse an apple.
The keeper checked the lion and its paws.
The tiger is a big cat.
The lion is a big cat with a loud roar.
A wolf looks like a big wild dog.
The animal hid in the forest.
We ate pizza for dinner.
We ate pasta for dinner.
The pizza had melted cheese on top.
The pasta had melted cheese on top.
I baked bread in the oven.
I baked a cake in the oven.
The bread was warm and fresh.
The cake was sweet and fresh.
She cut a slice of pizza.
She cut a slice of cake.
He ate a slice of bread with cheese.
The soup was hot and tasty.
We ordered soup and bread at the cafe.
The cafe serves pizza and pasta.
The cafe serves cake and coffee.
Cheese tastes great on toast.
The chef cooked pasta in a big pot.
The chef cooked soup in a big pot.
Pizza is my favourite food.
Pasta is my favourite food.
Bread is a simple food.
The kitchen smelled of fresh bread.
We shared a cheese pizza in the kitchen.
I ate a bowl of soup for lunch.
I ate a bowl of pasta for lunch.
The chef baked the pizza in a hot oven.
Dessert was chocolate cake.
We bought bread, cheese and milk at the shop.
The food at the cafe was tasty.
I drove the car to work.
I drove the truck to work.
The bus took us to work.
The train took us to the city.
The car needs fuel.
The truck needs fuel.
The bus needs fuel.
We parked the car near the station.
The train left the station on time.
The bus stopped at the station.
She rode her bike to work.
He rode his bike to the city.
The car has four wheels.
The truck has big wheels.
The bike has two wheels.
The driver stopped the bus.
The driver parked the truck.
The driver started the car.
Traffic slowed the car and the bus.
The road was busy with cars and trucks.
The train was faster than the car.
We fixed a flat tyre on the bike.
Our car broke down on the road.
The truck carried food to the shop.
It was a very hot day.
It was a very cold day.
The weather was hot.
The weather was cold.
The water was hot.
The water was cold.
Wear a coat when the weather is cold.
Wear a hat when the weather is hot.
The soup was too hot.
The milk was too cold.
In summer the days are hot.
In winter the days are cold.
I love my dog.
I love my cat.
I love pizza.
The dog played in the park.
The children played in the park.
We walked the dog in the park.
The animal sleeps in the barn.
We took the sick animal to the vet.
The vet checked the animal and its fur.
Our pet is a small animal with soft fur.
The puppy needs a vet and a warm bed.
We took the puppy to the park.
The kitten has soft fur and a tiny tail.
We fed the puppy and the kitten.
The animal wagged its tail.
A pet animal needs food, water and a walk in the park.
`.trim()

export const STOP = new Set(('a an the and or but of to in on at by for with from into onto over under is are was were be been being am ' +
  'it its this that these those there here i we you he she they me us him her them my our your his their ' +
  'has have had do does did not no so as than then very too every some all lot day this when what who').split(' '))

// The words we draw as stars. Colours are OUR labels, added only to check the result afterwards;
// the counting never sees them.
export const GROUPS = [
  { key: 'animal', label: 'Animals (our label)', color: '#7fb4ff', words: ['dog', 'cat', 'puppy', 'kitten', 'animal', 'pet', 'horse', 'lion', 'tiger', 'wolf', 'vet', 'zoo', 'fur', 'tail'] },
  { key: 'food', label: 'Food (our label)', color: '#ffb36b', words: ['pizza', 'pasta', 'bread', 'cake', 'cheese', 'soup', 'food', 'cafe', 'chef', 'oven', 'slice'] },
  { key: 'vehicle', label: 'Vehicles (our label)', color: '#8be3b0', words: ['car', 'truck', 'bus', 'train', 'bike', 'driver', 'wheels', 'fuel', 'station', 'road'] },
  { key: 'weather', label: 'Weather (our label)', color: '#e8a3ff', words: ['hot', 'cold', 'weather', 'water', 'summer', 'winter'] },
]
export const SHOWN = GROUPS.flatMap((g) => g.words.map((w) => ({ word: w, group: g.key, color: g.color })))

const STEM = { cars: 'car', trucks: 'truck', wheels: 'wheels', days: 'day' }
export function words(sentence) {
  return sentence.toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean).map((w) => STEM[w] || w)
}
export function sentences(text) {
  return text.split(/\n+|(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)
}

// Sliding-window co-occurrence. Stopwords are dropped first, so the window sees content words only.
export function count(text, window = 3) {
  const sents = sentences(text).map((s) => words(s).filter((w) => !STOP.has(w)))
  const vocab = new Map()
  for (const s of sents) for (const w of s) if (!vocab.has(w)) vocab.set(w, vocab.size)
  const V = vocab.size
  const C = new Float64Array(V * V)
  const freq = new Float64Array(V)
  for (const s of sents) {
    for (let i = 0; i < s.length; i++) {
      const a = vocab.get(s[i]); freq[a]++
      for (let j = Math.max(0, i - window); j <= Math.min(s.length - 1, i + window); j++) {
        if (j === i) continue
        C[a * V + vocab.get(s[j])] += 1
      }
    }
  }
  const list = [...vocab.keys()]
  return { vocab, list, V, C, freq, sents }
}

// Positive pointwise mutual information: "how much MORE often do these two meet than chance?"
export function ppmi({ V, C }) {
  const row = new Float64Array(V), col = new Float64Array(V)
  let total = 0
  for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) { const c = C[i * V + j]; row[i] += c; col[j] += c; total += c }
  // context smoothing (alpha 0.75) as in Levy & Goldberg 2015, so rare contexts don't dominate
  let colA = 0; const cA = new Float64Array(V)
  for (let j = 0; j < V; j++) { cA[j] = Math.pow(col[j], 0.75); colA += cA[j] }
  const P = new Float64Array(V * V)
  for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) {
    const c = C[i * V + j]
    if (!c) continue
    const v = Math.log((c / total) / ((row[i] / total) * (cA[j] / colA)))
    if (v > 0) P[i * V + j] = v
  }
  return P
}

// Truncated SVD of a symmetric V×V matrix via block power iteration (orthogonal iteration).
export function svd(M, V, k = 24, iters = 60, seed = 7) {
  let s = seed
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5
  let Q = Array.from({ length: k }, () => Float64Array.from({ length: V }, rand))
  const mul = (v) => { const out = new Float64Array(V); for (let i = 0; i < V; i++) { let acc = 0; const r = i * V; for (let j = 0; j < V; j++) acc += M[r + j] * v[j]; out[i] = acc } return out }
  const orth = (vs) => {
    for (let a = 0; a < vs.length; a++) {
      for (let b = 0; b < a; b++) { let d = 0; for (let i = 0; i < V; i++) d += vs[a][i] * vs[b][i]; for (let i = 0; i < V; i++) vs[a][i] -= d * vs[b][i] }
      let n = 0; for (let i = 0; i < V; i++) n += vs[a][i] ** 2; n = Math.sqrt(n) || 1
      for (let i = 0; i < V; i++) vs[a][i] /= n
    }
    return vs
  }
  orth(Q)
  for (let t = 0; t < iters; t++) Q = orth(Q.map(mul))
  const vals = Q.map((q) => { const m = mul(q); let d = 0; for (let i = 0; i < V; i++) d += m[i] * q[i]; return d })
  // word i's embedding: its coordinates on the top-k directions, scaled by sqrt(|value|)
  const emb = Array.from({ length: V }, (_, i) => Float64Array.from(Q, (q, c) => q[i] * Math.sqrt(Math.abs(vals[c]))))
  return { emb, vals }
}

export function cosine(a, b) {
  let d = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
  return na && nb ? d / Math.sqrt(na * nb) : 0
}

// Full pipeline. Returns everything the UI needs to show each stage.
export function learn(text, { window = 3, dims = 8 } = {}) {
  const counts = count(text, window)
  const P = ppmi(counts)
  const k = Math.min(dims, counts.V - 1)
  const { emb, vals } = svd(P, counts.V, k)
  const vecOf = (w) => (counts.vocab.has(w) ? emb[counts.vocab.get(w)] : null)
  const rowOf = (w, M = counts.C) => { const i = counts.vocab.get(w); return i == null ? null : M.subarray(i * counts.V, (i + 1) * counts.V) }
  function neighbours(w, n = 6, pool = counts.list) {
    const v = vecOf(w); if (!v) return []
    return pool.filter((x) => x !== w && counts.vocab.has(x)).map((x) => ({ word: x, score: cosine(v, vecOf(x)) })).sort((a, b) => b.score - a.score).slice(0, n)
  }
  return { ...counts, P, emb, vals, k, vecOf, rowOf, neighbours }
}

// Top context words for a word straight from the raw table (what "the company it keeps" means).
export function company(model, w, n = 8) {
  const r = model.rowOf(w); if (!r) return []
  return [...r].map((c, j) => ({ word: model.list[j], c })).filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, n)
}
