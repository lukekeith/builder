// The bar over a dashboard: Builder's mark, the tabs (tabs.js), what the monitor could not read, and how this page
// hears of changes.
//   bar(top, { domain }) → { tabs, logo }     tabs: where they go
import { h } from '../../ui/el.js'
import { esc } from '../../lib/text.js'

// Builder's mark (logo.svg, the favicon too): a cube drawn as its edges, seen from a corner; the three edges behind it
// fainter
const LOGO =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 12V3M12 12l-7.8 4.5M12 12l7.8 4.5" opacity=".35"/><path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M12 21v-9M12 12L4.2 7.5M12 12l7.8-4.5"/></svg>'
const SAID = { live: 'live', polling: 'checking every 5 s', idle: 'connecting…' }

export function bar(top, { domain }) {
  const tabs = h('nav', { class: 'strip', role: 'tablist' }),
    logo = h('a', { class: 'logo', href: '/', title: 'Builder', 'aria-label': 'Builder', html: LOGO })
  const link = h('span', { class: 'link', title: 'how this page hears of changes' }, h('i'), h('span'))
  top.replaceChildren(logo, tabs, h('i', { class: 'sp' }), troubles(domain), link)
  setInterval(() => {
    link.className = `link ${domain.server.state}`
    link.lastChild.textContent = SAID[domain.server.state] ?? ''
  }, 1000)
  return { tabs, logo }
}
/**
 * what the monitor could not read (monitor/feeds/problems.mjs): said while there is any, and pressed, what each one is
 */
function troubles(domain) {
  const button = h(
    'button',
    { class: 'trouble', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', hidden: true },
    h('i'),
    h('span'),
  )
  let wrong = [],
    told = null
  const draw = () => {
    told.innerHTML = wrong.map((p) => `<p>${esc(p.what)}<small>${esc(p.why)}</small></p>`).join('')
  }
  const open = (on) => {
    button.classList.toggle('open', on)
    button.setAttribute('aria-expanded', String(on))
    const hear = on ? addEventListener : removeEventListener
    hear('pointerdown', away, true)
    hear('blur', shut)
    hear('keydown', key, true)
  }
  const shut = () => {
    told?.remove()
    told = null
    open(false)
  }
  const away = (e) => {
      if (!told?.contains(e.target) && !button.contains(e.target)) shut()
    },
    key = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        shut()
      }
    }
  button.addEventListener('click', () => {
    if (told) return shut()
    told = h('div', { class: 'troubles', role: 'dialog', 'aria-label': 'What the monitor could not read' })
    draw()
    document.body.append(told)
    open(true)
  })
  domain.feeds.follow('problems', (d) => {
    wrong = d.problems ?? []
    button.hidden = !wrong.length
    button.lastChild.textContent = `${wrong.length} ${wrong.length === 1 ? 'problem' : 'problems'}`
    if (told) wrong.length ? draw() : shut()
  })
  return button
}
