// The stage: the view that is chosen, filling it — or the same view at the sizes a dashboard could hold it at
// (sizes.js), each a panel of true pixel size, shrunk only where the stage is narrower than the panel — or a panel to
// set up (configure.js) — or a component, in each of its states (components.js).
//   stage({ onActions, onSize, onSet }) → { el, show(state, { sample }), wait(), shown() }
//     shown()  the first of what is on show, once drawn
//     wait()   what is to be shown is not known yet: nothing of the last one stays
//
// A view may ask the page around it for buttons of its own in the top bar (panel.actions): [{ name, title, on, run }].
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { GRIDS } from '../../lib/grids.js'
import { LISTED } from '../../lib/views.js'
import { seatView } from '../../lib/seat.js'
import { domainOf } from '../../stores/root.js'
import { grid } from '../grid/index.js'
import { sizesFor } from './sizes.js'
import { configure } from './configure.js'
import { known } from '../settings/presets.js'
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { states } from './components.js'
import { covering } from '../../ui/layout/panelframe/panelframe.js'

export function stage({ onActions, onSize, onSet }) {
  const el = h('div', { class: 'stage' })
  const parts = states()
  const all = [], // the views on show
    covers = [] // and what is over each until it is drawn
  let shown = '',
    same = '', // what is on show, but for its settings
    kept = null,
    fit = () => {}
  new ResizeObserver(() => fit()).observe(el)
  const clear = () => {
    for (const x of all.splice(0)) x.dispose()
    for (const c of covers.splice(0)) c.done()
  }
  const covered = () => {
    const cover = covering(),
      box = h('div', { class: 'stage-view' }, cover.over)
    covers.push(cover)
    cover.start()
    return box
  }
  /** a view in an element of its own */
  function seat(scene, set, { sample, ...given }) {
    const box = covered()
    const view = seatView(box, {
      view: scene.name,
      set,
      domain: domainOf(window, sample),
      memory: { data: kept, save() {} },
      waiting: covers.at(-1),
      actions: (list) => {
        if (all[0] === view) onActions(list)
      },
      ...given,
    })
    all.push(view)
    return box
  }
  const setUp = configure({
    seat: (scene, set, given) => {
      clear()
      onActions([])
      return seat(scene, set, given)
    },
    reset: (set) => change(set),
    onSet,
  })
  /** what is on show takes other settings as it is → false: it is to be drawn again */
  const change = (set) => all.length > 0 && all.every((v) => v.change(set))
  return {
    el,
    shown: () => (all[0]?.shown ? all[0] : null),
    wait() {
      if (shown === 'configure') setUp.leave()
      parts.leave()
      shown = same = ''
      clear()
      fit = () => {}
      onActions([])
      el.replaceChildren(covered())
    },
    show(s, { sample }) {
      if (s.mode === 'configure') {
        if (shown !== 'configure') {
          shown = 'configure'
          clear()
          fit = () => {}
          onActions([])
          el.replaceChildren(setUp.el)
        }
        return setUp.show(
          s,
          LISTED.find((x) => x.name === s.id),
          sample,
        )
      }
      if (shown === 'configure') setUp.leave()
      const key = JSON.stringify([s.tab, s.id, s.mode, s.size, s.params, s.preset, sample])
      if (key === shown) return
      const of = JSON.stringify([s.tab, s.id, s.mode, s.size, s.preset, sample])
      if (s.tab === 'viz' && of === same && shown !== 'configure' && change(s.params)) {
        shown = key
        return
      }
      same = of
      parts.leave()
      shown = key
      kept = s.tab === 'viz' ? (known(LISTED.find((x) => x.name === s.id).id, s.preset)?.memory ?? null) : null
      clear()
      fit = () => {}
      onActions([])
      if (s.tab === 'components') {
        parts.show(s.id)
        return el.replaceChildren(parts.el)
      }
      if (s.tab === 'grids') {
        const box = h('div', { class: 'stage-view' })
        el.replaceChildren(box)
        all.push(
          grid(
            box,
            GRIDS.find((g) => g.id === s.id),
            { domain: domainOf(window, sample) },
          ),
        )
        return
      }
      const scene = LISTED.find((x) => x.name === s.id)
      if (s.mode === 'full') return el.replaceChildren(seat(scene, s.params, { sample, form: 'embed' }))
      const sizes = sizesFor(scene.fit),
        one = sizes.find((x) => x.id === s.size),
        box = h('div', { class: 'stage-sizes' }),
        sv = scrollView(),
        cells = []
      if (one)
        box.append(
          h('div', { style: 'flex: 0 0 100%' }, button(null, { text: '← All sizes', onPress: () => onSize(null) }).el),
        )
      for (const z of one ? [one] : sizes) {
        const f = seat(scene, s.params, { sample }),
          hold = h('div', {}, f),
          at = h('span')
        f.style.cssText = `width:${z.w}px;height:${z.h}px`
        box.append(
          h(
            'div',
            { class: 'stage-size' },
            h(
              'button',
              { title: one ? null : 'show this size alone', onclick: () => onSize(one ? null : z.id) },
              h('b', {}, z.name),
              `${z.w} × ${z.h}`,
              z.suits ? null : h('em', {}, 'outside what it suits'),
              at,
            ),
            hold,
          ),
        )
        cells.push([z, f, hold, at])
      }
      fit = () => {
        const room = el.clientWidth - 40
        for (const [z, f, hold, at] of cells) {
          const k = Math.min(1, room / z.w)
          f.style.transform = k < 1 ? `scale(${k})` : ''
          hold.style.width = Math.round(z.w * k) + 2 + 'px'
          hold.style.height = Math.round(z.h * k) + 2 + 'px'
          at.textContent = k < 1 ? `shown at ${Math.round(k * 100)}%` : ''
        }
      }
      sv.content.append(box)
      el.replaceChildren(sv.el)
      fit()
    },
  }
}
