// KPIs: the figures of a period, a tile each — how much was done, what it cost, how well it went — and how each
// changed against the period before (docs/specs/2026-12-29-kpi-panels-design.md).
//
// A tile is a label, a figure, an optional line under it, the change (an arrow, the percent, the amount) and a line of
// the figure day by day. Its colour says what the change means, which depends on the KPI: spend going up is not green.
// Tiles differ in importance — hero, standard, compact — and one across its line (a wait open now) calls for attention
// with an edge in its colour. The same tiles are laid out as a grid, a row or a stack.
//
// The figures are the monitor's own (lib/kpi-real.js). A KPI that has none yet is drawn with a made-up one
// (lib/kpi-sample.js) and is marked as a sample. Open waits opens what is waiting (25-kpis/waits.js). Which tiles: ?set=overview|usage|quality|
// compare|compact, or ?kpis=<id>[:hero|compact],… ; ?layout=grid|row|stack ; ?period=1|7|30|90 (days).
import { drawn } from '../ui/chart/sparkline/sparkline.js'
import { CATALOG, byId, SETS, GROUPS } from '../lib/kpi-sample.js'
import { fmt, change, status, alerted, fit } from '../lib/kpi.js'
import { scrollView } from '../ui/layout/scrollview/scrollview.js'
import { hoverTip } from '../ui/primitive/tip/tip.js'
import { colorOf, THEME } from '../lib/palette.js'
import { rangeOf, usual, DAYS_IN } from '../lib/buckets.js'
import { openWaits } from './25-kpis/waits.js'
import { realOf } from '../lib/kpi-real.js'
import { card } from './25-kpis/card.js'
import { chooser } from './25-kpis/chooser.js'
import { marked } from './25-kpis/over.js'
import { blank as newKpi, fromSet, read as parseKpis, write } from '../schema/tiles.js'
import { stylesOf } from '../lib/layer.js'
import { esc } from '../lib/text.js'
import { PERIODS as DAYS } from '../schema/units.js'

