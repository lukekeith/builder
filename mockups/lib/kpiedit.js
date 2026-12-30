// Editing the KPIs of a panel, on the panel itself (scenes/25-kpis.js, its edit mode): the card a tile opens — how
// important it is, what it shows, its accent, swap it, take it off — and the catalog to add or swap from.
//
//   parseKpis(text) → [{ id, as, spark, change, sub, accent }]      write(list) → text      fromSet(name) → list
//   card(anchor, k, { change(), swap(), remove(), cancel(), closed(cancelled) }) → close()      chooser(anchor, has, pick, closed, spot) → close()
//   anchor: () → the element it is about, asked again whenever that may have moved
//
// The list is kept as one line of text, so it travels like any other setting: 'lasting-code:hero,spend:hero:ns,commits' —
// an id, then optionally its importance (hero · compact; standard is not written) and how it is drawn: ns no line of
// days (or c-line · c-dots · c-bars: how that chart is drawn; a solid wash is not written), nc no change, nb nothing
// under the label, b-avg · b-prev a dotted line across the chart at the period's average or the period before's,
// x-time · x-both marks of time under the chart (and its highest and lowest values beside it), det its details written in the tile (not in a tooltip), a-<name> an accent colour,
// t-split · t-neutral · t-<name> its chart coloured by the side of its line it is on, grey, or in that colour (not by its
// change). A colour's name is the palette's: blue-500, or the theme's: green (palette.js). g-up · g-down · g-none a polarity other than the KPI's own.
//
// Both open over the page the panel is on, not inside the panel: a panel one tile high still has room for them.
import { CATALOG, byId, GROUPS, SETS, TOPICS, topicsOf } from './kpi-sample.js'
import { fmt, entered, ENTRY } from './kpi.js'
import { colorOf, palette, steer, FIRST } from './palette.js'

// how a tile's chart is drawn: the line with a solid wash under it, the line alone, the line over a field of dots, bars — or no chart
const SHOWS = [['change'], ['sub']]
const CHARTS = [['area', 'Solid'], ['line', 'Line'], ['dots', 'Dots'], ['bars', 'Bars'], ['none', 'None']]
const BASES = [['none', 'None', 'no line across the chart'], ['avg', 'Average', 'a dotted line at the average of the period shown'], ['prev', 'Previous', 'a dotted line at the average of the period before'], ['target', 'Target', 'a dotted line at a figure of your own: what the KPI is meant to reach']]
const TINTS = [['change', 'By change', 'one colour: how the figure changed against the period before'], ['split', 'By baseline', 'two colours about its dotted line: green on the good side, amber or red on the other'], ['neutral', 'Neutral', 'grey, whatever the figure does'], ['custom', 'Custom', 'a colour of your own']]
const POLES = [['none', 'None', 'more or less of it is neither good nor bad: never green or red'], ['up', 'Higher is better', 'up is green, down is amber or red'], ['down', 'Lower is better', 'down is green, up is amber or red']]
/** the polarity of a tile: its own, or its KPI's */
export const goodOf = (k) => k.good ?? byId[k.id].good
const tintOf = (k) => (goodOf(k) === 'none' && (k.split || !k.tint) ? 'neutral' : k.split ? 'split' : k.tint === 'neutral' ? 'neutral' : k.tint ? 'custom' : 'change')
const AXES = [['none', 'None', 'the chart alone'], ['time', 'Time', 'when the chart starts, its middle and its end'], ['both', 'Time + values', 'the same, with its highest and lowest values']]
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const blank = (id, as = 'standard') => ({ id, as, spark: true, chart: 'area', change: true, sub: true, accent: null, tint: null, good: null, details: false, base: 'none', axis: 'none' })

export function parseKpis(text) {
  return String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [id, ...rest] = s.split(':'), k = blank(id)
    for (const r of rest) { if (r === 'hero' || r === 'compact' || r === 'standard' || r === 'full') k.as = r; else if (r === 'ns') k.spark = false; else if (r === 'c-line' || r === 'c-dots' || r === 'c-bars') k.chart = r.slice(2); else if (r === 'nc') k.change = false; else if (r === 'det') k.details = true; else if (r === 'b-avg' || r === 'b-prev') k.base = r.slice(2); else if (/^b-t\d*\.?\d+$/.test(r)) { k.base = 'target'; k.target = +r.slice(3) } else if (r === 'x-time' || r === 'x-both') k.axis = r.slice(2); else if (r === 'nb') k.sub = false; else if (r === 't-split') k.split = true; else if (r === 't-neutral' || (r.startsWith('t-') && colorOf(r.slice(2)))) k.tint = r.slice(2); else if (r === 'g-up' || r === 'g-down' || r === 'g-none') k.good = r.slice(2); else if (r.startsWith('a-') && colorOf(r.slice(2))) k.accent = r.slice(2) }
    if (k.good === byId[k.id]?.good) k.good = null
    if (k.base === 'none' || (byId[k.id] && goodOf(k) === 'none')) k.split = false // no line to be either side of, or no good side
    if (k.details && k.as === 'compact') k.as = 'standard' // details in the tile need a tile with room for them
    return k
  }).filter((k) => byId[k.id])
}
export const write = (list) => list.map((k) => [k.id, k.as !== 'standard' ? k.as : '', k.spark === false ? 'ns' : k.chart && k.chart !== 'area' ? `c-${k.chart}` : '', k.change === false ? 'nc' : '', k.details ? 'det' : '', k.base === 'target' ? (k.target != null ? `b-t${k.target}` : '') : k.base && k.base !== 'none' ? `b-${k.base}` : '', k.axis && k.axis !== 'none' ? `x-${k.axis}` : '', k.sub === false ? 'nb' : '', k.split ? 't-split' : k.tint ? `t-${k.tint}` : '', k.accent ? `a-${k.accent}` : '', k.good ? `g-${k.good}` : ''].filter(Boolean).join(':')).join(',')
export const fromSet = (name) => (SETS[name] ?? SETS.overview).map((x) => blank(x.id ?? x, x.as))
export const newKpi = blank

