// KPIs: the figures of a period, a tile each — how much was done, what it cost, how well it went — and how each
// changed against the period before (docs/specs/2026-12-29-kpi-panels-design.md).
//
// A tile is a label, a figure, an optional line under it, the change (an arrow, the percent, the amount) and a line of
// the figure day by day. Its colour says what the change means, which depends on the KPI: spend going up is not green.
// Tiles differ in importance — hero, standard, compact — and one across its line (a wait open now) calls for attention
// with an edge in its colour. The same tiles are laid out as a grid, a row or a stack.
//
// A MOCKUP: the figures are made up (lib/kpi-sample.js), the same each time. Which tiles: ?set=overview|usage|quality|
// compare|score|compact, or ?kpis=<id>[:hero|compact],… ; ?layout=grid|row|stack ; ?period=1|7|30|90 (days).
import { CATALOG, byId, SETS, GROUPS, figure } from '../lib/kpi-sample.js'
import { fmt, change, status, alerted } from '../lib/kpi.js'
import { scrollView, SV_CSS } from '../lib/scrollview.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PERIODS = [[1, 'Today', 'yesterday'], [7, '7 days', 'the 7 days before'], [30, '30 days', 'the 30 days before'], [90, '90 days', 'the 90 days before']]
const LAYOUTS = ['grid', 'row', 'stack'], COLOR = { good: '#3fb950', warn: '#d28e05', bad: '#e5484d', neutral: '#8d97a8' }
const state = {
  set: q.get('set') in SETS || q.get('set') === 'states' ? q.get('set') : 'overview',
  layout: LAYOUTS.includes(q.get('layout')) ? q.get('layout') : 'grid',
  days: PERIODS.some(([d]) => d === +q.get('period')) ? +q.get('period') : 7,
}
/** the tiles asked for: [{ k, as }] */
const tiles = () => {
  const own = q.get('kpis')?.split(',').map((s) => { const [id, as] = s.split(':'); return { id, as } })
  const list = state.set === 'states' ? STATES : (own ?? SETS[state.set]).map((x) => (typeof x === 'string' ? { id: x } : x))
  return list.filter((x) => byId[x.id]).map((x) => ({ ...x, k: byId[x.id], as: x.as ?? 'standard' }))
}
// every state a tile has, side by side: for looking at the component itself (the catalog's "Every state")
const STATES = [
  { id: 'commits', as: 'hero', note: 'hero · good' }, { id: 'spend', as: 'hero', note: 'hero · up is not good' }, { id: 'open-waits', as: 'hero', note: 'hero · across its line' },
  { id: 'tasks-done', note: 'standard · good' }, { id: 'sessions', note: 'standard · no good way' }, { id: 'failed-steps', note: 'standard · warning' }, { id: 'first-pass', note: 'standard · under its line', force: { cur: 64, prev: 79 } },
  { id: 'lead-time', note: 'standard · down is good' }, { id: 'projects', note: 'standard · no change', force: { prev: null } }, { id: 'forecast', note: 'standard · no line of days', spark: false },
  { id: 'active-time', as: 'compact' }, { id: 'spend', as: 'compact' }, { id: 'open-waits', as: 'compact' }, { id: 'first-pass', as: 'compact' },
]