export async function mount(panel) {
  const set = panel.options, app = panel.el, real = realOf(panel), { made, figure } = real
const PERIODS = DAYS.map(([days, name]) => [days, name, `the ${name} before`])
const LAYOUTS = ['grid', 'row', 'stack'], COLOR = { good: THEME.green[0], warn: THEME.amber[0], bad: THEME.red[0], neutral: THEME.grey[0] }
const state = { set: set.set, layout: set.layout, days: +set.period }
// The panel's own list, once it has been edited on the panel (its edit mode, below): kept in the panel's memory, so it
// is saved with the dashboard. Until then the list is the one asked for: ?kpis=, or a ready-made set.
const memory = panel.form === 'widget' ? panel.memory : null, KEPT = () => memory?.value?.kpis ?? null
let own = KEPT() != null ? parseKpis(KEPT()) : set.kpis
let editing = false
const mine = () => (own ??= fromSet(state.set)) // the list as it is shown, made the panel's own to change
const keep = () => { memory?.save({ ...memory.value, kpis: write(own) }) }
/** the tiles asked for: [{ k, as }] */
const tiles = () => {
  const list = state.set === 'states' && !own ? STATES : (own ?? SETS[state.set]).map((x) => (typeof x === 'string' ? { id: x } : x))
  return list.filter((x) => byId[x.id]).map((x) => ({ ...x, k: byId[x.id], as: x.as ?? 'standard' }))
}
// every state a tile has, side by side: for looking at the component itself (the catalog's "Every state")
const STATES = [
  { id: 'commits', as: 'hero', note: 'hero · good' }, { id: 'spend', as: 'hero', note: 'hero · up is not good' }, { id: 'open-waits', as: 'hero', note: 'hero · across its line' },
  { id: 'tasks-done', note: 'standard · good' }, { id: 'sessions', note: 'standard · no good way' }, { id: 'failed-steps', note: 'standard · warning' }, { id: 'first-pass', note: 'standard · under its line', force: { cur: 64, prev: 79 } },
  { id: 'lead-time', note: 'standard · down is good' }, { id: 'projects', note: 'standard · no change', force: { prev: null } }, { id: 'forecast', note: 'standard · no line of days', spark: false },
  { id: 'active-time', as: 'compact' }, { id: 'spend', as: 'compact' }, { id: 'open-waits', as: 'compact' }, { id: 'first-pass', as: 'compact' },
]

const CSS = `
  .kp { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .kp-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  /* The panel is cut into equal cells that the tiles fill exactly (lib/kpi.js fit): a line round every tile, shared
     with its neighbours — the 1px gaps of the cut are where they show. */
  .kp-tiles { display: grid; gap: 1px; padding: 1px; box-sizing: border-box; height: 100%; }
  .kp-tiles.min { height: auto; } /* too many tiles for the room: each keeps a size it can be read at, and the panel scrolls */
  /* A tile is sized by its cell, and lays itself out for the shape it is given: everything in it is in the tile's own
     units (cqw, cqh), so the same tile reads at any size. */
  .kt { position: relative; min-width: 0; min-height: 0; background: var(--bg); box-shadow: 0 0 0 1px #333945; outline: none; container-type: size; }
  .kp-tiles.min .kt { min-height: 64px; }
  /* a motion KPI's mark beside its name: a small square that blinks, flat — no glow */
  .kt .l .mv { display: inline-block; width: 6px; height: 6px; margin-left: 7px; border-radius: 1px; background: #338ced; vertical-align: 1px; animation: kt-mv 1.6s steps(2, jump-none) infinite; }
  /* pointing at a chart: the line through the point, and the dots on it */
  .kc-line { position: absolute; z-index: 3; width: 1px; margin-left: -.5px; background: rgba(255, 255, 255, .85); pointer-events: none; }
  .kc-dot { position: absolute; z-index: 4; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%; box-shadow: 0 0 0 1.5px #fff; pointer-events: none; }
  .kc-dot.kc-base { width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; background: #06080c; box-shadow: 0 0 0 1px rgba(255, 255, 255, .8); }
  .kc-line[hidden], .kc-dot[hidden] { display: none; }
  .kp-tiles:not(.edit) .kt.opens { cursor: pointer; } .kp-tiles:not(.edit) .kt.opens .s { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgba(255, 255, 255, .35); } .kp-tiles:not(.edit) .kt.opens:hover .s, .kp-tiles:not(.edit) .kt.opens:focus-visible .s { color: var(--text); text-decoration-color: currentColor; }
  .kt .sparkline .plot { cursor: crosshair; } .kp-tiles.edit .kt .sparkline .plot { cursor: inherit; }
  .kt .l .smp { margin-left: 7px; padding: 0 5px; border: 1px solid #454d5c; border-radius: 3px; font-style: normal; font-size: 10px; line-height: 14px; color: #8d97a8; white-space: nowrap; }
  @keyframes kt-mv { from { opacity: 1; } to { opacity: .3; } }
  @media (prefers-reduced-motion: reduce) { .kt .l .mv { animation: none; } }
  .kt:hover, .kt:focus-visible { background: #0b0e14; }
  .kt .in { position: absolute; inset: 0; box-sizing: border-box; display: flex; flex-direction: column; gap: clamp(1px, 2cqh, 6px); padding: 16px; overflow: hidden; }
  .kt .l { flex: none; color: var(--dim); font-size: clamp(10px, min(9cqh, 9cqw), 13px); line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kt .m { flex: none; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 clamp(6px, 4cqw, 14px); min-width: 0; }
  .kt .v { font-size: clamp(15px, min(27cqh, 17cqw), 76px); line-height: 1.12; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; letter-spacing: -.1em; padding-right: .1em; }
  .kt.hero .v { font-size: clamp(17px, min(31cqh, 13cqw), 96px); }
  .kt .c { display: flex; align-items: center; gap: .5em; font-size: clamp(10px, min(8.5cqh, 7cqw), 14px); line-height: 1.4; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--st); }
  .kt .c .amt, .kt .c .vs { color: #6d778a; }
  .kt .c svg { flex: none; width: .8em; height: .8em; }
  .kt .s { flex: none; color: #6d778a; font-size: clamp(10px, min(8cqh, 7cqw), 12px); line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kt .sparkline { flex: 1 1 0; min-height: 0; width: 100%; margin-top: clamp(2px, 3cqh, 10px); color: var(--ch, var(--st)); display: flex; flex-direction: column; }
  /* its details written in the tile: they are the last thing to go as the tile gets smaller, after the chart */
  .kt .d { flex: none; margin: 2px 0 0; color: #aab3c2; font-size: 12px; line-height: 16px; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
  .kt .d span { display: block; color: #6d778a; }
  .kt.det .sparkline { min-height: 0; }
  @container (max-height: 170px) { .kt.det .sparkline { display: none; } }
  @container (max-height: 132px) { .kt.det .s { display: none; } .kt.det .d { -webkit-line-clamp: 2; } }
  @container (max-height: 104px) { .kt.det .d span { display: none; } .kt.det .d { -webkit-line-clamp: 1; } }
  .kp-tiles.min .kt.det { min-height: 132px; }
  /* a tile with room to its right has its details there, in a column of their own beside the figure, starting level with it and not with its label — left-aligned,
     what it measures as the heading and the rest under it, wrapping — and its chart the full width under both.
     Without that room, or with no chart to sit above, they stack under the figure. */
  @container (min-width: 560px) and (min-height: 105px) {
    .kt.det:not(.nosp) .in { display: grid; grid-template-columns: max-content minmax(0, 1fr); grid-template-rows: auto auto auto minmax(0, 1fr); grid-template-areas: 'l .' 'm d' 's d' 'sp sp'; column-gap: clamp(24px, 6cqw, 72px); row-gap: clamp(1px, 2cqh, 6px); justify-content: start; }
    .kt.det:not(.nosp) .l { grid-area: l; } .kt.det:not(.nosp) .m { grid-area: m; flex-wrap: nowrap; } .kt.det:not(.nosp) .s { grid-area: s; display: block; } .kt.det:not(.nosp) .sparkline { grid-area: sp; display: flex; }
    .kt.det:not(.nosp) .d { grid-area: d; align-self: start; margin: 0; max-width: 460px; text-align: left; color: var(--text); font-size: 13px; line-height: 18px; -webkit-line-clamp: 5; }
    .kt.det:not(.nosp) .d span { display: block; margin-top: 2px; color: #8d97a8; font-size: 12px; line-height: 16px; }
  }
  @container (min-width: 560px) and (min-height: 105px) and (max-height: 150px) { .kt.det:not(.nosp) .sparkline { display: none; } }
  /* wide and low (a stack, one long line): the details take the middle of the line, where the chart would be */
  @container (min-aspect-ratio: 3/1) and (max-height: 104px) {
    .kt.det .sparkline { display: none; }
    .kt.det .d { position: static; grid-area: sp; width: auto; margin: 0; text-align: left; -webkit-line-clamp: 2; font-size: 11px; line-height: 14px; }
    .kt.det .d span { display: none; }
    .kt.det .l, .kt.det .m, .kt.det .s { max-width: none; }
    .kt.det .in { grid-template-columns: minmax(0, .7fr) minmax(0, 1.3fr) max-content; }
  }
  @container (min-aspect-ratio: 3/1) and (max-height: 104px) and (max-width: 300px) { .kt.det .in { grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr) max-content; grid-template-areas: 'l sp m' 's sp m'; } }
  .kt .note { position: absolute; right: 8px; top: 6px; font-size: 10px; color: #566074; }
  /* less room, less in it — the line of days first, then the line under the label, then the amount — never the figure */
  @container (max-height: 116px) { .kt .sparkline { display: none; } .kt .in { justify-content: center; } }
  @container (max-height: 96px) { .kt .s { display: none; } }
  @container (max-height: 76px) { .kt .in { padding-top: 4px; padding-bottom: 4px; } } /* too low for it: the sides keep theirs */
  @container (max-width: 150px) { .kt .amt, .kt .vs { display: none; } }
  /* wide and low (a stack, or one long line): the label left, the line of days, the figure and its change right */
  @container (min-aspect-ratio: 3/1) and (max-height: 104px) {
    .kt .in { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 22cqw) max-content; grid-template-areas: 'l sp m' 's sp m'; align-content: center; align-items: center; gap: 0 clamp(8px, 3cqw, 20px); padding-top: 2px; padding-bottom: 2px; }
    .kt .l { grid-area: l; color: var(--text); font-size: clamp(11px, 20cqh, 13px); }
    .kt .s { grid-area: s; display: block; }
    .kt .sparkline { grid-area: sp; display: flex; height: min(70cqh, 34px); margin: 0; }
    .kt .sparkline .ax, .kt .sparkline .yv, .kt .sparkline .base em { display: none; } .kt .sparkline.sparkline-yax .plot { margin-right: 0; }
    .kt .m { grid-area: m; flex-direction: column; flex-wrap: nowrap; align-items: flex-end; }
    .kt .v, .kt.hero .v { font-size: clamp(13px, 34cqh, 24px); }
    .kt .c { font-size: clamp(10px, 18cqh, 12px); }
    .kt .amt { display: none; }
  }
  @container (min-aspect-ratio: 3/1) and (max-height: 104px) and (max-width: 300px) { .kt .sparkline { display: none; } .kt .in { grid-template-columns: minmax(0, 1fr) max-content; grid-template-areas: 'l m' 's m'; } }
  @container (min-aspect-ratio: 3/1) and (max-height: 44px) { .kt .s { display: none; } .kt .m { flex-direction: row; align-items: baseline; gap: 8px; } .kt .in { grid-template-areas: 'l sp m'; } }
  /* compact: always the one line */
  .kt.compact .in { display: flex; flex-direction: row; align-items: baseline; align-content: center; flex-wrap: wrap; gap: 0 8px; justify-content: flex-start; padding-top: 0; padding-bottom: 0; place-content: center flex-start; }
  .kt.compact .l { flex: 0 1 auto; font-size: 12px; color: var(--dim); }
  .kt.compact .v { font-size: 13px; }
  .kt.compact .c { font-size: 11px; }
  .kt.compact .m { flex-direction: row; align-items: baseline; gap: 8px; }
  /* the one line with a small chart at its end, when it is given a line or bars */
  .kt.compact.mini .sparkline { display: flex; flex: 0 1 30%; min-width: 40px; height: clamp(12px, 60cqh, 26px); margin: 0 0 0 auto; align-self: center; }
  .kt.compact.mini .sparkline .ax, .kt.compact.mini .sparkline .base, .kt.compact.mini .sparkline .yv { display: none; }
  .kt.compact .s, .kt.compact:not(.mini) .sparkline, .kt.compact .amt, .kt.compact .vs, .kt.compact .note { display: none; }
  /* being edited: each tile is a thing to pick up, with a way off the panel in its corner; the last one adds */
  .kp-tiles.edit .kt { cursor: grab; user-select: none; touch-action: none; }
  .kp-tiles.edit .kt:hover, .kp-tiles.edit .kt.picked { box-shadow: inset 0 0 0 1px #8d97a8, 0 0 0 1px #333945; background: #0e1219; }
  .kp-tiles.edit .kt.moving { background: rgba(51, 140, 237, .08); box-shadow: inset 0 0 0 1px #338ced, 0 0 0 1px #333945; }
  .kp-tiles.edit .kt.moving > * { opacity: .28; }
  .kt.ghost { position: fixed; left: 0; top: 0; z-index: 30; pointer-events: none; background: #161b24; box-shadow: 0 0 0 1px #8d97a8; opacity: .92; cursor: grabbing; }

  /* the way off the panel, in the tile's corner while the pointer is over it: a red disc with a white cross */
  .kt .x { display: none; position: absolute; right: 16px; top: 16px; z-index: 1; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: #e5484d; color: #fff; cursor: pointer; place-items: center; }
  .kt .x svg { display: block; }
  .kp-tiles.edit .kt:hover .x { display: grid; } .kt .x:hover { background: #f2555a; }
  .kp-body { position: relative; }
  .kp-add { position: absolute; left: 50%; bottom: 0; transform: translate(-50%, 0); z-index: 2; display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; border: 1px solid #c3cad6; border-bottom: 0; border-radius: 7px 7px 0 0; background: #e8ecf2; color: #0b0e14; font: 600 12px/1 inherit; font-family: inherit; white-space: nowrap; cursor: pointer; }
  .kp-add:hover { background: #fff; } .kp-add[hidden] { display: none; }
  /* an accent of the panel's own choosing: a line along the top of the tile, and its label, in that colour */
  .kt.accent { box-shadow: inset 0 2px 0 var(--ac), 0 0 0 1px #333945; }
  .kt.accent .l { color: var(--ac); }
  /* across its line: an edge in its colour, and the faintest wash of it */
  .kt.alert { box-shadow: inset 2px 0 0 var(--st), 0 0 0 1px #333945; background: color-mix(in srgb, var(--st) 7%, var(--bg)); }
  .kt.alert .v { color: var(--st); }
`
panel.style(CSS)

app.innerHTML = `<div class=kp><div class=kp-body></div></div>`
const list = scrollView(), host = document.createElement('div'), tip = hoverTip(panel, { delay: 60 })
app.querySelector('.kp-body').append(list.el); list.content.append(host); list.content.style.position = 'relative' // the chart's pointer line is placed in it

// In the catalog, which has no title bar over the view, editing is a button of its top bar (panel.actions).
const tellHost = () => panel.actions([{ name: editing ? 'Done editing' : 'Edit KPIs', title: 'change which KPIs are shown, their order and how each is drawn', on: editing, run: () => edit(!editing) }])

const ARROW = { up: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M5 1.5 9 8H1z" fill="currentColor"/></svg>', down: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M5 8.5 1 2h8z" fill="currentColor"/></svg>', flat: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M1.5 5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' }
/** the figure day by day: a line, what is under it at low strength, and today's point open — the day is not over */
const when = (d, days) => (days === 1 ? d.toLocaleTimeString(undefined, { hour: 'numeric' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
/** is it a figure that adds up over time? then a target for it is so much a day, whatever the period: its line is drawn at what that comes to in a bucket */
const daily = (k) => k.how === 'sum' && !k.motion
const opens = (id) => id === 'open-waits' && real.has(id) // a tile that opens what its figure counts
function tile(t, i) {
  const k = t.k, f = { ...figure(k.id, state.days), ...t.force }
  const show = (v) => (k.plain ? (+v).toFixed(v < 10 ? 2 : 1) : fmt(k.unit, v))
  const good = t.good ?? k.good, ch = change(f.cur, f.prev, k.unit), st = status(ch, good, k.alert, f.cur), hot = alerted(k.alert, f.cur)
  const sub = t.sub === false ? '' : f.cur == null ? k.none?.(f) ?? (f.reading ? 'counting, for the first time…' : 'nothing on record') : [k.sub?.(f), f.since ? `on record since ${when(new Date(f.since), 7)}` : ''].filter(Boolean).join(' · '), vs = PERIODS.find(([d]) => d === state.days)[2]
  const amt = ch ? (k.plain ? `${ch.amount > 0 ? '+' : ch.amount < 0 ? '−' : ''}${show(Math.abs(ch.amount))}` : ch.text) : ''
  const c = t.change === false ? '' : ch ? `<span class=c>${ARROW[ch.dir]}<b>${ch.dir === 'flat' ? 'no change' : ch.pctText}</b>${ch.dir === 'flat' ? '' : `<span class=amt>${amt}</span>`}</span>` : '<span class=c><span class=vs>nothing to compare</span></span>'
  const wrong = st === 'bad' ? COLOR.bad : COLOR.warn // the colour of the wrong side of a chart's line: red when the figure itself is badly off, else amber
  const says = { good: 'better', warn: 'a little worse', bad: hot ? 'across its line' : 'worse', neutral: '' }[st]
  const more = f.motion ? `${show(f.cur)} now · ${show(f.prev)} three minutes ago` : ch ? `${show(f.cur)} · was ${show(f.prev)} in ${vs}${says ? ` · ${says}` : ''}` : show(f.cur)
  return `<div class="kt ${t.as === 'compact' && t.details ? 'standard' : t.as === 'full' ? 'hero full' : t.as}${t.details ? ' det' : ''}${t.spark === false ? ' nosp' : ''}${t.as === 'compact' && t.spark !== false && (t.chart === 'line' || t.chart === 'bars') ? ' mini' : ''} ${st}${hot ? ' alert' : ''}${t.accent ? ' accent' : ''}${opens(k.id) ? ' opens' : ''}" tabindex=0 style="--st:${COLOR[st]}${t.accent ? `;--ac:${colorOf(t.accent)}` : ''}${t.tint && !t.split ? `;--ch:${t.tint === 'neutral' ? COLOR.neutral : colorOf(t.tint)}` : ''}" data-i=${i}>`
    + `<div class=in><span class=l>${esc(k.title)}${k.motion ? '<i class=mv title="a motion KPI: it moves by the second"></i>' : ''}${made(k.id) ? '<i class=smp title="a made-up figure: this KPI is not connected to your records yet">sample</i>' : ''}</span><div class=m><b class=v>${esc(show(f.cur))}</b>${c}</div>${sub ? `<span class=s>${esc(sub)}</span>` : ''}${t.details ? `<p class=d>${esc(k.about)}<span>${esc(more)}</span></p>` : ''}${t.spark === false ? '' : drawn(f.detail ?? f.series, { as: t.chart, axis: t.axis, f, show, counted: k.how === 'sum', sides: t.split && good !== 'none' ? { above: good === 'up' ? COLOR.good : wrong, below: good === 'up' ? wrong : COLOR.good } : null, base: t.base === 'target' && t.target != null ? (daily(k) ? { v: t.target * DAYS_IN[f.by], name: 'target', says: `${show(t.target)} a day` } : { v: t.target, name: 'target' }) : t.base === 'avg' ? { v: usual(f.detail ?? f.series, k.how === 'sum'), name: 'avg' } : t.base === 'prev' && f.before?.length ? { v: mean(f.before), name: 'before' } : null })}${t.note ? `<i class=note>${esc(t.note)}</i>` : ''}</div>${editing ? `<button class=x title="take it off the panel" aria-label="remove ${esc(k.title)}"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>` : ''}</div>`
}

// Motion KPIs move all the time: their figure counts, and their chart slides a step to the left over each step and is
// then drawn again a step on, so it reads as one smooth drawing. They are redrawn in place — the tile itself is
// left as it is, so one being pointed at, picked or edited is not disturbed. Nothing moves while a tile is dragged.
let numbered = 0
panel.frame((now) => {
  if (drag?.moved || document.hidden) return
  const figures = now - numbered > 250 // the figure counts four times a second; the chart is drawn again only when its step is over
  if (figures) numbered = now
  shown.forEach((t, i) => {
    if (!t.k.motion) return
    const el = host.querySelector(`.kt[data-i="${i}"]`), sp = el?.querySelector('.sparkline.sparkline-moving')
    if (!el) return
    const due = sp && Date.now() - +sp.dataset.end >= figure(t.k.id, state.days).step
    if (!figures && !due) return
    const next = Object.assign(document.createElement('div'), { innerHTML: tile(t, i) }).firstElementChild
    for (const part of figures ? ['.v', '.c', '.d', ...(due ? ['.sparkline'] : [])] : ['.sparkline']) { const a = el.querySelector(part), b = next.querySelector(part); if (a && b) a.replaceWith(b) }
  })
  if (hov && shown[hov.i]?.k.motion) point() // the line stays on its point as the chart moves under it
})

// The panel cut into cells for the tiles there are, again whenever its size changes: they always fill it exactly.
let shown = []
function cut() {
  const box = list.viewport ?? list.el, w = box.clientWidth, h = box.clientHeight
  if (!w || !h || !shown.length) return
  const want = shown.map((t) => t.as === 'full' ? (state.layout === 'row' ? 4 : 12) : (t.as === 'hero' || (t.details && state.layout === 'grid') ? (state.layout === 'row' ? 3 : 2) : state.layout === 'row' && t.as !== 'compact' ? 2 : 1)) // a full tile has a row of the grid to itself; in a line of tiles: a hero is half as wide again
  const f = fit(want, w, h, state.layout)
  host.classList.toggle('min', f.min)
  host.style.height = f.min ? '' : `${h}px`
  host.style.gridTemplateColumns = f.min && state.layout === 'row' ? `repeat(${f.cols}, minmax(48px, 1fr))` : `repeat(${f.cols}, minmax(0, 1fr))`
  host.style.gridTemplateRows = f.min ? '' : `repeat(${f.rows}, minmax(0, 1fr))`
  host.style.gridAutoRows = f.min ? 'minmax(64px, auto)' : ''
  ;[...host.children].forEach((el, i) => { el.style.gridColumn = `span ${f.spans[i]}` })
  list.refresh?.()
}
function draw() {
  tellHost()
  const ts = tiles()
  host.className = `kp-tiles ${state.layout}${editing ? ' edit' : ''}`
  host.innerHTML = ts.map(tile).join('')
  shown = ts
  adder.hidden = !editing || !!unmark // in a panel, the button is on the outside of the blue line (25-kpis/over.js, marked)
  cut()
  // in a panel, the period and the layout are the title bar's to choose; and what calls for attention is said there
  const hot = ts.filter((t) => alerted(t.k.alert, figure(t.k.id, state.days).cur))
  panel.bar.set({
    sample: ts.length > 0 && ts.every((t) => made(t.k.id)),
    controls: [
      { title: 'the period the figures are of', options: PERIODS.map(([, t]) => t), on: PERIODS.findIndex(([d]) => d === state.days), pick: (i) => { state.days = PERIODS[i][0]; draw() } },
      { title: 'how the tiles are laid out', options: LAYOUTS, on: LAYOUTS.indexOf(state.layout), pick: (i) => { state.layout = LAYOUTS[i]; draw() } },
    ],
    stats: editing ? [['editing', 'click a KPI to change it · drag to reorder']] : hot.length ? [['needs a look', hot.map((t) => t.k.title).join(', '), '#e5484d']] : [],
    tools: [{ icon: TILES, on: editing, title: editing ? 'leave editing — the changes are already kept (Esc)' : 'edit the KPIs: add, remove, reorder, and how each is drawn', run: () => edit(!editing) }],
    actions: [
      ...(editing ? [{ icon: '', text: 'Start over from a set', title: `replace the list with a ready-made set: ${Object.keys(SETS).join(', ')} — press again for the next`, run: () => { const names = Object.keys(SETS); state.set = names[(names.indexOf(state.set) + 1) % names.length]; own = fromSet(state.set); keep(); draw() } }] : []),
    ],
  })
}
// Edit mode: the tiles become things to arrange. Click one for its card, drag it to another's place, × takes it off,
// and the last tile adds from the catalog. What is arranged is kept at once. In a tile's card each choice shows on
// the tile as it is made, and is kept when the card is done with; Cancel puts the panel back as it was before the card —
// a KPI swapped comes back, and one just added goes.
const TILES = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>'
const PLUS = '<svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9"/></svg>'
let closeOpen = null
let unmark = null
function edit(on) { closeOpen?.(); if (on === editing) return; editing = on; unmark?.(); unmark = on ? marked(panel, () => edit(false), addFrom) : null; if (on) mine(); tip.off(); draw() }
const changed = () => { keep(); draw() }
const at = (i) => host.querySelector(`.kt[data-i="${i}"]`)
// how the editor and the list of KPIs picture a tile: this view's own drawing of it, and the styles that go with it
const PICTURES = {
  // the period's lowest, average and highest of a KPI, as its chart has them: what a target is offered from
  // for one that adds up, of its days: there is no telling a day from one hour
  range: (as) => { const sum = daily(byId[as.id]), f = figure(as.id, sum ? Math.max(7, state.days) : state.days), got = f.detail ?? f.series, by = sum ? DAYS_IN[f.by] : 1, xs = (got.length ? got : [f.cur ?? 0]).map((v) => v / by), whole = sum && xs.length > 1 ? xs.slice(0, -1) : xs; return { lo: Math.min(...whole), avg: mean(whole), hi: Math.max(...whole) } },
  preview: (as) => tile({ ...as, k: byId[as.id], as: as.as ?? 'standard' }, -1),
  css: () => { const cs = getComputedStyle(app); return `:host { ${['--bg', '--dim', '--text'].map((v) => `${v}: ${cs.getPropertyValue(v)}`).join('; ')} } ${stylesOf(panel.page.doc, ['sparkline'])}${CSS}` },
}
const copy = () => own.map((x) => ({ ...x }))
/** was: the list to go back to on Cancel — from before the KPI was added or swapped, when that is how the card came to open */
function openCard(i, was = copy()) {
  const k = own[i], el = at(i)
  if (!k || !el) return
  el.classList.add('picked')
  let touched = false
  closeOpen = card(panel, () => at(i), k, {
    change: () => { touched = true; draw(); at(i)?.classList.add('picked') },
    swap: () => { closeOpen = chooser(panel, () => at(i), new Set(own.map((x) => x.id)), (id) => { k.id = id; changed(); openCard(i, was) }, null, true, PICTURES) }, // and back to its editor, now of the KPI it became
    remove: () => { own.splice(i, 1); changed() },
    closed: (cancelled) => { at(i)?.classList.remove('picked'); if (touched && !cancelled) keep() },
    cancel: () => { own = was; if (KEPT() != null && KEPT() !== write(own)) keep(); draw() }, // kept again only if something was kept since
    // the editor's pictures of the layouts are this KPI's own tile, drawn here with its figures and shown there small
    ...PICTURES,
  })
}
// Adding is a button on the panel's bottom edge, over the tiles and not among them: the tiles stay laid out exactly as
// they will be when editing is done.
const adder = document.createElement('button')
adder.className = 'kp-add'; adder.hidden = true; adder.title = 'add a KPI from the catalog'; adder.innerHTML = `${PLUS}Add a KPI`
app.querySelector('.kp-body').append(adder)
function addFrom(button) { closeOpen?.(); closeOpen = chooser(panel, () => button, new Set(own.map((x) => x.id)), (id) => { const was = copy(); own.push(newKpi(id)); changed(); openCard(own.length - 1, was) }, null, false, PICTURES) } // picked, it is on the panel and its editor opens where the list was
adder.addEventListener('click', () => addFrom(adder))
let drag = null
host.addEventListener('pointerdown', (e) => {
  if (!editing || e.button !== 0) return
  const el = e.target.closest('.kt')
  if (!el) return
  e.preventDefault()
  if (e.target.closest('.x')) { closeOpen?.(); own.splice(+el.dataset.i, 1); changed(); return }
  drag = { i: +el.dataset.i, x: e.clientX, y: e.clientY, moved: false, last: -1 }
  try { host.setPointerCapture(e.pointerId) } catch { /* it still moves while the pointer stays over the panel */ }
})
// What is picked up is seen twice: a copy of the tile goes with the pointer, and the tile itself — ghosted — sits
// where it would be put, the others making room for it as the pointer passes them. Let go, it is there; a drag that
// is called off puts the list back as it was.
const ghosted = () => at(drag.i)?.classList.add('moving')
host.addEventListener('pointermove', (e) => {
  if (!drag) return
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return
  if (!drag.moved) {
    drag.moved = true; drag.was = own.slice(); closeOpen?.()
    const el = at(drag.i), r = el.getBoundingClientRect()
    drag.ghost = el.cloneNode(true); drag.ghost.classList.add('ghost'); drag.ghost.removeAttribute('data-i'); drag.ghost.querySelector('.x')?.remove()
    Object.assign(drag.ghost.style, { width: `${r.width}px`, height: `${r.height}px` })
    drag.dx = drag.x - r.left; drag.dy = drag.y - r.top
    app.append(drag.ghost)
    ghosted()
  }
  const p = panel.point(e)
  drag.ghost.style.transform = `translate(${p.x - drag.dx}px, ${p.y - drag.dy}px)`
  const over = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.matches?.('.kp-tiles .kt[data-i]')), j = over ? +over.dataset.i : -1
  if (j < 0 || j === drag.i) { drag.last = -1; return } // over nothing, or over its own place
  if (j === drag.last) return // the tile it has just changed places with, still under the pointer where tiles differ in size: not back again
  own.splice(j, 0, ...own.splice(drag.i, 1))
  drag.last = j > drag.i ? j - 1 : j + 1 // where the tile that was there is now
  drag.i = j
  draw(); ghosted()
})
const drop = (e) => {
  if (!drag) return
  const d = drag; drag = null
  d.ghost?.remove()
  if (!d.moved) return openCard(d.i)
  if (e.type === 'pointercancel') { own.splice(0, own.length, ...d.was); draw(); return }
  changed()
}
host.addEventListener('pointerup', drop); host.addEventListener('pointercancel', drop)
panel.keys((e) => { if (e.key === 'Escape' && editing) edit(false) })
// Open waits is real, and its tile opens what is waiting: why each stopped, and what can be done about it from here
let waiting = null
function showWaits(el) {
  if (editing || waiting || !el?.classList.contains('opens')) return
  const i = el.dataset.i
  unpoint(); tip.off()
  waiting = openWaits(panel, () => at(i), { changed: draw, closed: () => { waiting = null } })
}
host.addEventListener('click', (e) => showWaits(e.target.closest('.kt')))
host.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('opens')) { e.preventDefault(); showWaits(e.target) } })
// the figures are sent by the monitor as they change
const reread = () => { if (!drag && !editing) draw(); waiting?.redraw() }
real.follow(() => editing || shown.some((t) => t.k.motion))
// what a tile measures, said under the pointer or the focus
// Pointing at a tile's chart reads it: a thin white line at the point nearest the pointer, a dot on the chart there
// (and one on its dotted line, when it has one), and a tooltip with that point — when, how much, and how it stands
// against the period's average. Nothing shows for a tile as a whole. The line and dots are the panel's, not the
// chart's, so they stay while a moving chart is drawn again under them.
host.insertAdjacentHTML('afterend', '<i class=kc-line hidden></i><i class=kc-dot hidden></i><i class="kc-dot kc-base" hidden></i>')
const [cline, cdot, cbase] = [...host.parentElement.querySelectorAll('.kc-line, .kc-dot')]
let hov = null // { i: the tile, x, y: where the pointer is }
const unpoint = () => { hov = null; cline.hidden = cdot.hidden = cbase.hidden = true; tip.out() }
const ago = (ms) => (ms < 1500 ? 'now' : ms < 9e4 ? `${Math.round(ms / 1000)} s ago` : `${(ms / 6e4).toFixed(1)} min ago`)
function point() {
  const el = hov && at(hov.i), sp = el?.querySelector('.sparkline'), plot = sp?.querySelector('.plot'), t = hov && shown[hov.i]
  if (!plot || !t || !sp.dataset.facts) return unpoint()
  const d = JSON.parse(sp.dataset.facts), r = plot.getBoundingClientRect(), box = host.parentElement.getBoundingClientRect(), k = t.k, moving = sp.classList.contains('moving')
  const show = (v) => (k.plain ? (+v).toFixed(v < 10 ? 2 : 1) : fmt(k.unit, v)), frac = Math.max(0, Math.min(1, (hov.x - r.left) / r.width))
  // which point, and where it is across the chart now (a moving chart's points are on their way left)
  const phase = moving ? Math.max(0, Math.min(1, (Date.now() - +sp.dataset.end) / d.step)) : 0, m = moving ? d.v.length - 1 : d.v.length
  let i, fx
  if (d.bars) { const slots = m - 0.28; i = Math.max(0, Math.min(d.v.length - 1, Math.floor(frac * slots + phase))); fx = (i + 0.36 - phase) / slots }
  else { i = Math.max(0, Math.min(d.v.length - 1, Math.round(frac * (m - 1) + phase))); fx = (i - phase) / (m - 1) }
  if (fx < 0 || fx > 1) { i += fx < 0 ? 1 : -1; fx = d.bars ? (i + 0.36 - phase) / (m - 0.28) : (i - phase) / (m - 1) }
  const H = 28, PAD = 3, py = (v) => (d.bars ? (H - ((v - d.lo) / (d.hi - d.lo || 1)) * (H - PAD)) / H : d.hi === d.lo ? 0.5 : (H - PAD - ((v - d.lo) / (d.hi - d.lo)) * (H - 2 * PAD)) / H)
  const x = r.left - box.left + fx * r.width, v = d.v[i]
  Object.assign(cline.style, { left: `${x}px`, top: `${r.top - box.top}px`, height: `${r.height}px` })
  Object.assign(cdot.style, { left: `${x}px`, top: `${r.top - box.top + py(v) * r.height}px`, background: getComputedStyle(sp).color })
  if (d.base) Object.assign(cbase.style, { left: `${x}px`, top: `${r.top - box.top + py(d.base[1]) * r.height}px` })
  cline.hidden = cdot.hidden = false; cbase.hidden = !d.base
  // when: the bucket, by name; a moving chart counts back from now
  const whenText = moving ? ago(Date.now() - (d.last - (d.n - 1 - i) * d.step)) : rangeOf(d, i)
  const avg = d.avg, off = avg ? ((v - avg) / Math.abs(avg)) * 100 : 0, prev = i > 0 ? d.v[i - 1] : null
  const rows = [[`<i style="background:${getComputedStyle(sp).color}"></i>${esc(k.title)}`, show(v)], ['against the average', `${off >= 0 ? '+' : '−'}${Math.abs(off).toFixed(Math.abs(off) < 10 ? 1 : 0)}% · avg ${show(avg)}`], ...(prev == null ? [] : [[moving ? 'from the point before' : `from the ${d.by} before`, `${v - prev >= 0 ? '+' : '−'}${show(Math.abs(v - prev))}`]]), ...(d.base && d.base[0] !== 'avg' ? [[`<i class=dot></i>${esc(d.base[0])}`, d.base[2] ? `${d.base[2]}${d.by === 'day' ? '' : ` · ${show(d.base[1])} in the ${d.by}`}` : show(d.base[1])]] : [])]
  tip.over(`<div class=tip-rows><b>${esc(whenText)}</b>${rows.map(([a, b]) => `<p><span>${a}</span><em>${esc(b)}</em></p>`).join('')}</div>`, { clientX: hov.x, clientY: hov.y })
}
host.addEventListener('pointermove', (e) => { const sp = editing || drag ? null : e.target.closest('.kt')?.querySelector('.sparkline .plot'), r = sp?.getBoundingClientRect(); if (r && e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6) { hov = { i: +e.target.closest('.kt').dataset.i, x: e.clientX, y: e.clientY }; point() } else unpoint() })
host.addEventListener('pointerleave', unpoint)
host.addEventListener('pointerdown', () => { unpoint(); tip.off() })
list.el?.addEventListener?.('scroll', unpoint, { passive: true })
panel.observe(list.el, () => cut())
await real.on(reread) // before anything is drawn: a sample figure is not to be seen in a real one's place
void CATALOG; void GROUPS // the whole catalog and its groups: what a panel's settings will pick from
draw()
}