const CSS = `
.ke { position: fixed; z-index: 9000; box-sizing: border-box; width: 268px; padding: 10px 12px 12px; border: 1px solid #454d5c; border-radius: 8px; background: #11151c; color: #e8ecf2; font: 12px/1.4 system-ui, sans-serif; display: flex; flex-direction: column; gap: 9px; }
.ke h4 { margin: 0; font-size: 13px; font-weight: 600; } .ke p { margin: 2px 0 0; color: #8d97a8; }
.ke h5 { margin: 0 0 4px; font-size: 10px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #6d778a; }
.ke button { font: inherit; color: #c3cad6; background: none; border: 1px solid rgba(255, 255, 255, .14); border-radius: 6px; padding: 4px 9px; cursor: pointer; white-space: nowrap; }
.ke button:hover { color: #fff; border-color: rgba(255, 255, 255, .3); background: rgba(255, 255, 255, .06); }
.ke button.on { color: #fff; background: rgba(255, 255, 255, .12); border-color: rgba(255, 255, 255, .34); }
.ke .seg { display: flex; } .ke .seg button { flex: 1; border-radius: 0; margin-left: -1px; padding-left: 4px; padding-right: 4px; text-align: center; }
.ke button:disabled { opacity: .35; pointer-events: none; }
.ke .seg button:first-child { border-radius: 6px 0 0 6px; margin-left: 0; } .ke .seg button:last-child { border-radius: 0 6px 6px 0; }
.ke label { display: flex; align-items: center; gap: 6px; padding: 2px 0; cursor: pointer; color: #c3cad6; } .ke label:hover { color: #fff; }
/* the colours: a column a family, a row a step */
.ke .pal { grid-column: 1 / -1; display: grid; grid-template-columns: 40px repeat(18, minmax(0, 1fr)); gap: 2px; align-items: center; } .ke .pal small { color: #8d97a8; font-size: 10px; line-height: 1; font-variant-numeric: tabular-nums; }
.ke .pal button { height: 15px; padding: 0; border: 0; border-radius: 3px; background: var(--c); } .ke .pal > :nth-child(-n+19) { margin-bottom: 8px; } .ke .pal > button:nth-child(-n+19) { height: 20px; } .ke .pal button:hover { background: var(--c); outline: 1px solid #c3cad6; outline-offset: 1px; } .ke .pal button.on, .ke .pal button:focus-visible { outline: 2px solid #fff; outline-offset: 1px; z-index: 1; }
.ke .foot { display: flex; gap: 6px; padding-top: 9px; border-top: 1px solid rgba(255, 255, 255, .1); } .ke .foot i { flex: 1; }
.ke .del:hover { color: #ff7b7f; border-color: rgba(229, 72, 77, .6); background: rgba(229, 72, 77, .1); }
/* editing one KPI: the page goes dark but for that tile, and a press on the dark is done */
.ke-dark { position: fixed; inset: 0; z-index: 8998; cursor: default; }
.ke-hole { position: fixed; z-index: 8999; pointer-events: none; box-sizing: border-box; border: 1px solid #c3cad6; box-shadow: 0 0 0 200vmax rgba(2, 3, 6, .72); }
.ke-ring { position: fixed; z-index: 8990; pointer-events: none; box-sizing: border-box; border: 2px solid #338ced; box-shadow: 0 0 0 200vmax rgba(2, 3, 6, .6); opacity: 0; transition: opacity .16s ease; }
.ke-ring.in { opacity: 1; }
.ke-off { position: fixed; inset: 0; z-index: 8989; }
.ke-add { position: fixed; z-index: 8995; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 14px; border: 0; border-radius: 0 0 8px 8px; background: #338ced; color: #fff; font: 600 12px/1 system-ui, sans-serif; white-space: nowrap; cursor: pointer; opacity: 0; transition: opacity .16s ease; }
.ke-add.up { border-radius: 8px 8px 0 0; } .ke-add.in { opacity: 1; } .ke-add:hover { background: #4b9cf2; }
.ke .grab { cursor: grab; margin: -10px -12px 0; padding: 10px 12px 0; user-select: none; } .ke.dragging, .ke.dragging .grab { cursor: grabbing; }
.ke .grab h4 { display: flex; align-items: center; gap: 7px; } .ke .grab h4 svg { color: #566074; flex: none; } .ke .grab:hover h4 svg { color: #c3cad6; }
.ke .foot .ic { width: 30px; height: 28px; padding: 0; display: grid; place-items: center; }

.ke .foot .no { height: 28px; padding: 0 14px; } .ke .foot .go { height: 28px; padding: 0 14px; color: #0b0e14; background: #e8ecf2; border-color: #e8ecf2; font-weight: 600; } .ke .foot .go:hover { background: #fff; color: #0b0e14; }
.ke.card { width: 720px; max-width: calc(100vw - 12px); padding: 14px 16px 16px; gap: 12px; font-size: 13px; } .ke.card .grab { margin: -14px -16px 0; padding: 14px 16px 0; } .ke.card .size, .ke.card .lay { gap: 8px; } .ke.card .size button { font-size: 11px; padding-bottom: 6px; } .ke.card .lay button { font-size: 12px; line-height: 15px; padding: 6px 6px 7px; }
.ke .more { align-self: flex-start; border: 0; padding: 0; color: #8d97a8; text-decoration: underline; text-underline-offset: 2px; } .ke .more:hover { background: none; color: #fff; }
.ke .tgt { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4px 16px; align-items: start; } .ke .tgt h5 { grid-column: 1 / -1; }
.ke .tgt .seg button { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 4px 6px; } .ke .tgt .seg small { color: #8d97a8; font-size: 11px; font-variant-numeric: tabular-nums; } .ke .tgt .seg .on small { color: #c3cad6; }
.ke .tgt .own { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px; align-items: center; padding: 0; cursor: default; }
.ke .tgt .own input { box-sizing: border-box; width: 100%; height: 30px; padding: 0 8px; border: 1px solid #454d5c; border-radius: 6px; background: #0b0e14; color: #e8ecf2; font: inherit; font-variant-numeric: tabular-nums; outline: none; } .ke .tgt .own input:focus { border-color: #338ced; }
.ke .tgt .own input[aria-invalid=true] { border-color: #e5484d; } .ke .tgt .own span { grid-column: 2; color: #8d97a8; font-size: 11px; } .ke .tgt .own span.err { color: #f2767a; }
.ke .tabs { display: flex; gap: 20px; margin: 0 -16px; padding: 0 16px; border-bottom: 1px solid rgba(255, 255, 255, .1); }
.ke .tabs button { height: 32px; padding: 0; border: 0; border-radius: 0; background: none; color: #8d97a8; font-size: 13px; font-weight: 500; box-shadow: inset 0 -2px 0 transparent; } .ke .tabs button:hover { background: none; color: #e8ecf2; }
.ke .tabs button.on { color: #fff; background: none; box-shadow: inset 0 -2px 0 #338ced; }
.ke.card .cust { margin: 0 -4px; padding: 0 4px; max-height: min(760px, calc(100vh - 210px)); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #454d5c transparent; } .ke.card .cust .seg button { height: 32px; } .ke.card .cust .tgt { gap: 8px 16px; } .ke.card .cust .tgt .seg button { height: auto; padding: 6px 8px; } .ke.card .cust .tgt .own input { height: 34px; }
/* a setting: what it is and does on the left, its choices on the right */
.ke .row { display: grid; grid-template-columns: minmax(0, 200px) minmax(0, 1fr); gap: 6px 28px; align-items: start; padding: 14px 0; } .ke .row + .row { border-top: 1px solid rgba(255, 255, 255, .08); }
.ke .row .what h5 { margin: 0; font-size: 13px; line-height: 18px; letter-spacing: normal; text-transform: none; color: #e8ecf2; } .ke .row .what p { margin: 2px 0 0; font-size: 12px; line-height: 16px; } .ke .row .how { display: grid; gap: 12px; min-width: 0; }
.ke .charts { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; } .ke .charts button { display: grid; gap: 5px; padding: 5px 5px 6px; font-size: 12px; line-height: 15px; }
.ke .pc { display: block; height: 46px; overflow: hidden; border-radius: 3px; background: #06080c; } .ke .pc i { display: block; width: 18px; height: 1px; margin: 23px auto 0; background: #6d778a; }
@media (max-width: 560px) { .ke .row { grid-template-columns: minmax(0, 1fr); } }
.ke.card .tabs { margin-bottom: 4px; }
.ke .lay .pv { display: block; border-radius: 3px; background: #06080c; }
.ke .lay { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr)); align-content: start; gap: 8px; max-height: min(480px, 44vh); overflow-y: auto; overscroll-behavior: contain; margin-right: -8px; padding-right: 8px; scrollbar-width: thin; scrollbar-color: #454d5c transparent; }
.ke .lay button { flex: none; }
.ke .lay button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 4px 4px 5px; color: #8d97a8; white-space: normal; text-align: center; font-size: 11px; line-height: 13px; }
.ke .lay button svg { display: block; width: 100%; height: auto; border-radius: 3px; background: #0b0e14; color: #c3cad6; }
.ke .lay button.on { color: #fff; border-color: #338ced; background: rgba(51, 140, 237, .14); box-shadow: inset 0 0 0 1px #338ced; } .ke .lay button.on svg { color: #fff; }
/* the layouts as one sheet: a line round it and between each, no gaps and no corners; the one chosen is ringed */
.ke.card .lay { gap: 1px; padding: 1px; margin-right: 0; }
.ke.card .lay button { padding: 0; border: 0; border-radius: 0; background: #06080c; box-shadow: 0 0 0 1px #454d5c; position: relative; }
.ke.card .lay button:hover { background: #0b0e14; z-index: 1; box-shadow: 0 0 0 1px #8d97a8; }
.ke.card .lay button.on { z-index: 2; box-shadow: 0 0 0 1px #338ced, inset 0 0 0 1px #338ced; background: #06080c; }
.ke.card .lay .pv { border-radius: 0; background: none; } .ke.card .lay button:not(.on) .pv { opacity: .75; } .ke.card .lay button:hover .pv { opacity: 1; }
.ke .size { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.ke .size button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 0 0 4px; overflow: hidden; color: #6d778a; text-transform: uppercase; letter-spacing: .06em; font-size: 10px; font-weight: 600; text-align: center; }
.ke .size button svg { display: block; width: 100%; height: auto; background: #1a1f29; color: #c3cad6; }
.ke .size button.on { color: #fff; border-color: #338ced; box-shadow: inset 0 0 0 1px #338ced; } .ke .size button:not(.on) svg { opacity: .6; } .ke .size button:hover svg { opacity: 1; }
.ke .shut { position: absolute; right: 6px; top: 6px; width: 22px; height: 22px; padding: 0; border: 0; font-size: 15px; line-height: 1; color: #8d97a8; }
.ke { position: fixed; }
/* in and out: the dark comes up and the editor slides the last few pixels from the tile's side; out is the same, back */
.ke, .ke-hole { opacity: 0; transition: opacity .16s ease, transform .16s ease; }
.ke { transform: translate(var(--from-x, 0), var(--from-y, 0)); }
.ke.in, .ke-hole.in { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { .ke, .ke-hole { transition: none; } }
.ke.pick { width: 320px; padding: 0; gap: 0; max-height: 360px; overflow: hidden; }
.ke.pick input { box-sizing: border-box; width: 100%; height: 34px; flex: none; padding: 0 12px; border: 0; border-bottom: 1px solid rgba(255, 255, 255, .1); outline: none; background: none; color: #e8ecf2; font: inherit; }
.ke.pick .opts { overflow: auto; scrollbar-width: thin; padding: 4px 0 6px; }
.ke.pick h5 { margin: 0; padding: 8px 12px 3px; }
.ke.pick .opt { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 10px; width: 100%; padding: 5px 12px; border: 0; border-radius: 0; text-align: left; white-space: normal; }
.ke .mo { display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; padding: 1px 6px 1px 5px; border-radius: 3px; background: rgba(51, 140, 237, .18); color: #7db8f7; font: 600 10px/14px system-ui, sans-serif; font-style: normal; letter-spacing: .05em; text-transform: uppercase; vertical-align: 1px; }
.ke.pick.big { width: 720px; max-width: calc(100vw - 12px); max-height: min(680px, calc(100vh - 24px)); }
.ke.pick.big .grab { margin: 0; padding: 14px 16px 8px; } .ke.pick.big input { height: 38px; padding: 0 16px; font-size: 13px; border-top: 1px solid rgba(255, 255, 255, .1); }
.ke.pick.big .opts { padding: 4px 16px 16px; } .ke.pick.big h5 { padding: 12px 0 6px; }
.ke.pick.big .tags i { flex: none; width: 1px; align-self: stretch; margin: 2px 4px; background: rgba(255, 255, 255, .14); }
.ke.pick.big .opt .on { grid-column: 2; grid-row: 3; display: flex; flex-wrap: wrap; gap: 4px; padding-top: 6px; } .ke.pick.big .opt .on i { padding: 1px 7px; border-radius: 9px; background: rgba(255, 255, 255, .07); color: #8d97a8; font: 11px/16px system-ui, sans-serif; font-style: normal; }
.ke.pick.big .grp + .grp { margin-top: -1px; }
.ke.pick.big .tags { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 16px; border-bottom: 1px solid rgba(255, 255, 255, .1); flex: none; }
.ke.pick.big .tags button { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; border-radius: 13px; color: #c3cad6; } .ke.pick.big .tags button .mo { margin: 0; padding: 0; background: none; }
.ke.pick.big .tags button.on { color: #0b0e14; background: #e8ecf2; border-color: #e8ecf2; } .ke.pick.big .tags button.on .mo { color: #0b0e14; }
.ke.pick.big .grp { display: flex; flex-direction: column; gap: 1px; padding: 1px; }
.ke.pick.big .opt { display: grid; grid-template-columns: 280px minmax(0, 1fr) auto; grid-template-rows: auto auto 1fr; gap: 2px 16px; align-items: start; padding: 0; background: #06080c; box-shadow: 0 0 0 1px #454d5c; position: relative; }
.ke.pick.big .opt:hover { z-index: 1; box-shadow: 0 0 0 1px #8d97a8; background: #0b0e14; }
.ke.pick.big .opt .pv { grid-column: 1; grid-row: 1 / 4; display: block; width: 280px; height: 128px; border-right: 1px solid #262b35; }
.ke.pick.big .opt b { grid-column: 2; grid-row: 1; padding-top: 16px; font-size: 14px; } .ke.pick.big .opt small { grid-column: 2; grid-row: 2; font-size: 12px; line-height: 17px; }
.ke.pick.big .opt em { grid-column: 3; grid-row: 1 / 4; align-self: center; padding-right: 16px; }
.ke.pick.big .opt .add { grid-column: 3; grid-row: 1 / 4; align-self: center; display: grid; place-items: center; width: 48px; height: 48px; margin-right: 16px; color: #fff; opacity: .5; transition: opacity .16s ease, transform .16s ease; }
.ke.pick.big .opt:not(.has) em { grid-column: 2; grid-row: 3; align-self: start; padding: 4px 0 0; }
.ke.pick.big .opt:hover .add { opacity: 1; transform: scale(1.12); } .ke.pick.big .opt { transition: background-color .16s ease, box-shadow .16s ease; } .ke.pick.big .opt .pv { transition: opacity .16s ease; }
@media (prefers-reduced-motion: reduce) { .ke.pick.big .opt, .ke.pick.big .opt .add, .ke.pick.big .opt .pv { transition: none; } .ke.pick.big .opt:hover .add { transform: none; } } .ke.pick.big .opt.has .pv { opacity: .45; }
.ke.pick .opt b { font-weight: 500; color: #e8ecf2; } .ke.pick .opt small { grid-column: 1; color: #8d97a8; font-size: 11px; }
.ke.pick .opt em { grid-row: 1 / 3; grid-column: 2; align-self: center; font-style: normal; color: #6d778a; font-size: 11px; }
.ke.pick .opt.has b { color: #8d97a8; } .ke.pick .none { padding: 16px; color: #6d778a; text-align: center; }
`
/**
 * el, opened beside what anchor() gives (an element of this page), over the page the panel is on.
 * spot: everything but the anchor goes dark, so what is being edited is the one thing lit — and a press anywhere on
 * the dark puts el away; Esc does too, or whatever esc is. Without it el opens under the anchor. → { close(), place() — again, when the anchor has moved }
 */
