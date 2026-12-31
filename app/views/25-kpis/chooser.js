// The catalog of KPIs, to add one from or swap one for: searched, by what they are about, each drawn as it would be on
// the panel.
//   chooser(panel, anchor, has, pick, closed, spot, { preview, css }) → close() has: the ids on the panel now ·
//   pick(id): the one chosen
import { GROUPS, KPIS, TOPICS } from '../../schema/kpi.js'
import { blank as newKpi } from '../../schema/tiles.js'
import { h } from '../../ui/el.js'
import { badge } from '../../ui/primitive/badge/badge.js'
import { GRIP, mark, motion, wave } from './marks.js'
import { open } from './over.js'

const PLUS_BIG =
  '<i class=add aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 4v16M4 12h16"/></svg></i>'
const KINDS = [
  ['all', 'All'],
  ['motion', 'Motion'],
  ['static', 'Static'],
] // every KPI, those made to be watched moving, or the rest

export function chooser(panel, anchor, has, pick, closed, spot = false, /** @type {any} */ { preview, css } = {}) {
  let topic = null,
    kind = 'all' // what it is about, when one of those tags is picked · which of KINDS
  const inp = h('input', { placeholder: 'Search the KPIs…', 'aria-label': 'search the KPIs', oninput: () => fill() }),
    opts = h('div', { class: 'opts' })
  const tag = (is, set, ...inside) => ({
    is,
    el: h(
      'button',
      {
        type: 'button',
        class: 'ke-choice',
        onclick: () => {
          set()
          light()
          fill()
          opts.scrollTop = 0
        },
      },
      ...inside,
    ),
  })
  const kinds = KINDS.map(([v, t]) =>
      tag(
        () => kind === v,
        () => {
          kind = v
        },
        v === 'motion' ? wave() : null,
        t,
      ),
    ),
    topics = TOPICS.map((t) =>
      tag(
        () => topic === t,
        () => {
          topic = topic === t ? null : t
        },
        t,
      ),
    )
  const light = () => {
    for (const t of [...kinds, ...topics]) t.el.classList.toggle('on', t.is())
  }
  const el = h(
    'div',
    { class: preview ? 'ke pick big' : 'ke pick', role: 'dialog', 'aria-label': 'choose a KPI' },
    preview ? h('div', { class: 'grab', title: 'drag to move' }, h('h4', { html: GRIP }, 'Add a KPI')) : null,
    inp,
    preview
      ? h('div', { class: 'tags', role: 'tablist' }, ...kinds.map((t) => t.el), h('i'), ...topics.map((t) => t.el))
      : null,
    opts,
  )
  const wanted = (k, q) =>
    (!topic || k.topics.includes(topic)) &&
    (kind === 'all' || (kind === 'motion') === !!k.motion) &&
    (!q || `${k.title} ${k.about} ${GROUPS[k.group]} ${k.topics.join(' ')}`.toLowerCase().includes(q))
  const option = (k) => {
    const on = has.has(k.id),
      note = on ? 'on the panel' : k.comparable && !preview ? 'comparable' : null
    return h(
      'button',
      {
        type: 'button',
        class: `ke-choice opt${on ? ' has' : ''}`,
        onclick: () => {
          close()
          pick(k.id)
        },
      },
      preview ? h('span', { class: 'pv', 'data-pv': k.id }) : null,
      h('b', {}, k.title, k.motion ? motion() : null),
      h('small', {}, k.about),
      note ? h('em', {}, note) : null,
      preview
        ? h(
            'span',
            { class: 'about' },
            ...[...k.topics, ...(k.comparable ? ['Comparable'] : [])].map((text) => badge(null, { text }).el),
          )
        : null,
      preview && !on ? mark(PLUS_BIG) : null,
    )
  }
  function fill() {
    const q = inp.value.trim().toLowerCase(),
      found = Object.entries(GROUPS)
        .map(([g, name]) => /** @type {[string, any[]]} */ ([name, KPIS.filter((k) => k.group === g && wanted(k, q))]))
        .filter(([, hits]) => hits.length)
    opts.replaceChildren(
      ...found.flatMap(([name, hits]) => [
        ...(preview ? [] : [h('h5', {}, name)]),
        h('div', { class: 'grp' }, ...hits.map(option)),
      ]),
      ...(found.length ? [] : [h('div', { class: 'none' }, 'Nothing by that name.')]),
    )
    pictures()
  }
  // each KPI as it would be on the panel: its own tile with its figures, drawn at a usual size and shown smaller
  let sheet = null
  function pictures() {
    if (!preview || !el.isConnected) return
    const W = 300,
      H = 137 // shown 128 high
    sheet ??= (() => {
      const s = new el.ownerDocument.defaultView.CSSStyleSheet()
      s.replaceSync(
        `${css()} :host { display: block; overflow: hidden; pointer-events: none; text-align: left; font: 12px/16px system-ui, sans-serif; } .fit { width: ${W}px; height: ${H}px; } .fit .kt { width: 100%; height: 100%; box-shadow: none; }`,
      )
      return s
    })()
    for (const host of opts.querySelectorAll('.pv')) {
      const root = host.attachShadow({ mode: 'open' })
      root.adoptedStyleSheets = [sheet]
      root.innerHTML = `<div class="fit v-25-kpis" style="zoom:${host.clientWidth / W}">${preview(newKpi(host.dataset.pv))}</div>`
    }
  }
  light()
  fill()
  const { close } = open(panel, anchor, el, closed, spot, !!preview)
  pictures()
  inp.focus()
  return close
}
