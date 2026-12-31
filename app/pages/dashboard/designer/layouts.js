// The layouts a new dashboard can start from, and a layout's picture.
//   choices(presets)   the cards to choose from, as HTML: the ready-made dashboards ({ id, name, note, tree }), the
//                      layouts, and Custom · chosenIn(event)  what a press on one chose: { ready: a preset's id },
//                      { layout }, { custom: true } or {}
import { esc } from '../../../lib/text.js'
import { rects } from './board.js'

const P = () => ({}),
  row = (sizes, ...parts) => ({ split: 'row', sizes, parts }),
  col = (sizes, ...parts) => ({ split: 'col', sizes, parts })
/** the layouts offered first; Custom is the eighth choice, drawn by hand */
export const LAYOUTS = [
  { id: 'single', name: 'Single', note: 'one panel', tree: () => P() },
  { id: 'halves', name: 'Two columns', note: 'side by side', tree: () => row([1, 1], P(), P()) },
  { id: 'thirds', name: 'Three columns', note: 'equal thirds', tree: () => row([1, 1, 1], P(), P(), P()) },
  { id: 'sidebar', name: 'Sidebar and main', note: 'a list beside a view', tree: () => row([1, 3], P(), P()) },
  {
    id: 'stack',
    name: 'Main and two stacked',
    note: 'one large, two small',
    tree: () => row([2, 1], P(), col([1, 1], P(), P())),
  },
  {
    id: 'quad',
    name: 'Four quadrants',
    note: 'two by two',
    tree: () => col([1, 1], row([1, 1], P(), P()), row([1, 1], P(), P())),
  },
  {
    id: 'strip',
    name: 'Sidebar, main and strip',
    note: 'a timeline under the view',
    tree: () => row([1, 4], P(), col([4, 1], P(), P())),
  },
]

/** a layout's picture */
export const thumb = (tree, w = 132, h = 82) =>
  `<svg viewBox="0 0 ${w} ${h}">${rects(tree, w, h)
    .map((r) => `<rect x="${r.x0 + 2}" y="${r.y0 + 2}" width="${r.x1 - r.x0 - 4}" height="${r.y1 - r.y0 - 4}" rx="2"/>`)
    .join('')}</svg>`
// Custom's picture: a board with a line being drawn across it
export const CUSTOM = `<svg viewBox="0 0 132 82"><rect x="2" y="2" width="128" height="78" rx="2" stroke-dasharray="3 4"/><path class=m d="M2 46H130"/><path class=w d="M2 46H74"/><rect class=n x="71.5" y="43.5" width="5" height="5"/></svg>`

const card = (attr, picture, name, note, cls = '') =>
  `<button class="card${cls}" ${attr}>${picture}<div><b>${esc(name)}</b><span>${esc(note)}</span></div></button>`
export const choices = (presets = []) =>
  `<h2>New dashboard</h2><p>${presets.length ? 'Take a ready-made dashboard, start from a layout, or draw your own.' : 'Start from a layout, or draw your own.'}</p>${
    presets.length
      ? `<h3>Ready-made</h3><div class=cards>${presets
          .map((g) => card(`data-p="${esc(g.id)}"`, thumb(g.tree), g.name, g.note, ' ready'))
          .join('')}</div><h3>Layouts</h3>`
      : ''
  }<div class=cards>${LAYOUTS.map((l) => card(`data-l="${l.id}"`, thumb(l.tree()), l.name, l.note)).join('')}${card('data-l=custom', CUSTOM, 'Custom', 'draw the panels yourself')}</div>`
export function chosenIn(e) {
  const { p, l } = e.target.closest?.('.card')?.dataset ?? {}
  if (p) return { ready: p }
  if (l === 'custom') return { custom: true }
  return l ? { layout: LAYOUTS.find((x) => x.id === l).tree() } : {}
}
