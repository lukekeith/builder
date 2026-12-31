// The stage: the view that is chosen, filling it — or the same view at the sizes a dashboard could hold it at
// (sizes.js), each a panel of true pixel size, shrunk only where the stage is narrower than the panel — or a panel to
// set up (configure.js) — or a component, in each of its states (components.js).
//   stage({ onActions, onSize, onSet }) → { el, show(state, { sample }), frames() }
//
// Each frame carries what a view may ask of the page around it: frame.host = { actions(list) } — buttons of the view's
// own for the top bar, [{ name, title, on, run }].
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { SCENES } from '../../lib/scenes.js'
import { sizesFor } from './sizes.js'
import { configure } from './configure.js'
import { known } from '../settings/presets.js'
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { states } from './components.js'

export function stage({ onActions, onSize, onSet }) {
  const el = h('div', { class: 'stage' })
  const parts = states()
  let shown = '', all = [], kept = null, fit = () => {}
  new ResizeObserver(() => fit()).observe(el)
  const frame = (title, src) => { const f = h('iframe', { title }); f.host = { actions: (list) => { if (all[0] === f) onActions(list) } }; f.memory = { data: kept, save() {} }; all.push(f); f.src = src; return f }
  const setUp = configure({ frame: (title, src) => { all = []; onActions([]); return frame(title, src) }, onSet })
  return {
    el, frames: () => all,
    show(s, { sample }) {
      if (s.mode === 'configure') {
        if (shown !== 'configure') { shown = 'configure'; all = []; fit = () => {}; onActions([]); el.replaceChildren(setUp.el) }
        return setUp.show(s, SCENES.find((x) => x.id === s.id), sample)
      }
      if (shown === 'configure') setUp.leave()
      const q = new URLSearchParams({ m: s.id, ...s.params }), key = JSON.stringify([s.tab, s.id, s.mode, s.size, s.params, s.preset, sample])
      if (key === shown) return
      parts.leave(); shown = key; kept = known(s.id, s.preset)?.memory ?? null; all = []; fit = () => {}; onActions([])
      if (s.tab === 'components') { parts.show(s.id); return el.replaceChildren(parts.el) }
      if (s.tab === 'grids') return el.replaceChildren(frame('dashboard', `grid.html?g=${s.id}${sample ? '&sample' : ''}`))
      const scene = SCENES.find((x) => x.id === s.id), src = `view.html?${q}&embed${sample ? '&sample' : ''}`
      if (s.mode === 'full') return el.replaceChildren(frame(scene.title, src))
      const sizes = sizesFor(scene.fit), one = sizes.find((x) => x.id === s.size), box = h('div', { class: 'stage-sizes' }), sv = scrollView(), cells = []
      if (one) box.append(h('div', { style: 'flex: 0 0 100%' }, button(null, { text: '← All sizes', onPress: () => onSize(null) }).el))
      for (const z of one ? [one] : sizes) {
        const f = frame(`${scene.title}, ${z.name.toLowerCase()}`, src + '&widget'), hold = h('div', {}, f), at = h('span')
        f.style.cssText = `width:${z.w}px;height:${z.h}px`
        box.append(h('div', { class: 'stage-size' }, h('button', { title: one ? null : 'show this size alone', onclick: () => onSize(one ? null : z.id) }, h('b', {}, z.name), `${z.w} × ${z.h}`, z.suits ? null : h('em', {}, 'outside what it suits'), at), hold))
        cells.push([z, f, hold, at])
      }
      fit = () => { const room = el.clientWidth - 40; for (const [z, f, hold, at] of cells) { const k = Math.min(1, room / z.w); f.style.transform = k < 1 ? `scale(${k})` : ''; hold.style.width = Math.round(z.w * k) + 2 + 'px'; hold.style.height = Math.round(z.h * k) + 2 + 'px'; at.textContent = k < 1 ? `shown at ${Math.round(k * 100)}%` : '' } }
      sv.content.append(box); el.replaceChildren(sv.el); fit()
    },
  }
}