document.title = '25 KPIs — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>${SV_CSS}
  .kp { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .kp-ex { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 10px 14px; border-bottom: 1px solid #333945; color: var(--dim); font-size: 11px; }
  .kp-ex div { display: flex; align-items: center; gap: 6px; }
  .kp-ex button { font: inherit; color: var(--dim); background: none; border: 1px solid #333945; border-radius: 4px; padding: 2px 8px; cursor: pointer; }
  .kp-ex button:hover { color: var(--text); background: rgba(255, 255, 255, .06); }
  .kp-ex button.on { color: var(--text); background: #1a1f29; }
  .kp-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  /* a line round every tile, shared with its neighbours: the 1px gaps of the layout are where they show */
  .kp-tiles { display: grid; gap: 1px; padding: 0 0 1px; overflow: hidden; container-type: inline-size; }
  .kp-tiles.grid { grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); grid-auto-flow: dense; }
  .kp-tiles.grid .hero { grid-column: span 2; }
  .kp-tiles.row { display: flex; overflow-x: auto; scrollbar-width: none; }
  .kp-tiles.row .kt { flex: 1 0 168px; }
  .kp-tiles.row .kt.hero { flex: 1.6 0 236px; }
  .kp-tiles.row .kt.compact { flex: 1 0 auto; }
  .kp-tiles.stack { grid-template-columns: 1fr; }
  @container (max-width: 340px) { .kp-tiles.grid { grid-template-columns: 1fr 1fr; } .kp-tiles.grid .hero { grid-column: 1 / -1; } }

  .kt { position: relative; min-width: 0; padding: 10px 12px; background: var(--bg); box-shadow: 0 0 0 1px #333945; display: grid; grid-template-columns: max-content minmax(0, 1fr); grid-template-rows: auto auto 14px auto; grid-template-areas: 'label label' 'value spark' 'sub sub' 'change change'; align-items: end; column-gap: 10px; row-gap: 2px; outline: none; container-type: inline-size; }
  .kt:hover, .kt:focus-visible { background: #0b0e14; }
  .kt .l { grid-area: label; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kt .v { grid-area: value; font-size: 22px; line-height: 28px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; letter-spacing: -.01em; }
  .kt .s { grid-area: sub; color: #6d778a; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kt .c { grid-area: change; display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--st); }
  .kt .c .amt, .kt .c .vs { color: #6d778a; }
  .kt .c svg { flex: none; }
  .kt .sp { grid-area: spark; align-self: end; justify-self: end; width: 100%; max-width: 76px; min-width: 0; height: 26px; color: var(--st); display: block; }
  .kt .note { grid-column: 1 / -1; margin-top: 4px; font-size: 10px; color: #566074; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* hero: the figure larger, the line of days across the whole tile under it */
  .kt.hero { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto 14px auto; grid-template-areas: 'label label' 'value change' 'sub sub' 'spark spark'; row-gap: 3px; padding: 12px 14px; }
  .kt.hero .note { position: absolute; right: 12px; top: 10px; margin: 0; }
  .kt.hero .v { font-size: 32px; line-height: 38px; }
  .kt.hero .c { align-self: center; margin: 0; justify-self: end; font-size: 12px; }
  .kt.hero .sp { width: 100%; max-width: none; height: 40px; margin-top: 6px; }
  /* compact: one line */
  .kt.compact { display: flex; align-items: baseline; gap: 8px; padding: 7px 12px; }
  .kt.compact .v { font-size: 13px; line-height: 16px; }
  .kt.compact .l { flex: 0 1 auto; }
  .kt.compact .s, .kt.compact .sp, .kt.compact .amt, .kt.compact .vs, .kt.compact .note { display: none; }
  .kt.compact .c { margin: 0; }
  /* across its line: an edge in its colour, and the faintest wash of it */
  .kt.alert { box-shadow: inset 2px 0 0 var(--st), 0 0 0 1px #333945; background: color-mix(in srgb, var(--st) 7%, var(--bg)); }
  .kt.alert .v { color: var(--st); }
  /* a stack: a tile to a line — label and what is under it left, the line of days, then the figure and its change right */
  .stack .kt, .stack .kt.hero { display: grid; grid-template-columns: minmax(0, 1fr) 96px minmax(84px, auto); grid-template-rows: auto auto; grid-template-areas: 'label spark value' 'sub spark change'; align-items: center; row-gap: 0; padding: 8px 12px; }
  .stack .kt .l { color: var(--text); }
  .stack .kt .v, .stack .kt.hero .v { font-size: 15px; line-height: 20px; justify-self: end; }
  .stack .kt.hero .v { font-size: 18px; }
  .stack .kt .c, .stack .kt.hero .c { justify-self: end; margin: 0; font-size: 11px; }
  .stack .kt .sp, .stack .kt.hero .sp { width: 96px; max-width: none; height: 26px; margin: 0; }
  .stack .kt .amt, .stack .kt .vs { display: none; }
  .stack .kt.compact { display: flex; }
  .stack .kt.compact .l { flex: 1 1 auto; }
  /* too narrow for all of it: the line of days goes first, then what is under the label, then the amount — never the figure */
  @container (max-width: 118px) { .kt:not(.hero) .sp { display: none; } .kt .amt, .kt .vs { display: none; } }
  @container (max-width: 250px) { .stack .kt .sp { display: none; } }
  .row .kt .vs { display: none; }
  #kp-tip { position: fixed; z-index: 20; max-width: 280px; padding: 6px 9px; border: 1px solid #333945; border-radius: 4px; background: #11151c; color: var(--text); font-size: 12px; line-height: 16px; pointer-events: none; }
  #kp-tip[hidden] { display: none; }
  #kp-tip span { display: block; color: var(--dim); }
</style>`)

const app = document.getElementById('app')
const bar = (() => { try { return q.has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()
app.innerHTML = `<div class=kp style="padding-top:${Math.max(+q.get('top') || 0, bar ? 32 : 0)}px"><div class=kp-body></div></div><div id=kp-tip hidden role=tooltip></div>`
const list = scrollView(), host = document.createElement('div'), tip = document.getElementById('kp-tip')
app.querySelector('.kp-body').append(list.el); list.content.append(host)

// On a page of its own (the catalog): what a panel's settings would choose is chosen here instead.
if (!q.has('widget')) {
  const ex = document.createElement('div')
  ex.className = 'kp-ex'
  const group = (name, key, items) => `<div><span>${name}</span>${items.map(([v, t]) => `<button data-k=${key} data-v="${v}">${t}</button>`).join('')}</div>`
  ex.innerHTML = group('example', 'set', [['overview', 'Overview'], ['usage', 'Usage'], ['quality', 'Quality and flow'], ['compare', 'Comparable'], ['score', 'Score'], ['compact', 'Compact'], ['states', 'Every state']])
    + group('layout', 'layout', LAYOUTS.map((l) => [l, l])) + group('period', 'days', PERIODS.map(([d, t]) => [d, t]))
  ex.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[b.dataset.k] = b.dataset.k === 'days' ? +b.dataset.v : b.dataset.v; draw() })
  app.querySelector('.kp').prepend(ex)
}

const ARROW = { up: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M5 1.5 9 8H1z" fill="currentColor"/></svg>', down: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M5 8.5 1 2h8z" fill="currentColor"/></svg>', flat: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M1.5 5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' }
/** the figure day by day: a line, what is under it at low strength, and today's point open — the day is not over */
function spark(xs) {
  if (xs.length < 2) return ''
  const W = 100, H = 28, lo = Math.min(...xs), hi = Math.max(...xs), y = (v) => (hi === lo ? H / 2 : H - 3 - ((v - lo) / (hi - lo)) * (H - 6)), x = (i) => (i / (xs.length - 1)) * (W - 4) + 1
  const pts = xs.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)
  return `<svg class=sp viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.join('L')}L${x(xs.length - 1).toFixed(1)},${H}L1,${H}z" fill="currentColor" opacity=".14"/><path d="M${pts.join('L')}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`
}
function tile(t, i) {
  const k = t.k, f = { ...figure(k.id, state.days), ...t.force }
  const show = (v) => (k.plain ? (+v).toFixed(v < 10 ? 2 : 1) : fmt(k.unit, v))
  const ch = change(f.cur, f.prev, k.unit), st = status(ch, k.good, k.alert, f.cur), hot = alerted(k.alert, f.cur)
  const sub = k.sub?.(f) ?? '', vs = PERIODS.find(([d]) => d === state.days)[2]
  const amt = ch ? (k.plain ? `${ch.amount > 0 ? '+' : ch.amount < 0 ? '−' : ''}${show(Math.abs(ch.amount))}` : ch.text) : ''
  const c = ch ? `<span class=c>${ARROW[ch.dir]}<b>${ch.dir === 'flat' ? 'no change' : ch.pctText}</b>${ch.dir === 'flat' ? '' : `<span class=amt>${amt}</span>`}</span>` : '<span class=c><span class=vs>nothing to compare</span></span>'
  const says = { good: 'better', warn: 'a little worse', bad: hot ? 'across its line' : 'worse', neutral: '' }[st]
  return `<div class="kt ${t.as} ${st}${hot ? ' alert' : ''}" tabindex=0 style="--st:${COLOR[st]}" data-i=${i} data-tip="${esc(k.about)}" data-tip2="${esc(ch ? `${show(f.cur)} · was ${show(f.prev)} in ${vs}${says ? ` · ${says}` : ''}` : show(f.cur))}">`
    + `<span class=l>${esc(k.title)}</span><b class=v>${esc(show(f.cur))}</b>${sub ? `<span class=s>${esc(sub)}</span>` : ''}${c}${t.spark === false || state.days < 2 ? '' : spark(f.series)}${t.note ? `<i class=note>${esc(t.note)}</i>` : ''}</div>`
}

function draw() {
  for (const b of app.querySelectorAll('.kp-ex button')) b.classList.toggle('on', String(state[b.dataset.k]) === b.dataset.v)
  const ts = tiles()
  host.className = `kp-tiles ${state.layout}`
  host.innerHTML = ts.map(tile).join('')
  list.refresh?.()
  // in a panel, the period and the layout are the title bar's to choose; and what calls for attention is said there
  const hot = ts.filter((t) => alerted(t.k.alert, figure(t.k.id, state.days).cur))
  bar?.set({
    controls: [
      { title: 'the period the figures are of', options: PERIODS.map(([, t]) => t), on: PERIODS.findIndex(([d]) => d === state.days), pick: (i) => { state.days = PERIODS[i][0]; draw() } },
      { title: 'how the tiles are laid out', options: LAYOUTS, on: LAYOUTS.indexOf(state.layout), pick: (i) => { state.layout = LAYOUTS[i]; draw() } },
    ],
    stats: hot.length ? [['needs a look', hot.map((t) => t.k.title).join(', '), '#e5484d']] : [],
  })
}
// what a tile measures, said under the pointer or the focus
const tipOn = (el) => { tip.innerHTML = `${esc(el.dataset.tip)}<span>${esc(el.dataset.tip2)}</span>`; tip.hidden = false; const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left + 8))}px`; tip.style.top = `${r.bottom + h + 6 > innerHeight ? Math.max(4, r.top - h - 4) : r.bottom + 4}px` }
host.addEventListener('pointerover', (e) => { const el = e.target.closest('.kt'); if (el) tipOn(el); else tip.hidden = true })
host.addEventListener('pointerleave', () => { tip.hidden = true })
host.addEventListener('focusin', (e) => { const el = e.target.closest('.kt'); if (el) tipOn(el) })
host.addEventListener('focusout', () => { tip.hidden = true })
void CATALOG; void GROUPS // the whole catalog and its groups: what a panel's settings will pick from
draw()
