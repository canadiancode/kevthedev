/* Shared behaviour for guide pages from 002 on: Mac/Windows pick, "Run in" labels, copy buttons and
   folding prompts. Guide 001 (local-models.js) keeps its own copy on purpose: it's tested and frozen. */

// Same storage keys as guide 001, so a reader's pick there carries over here.
const OS_KEY = 'kh-guide-os'
const HELPER_KEY = 'kh-guide-helper'
const OS_NAME = { mac: 'Mac', win: 'Windows' }

/* "Run in:" labels ------------------------------------------------------------ */
// Guide 001 asks "Claude or ChatGPT?" in step 1 and saves the answer. Later guides reuse it.

const HELPER_WHERE = {
  claude: 'Claude → Code tab',
  chatgpt: 'ChatGPT → Codex',
  none: 'Claude or ChatGPT',
}

// Prompts that read strangers' text (links, commands) run in the normal chat, with no computer access.
const CHAT_WHERE = {
  claude: 'Claude → normal chat',
  chatgpt: 'ChatGPT → normal chat',
  none: 'Claude or ChatGPT → normal chat',
}

export function labelHelperPrompts(answer) {
  const where = HELPER_WHERE[answer] || HELPER_WHERE.none
  const chat = CHAT_WHERE[answer] || CHAT_WHERE.none
  document.querySelectorAll('[data-where="helper"] b').forEach((b) => (b.textContent = where))
  document.querySelectorAll('[data-where="chat"] b').forEach((b) => (b.textContent = chat))
}

export function initHelperLabels() {
  let saved = null
  try {
    saved = localStorage.getItem(HELPER_KEY)
  } catch (e) {}
  labelHelperPrompts(saved || 'none')
}

/* Mac or Windows: the whole page (and every prompt) follows this pick ---------- */
// The HTML ships with data-os="mac" so Mac readers never see a flash. On first
// visit we guess from the browser, after that we remember the reader's pick.

export function initOSPick() {
  const osButtons = document.querySelectorAll('[data-os-pick]')

  function pickOS(os, save = true) {
    if (!OS_NAME[os]) os = 'mac'
    document.documentElement.dataset.os = os
    osButtons.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.osPick === os)))
    document.querySelectorAll('[data-os-label]').forEach((el) => (el.textContent = OS_NAME[os]))
    if (save) {
      try {
        localStorage.setItem(OS_KEY, os)
      } catch (e) {}
    }
  }

  function guessOS() {
    const p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent
    return /win/i.test(p) ? 'win' : 'mac'
  }

  osButtons.forEach((b) => b.addEventListener('click', () => pickOS(b.dataset.osPick)))

  // Arrow keys move between the two options, like normal radio buttons.
  document.querySelectorAll('[role="radiogroup"][data-os-group]').forEach((group) => {
    group.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault()
      const next = document.documentElement.dataset.os === 'mac' ? 'win' : 'mac'
      pickOS(next)
      group.querySelector(`[data-os-pick="${next}"]`).focus()
    })
  })

  let saved = null
  try {
    saved = localStorage.getItem(OS_KEY)
  } catch (e) {}
  pickOS(saved || guessOS(), false)
}

/* Copy-to-clipboard for prompt boxes ------------------------------------------- */
// innerText skips the hidden Mac or Windows lines, so readers copy only their own version.

export function initCopyButtons() {
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = document.getElementById(btn.dataset.copy).innerText
      const label = btn.textContent
      try {
        await navigator.clipboard.writeText(text)
        btn.textContent = 'Copied. Go paste it.'
      } catch (e) {
        btn.textContent = 'Copy failed, select it manually'
      }
      btn.classList.add('is-done')
      setTimeout(() => {
        btn.textContent = label
        btn.classList.remove('is-done')
      }, 2200)
    })
  })
}

/* Long prompts start folded: show the top, expand for the rest ----------------- */

export function initFoldingPrompts() {
  document.querySelectorAll('.g-prompt.is-collapsible').forEach((fig) => {
    const btn = fig.querySelector('.g-expand')
    const label = btn.querySelector('span')
    btn.addEventListener('click', () => {
      const open = fig.classList.toggle('is-open')
      btn.setAttribute('aria-expanded', String(open))
      label.textContent = open ? 'Fold it back up' : 'Show the whole thing'
      if (!open) fig.scrollIntoView({ block: 'nearest' })
    })
  })
}
