// Focus: where the time of a period went — a block for each project, sized by its share, its features inside it —
// and whether each took more of the attention than in the period before, or less
// (docs/specs/2026-12-29-kpi-panels-design.md).
//
// A treemap when there is room; a ranked list of bars when the panel is narrow. Sized by active time, spend or
// commits. Colour is the project's own; how strong it is says how the share changed: stronger for more than before.
//
// The figures are the monitor's (lib/kpi-real.js focus), or the catalog's sample ones under ?sample. ?by=time|spend|commits ; ?period=1|7|30|90 ; ?as=map|list
import { focus as sample } from '../lib/kpi-sample.js'
import { real, focus } from '../lib/kpi-real.js'
import { records } from '../lib/api.js'
import { fmt } from '../lib/kpi.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PERIODS = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']], BY = [['time', 'active time', 'hours'], ['spend', 'spend', 'money'], ['commits', 'commits', 'count']]
const HUES = ['#338ced', '#00a888', '#9887ef', '#d28e05', '#e24d8b', '#81c9fa', '#8d97a8']
const state = { by: BY.some(([b]) => b === q.get('by')) ? q.get('by') : 'time', days: PERIODS.some(([d]) => d === +q.get('period')) ? +q.get('period') : 7, as: q.get('as') === 'list' ? 'list' : q.get('as') === 'map' ? 'map' : 'auto' }

