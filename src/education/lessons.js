/* The lesson list: one source of truth for the sidebar, prev/next links and page titles.
   needs: what the lesson downloads to run live.
     'none'      pure JavaScript, nothing to download
     'tokenizer' a tokenizer file (a few MB)
     'embedder'  the search model (about 133 MB), no chat model
     'model'     a chat model (290 MB to 2.3 GB; Light by default) */

export const GROUPS = [
  { id: 'how-models-work', label: 'How models work' },
  { id: 'talking-to-ai', label: 'Talking to AI' },
  { id: 'trust', label: 'Trust & accuracy' },
  { id: 'outside-info', label: 'Reaching outside info' },
  { id: 'reading-documents', label: 'Reading documents' },
  { id: 'agents', label: 'Agents' },
  { id: 'security', label: 'Security' },
  { id: 'running-ai', label: 'Running AI at home' },
]

const L = (slug, group, title, tagline, needs) => ({ slug, group, title, tagline, needs })

export const LESSONS = [
  L('tokens', 'how-models-work', 'Tokens', 'Watch text get cut into the pieces an AI actually reads.', 'tokenizer'),
  L('next-word', 'how-models-work', 'Next word', 'AI writes by guessing the next piece, over and over. See its odds.', 'model'),
  L('context-window', 'how-models-work', 'Context window', 'How much the AI can read at once, and what falls off the end.', 'tokenizer'),

  L('better-prompts', 'talking-to-ai', 'Better prompts', 'A vague prompt and a clear one, side by side.', 'model'),
  L('thinking', 'talking-to-ai', 'Thinking models', 'Let the model think out loud first, and read what it thought.', 'model'),

  L('hallucinations', 'trust', 'Hallucinations', "Ask about things the model can't know and watch it answer anyway.", 'model'),
  L('check-the-answer', 'trust', 'Check the answer', 'Ways to catch the mistakes before they catch you.', 'model'),

  L('tool-calling', 'outside-info', 'Tool calling', 'The model asks, your code runs it.', 'model'),
  L('ask-a-database', 'outside-info', 'Ask a database', 'Plain English in, SQL out, rows back.', 'model'),
  L('mcp', 'outside-info', 'MCP', 'The standard way to plug tools into an AI, message by message.', 'model'),

  L('split-read', 'reading-documents', 'Split & Read', 'Cut a document into pieces and have the model read them in order, taking notes until it can answer.', 'model'),
  L('rag', 'reading-documents', 'RAG', 'Find the chunks closest to your question and hand only those to the model.', 'model'),
  L('agentic-rag', 'reading-documents', 'Agentic RAG', 'Let the model run its own searches and decide when it knows enough.', 'model'),

  L('agent-loop', 'agents', 'The agent loop', 'Think, act, look at the result, repeat.', 'model'),
  L('team-of-agents', 'agents', 'Team of agents', 'Several AIs with different jobs check each other.', 'model'),
  L('memory', 'agents', 'Memory', 'What an AI remembers between chats, and why it forgets.', 'model'),
  L('skills', 'agents', 'Skills', 'Instruction files the AI loads only when it needs them.', 'model'),

  L('prompt-injection', 'security', 'Prompt injection', 'Hidden instructions in what the AI reads.', 'model'),
  L('data-leaks', 'security', 'Data leaks through links', "How one link in an AI's answer can carry your data away.", 'none'),
  L('guardrails', 'security', 'Guardrails', 'The safety layers around a model, and what gets through.', 'model'),
  L('safe-or-risky', 'security', 'Safe or risky?', 'Which files and commands would you let an agent touch?', 'none'),

  L('local-stack', 'running-ai', 'The local AI stack', 'Model, runtime and interface: the three layers of running AI yourself, and what inference does.', 'model'),
  L('model-size', 'running-ai', 'Model size & quantization', 'What "27B" and "4-bit" actually mean.', 'none'),
  L('will-it-fit', 'running-ai', 'Will it fit?', 'Pick your memory and see which models your computer can run.', 'none'),
  L('local-vs-cloud', 'running-ai', 'Local vs cloud', 'Privacy, cost and speed, with a speed test on your device.', 'model'),
]

const GROUP_LABEL = Object.fromEntries(GROUPS.map((g) => [g.id, g.label]))
LESSONS.forEach((l, i) => {
  l.groupLabel = GROUP_LABEL[l.group]
  l.index = i
  l.href = `/education/${l.slug}/`
})

export const NEEDS_LABEL = {
  none: 'No download',
  tokenizer: 'Tiny download',
  embedder: 'Small download',
  model: 'Runs a small model',
}

export function getLesson(slug) {
  return LESSONS.find((l) => l.slug === slug) || null
}

export function neighbours(slug) {
  const i = LESSONS.findIndex((l) => l.slug === slug)
  return { prev: i > 0 ? LESSONS[i - 1] : null, next: i >= 0 && i < LESSONS.length - 1 ? LESSONS[i + 1] : null }
}
