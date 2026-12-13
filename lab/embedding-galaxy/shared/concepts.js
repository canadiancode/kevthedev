// The same ideas at three depths, shared by the galaxy and the counting chapter so Basic / Standard / Engineer mean the same thing
// everywhere. `llm` ties each idea back to chatbots, which is why most visitors are here.

export const LEVELS = [
  { key: 'basic', label: 'Basic', sub: 'new to this' },
  { key: 'standard', label: 'Standard', sub: 'some tech' },
  { key: 'engineer', label: 'Engineer', sub: 'show me the math' },
]

export const CONCEPTS = {
  embedding: {
    title: 'Embedding',
    basic: 'A list of numbers that describes what a word or sentence means. Things with similar meanings get similar lists, so they end up close together, like stars in the same constellation.',
    standard: 'A fixed-length vector produced by a model from a piece of text. The model is trained so that texts used in similar ways land near each other. Here each star is one embedding.',
    engineer: 'f: text → ℝᵈ, trained contrastively so cos(f(a), f(b)) is high for related pairs. Production models output d = 384 (MiniLM), 768 (BERT-base) or 1536–3072 (OpenAI text-embedding-3). This toy uses d = 32: 24 named dims + 8 latent.',
    llm: 'Chatbots can’t search your files by meaning on their own. Embeddings are how they find the right page to read.',
  },
  numbers: {
    title: 'Meaning → numbers',
    basic: 'Imagine scoring every word on lots of sliders: “how much is it an animal?”, “how royal?”, “how sweet?”. “Kitten” scores high on animal, pet and young. Those scores, in order, are its numbers.',
    standard: 'Each position in the vector is a feature. In this demo the first 24 have names so you can read them. A real model learns its own features during training, and none of them come with labels.',
    engineer: 'Real dimensions are not individually interpretable; meaning is distributed across many of them (superposition). Probing and sparse autoencoders can recover directions like “royalty” as linear combinations of dims.',
    llm: 'An LLM turns every word it reads into a vector like this before it does anything else.',
  },
  dimension: {
    title: 'Dimension',
    basic: 'One slider. A word’s spot in the galaxy depends on all its sliders at once. We can only draw three directions, so the map is squashed, but the maths still uses all of them.',
    standard: 'One number in the vector. With 32 dimensions every star actually lives in 32-D space; the 3-D view is a projection that keeps nearby stars nearby as well as it can.',
    engineer: 'Projection here is PCA (linear, global distances) or t-SNE (non-linear, local neighbourhoods). Neither preserves everything: always trust the cosine score over the on-screen distance.',
    llm: 'GPT-class models use thousands of dimensions internally. More dimensions means room for finer shades of meaning.',
  },
  similarity: {
    title: 'Cosine similarity',
    basic: 'How close two meanings are, from −1 to 1. Near 1: nearly the same idea. Near 0: unrelated. It’s measured by the angle between two arrows, not by how long they are.',
    standard: 'cos θ between two vectors. 1 means they point the same way, 0 means at right angles (unrelated). Most search engines rank results by this score.',
    engineer: 'cos(a,b) = a·b / (‖a‖‖b‖). With unit-normalised vectors it equals the dot product, so ANN libraries often store normalised vectors and use inner-product search. Euclidean distance gives the same ranking: ‖a−b‖² = 2 − 2cos.',
    llm: 'When a chatbot “searches your documents”, this one number decides what it gets to read.',
  },
  neighbours: {
    title: 'Nearest neighbours',
    basic: 'The stars closest to yours. If you search for “puppy”, its neighbours are dog, kitten and cat: words that mean similar things.',
    standard: 'The k items with the highest similarity to a query vector. This is the core operation of every vector database.',
    engineer: 'Exact k-NN is O(N·d) per query. At millions of vectors, approximate indexes (HNSW, IVF-PQ, ScaNN) trade a sliver of recall for 100–1000× speed.',
    llm: 'Retrieval-augmented chatbots run a nearest-neighbour search on every question you ask.',
  },
  analogy: {
    title: 'Meaning has directions',
    basic: 'Go from “man” to “king” and you’ve added “royalty”. Add that same step to “woman” and you land on “queen”. Meaning isn’t just places; it has directions you can travel.',
    standard: 'Vector arithmetic: king − man + woman ≈ queen. The difference between two embeddings captures a relationship, and that relationship can be applied elsewhere.',
    engineer: 'v = normalise(e_king − e_man + e_woman); argmax over V∖{king, man, woman} of cos(v, e_w). Famous from word2vec (Mikolov 2013). Works less cleanly in modern contextual models.',
    llm: 'This is why models can generalise: relationships learned for one pair of words transfer to others.',
  },
  tokens: {
    title: 'Tokens',
    basic: 'Before anything else, text is cut into pieces. Tiny filler words like “the” and “is” carry little meaning; the important words do the heavy lifting.',
    standard: 'A tokenizer splits text into tokens, each with an id. Real models use word-pieces (“embed” + “##ding”), not whole words, so they can handle any word, even made-up ones.',
    engineer: 'WordPiece / BPE vocabularies of ~30k–200k entries. This toy has a 130-word dictionary plus synonyms; unknown words get a small hashed vector, and stopwords are dropped instead of attention-weighted.',
    llm: 'LLMs read and are billed in tokens. “Context window: 200k tokens” is a token count, not a word count.',
  },
  pooling: {
    title: 'Sentence embedding',
    basic: 'A whole sentence becomes one star too. Roughly, it’s the average of its words’ stars, so “my dog loves the beach” lands between the pet stars and the beach stars.',
    standard: 'Sentence-embedding models run the text through a transformer, then average the token vectors (mean pooling) into one vector for the whole text.',
    engineer: 'mean-pool over non-padding token states, then L2-normalise. Here we skip the transformer and mean-pool static word vectors, which loses word order: “dog bites man” = “man bites dog”.',
    llm: 'Every chunk of your documents, and every question you ask, gets turned into one of these.',
  },
  chunking: {
    title: 'Chunking',
    basic: 'Long documents are cut into bite-sized pieces before they become stars. Each piece gets its own star, so a search can find the exact paragraph you need instead of the whole book.',
    standard: 'Splitting documents into passages before embedding. Too big and one vector blurs several topics together. Too small and each piece loses its context. Paragraphs are a good default.',
    engineer: 'Strategies: fixed-size (tokens) with overlap, sentence / paragraph, recursive by separators, semantic (split where adjacent-sentence similarity dips). Typical: 200–800 tokens, 10–20% overlap. Evaluate with recall@k on real questions.',
    llm: 'Bad chunking is the #1 reason “chat with your docs” tools give wrong answers.',
  },
  overlap: {
    title: 'Overlap',
    basic: 'Letting each piece repeat the last few words of the one before, so an idea that falls on a cut isn’t chopped in half.',
    standard: 'Fixed-size chunks share some words with their neighbour. It costs storage but stops sentences being split away from their context.',
    engineer: 'stride = size − overlap. Storage and embedding cost scale by size / stride. Overlap helps fixed-size chunkers; structure-aware chunkers need less.',
    llm: 'Most RAG frameworks default to some overlap for exactly this reason.',
  },
  vectordb: {
    title: 'Vector database',
    basic: 'A library that sorts things by meaning instead of by alphabet. You hand it a question, it hands back the pieces of text whose stars are closest.',
    standard: 'A store of (id, vector, original text, metadata) rows with a fast similarity search. Examples: pgvector, Pinecone, Qdrant, Weaviate, Chroma.',
    engineer: 'Rows: {id, embedding float32[d], payload}. Index: HNSW (graph, great recall, RAM-heavy) or IVF-PQ (clustered + compressed). Supports metadata filters, hybrid BM25 + vector scoring, and upserts.',
    llm: 'This is the “memory” bolted onto a chatbot so it can answer from your company’s documents.',
  },
  topk: {
    title: 'Top-k',
    basic: 'How many of the closest pieces to fetch. Fetch too few and you might miss the answer; fetch too many and you bury it in noise.',
    standard: 'The number of results returned by the search. RAG apps usually use 3–10, sometimes with a minimum similarity cut-off.',
    engineer: 'Trade-off between recall@k and prompt budget. Often over-fetch (k=20–50) then re-rank with a cross-encoder down to 3–5.',
    llm: 'Every retrieved chunk costs prompt tokens, so k is also a cost knob.',
  },
  rag: {
    title: 'RAG',
    basic: 'Retrieval-Augmented Generation: before the chatbot answers, it looks up the most relevant pieces of your documents and reads them first. Like an open-book exam.',
    standard: 'Embed the question → search the vector DB → paste the top chunks into the prompt → the LLM answers using them and can cite them. The LLM itself never changes.',
    engineer: 'Pipeline: ingest (parse → chunk → embed → upsert), query (embed → ANN top-k → optional rerank → prompt assembly with citations → generate). Failure modes: bad chunks, embedding/query mismatch, k too small, lost-in-the-middle.',
    llm: 'Most “AI assistant for your company” products are this pipeline.',
  },
  projection: {
    title: 'The 3D map',
    basic: 'The real galaxy has 32 directions; we can only show three. So the map is a squashed shadow: close stars really are similar, but far-apart ones might be closer than they look.',
    standard: 'We project 32-D vectors down to 3-D. t-SNE keeps neighbours together (good clusters); PCA keeps the biggest overall spread (honest distances, messier clusters).',
    engineer: 't-SNE: perplexity 12, 700 iters, exact gradients, seeded. New points are placed by similarity-weighted interpolation of their 6 nearest neighbours, since t-SNE has no out-of-sample map.',
    llm: 'Tools like Nomic Atlas and TensorBoard’s projector use the same trick to let people explore embeddings.',
  },
}

export const levelText = (key, level) => CONCEPTS[key]?.[level] ?? ''

// Similarity, described in words for each level.
export function describeScore(s, level) {
  if (level === 'engineer') return `cos = ${s.toFixed(3)}`
  const band = s > 0.9 ? 'Almost the same meaning' : s > 0.75 ? 'Very similar' : s > 0.5 ? 'Related' : s > 0.25 ? 'Loosely related' : 'Unrelated'
  return level === 'basic' ? band : `${band} · ${s.toFixed(2)}`
}