let keptAt = null // where the editor was last dragged to: it opens there again, not beside the next tile
export function open(anchor, el, closed, spot = false, floats = false, esc = null) {
  const frame = (() => { try { return window.frameElement } catch { return null } })()
  const doc = frame?.ownerDocument ?? document, win = doc.defaultView
  if (!doc.getElementById('ke-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="ke-css">${CSS}</style>`)
  const dark = spot ? Object.assign(doc.createElement('div'), { className: 'ke-dark' }) : null, hole = spot ? Object.assign(doc.createElement('div'), { className: 'ke-hole' }) : null
  if (spot) doc.body.append(dark, hole)
  doc.body.append(el)
  let placed = false
  const place = () => {
    const at = anchor()
    if (!at) return
    const f = at.ownerDocument === doc ? { left: 0, top: 0 } : frame?.getBoundingClientRect() ?? { left: 0, top: 0 }, a = at.getBoundingClientRect() // what it is about may be on the page itself
    const x = f.left + a.left, y = f.top + a.top, w = el.offsetWidth, h = el.offsetHeight, W = win.innerWidth, H = win.innerHeight, clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
    if (spot) Object.assign(hole.style, { left: `${x}px`, top: `${y}px`, width: `${a.width}px`, height: `${a.height}px` })
    // floating: it is put beside the tile once (or where it was last dragged to) and then stays — the tile may change size under it
    if (floats && placed) { el.style.left = `${clamp(el.offsetLeft, 6, Math.max(6, W - w - 6))}px`; el.style.top = `${clamp(el.offsetTop, 6, Math.max(6, H - h - 6))}px`; return }
    placed = true
    if (floats && keptAt) { el.style.left = `${clamp(keptAt.x, 6, Math.max(6, W - w - 6))}px`; el.style.top = `${clamp(keptAt.y, 6, Math.max(6, H - h - 6))}px`; return }
    const right = x + a.width + 8, left = x - w - 8, below = y + a.height + 6, above = y - h - 6
    if (spot && (right + w <= W - 6 || left >= 6)) { // beside it: right if there is room, else left
      el.style.left = `${right + w <= W - 6 ? right : left}px`; el.style.top = `${clamp(y, 6, H - h - 6)}px`
      el.style.setProperty('--from-x', right + w <= W - 6 ? '-8px' : '8px'); el.style.setProperty('--from-y', '0px')
    } else {
      el.style.left = `${clamp(x, 6, W - w - 6)}px`; el.style.top = `${Math.max(6, below + h <= H - 6 ? below : above >= 6 ? above : H - h - 6)}px`
      el.style.setProperty('--from-x', '0px'); el.style.setProperty('--from-y', below + h <= H - 6 ? '-6px' : '6px')
    }
  }
  place()
  void el.offsetWidth; el.classList.add('in'); hole?.classList.add('in') // from where it was placed, in
  // dragged by its heading, anywhere on the page
  let from = null
  const move = (e) => { if (!from) return; el.style.left = `${Math.max(6, Math.min(e.clientX - from.x, win.innerWidth - el.offsetWidth - 6))}px`; el.style.top = `${Math.max(6, Math.min(e.clientY - from.y, win.innerHeight - el.offsetHeight - 6))}px` }
  const let_ = () => { if (!from) return; from = null; keptAt = { x: el.offsetLeft, y: el.offsetTop }; el.classList.remove('dragging'); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.removeEventListener(ev, let_); el.removeEventListener('pointermove', move) }
  // the pointer is held by el for the length of the drag: over a panel, which is a page of its own, it would otherwise
  // be that page's, and neither its moves nor its letting go would be heard here
  if (floats) el.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !e.target.closest('.grab') || e.target.closest('button')) return; e.preventDefault(); from = { x: e.clientX - el.offsetLeft, y: e.clientY - el.offsetTop }; el.classList.add('dragging'); el.setPointerCapture(e.pointerId); el.addEventListener('pointermove', move); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, let_) })
  let shut = false
  const close = () => { if (shut) return; shut = true; let_(); if (floats && el.isConnected) keptAt = { x: el.offsetLeft, y: el.offsetTop }; // what opens next opens where this was
 el.classList.remove('in'); hole?.classList.remove('in'); dark?.remove(); el.style.pointerEvents = 'none'; win.setTimeout(() => { el.remove(); hole?.remove() }, 180); win.removeEventListener('resize', place); for (const d of docs) { d.removeEventListener('pointerdown', out, true); d.removeEventListener('keydown', key, true) } closed?.() }
  const out = (e) => { if (!el.contains(e.target)) { if (e.target === dark) e.preventDefault(); close() } }
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); (esc ?? close)() } }
  const docs = new Set([doc, document])
  win.addEventListener('resize', place)
  setTimeout(() => { if (!shut) for (const d of docs) { d.addEventListener('pointerdown', out, true); d.addEventListener('keydown', key, true) } }) // not the press that opened it
  return { close, place }
}

