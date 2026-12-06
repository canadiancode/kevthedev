/* The frame around every lesson: site header, topic sidebar, title + "The idea" box,
   prev/next links and footer. A lesson page calls mountLesson() once and fills the returned element.

   import { mountLesson } from '../shell.js'
   const { main } = mountLesson({ slug: 'tokens', idea: 'AI reads <b>tokens</b>...' })
   main.append(...) */

import './trusted-types.js' // first: registers the Trusted Types policies before anything touches the DOM
import { downloadsBar } from './ai/downloads.js'
import '../guide/guide.css'
import './lesson.css'
import { wireBackLinks } from '../guide/back.js'
import { initResourceWebMCP } from '../webmcp-resources.js'
import { GROUPS, LESSONS, NEEDS_LABEL, getLesson, neighbours } from './lessons.js'
import { h, ideaBox, modeBadge } from './ui.js'

/**
 * @param {object} o
 * @param {string} o.slug lesson slug from lessons.js
 * @param {string} [o.idea] trusted HTML for "The idea" box
 * @param {string} [o.title] overrides the registry title in the h1
 * @param {HTMLElement} [o.root=document.body] where to render
 * @returns {{main:HTMLElement, lesson:object, badge:{el:HTMLElement,set:Function}, headerExtra:HTMLElement}}
 *   main: put the lesson here. badge: live/replay/model badge next to the title (hidden for 'none' lessons until set).
 *   headerExtra: a slot beside the badge for small controls.
 */
export function mountLesson({ slug, idea = '', title, root = document.body } = {}) {
  const lesson = getLesson(slug)
  initResourceWebMCP()
  if (!lesson) throw new Error(`No lesson "${slug}" in src/education/lessons.js`)
  const { prev, next } = neighbours(slug)

  const nav = h('header', { class: 'g-nav' },
    h('a', { class: 'g-logo', href: '/', 'aria-label': 'KevTheDev home', text: 'K' }),
    h('span', { class: 'g-crumb' }, h('a', { class: 'e-crumb-link', href: '/education/', text: 'Education' }), h('i', { text: '/' }), lesson.groupLabel),
    h('a', { class: 'g-back', href: '/education/', 'data-back': true, html: 'All lessons <i>→</i>' }))

  // The mobile lesson bar sticks right under the header, whatever height the header ends up.
  new ResizeObserver(() => document.documentElement.style.setProperty('--e-nav-h', `${nav.offsetHeight}px`)).observe(nav)

  const side = sidebar(slug)
  const sideToggle = h('button', { type: 'button', class: 'e-side-toggle', 'aria-expanded': 'false', 'aria-controls': 'e-side' }, h('span', { text: 'Lessons' }), h('i', { 'aria-hidden': 'true', text: '▾' }))
  sideToggle.addEventListener('click', () => {
    const open = side.classList.toggle('is-open')
    sideToggle.setAttribute('aria-expanded', String(open))
  })

  const badge = modeBadge(lesson.needs === 'none' ? 'none' : 'idle')
  const headerExtra = h('div', { class: 'e-head-extra' })
  const main = h('div', { class: 'e-main' })

  const article = h('article', { class: 'e-article' },
    h('div', { class: 'e-head' },
      h('p', { class: 'eyebrow', html: `<b>${String(lesson.index + 1).padStart(2, '0')}</b>${lesson.groupLabel.replace(/&/g, '&amp;')}` }),
      h('h1', { text: title || lesson.title }),
      h('div', { class: 'e-head-row' }, badge.el, h('span', { class: 'e-needs', text: NEEDS_LABEL[lesson.needs] }), headerExtra)),
    idea ? ideaBox(idea) : null,
    main,
    pager(prev, next))

  const layout = h('div', { class: 'e-layout' }, h('div', { class: 'e-side-wrap' }, sideToggle, side), article)
  const foot = h('footer', { class: 'g-foot e-foot' },
    downloadsBar(),
    h('p', { html: 'Made by <a href="/">KevTheDev</a> in BC. The models here are small and run on your device, so expect them to be wrong sometimes. That\'s part of the lesson. Nothing you type is sent anywhere. Follow along on Instagram: <a href="https://www.instagram.com/dev_with_kev/" target="_blank" rel="noopener noreferrer">@dev_with_kev</a>' }))

  root.replaceChildren(nav, layout, foot)
  wireBackLinks()
  return { main, lesson, badge, headerExtra }
}

function sidebar(current) {
  const side = h('nav', { class: 'e-side', id: 'e-side', 'aria-label': 'Lessons' })
  for (const g of GROUPS) {
    const items = LESSONS.filter((l) => l.group === g.id)
    const open = items.some((l) => l.slug === current)
    const list = h('ul', {}, items.map((l) =>
      h('li', {}, h('a', { href: l.href, class: l.slug === current ? 'is-current' : null, 'aria-current': l.slug === current ? 'page' : null, text: l.title }))))
    side.append(h('div', { class: `e-side-group${open ? ' is-current' : ''}` }, h('p', { class: 'e-side-k', text: g.label }), list))
  }
  return side
}

function pager(prev, next) {
  const link = (l, dir) => l
    ? h('a', { class: `e-pager-link is-${dir}`, href: l.href }, h('span', { class: 'e-pager-k', text: dir === 'prev' ? '← Previous' : 'Next →' }), h('b', { text: l.title }), h('span', { class: 'e-pager-tag', text: l.tagline }))
    : h('span')
  return h('nav', { class: 'e-pager', 'aria-label': 'More lessons' }, link(prev, 'prev'), link(next, 'next'))
}
