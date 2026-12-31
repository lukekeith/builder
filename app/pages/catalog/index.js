// The catalog's page: the list, the edge between it and the rest, the bar on top, the stage, and the docs beside it.
// What is shown is in the address (state.js); every part is told of it, and says what was chosen by changing it.
//   mount(root)
import { LISTED } from '../../lib/views.js'
import { read, write, kept } from './state.js'
import { catalogList } from './list.js'
import { topBar } from './topbar.js'
import { amount } from './amount.js'
import { stage } from './stage.js'
import { docsPanel } from './docs.js'
import { meter } from './fps.js'
import { presetsOf } from '../settings/presets.js'
import { h } from '../../ui/el.js'
import { domainOf } from '../../stores/root.js'

const FIRST = 340,
  LEAST = 240 // px: the list's width to begin with, and the narrowest it goes

/** the edge of the list: dragged, moved with the arrow keys, put back by a double-click; the width is kept */
function edge(root) {
  const width = kept('width', FIRST),
    el = h('div', {
      class: 'catalog-edge',
      role: 'separator',
      tabindex: '0',
      'aria-orientation': 'vertical',
      'aria-label': 'width of the list',
      title: 'drag to resize · double-click to put it back',
    })
  let want = width.get()
  const apply = () => {
    const most = Math.max(LEAST, Math.round(innerWidth / 2)),
      now = Math.round(Math.max(LEAST, Math.min(most, want)))
    root.style.setProperty('--list', now + 'px')
    el.setAttribute('aria-valuenow', now)
    el.setAttribute('aria-valuemin', LEAST)
    el.setAttribute('aria-valuemax', most)
    return now
  }
  const set = (x) => {
    want = x
    want = apply()
    width.set(want)
  }
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    el.focus({ preventScroll: true })
    root.classList.add('sizing')
  })
  el.addEventListener('pointermove', (e) => {
    if (root.classList.contains('sizing')) set(e.clientX)
  })
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    el.addEventListener(ev, () => root.classList.remove('sizing'))
  el.addEventListener('dblclick', () => set(FIRST))
  el.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]
    if (d) {
      e.preventDefault()
      set(apply() + d)
    }
  })
  addEventListener('resize', apply)
  apply()
  return el
}

export function mount(root) {
  const whose = kept('records', 'sample'),
    from = () => ({ sample: whose.get() !== 'mine' })
  const change = (c) => {
    const to = write({ ...state, ...c })
    if (to !== location.hash) location.hash = to
  }
  const list = catalogList({
    sample: from().sample,
    onRecords: (on) => {
      whose.set(on ? 'sample' : 'mine')
      show()
    },
  })
  const scene = stage({ onActions: (l) => bar.actions(l), onSize: (size) => change({ size }), onSet: change }),
    docs = docsPanel({
      server: (sample) => domainOf(window, sample).server,
      onExample: (params) => change({ params, preset: null }),
    })
  const many = amount({ feeds: domainOf(window, true).feeds, onSet: change })
  const bar = topBar({
    amount: many.el,
    approvals: domainOf(window).approvals,
    meter: meter(() => scene.shown()),
    onSet: change,
    onApprove: () => list.refresh(),
  })
  const shell = h('div', { class: 'catalog' })
  shell.append(
    h('div', { class: 'catalog-list' }, list.el, edge(shell)),
    h('main', { class: 'catalog-main' }, bar.el, scene.el, docs.el),
  )
  root.append(shell)
  const NONE = { answers: '', use: [], avoid: [], examples: [], data: [], notes: [] }
  let state = null
  async function show() {
    const s = (state = read(location.hash)),
      view = s.tab === 'viz' ? LISTED.find((x) => x.name === s.id) : null,
      d =
        s.tab === 'viz'
          ? (
              await import(`../../views/${s.id}/docs.js`).catch((e) => {
                console.error(e)
                return { default: NONE }
              })
            ).default
          : NONE
    const own = view ? (await presetsOf(view)).mine : []
    if (s !== state) return // another was chosen while its docs were read
    document.title = `${{ viz: view?.title, grids: 'Dashboards', components: 'Components' }[s.tab]} — Builder viz catalog`
    list.show(s)
    many.show(d, from(), s.amount)
    bar.show(s, d, { ...from(), own })
    scene.show(s, from())
    docs.el.hidden = !(s.docs && s.tab === 'viz')
    if (!docs.el.hidden) docs.show(s, d, from())
  }
  addEventListener('hashchange', show)
  addEventListener('keydown', (e) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!by || e.target.matches?.('input[type=number], input[type=range], [role=separator]')) return
    e.preventDefault()
    const id = list.step(by)
    if (id) location.hash = '#' + id
  })
  show()
}
