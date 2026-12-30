// The stage: the view that is chosen, filling it — or the same view at the sizes a dashboard could hold it at
// (sizes.js), each a panel of true pixel size, shrunk only where the stage is narrower than the panel.
//   stage({ onActions, onSize }) → { el, show(state, { sample }), frames() }
//
// Each frame carries what a view may ask of the page around it: frame.host = { actions(list) } — buttons of the view's
// own for the top bar, [{ name, title, on, run }].
import { scrollView } from '../scrollview.js'
import { SCENES } from '../scenes.js'
import { sizesFor } from './sizes.js'
import { h } from './ui.js'

export function stage({ onActions, onSize }) {
  const el = h('div', { class: 'stage' })
  let shown = '', all = [], fit = () => {}
  new ResizeObserver(() => fit()).observe(el)
  const frame = (title, src) => { const f = h('iframe', { title }); f.host = { actions: (list) => { if (all[0] === f) onActions(list) } }; f.memory = { data: null, save() {} }; all.push(f); f.src = src; return f }
  return {
    el, frames: () => all,
    show(s, { sample }) {
      const q = new URLSearchParams({ m: s.id, ...s.params }), key = JSON.stringify([s.tab, s.id, s.mode, s.size, s.params, sample])
      if (key === shown) return
      shown = key; all = []; fit = () => {}; onActions([])
      if (s.tab === 'grids') return el.replaceChildren(frame('dashboard', `grid.html?g=${s.id}${sample ? '&sample' : ''}`))
      const scene = SCENES.find((x) => x.id === s.id), src = `view.html?${q}&embed${sample ? '&sample' : ''}`
      if (s.mode === 'full') return el.replaceChildren(frame(scene.title, src))
      const sizes = sizesFor(scene.fit), one = sizes.find((x) => x.id === s.size), box = h('div', { class: 'stage-sizes' }), sv = scrollView(), cells = []
      if (one) box.append(h('div', { style: 'flex: 0 0 100%' }, h('button', { class: 'btn', onclick: () => onSize(null) }, '← All sizes')))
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
