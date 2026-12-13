// A small made-up document to chunk, embed and search, plus the chunkers and the RAG prompt builder.
// The handbook is fictional on purpose: an LLM has never seen it, so the only way it could answer questions
// about it is if we retrieve the right chunks and paste them into the prompt. That is the whole point of RAG.
import { embed } from './corpus.js'
import { search } from './space.js'

export const DOC = {
  title: 'Harbourlight Zoo & Café · Visitor handbook',
  source: 'harbourlight-handbook.md',
  text: `Welcome to Harbourlight, the small seaside zoo with a cafe on the beach. We are open every day from nine until six, and the park stays open until sunset in summer.

Animals. Our zoo is home to two lions, a family of wolves, a very old elephant and a playful dolphin called Pip. Children can feed the goldfish and meet the parrot at noon. Please do not feed the bears.

Pets. Dogs are welcome in the park and on the beach if they stay on a lead. Cats and other pets must stay at home. Guide dogs may go everywhere, including the cafe.

Food and drink. The cafe serves coffee, tea, soup, fresh bread and sandwiches all day. Pizza and pasta are served at lunch and dinner. Our chef bakes chocolate cake and cookies every morning, and the strawberry cake sells out fast.

Tickets and money. A day ticket costs twelve dollars for adults and six dollars for children. Babies are free. We take cash and card, and you can buy tickets online on our website. Refunds are possible if a storm closes the zoo.

Weather. If there is a storm, rain or strong wind, the beach and the outdoor animals close for safety. The cafe and the indoor ocean room stay open. In snow we open late.

Getting here. The bus stops at the gate every twenty minutes. The train station is a short walk away, and there is parking for cars and bicycles. The nearest airport is in the city, one hour by train.

Music nights. Every Friday the cafe hosts live music with a piano and guitar, and once a month a singer from the village plays a concert on the beach. Tickets for concerts are sold separately.

Staff and jobs. We are hiring a cook for the kitchen and a programmer to look after our booking software and database. Every member of the team gets a salary review once a year.`,
}

export const STRATEGIES = [
  { key: 'paragraph', label: 'By paragraph', short: 'Paragraph' },
  { key: 'sentence', label: 'By sentence', short: 'Sentence' },
  { key: 'fixed', label: 'Fixed size', short: 'Fixed' },
]

// Split the document into chunks. Every chunk keeps its character range so the UI can highlight it.
// size/overlap are in words for 'fixed'; for 'sentence', `size` is sentences per chunk.
export function chunk(text, { strategy = 'paragraph', size = 40, overlap = 8 } = {}) {
  const out = []
  if (strategy === 'paragraph') {
    const re = /[^\n]+(?:\n(?!\n)[^\n]+)*/g
    let m
    while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length })
  } else if (strategy === 'sentence') {
    const sents = []
    const re = /[^.!?\n]+[.!?]+/g
    let m
    while ((m = re.exec(text))) { const lead = m[0].length - m[0].trimStart().length; sents.push({ start: m.index + lead, end: m.index + m[0].length }) }
    const per = Math.max(1, Math.round(size))
    for (let i = 0; i < sents.length; i += per) out.push({ start: sents[i].start, end: sents[Math.min(sents.length, i + per) - 1].end })
  } else {
    const words = []
    const re = /\S+/g
    let m
    while ((m = re.exec(text))) words.push({ start: m.index, end: m.index + m[0].length })
    const n = Math.max(4, Math.round(size)), ov = Math.min(n - 1, Math.max(0, Math.round(overlap)))
    for (let i = 0; i < words.length; i += n - ov) {
      const j = Math.min(words.length, i + n)
      out.push({ start: words[i].start, end: words[j - 1].end, cut: j < words.length })
      if (j >= words.length) break
    }
  }
  return out.map((c, i) => {
    const body = text.slice(c.start, c.end)
    const e = embed(body)
    return { id: 'c' + i, idx: i, kind: 'chunk', ...c, text: body, vec: e.vec, tokens: e.tokens, words: body.split(/\s+/).length, chars: body.length }
  })
}

// A rough token count (≈ 0.75 words per token for English) so Standard/Engineer can talk in tokens.
export const approxTokens = (s) => Math.max(1, Math.round(s.split(/\s+/).filter(Boolean).length / 0.75))

export const SAMPLE_QUESTIONS = [
  'Can I bring my dog?',
  'What cake does the cafe sell?',
  'What happens if there is a storm?',
  'How much is a ticket for kids?',
  'Is there live music?',
  'How do I get there by train?',
  'Are you hiring a programmer?',
]

export function retrieve(question, chunks, k = 3) {
  const q = embed(question)
  return { q, hits: q.vec ? search(q.vec, chunks, k) : [] }
}

// What actually gets sent to the LLM: instructions + retrieved chunks + the question.
export function buildPrompt(question, hits, who = 'the Harbourlight help desk') {
  const sources = hits.map((h, i) => `[${i + 1}] ${h.item.text.replace(/\s+/g, ' ').trim()}`).join('\n\n')
  return `You are ${who}. Answer using only the sources below. If they don't contain the answer, say you don't know. Cite sources like [1].

Sources:
${sources}

Question: ${question}`
}
