// What the views of a real fleet session share, so they read as one product: the colour of each kind
// of agent and each lane, and what a hover card says.
export const KIND = {
  audit: INK.orange,
  implement: INK.teal,
  'task-review': INK.pink,
  're-review': INK.pink,
  'final-review': INK.pink,
  fix: INK.purple,
  walk: INK.amber,
}
export const LANE = { build: INK.blue, walk: INK.amber }

// One tooltip card: a title, what it is, then labelled facts in two columns.
import { INK } from './palette.js'
import { esc } from './text.js'
export const card = (title, sub, rows, note) =>
  `<div class=tt>${esc(title)}</div><div class=ts>${esc(sub)}</div><dl>${rows
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join('')}</dl>${note ? `<div class=tn>${note}</div>` : ''}`
