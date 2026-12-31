// Tabs: a few choices side by side, one of them on.
//   tabs(into, { items, value, label, look, group, onPick }) → { el, set({ items, value, counts }), dispose() }
//     items    [[id, name, title?], …] · value: the id that is on · label: what is chosen between, for a screen reader
//     look     one of LOOKS: a group set in a track, words with a line under the one that is on, or buttons joined in a row
//     counts   { id: n }, said beside each name · onPick(id) is told of a press, not of set()
import { h, names } from '../../el.js'

export const LOOKS = { track: '', line: 'tabs-line', row: 'tabs-row' }
export function tabs(into, props = {}) {
  let p = { items: [], value: null, look: 'track', counts: {}, ...props }
  const el = h('div', { role: 'group', 'aria-label': p.label, 'data-group': p.group })
  el.addEventListener('click', (e) => { const id = e.target.closest('button')?.dataset.id; if (id == null) return; api.set({ value: id }); p.onPick?.(id) })
  const light = () => { for (const b of el.children) { b.setAttribute('aria-pressed', String(b.dataset.id === String(p.value))); b.lastChild.textContent = p.counts[b.dataset.id] == null ? '' : ` ${p.counts[b.dataset.id]}` } }
  const draw = () => { el.className = names('tabs', LOOKS, p.look); el.replaceChildren(...p.items.map(([id, name, title]) => h('button', { type: 'button', 'data-id': id, title }, name, h('small')))); light() }
  const api = { el, set(more) { p = { ...p, ...more }; if (more.items) draw(); else light() }, dispose: () => el.remove() }
  draw()
  into?.append(el)
  return api
}
