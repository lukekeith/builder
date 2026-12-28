// What the views of a real fleet session share, so they read as one product: the colour of each kind
// of agent and each lane, the hover card, and the chart's type.
export const KIND = { audit: '#e76624', implement: '#00a888', 'task-review': '#e24d8b', 're-review': '#e24d8b', 'final-review': '#e24d8b', fix: '#9887ef', walk: '#d28e05' }
export const LANE = { build: '#338ced', walk: '#d28e05' }

document.head.insertAdjacentHTML('beforeend', `<style>
  .chart text { font: 11.5px ui-sans-serif, system-ui, sans-serif; fill: #8d97a8; pointer-events: none; }
  .chart text.b { fill: #e8ecf2; font-weight: 600; font-size: 12.5px; }
  #app > .tip { max-width: 400px; width: max-content; padding: 12px 14px; line-height: 1.35; background: #0b0f17; }
  #app > .tip .tt { font-size: 13.5px; font-weight: 600; color: var(--text); }
  #app > .tip .tt em { font-style: normal; font-weight: 400; color: var(--dim); margin-left: 6px; }
  #app > .tip .ts { color: var(--dim); font-size: 11.5px; margin-top: 1px; }
  #app > .tip .feats { display: grid; grid-template-columns: 8px minmax(0, auto) auto auto; gap: 5px 10px; align-items: center; margin-top: 10px; }
  #app > .tip .feats i { width: 8px; height: 8px; border-radius: 2px; }
  #app > .tip .fn { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #app > .tip .fs { color: var(--dim); white-space: nowrap; }
  #app > .tip .fv { color: var(--text); text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  #app > .tip .own { margin-top: 11px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, .12); }
  #app > .tip dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 16px; margin: 8px 0 0; }
  #app > .tip dt { color: var(--dim); }
  #app > .tip dd { margin: 0; color: var(--text); font-variant-numeric: tabular-nums; }
  #app > .tip .tn { color: var(--dim); font-size: 11px; margin-top: 8px; max-width: 300px; }
</style>`)

// One tooltip card: a title, what it is, then labelled facts in two columns.
export const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
export const card = (title, sub, rows, note) => `<div class=tt>${esc(title)}</div><div class=ts>${esc(sub)}</div><dl>${rows.filter(([, v]) => v !== '' && v != null).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${note ? `<div class=tn>${note}</div>` : ''}`
