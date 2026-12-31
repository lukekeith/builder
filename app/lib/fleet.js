// What the views of a real fleet session share, so they read as one product: the colour of each kind
// of agent and each lane, and what a hover card says.
export const KIND = {
  audit: '#e76624',
  implement: '#00a888',
  'task-review': '#e24d8b',
  're-review': '#e24d8b',
  'final-review': '#e24d8b',
  fix: '#9887ef',
  walk: '#d28e05',
}
export const LANE = { build: '#338ced', walk: '#d28e05' }

// One tooltip card: a title, what it is, then labelled facts in two columns.
import { esc } from './text.js'
export const card = (title, sub, rows, note) =>
  `<div class=tt>${esc(title)}</div><div class=ts>${esc(sub)}</div><dl>${rows
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join('')}</dl>${note ? `<div class=tn>${note}</div>` : ''}`