document.title = '26 Focus — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>
  .fo { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .fo-ex { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 10px 14px; border-bottom: 1px solid #333945; color: var(--dim); font-size: 11px; }
  .fo-ex div { display: flex; align-items: center; gap: 6px; }
  .fo-ex button { font: inherit; color: var(--dim); background: none; border: 1px solid #333945; border-radius: 4px; padding: 2px 8px; cursor: pointer; }
  .fo-ex button:hover { color: var(--text); background: rgba(255, 255, 255, .06); }
  .fo-ex button.on { color: var(--text); background: #1a1f29; }
  .fo-body { flex: 1 1 0; min-height: 0; position: relative; }
  .fo-map { position: absolute; inset: 0; }
  .fo-p, .fo-f { position: absolute; box-sizing: border-box; overflow: hidden; }
  .fo-p { border: 1px solid var(--bg); }
  .fo-p > header { position: absolute; inset: 0 0 auto 0; height: 22px; padding: 3px 7px; display: flex; gap: 8px; align-items: baseline; white-space: nowrap; overflow: hidden; background: color-mix(in srgb, var(--hue) 34%, var(--bg)); }
  .fo-p > header b { font-weight: 600; }
  .fo-p > header span { color: #c3cad6; font-variant-numeric: tabular-nums; }
  .fo-f { border: 1px solid var(--bg); padding: 5px 7px; background: color-mix(in srgb, var(--hue) var(--str), var(--bg)); cursor: default; outline: none; }
  .fo-f:hover, .fo-f:focus-visible { background: color-mix(in srgb, var(--hue) calc(var(--str) + 10%), var(--bg)); }
  .fo-f b, .fo-f span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fo-f b { font-weight: 500; }
  .fo-f span { color: #c3cad6; font-size: 11px; font-variant-numeric: tabular-nums; }
  .fo-f.small span, .fo-f.tiny b, .fo-f.tiny span { display: none; }
  .fo-list { position: absolute; inset: 0; overflow: auto; padding: 6px 0; scrollbar-width: thin; }
  .fo-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 2px 10px; padding: 5px 12px; align-items: baseline; }
  .fo-row b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fo-row.f b { font-weight: 400; color: #c3cad6; padding-left: 12px; }
  .fo-row span { color: var(--dim); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fo-row i { grid-column: 1 / -1; height: 4px; background: rgba(255, 255, 255, .07); }
  .fo-row i u { display: block; height: 100%; background: var(--hue); }
  .fo-row.f i { margin-left: 12px; height: 3px; }
  .fo-row.f i u { opacity: .6; }
  .fo-none { position: absolute; inset: 0; display: grid; place-items: center; color: var(--dim); }
  .up { color: #3fb950 } .down { color: #e5484d }
  #fo-tip { position: fixed; z-index: 20; max-width: 260px; padding: 6px 9px; border: 1px solid #333945; border-radius: 4px; background: #11151c; font-size: 12px; line-height: 16px; pointer-events: none; }
  #fo-tip[hidden] { display: none; } #fo-tip span { display: block; color: var(--dim); }
</style>`)
const app = document.getElementById('app')
const bar = (() => { try { return q.has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()
app.innerHTML = `<div class=fo style="padding-top:${Math.max(+q.get('top') || 0, bar ? 32 : 0)}px"><div class=fo-body></div></div><div id=fo-tip hidden role=tooltip></div>`
const body = app.querySelector('.fo-body'), tip = document.getElementById('fo-tip')
if (!q.has('widget')) {
  const ex = document.createElement('div')
  ex.className = 'fo-ex'
  const group = (name, key, items) => `<div><span>${name}</span>${items.map(([v, t]) => `<button data-k=${key} data-v="${v}">${t}</button>`).join('')}</div>`
  ex.innerHTML = group('sized by', 'by', BY.map(([b, t]) => [b, t])) + group('period', 'days', PERIODS) + group('drawn as', 'as', [['auto', 'what fits'], ['map', 'treemap'], ['list', 'list']])
  ex.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[b.dataset.k] = b.dataset.k === 'days' ? +b.dataset.v : b.dataset.v; draw() })
  app.querySelector('.fo').prepend(ex)
}

/** rectangles for values that fill a box, each as near square as the rest allow (a squarified treemap): [{ i, x, y, w, h }] */
function squarify(values, x, y, w, h) {
  const total = values.reduce((a, b) => a + b, 0), out = []
  if (!(total > 0) || w <= 0 || h <= 0) return out
  const items = values.map((v, i) => ({ i, a: (v / total) * w * h })).filter((t) => t.a > 0).sort((p, n) => n.a - p.a)
  const worst = (row, side) => { const s = row.reduce((a, t) => a + t.a, 0), hi = Math.max(...row.map((t) => t.a)), lo = Math.min(...row.map((t) => t.a)); return Math.max((side * side * hi) / (s * s), (s * s) / (side * side * lo)) }
  let row = []
  const lay = () => {
    const s = row.reduce((a, t) => a + t.a, 0), across = w >= h, thick = s / (across ? h : w)
    let o = across ? y : x
    for (const t of row) { const len = t.a / thick; out.push(across ? { i: t.i, x, y: o, w: thick, h: len } : { i: t.i, x: o, y, w: len, h: thick }); o += len }
    if (across) { x += thick; w -= thick } else { y += thick; h -= thick }
    row = []
  }
  for (const t of items) {
    const side = Math.min(w, h)
    if (row.length && worst([...row, t], side) > worst(row, side)) lay()
    row.push(t)
  }
  if (row.length) lay()
  return out
}
const unit = () => BY.find(([b]) => b === state.by)[2]
const moved = (now, was) => { if (was == null) return '';  const d = (now - was) * 100; return Math.abs(d) < 0.5 ? '<em>same share</em>' : `<em class=${d > 0 ? 'up' : 'down'}>${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)} pts</em>` }

function draw() {
  for (const b of app.querySelectorAll('.fo-ex button')) b.classList.toggle('on', String(state[b.dataset.k]) === b.dataset.v)
  const data = records.base ? sample(state.days, state.by) : focus(state.days, state.by) ?? [], total = data.reduce((a, p) => a + p.value, 0), before = data.some((p) => p.prev == null) ? 0 : data.reduce((a, p) => a + p.prev, 0), u = unit()
  const W = body.clientWidth, H = body.clientHeight, list = state.as === 'list' || (state.as === 'auto' && (W < 340 || H < 180))
  const share = (v, of) => (of ? v / of : 0), last = (v) => (before ? v / before : null), pc = (v) => `${Math.round(v * 100)}%`
  if (!data.length) body.innerHTML = `<div class=fo-none>${records.base || real.went ? `No ${BY.find(([b]) => b === state.by)[1]} on record in this period.` : 'The records could not be read.'}</div>`
  else if (list) {
    body.innerHTML = `<div class=fo-list>${data.map((p, i) => `<div class=fo-row style="--hue:${HUES[i % HUES.length]}"><b>${esc(p.name)}</b><span>${fmt(u, p.value)}</span><span>${pc(share(p.value, total))} ${moved(share(p.value, total), last(p.prev))}</span><i><u style="width:${share(p.value, data[0].value) * 100}%"></u></i></div>`
      + p.parts.slice().sort((a, b) => b.value - a.value).map((f) => `<div class="fo-row f" style="--hue:${HUES[i % HUES.length]}"><b>${esc(f.name)}</b><span>${fmt(u, f.value)}</span><span>${pc(share(f.value, total))}</span><i><u style="width:${share(f.value, data[0].value) * 100}%"></u></i></div>`).join('')).join('')}</div>`
  } else {
    const HEAD = 22
    body.innerHTML = `<div class=fo-map>${squarify(data.map((p) => p.value), 0, 0, W, H).map((r) => {
      const p = data[r.i], hue = HUES[r.i % HUES.length], now = share(p.value, total), was = last(p.prev), room = r.h > HEAD + 24
      const inner = squarify(p.parts.map((f) => f.value), 0, room ? HEAD : 0, r.w - 2, r.h - 2 - (room ? HEAD : 0)).map((c) => {
        const f = p.parts[c.i], grew = before ? share(f.value, total) - last(f.prev) : 0, str = Math.max(13, Math.min(32, 20 + grew * 300)) // more of the attention than before: stronger
        return `<div class="fo-f${c.w < 64 || c.h < 34 ? (c.w < 40 || c.h < 20 ? ' tiny' : ' small') : ''}" tabindex=0 style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;--str:${str.toFixed(0)}%" data-tip="${esc(`${p.name} · ${f.name}`)}" data-tip2="${esc(`${fmt(u, f.value)} · ${pc(share(f.value, total))} of the period${before ? ` · was ${pc(share(f.prev, before))}` : ''}`)}"><b>${esc(f.name)}</b><span>${fmt(u, f.value)} · ${pc(share(f.value, total))}</span></div>`
      }).join('')
      return `<div class=fo-p style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;--hue:${hue}">${room ? `<header><b>${esc(p.name)}</b><span>${fmt(u, p.value)} · ${pc(now)}</span>${moved(now, was)}</header>` : ''}${inner}</div>`
    }).join('')}</div>`
  }
  const top = data[0]
  bar?.set({
    controls: [
      { title: 'what a share is a share of', options: BY.map(([, t]) => t), on: BY.findIndex(([b]) => b === state.by), pick: (i) => { state.by = BY[i][0]; draw() } },
      { title: 'the period', options: PERIODS.map(([, t]) => t), on: PERIODS.findIndex(([d]) => d === state.days), pick: (i) => { state.days = PERIODS[i][0]; draw() } },
    ],
    stats: !top ? [] : [['most', `${esc(top.name)} ${pc(share(top.value, total))}`], ['projects', data.length]],
  })
}
body.addEventListener('pointerover', (e) => { const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return } tip.innerHTML = `${esc(el.dataset.tip)}<span>${esc(el.dataset.tip2)}</span>`; tip.hidden = false; const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left + 8))}px`; tip.style.top = `${r.top + 26 + h > innerHeight ? Math.max(4, r.top - h - 4) : r.top + 26}px` })
body.addEventListener('pointerleave', () => { tip.hidden = true })
await real.focus(() => draw())
new ResizeObserver(() => draw()).observe(body) // the blocks are laid out for the room there is