/**
 * The panel being edited, marked on the page it is on: a blue line round it, and everything else dark. A press on
 * the dark is done(). → off(). On a page of its own (no panel round the view) there is nothing to mark.
 */
export function marked(done, add) {
  const frame = (() => { try { return window.frameElement } catch { return null } })(), cell = frame?.parentElement
  if (!cell) return null
  const doc = frame.ownerDocument, win = doc.defaultView
  if (!doc.getElementById('ke-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="ke-css">${CSS}</style>`)
  // the dark is a thing of its own over the page, with a hole where the panel is: a press on it is caught here even
  // where what is under it is another panel's frame, which would otherwise keep the press to itself
  const ring = Object.assign(doc.createElement('div'), { className: 'ke-ring' }), off = Object.assign(doc.createElement('div'), { className: 'ke-off' })
  // adding is a button hung on the outside of the blue line, over the dark: under the panel, or above it when the
  // panel is at the foot of the page
  const plus = Object.assign(doc.createElement('button'), { className: 'ke-add', title: 'add a KPI from the catalog', innerHTML: `${PLUS}Add a KPI` })
  plus.addEventListener('click', () => add(plus))
  doc.body.append(off, ring, plus)
  const place = () => { const r = cell.getBoundingClientRect(); Object.assign(ring.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); const under = r.bottom + plus.offsetHeight + 4 <= win.innerHeight, over = r.top - plus.offsetHeight >= 0; plus.classList.toggle('up', !under && over); Object.assign(plus.style, { left: `${r.left + r.width / 2}px`, top: `${under ? r.bottom : over ? r.top - plus.offsetHeight : r.bottom - plus.offsetHeight - 2}px` }); off.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${r.left}px ${r.top}px, ${r.right}px ${r.top}px, ${r.right}px ${r.bottom}px, ${r.left}px ${r.bottom}px, ${r.left}px ${r.top}px)` }
  place(); void ring.offsetWidth; ring.classList.add('in'); plus.classList.add('in')
  const watch = new win.ResizeObserver(place); watch.observe(cell); watch.observe(doc.documentElement)
  const out = (e) => { if (!cell.contains(e.target) && !e.target.closest?.('.ke, .ke-dark, .ke-add')) done() }
  doc.addEventListener('pointerdown', out, true)
  return () => { watch.disconnect(); doc.removeEventListener('pointerdown', out, true); off.remove(); plus.remove(); ring.classList.remove('in'); win.setTimeout(() => ring.remove(), 180) }
}

const PLUS = '<svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9"/></svg>'
// the mark of a motion KPI — one made to be watched, moving by the second — wherever KPIs are chosen or named
export const MOVES = '<i class=mo title="a motion KPI: of what is running this minute, so it moves by the second"><svg viewBox="0 0 14 10" width="12" height="9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 5h2.500l1.500-4 3 8 1.500-4H13"/></svg>motion</i>'
const PLUS_BIG = '<i class=add aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 4v16M4 12h16"/></svg></i>'
const GRIP = '<svg viewBox="0 0 8 14" width="7" height="12" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/><circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/><circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/></svg>'
const ICON = (d) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const TRASH = ICON('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.500 7M10 11v5M14 11v5"/>'), SWAP = ICON('<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>')
// The layouts a tile can be given: each is a whole way of drawing it — whether it has a chart and which kind, the
// line across it, its axis labels, its details — picked by its picture, with nothing more to set afterwards.
const L = (id, name, says, set) => ({ id, name, says, set: { spark: true, chart: 'area', base: 'none', axis: 'none', details: false, change: true, split: false, ...set } })
const LAYOUTS = [
  L('figure', 'Figure', 'the figure and its change, no chart', { spark: false }),
  L('area', 'Area chart', 'the figure with a filled chart of the period'),
  L('line', 'Line chart', 'the figure with a line alone'),
  L('dots-avg', 'Dotted, with average and dates', 'a dotted fill, a dotted line at the average, and when the chart starts and ends', { chart: 'dots', base: 'avg', axis: 'time' }),
  L('line-prev', 'Line against the period before', 'a line, a dotted line at the average of the period before, dates and values', { chart: 'line', base: 'prev', axis: 'both' }),
  L('area-axes', 'Area chart with dates and values', 'a filled chart with when it starts and ends and its highest and lowest values', { axis: 'both' }),
  // split: the chart is two colours about its average — the good side of it green, the other amber or red — whichever
  // way is good for the KPI
  L('dots-split', 'Dotted, good and bad of its average', 'a dotted fill coloured by which side of the average it is on: green on the good side, amber or red on the other', { chart: 'dots', base: 'avg', axis: 'time', split: true }),
  L('line-split', 'Line, good and bad of its average', 'a line coloured by which side of the average it is on', { chart: 'line', base: 'avg', axis: 'time', split: true }),
  L('area-split', 'Area, good and bad of its average', 'a filled chart coloured by which side of the average it is on', { base: 'avg', split: true }),
  L('bars-split', 'Bars, good and bad of the average', 'bars coloured above and below the average', { chart: 'bars', base: 'avg', axis: 'time', split: true }),
  L('details-split', 'Details, good and bad of its average', 'its details written in the tile, over a dotted chart coloured about its average', { details: true, chart: 'dots', base: 'avg', axis: 'time', split: true }),
  L('bars', 'Bars with dates', 'a bar for each step of the period, and when it starts and ends', { chart: 'bars', axis: 'time' }),
  L('details', 'Details and chart', 'what it measures and what it was before, written in the tile, with its chart', { details: true }),
  L('details-avg', 'Details, dotted with average', 'its details written in the tile, over a dotted chart with its average and dates', { details: true, chart: 'dots', base: 'avg', axis: 'time' }),
  L('details-only', 'Details, no chart', 'the figure with its details under it', { details: true, spark: false }),
  // the one-line size has its own: there is a line of room, so a chart is a small one at its end
  L('sm', 'Figure and change', 'label, figure and change on one line', { spark: false }),
  L('sm-plain', 'Figure only', 'label and figure, nothing else', { spark: false, change: false }),
  L('sm-line', 'With a small line', 'label, figure and change, and a small line of the period at the end', { chart: 'line' }),
  L('sm-bars', 'With small bars', 'label, figure and change, and small bars of the period at the end', { chart: 'bars' }),
]
// Which layouts each size offers — only what reads at that size — and how its pictures are drawn: the tile's own
// shape at that size (w × h, shown smaller) and how many across. The first is what a tile is given on coming to the size.
const FOR = {
  compact: { ids: ['sm', 'sm-plain', 'sm-line', 'sm-bars'], w: 420, h: 46, cols: 2 },
  standard: { ids: ['area', 'figure', 'line', 'bars', 'dots-avg', 'dots-split', 'area-split', 'details-only'], w: 270, h: 170, cols: 3 },
  hero: { ids: ['area', 'figure', 'line', 'dots-avg', 'dots-split', 'line-split', 'area-split', 'bars-split', 'line-prev', 'area-axes', 'bars', 'details', 'details-avg', 'details-split', 'details-only'], w: 540, h: 180, cols: 2 },
  full: { ids: ['area-axes', 'dots-avg', 'dots-split', 'line-split', 'bars-split', 'line-prev', 'bars', 'area', 'details', 'details-avg', 'details-split'], w: 980, h: 190, cols: 1 },
}
const offered = (k) => FOR[k.as].ids.map((id) => LAYOUTS.find((l) => l.id === id)).filter((l) => !l.set.split || goodOf(k) !== 'none') // no good side: none in two colours
const same = (k, set) => (k.spark !== false) === set.spark && !!k.details === set.details && (k.change !== false) === set.change && (!set.spark || ((k.chart ?? 'area') === set.chart && (k.base ?? 'none') === set.base && (k.axis ?? 'none') === set.axis && !!k.split === set.split))
const layoutOf = (k) => offered(k).find((l) => same(k, l.set))?.id ?? null // null: drawn some way no layout is (an older setting)
// The sizes a tile comes in, drawn side by side to scale with each other: [importance, name, what it is, its share of the row]
const ROW = '<rect x="8.5" y="14.5" width="47" height="19" fill="none" stroke="currentColor" opacity=".35"/>', MINE = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="1.6"/>`, CUT = (x) => `<path d="M${x} 14.5v19" stroke="currentColor" opacity=".35"/>`
const SIZES = [
  ['compact', 'sm', 'minor: label, figure and change on one line — no chart, no details', ROW + MINE(8.5, 21, 23, 5)],
  ['standard', 'md', 'one cell of the grid: the figure, its change and what its layout adds', ROW + CUT(26.5) + CUT(41.5) + MINE(8.5, 14.5, 18, 19)],
  ['hero', 'lg', 'emphasized: a larger figure, and twice as wide in a grid', ROW + CUT(41.5) + MINE(8.5, 14.5, 33, 19)],
  ['full', 'full', 'emphasized, and a whole row of the grid to itself', MINE(8.5, 14.5, 47, 19)],
]
/** the card of one KPI on the panel: k is changed in place, and change() told, so the tile shows every choice as it is made; swap(), remove() and cancel() — put it back as it was — are the panel's. closed(true): it was cancelled */
export function card(anchor, k, { change, swap, remove, cancel, closed, preview, css, range }) {
  const el = document.createElement('div'), c = byId[k.id]
  el.className = 'ke card'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${c.title}: how it is shown`)
  // a target of the user's own: three to start from — the period's lowest, its average, its highest — or any figure
  // the KPI's unit allows, held to it as it is typed
  let bad = ''
  const target = () => {
    const r = range?.(k) ?? {}, u = c.plain ? 'ratio' : c.unit, near = (v) => (v == null ? null : entered(u, String(+v.toFixed(ENTRY[u]?.dp ?? 2))).v ?? null)
    const picks = [['Low', near(r.lo)], ['Average', near(r.avg)], ['High', near(r.hi)]].filter(([, v]) => v != null)
    return `<div class=tgt><h5>Target${c.how === 'sum' && !c.motion ? ', a day' : ''}</h5><div class=seg>${picks.map(([name, v]) => `<button data-target="${v}"${k.target === v ? ' class=on' : ''} title="the period's ${name.toLowerCase()}">${name}<small>${esc(c.plain ? String(v) : fmt(c.unit, v))}</small></button>`).join('')}</div>`
      + `<label class=own>Custom<input data-own inputmode="decimal" autocomplete="off" value="${k.target ?? ''}" aria-invalid="${bad ? 'true' : 'false'}" aria-describedby="ke-tgt-says"><span id="ke-tgt-says" class="${bad ? 'err' : ''}">${esc(bad || (ENTRY[u] ?? ENTRY.ratio).says)}</span></label></div>`
  }
  const last = { accent: k.accent ?? FIRST, tint: k.tint && k.tint !== 'neutral' ? k.tint : FIRST } // Custom again is the colour it was
  let tab = 'layout' // which side of the editor is open: the layouts to pick from, or every lever
  // every lever, a row each: what it is and does on the left, its choices on the right
  const pick = (key, items, now) => `<div class=seg>${items.map(([v, t, says]) => `<button data-${key}=${v}${now === v ? ' class=on' : ''}${says ? ` title="${esc(says)}"` : ''}>${t}</button>`).join('')}</div>`
  const row = (name, says, how) => `<div class=row><div class=what><h5>${name}</h5><p>${says}</p></div><div class=how>${how}</div></div>`
  const custom = (small) => {
    const charts = small ? CHARTS.filter(([v]) => v === 'none' || v === 'line' || v === 'bars') : CHARTS, chart = k.spark === false || (small && k.chart !== 'line' && k.chart !== 'bars') ? 'none' : k.chart ?? 'area', drawn = chart !== 'none', tint = tintOf(k)
    const flag = Object.fromEntries(SHOWS.map(([key]) => [key, pick(`flag-${key}`, [['1', 'Show'], ['0', 'Hide']], k[key] !== false ? '1' : '0')]))
    return row('Accent', 'A line along the top of the KPI, and the colour of its name', pick('accent', [['neutral', 'Neutral', 'no accent'], ['custom', 'Custom', 'a colour of your own']], k.accent ? 'custom' : 'neutral') + (k.accent ? palette('accent', k.accent) : ''))
      + row('Polarity', 'Whether more of it is good, bad or neither', pick('good', POLES.map(([v, t, says]) => [v, t, `${says}${v === c.good ? ' (usual for this KPI)' : ''}`]), goodOf(k)))
      + row('Chart style', 'How the period is drawn under the figure', `<div class=charts>${charts.map(([v, t]) => `<button data-chart=${v}${chart === v ? ' class=on' : ''}>${v === 'none' ? '<span class=pc><i></i></span>' : `<span class=pc data-pc=${v}></span>`}${t}</button>`).join('')}</div>`)
      + (drawn ? row('Chart colour', goodOf(k) === 'none' ? 'What colours the chart. With a polarity it can also show good and bad' : 'What colours the chart', pick('tint', TINTS.filter(([v]) => (goodOf(k) === 'none' ? v === 'neutral' || v === 'custom' : !small || v !== 'split')), tint) + (tint === 'custom' ? palette('tint', k.tint) : '')) : '')
      + (drawn && !small ? row('Baseline', 'A dotted line across the chart to compare with', pick('base', BASES, k.base ?? 'none') + (k.base === 'target' ? target() : '')) + row('Axis labels', 'Dates under the chart, and its highest and lowest values', pick('axis', AXES, k.axis ?? 'none')) : '')
      + (small ? '' : row('KPI details', 'What it measures and what it was before, written in the KPI', pick('details', [['0', 'Hide'], ['1', 'Show']], k.details ? '1' : '0')))
      + row('Change', 'How much it moved against the period before', flag.change)
      + (small ? '' : row('Subtitle', 'The line of small text under the figure', flag.sub))
  }
  let draw = () => {
    const lay = layoutOf(k), small = k.as === 'compact'
    el.innerHTML = `<div class=grab title="drag to move this editor"><h4>${GRIP}${esc(c.title)}${c.motion ? MOVES : ''}</h4><p>${esc(c.about)}</p></div>`
      // how big it is — the sizes pictured in a row of the grid — and, unless it is the one-line size, how it is drawn
      + `<div class=tabs role=tablist>${[['layout', 'Style'], ['custom', 'Customize']].map(([v, t]) => `<button role=tab data-tab=${v} aria-selected=${tab === v}${tab === v ? ' class=on' : ''}>${t}</button>`).join('')}</div>`
      + (tab !== 'layout' ? '' : `<div><h5>Size</h5><div class=size>${SIZES.map(([v, name, says, share]) => `<button data-as=${v}${k.as === v ? ' class=on' : ''} title="${says}"><svg viewBox="0 0 64 48" aria-hidden="true">${share}</svg><span>${name}</span></button>`).join('')}</div></div>`
      + (`<div><h5>Layout</h5><div class=lay style="--cols:${FOR[k.as].cols}">${offered(k).map((l) => `<button data-lay=${l.id}${l.id === lay ? ' class=on' : ''} title="${l.name}: ${l.says}" aria-label="${l.name}">${preview ? `<span class=pv data-pv=${l.id}></span>` : `<span>${l.name}</span>`}</button>`).join('')}</div></div>`)
      )
      // everything else is on its own tab: its accent, and every lever for a tile no layout draws
      + (tab !== 'custom' ? '' : `<div class=cust>${custom(small)}</div>`)
      + `<div class=foot><button data-do=remove class="ic del" title="take this KPI off the panel" aria-label="remove this KPI">${TRASH}</button><button data-do=swap class=ic title="swap it for another KPI, drawn the same way" aria-label="swap for another KPI">${SWAP}</button><i></i><button data-do=cancel class=no title="put it back as it was (Esc)">Cancel</button><button data-do=shut class=go title="keep the changes (or click anywhere off it)">Done</button></div>`
  }
  // each layout's picture is the KPI's own tile in that layout, drawn at a readable size and shown small (zoom): it
  // is in a shadow root, so the view's styles for a tile come with it and nothing of the page's reaches it
  // a chart style's picture is that chart of the KPI's own figures, with nothing else of the tile
  const charts = () => {
    for (const host of el.querySelectorAll('.pc[data-pc]')) {
      const root = host.attachShadow({ mode: 'open' }), z = 0.34
      root.innerHTML = `<style>${css()} :host { display: block; } .fit { zoom: ${z}; width: ${host.clientWidth / z}px; height: ${host.clientHeight / z}px; pointer-events: none; } .fit .kt { width: 100%; height: 100%; box-shadow: none; background: none; } .fit .kt .in { padding: 10px; } .fit .kt .in > :not(.sp) { display: none; } .fit .kt .sp { display: flex; margin: 0; } .fit .sp path[stroke] { stroke-width: 4px; } .fit .sp .dots { background: radial-gradient(circle, currentColor 0 2.6px, transparent 3.2px) 0 100% / 12px 12px; opacity: 1; }</style><div class=fit>${preview({ ...k, as: 'standard', spark: true, chart: host.dataset.pc, base: 'none', axis: 'none', details: false, split: false, accent: null })}</div>`
    }
  }
  const pictures = () => {
    if (!preview) return
    charts()
    // at the tile's own size on the panel, so each picture is exactly what picking it gives — the same wrapping, the
    // same room for its chart — only smaller
    const at = anchor()?.getBoundingClientRect(), PV = at?.width > 8 && at.height > 8 ? { w: at.width, h: at.height } : { ...FOR[k.as] }
    // every size's pictures are one height, so md and lg read as tiles of the same row: the scale comes from the
    // height, and each is drawn as wide as its cell comes to at that scale
    const lay = el.querySelector('.lay'), TH = 96, small = k.as === 'compact'
    if (!lay) return
    // the one-line size is a line of small type: it is shown larger than life, two across, so it can be read
    const z = small ? 1.5 : Math.min(1, TH / PV.h)
    if (small) PV.h = TH / z
    lay.style.setProperty('--cols', FOR[k.as].cols) // sm two across, md three, lg two, full one
    for (const host of el.querySelectorAll('.pv')) {
      const l = LAYOUTS.find((x) => x.id === host.dataset.pv), root = host.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${css()} :host { display: block; overflow: hidden; pointer-events: none; text-align: left; text-transform: none; letter-spacing: normal; font: 12px/16px system-ui, sans-serif; } .fit { zoom: ${z}; width: ${host.clientWidth / z}px; height: ${PV.h}px; } .fit .kt { width: 100%; height: 100%; box-shadow: none; }</style><div class=fit>${preview({ ...k, ...l.set })}</div>`
    }
  }
  const drawn = draw
  draw = () => { const list = () => el.querySelector('.lay, .cust'), was = list()?.className, at = list()?.scrollTop ?? 0; drawn(); if (el.isConnected) pictures(); const l = list(); if (l && l.className === was) l.scrollTop = at } // the list stays where it was scrolled to
  drawn()
  let undone = false
  const undo = () => { undone = true; close(); cancel?.() }
  const { close, place } = open(anchor, el, () => closed?.(undone), true, true, undo)
  pictures(); el.querySelector('.lay .on')?.scrollIntoView({ block: 'nearest' })
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.do === 'shut') return close()
    if (b.dataset.do === 'cancel') return undo()
    if (b.dataset.tab) { tab = b.dataset.tab; draw(); return place() }
    if (b.dataset.chart) { k.spark = b.dataset.chart !== 'none'; if (k.spark) k.chart = b.dataset.chart }
    else if (b.dataset.flagChange) k.change = b.dataset.flagChange === '1'
    else if (b.dataset.flagSub) k.sub = b.dataset.flagSub === '1'
    else if (b.dataset.base) { k.base = b.dataset.base; if (k.base === 'none') k.split = false; bad = ''; if (k.base === 'target' && k.target == null) { const r = range?.(k), u = c.plain ? 'ratio' : c.unit, got = r && entered(u, String(+r.avg.toFixed(ENTRY[u]?.dp ?? 2))); k.target = got?.ok ? got.v : 0 } } // a target starts at the average
    else if (b.dataset.target) { k.target = +b.dataset.target; bad = '' }
    else if (b.dataset.good) { k.good = b.dataset.good === c.good ? null : b.dataset.good; if (goodOf(k) === 'none') k.split = false; else if (k.tint === 'neutral') k.tint = null } // given a good side, it shows it
    else if (b.dataset.pal) k[b.dataset.pal] = last[b.dataset.pal] = b.dataset.col
    else if (b.dataset.tint) { const v = b.dataset.tint; k.split = v === 'split'; k.tint = v === 'neutral' ? v : v === 'custom' ? last.tint : null; if (k.split && (k.base ?? 'none') === 'none') k.base = 'avg' } // two colours need a line to be either side of
    else if (b.dataset.axis) k.axis = b.dataset.axis
    else if (b.dataset.details) k.details = b.dataset.details === '1'
    else if (b.dataset.lay) { Object.assign(k, LAYOUTS.find((l) => l.id === b.dataset.lay).set); if (k.split) k.tint = null } // a layout of two colours is in those
    else if (b.dataset.as) { k.as = b.dataset.as; if (!layoutOf(k)) Object.assign(k, offered(k)[0].set) } // a layout this size does not offer gives way to the size's usual one
    else if (b.dataset.accent) k.accent = b.dataset.accent === 'custom' ? last.accent : null
    else if (b.dataset.do === 'swap') { close(); return swap() }
    else if (b.dataset.do === 'remove') { close(); return remove() }
    const again = b.dataset.pal && `[data-pal=${b.dataset.pal}][data-col=${b.dataset.col}]`
    change(); draw(); place() // the tile first: the pictures are drawn at the size it now is
    if (again) el.querySelector(again)?.focus({ preventScroll: true }) // drawn again: the keyboard is where it was
  })
  el.addEventListener('keydown', steer)
  // the custom target: only what its unit allows is taken — anything else is refused where it is typed, and the
  // target stays what it was
  el.addEventListener('input', (e) => {
    const t = e.target
    if (!('own' in t.dataset)) return
    const got = entered(c.plain ? 'ratio' : c.unit, t.value), says = el.querySelector('#ke-tgt-says')
    bad = got.ok ? '' : got.why
    t.setAttribute('aria-invalid', got.ok ? 'false' : 'true'); says.textContent = bad || (ENTRY[c.plain ? 'ratio' : c.unit] ?? ENTRY.ratio).says; says.classList.toggle('err', !got.ok)
    if (got.ok) { k.target = got.v; change(); for (const b of el.querySelectorAll('[data-target]')) b.classList.toggle('on', +b.dataset.target === got.v) }
  })
  el.addEventListener('focusout', (e) => { if ('own' in (e.target.dataset ?? {}) && bad) { bad = ''; draw(); place() } }) // left wrong, it goes back to the target in force
  el.addEventListener('change', (e) => { const t = e.target; if (!t.dataset.flag) return; k[t.dataset.flag] = t.checked; change(); draw(); place() })
  return close
}

/** the catalog to add or swap from: has — the ids on the panel now; pick(id) with the one chosen */
export function chooser(anchor, has, pick, closed, spot = false, { preview, css } = {}) {
  const el = document.createElement('div')
  el.className = preview ? 'ke pick big' : 'ke pick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'choose a KPI')
  el.innerHTML = `${preview ? `<div class=grab title="drag to move"><h4>${GRIP}Add a KPI</h4></div>` : ''}<input placeholder="Search the KPIs…" aria-label="search the KPIs">${preview ? `<div class=tags role=tablist>${[['all', 'All'], ['motion', 'Motion'], ['static', 'Static']].map(([v, t]) => `<button data-kind=${v}${v === 'all' ? ' class=on' : ''}>${v === 'motion' ? MOVES.replace('motion</i>', '</i>') : ''}${t}</button>`).join('')}<i></i>${Object.keys(TOPICS).map((t) => `<button data-topic="${t}">${t}</button>`).join('')}</div>` : ''}<div class=opts></div>`
  const opts = el.querySelector('.opts'), inp = el.querySelector('input')
  let topic = null // and what it is about, when one of those tags is picked
  let kind = 'all' // the tag picked: every KPI, those made to be watched moving, or the rest
  const fill = () => {
    const q = inp.value.trim().toLowerCase()
    opts.innerHTML = Object.entries(GROUPS).map(([g, name]) => {
      const hits = CATALOG.filter((k) => k.group === g && (!topic || TOPICS[topic].includes(k.id)) && (kind === 'all' || (kind === 'motion') === !!k.motion) && (!q || `${k.title} ${k.about} ${name} ${topicsOf(k.id).join(' ')}`.toLowerCase().includes(q)))
      return hits.length ? `${preview ? '' : `<h5>${esc(name)}</h5>`}<div class=grp>${hits.map((k) => `<button class="opt${has.has(k.id) ? ' has' : ''}" data-id=${k.id}>${preview ? `<span class=pv data-pv=${k.id}></span>` : ''}<b>${esc(k.title)}${k.motion ? MOVES : ''}</b><small>${esc(k.about)}</small>${has.has(k.id) ? '<em>on the panel</em>' : k.comparable && !preview ? '<em>comparable</em>' : ''}${preview ? `<span class=on>${[...topicsOf(k.id), ...(k.comparable ? ['Comparable'] : [])].map((t) => `<i>${t}</i>`).join('')}</span>` : ''}${preview && !has.has(k.id) ? PLUS_BIG : ''}</button>`).join('')}</div>` : ''
    }).join('') || '<div class=none>Nothing by that name.</div>'
  }
  // each KPI as it would be on the panel: its own tile with its figures, drawn at a usual size and shown smaller
  let sheet = null
  const pictures = () => {
    if (!preview || !el.isConnected) return
    const W = 300, H = 137 // shown 128 high
    sheet ??= (() => { const s = new el.ownerDocument.defaultView.CSSStyleSheet(); s.replaceSync(`${css()} :host { display: block; overflow: hidden; pointer-events: none; text-align: left; font: 12px/16px system-ui, sans-serif; } .fit { width: ${W}px; height: ${H}px; } .fit .kt { width: 100%; height: 100%; box-shadow: none; }`); return s })()
    for (const host of opts.querySelectorAll('.pv')) {
      const root = host.attachShadow({ mode: 'open' })
      root.adoptedStyleSheets = [sheet]
      root.innerHTML = `<div class=fit style="zoom:${host.clientWidth / W}">${preview(newKpi(host.dataset.pv))}</div>`
    }
  }
  fill()
  const { close } = open(anchor, el, closed, spot, !!preview)
  pictures()
  inp.addEventListener('input', () => { fill(); pictures() })
  el.querySelector('.tags')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.kind) kind = b.dataset.kind; else topic = topic === b.dataset.topic ? null : b.dataset.topic; for (const x of el.querySelectorAll('.tags button')) x.classList.toggle('on', x.dataset.kind ? x.dataset.kind === kind : x.dataset.topic === topic); fill(); pictures(); opts.scrollTop = 0 })
  opts.addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b) { close(); pick(b.dataset.id) } })
  inp.focus()
  return close
}
