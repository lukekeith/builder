// The treemap: where the time, money, tokens or commits of a period went, or what is at work right now — a block for
// each thing, as large as its share (docs/specs/2026-12-30-treemap-tokens-design.md).
//
// Six maps come ready-made (lib/treemap.js MAPS), and each is only a choice of three things that can be chosen one by one:
//   · grouped by   project, feature, kind of work, model, or what the time went on — one inside another
//   · sized by     active time, spend, tokens, commits
//   · coloured by  the group, what is inside it, the kind of work, or how it changed since the period before
// Working now is live: a block for each agent, as large as what it wrote in the last ten minutes. Its blocks keep their
// places and grow and shrink there. A narrow panel has a ranked list of bars in place of the map.
//
// A block's name and value are in its middle, as large as its value is beside the largest: --scale (0 to 1) of
// --most, and no larger than --fit, what its box has room for. ?labels=corner: small, in the corner.
//
// ?map=time|now|money|rework|models|activity ; ?group= ; ?within= ; ?by=time|spend|tokens|commits ; ?color=group|within|work|change ;
// ?period=1|7|30|90 ; ?as=map|list ; ?labels=center|corner
import { records } from '../lib/api.js'
import { fmt } from '../lib/kpi.js'
import { squarify, label, pivot, possible, agentsBy, steady, MAPS } from '../lib/treemap.js'
import { colorOf, WORK } from '../lib/work.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PERIODS = [[1, '24 hours'], [7, '7 days'], [30, '30 days'], [90, '90 days']], BY = [['time', 'active time', 'hours'], ['spend', 'spend', 'money'], ['tokens', 'tokens', 'count'], ['commits', 'commits', 'count']]
const DIMS = ['project', 'feature', 'work', 'model', 'act'], one = (key, of) => (of.includes(q.get(key)) ? q.get(key) : null)
const state = {
  map: one('map', Object.keys(MAPS)) ?? 'time', group: one('group', DIMS), within: one('within', [...DIMS, 'none']), size: one('by', BY.map(([b]) => b)), color: one('color', ['group', 'within', 'work', 'change']),
  days: PERIODS.some(([d]) => d === +q.get('period')) ? +q.get('period') : 7, corner: q.get('labels') === 'corner', as: one('as', ['map', 'list']) ?? 'auto',
}

document.title = '26 Treemap — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>
  .fo { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .fo-body { flex: 1 1 0; min-height: 0; position: relative; }
  .fo-map { position: absolute; inset: 0; }
  .fo-p, .fo-f { position: absolute; box-sizing: border-box; overflow: hidden; }
  .fo-map.move .fo-p, .fo-map.move .fo-f { transition: left .6s, top .6s, width .6s, height .6s, font-size .6s, background-color .4s; }
  @media (prefers-reduced-motion: reduce) { .fo-map.move > * { transition: none !important; } }
  .fo-p { height: 22px; border: 1px solid var(--bg); border-bottom: 0; padding: 3px 7px; display: flex; gap: 8px; align-items: baseline; white-space: nowrap; overflow: hidden; background: color-mix(in srgb, var(--hue) 34%, var(--bg)); }
  .fo-p { flex-wrap: wrap; } .fo-p > * { line-height: 21px; } /* what does not fit goes to a line that is not seen */
  .fo-p b { font-weight: 600; }
  .fo-p span { color: #c3cad6; font-variant-numeric: tabular-nums; }
  .fo-f { border: 1px solid var(--bg); padding: 5px 7px; background: color-mix(in srgb, var(--hue) var(--str), var(--bg)); cursor: default; outline: none; }
  .fo-f:hover, .fo-f:focus-visible { background: color-mix(in srgb, var(--hue) calc(var(--str) + 10%), var(--bg)); }
  .fo-f b, .fo-f span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fo-f b { font-weight: 500; }
  .fo-f span { color: #c3cad6; font-size: 11px; font-variant-numeric: tabular-nums; }
  .fo-f.small span, .fo-f.tiny b, .fo-f.tiny span { display: none; }
  .fo-f.mid { display: grid; place-content: center; justify-items: center; padding: 0; text-align: center; font-size: max(10px, min(var(--fit), calc(var(--scale) * var(--most)))); }
  .fo-f.mid b { max-width: 100%; overflow: visible; font-size: 1em; line-height: 1.12; font-weight: 600; letter-spacing: -.01em; }
  .fo-f.mid.cut { grid-template-columns: calc(100% - 12px); } .fo-f.mid.cut b { overflow: hidden; }
  .fo-f.mid span { overflow: visible; font-size: max(10px, .5em); line-height: 1.3; color: #dbe1ea; }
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
const pen = document.createElement('canvas').getContext('2d'); pen.font = `600 100px ${getComputedStyle(body).fontFamily}`
const measure = (t) => pen.measureText(t).width / 100
const pc = (v) => (v > 0 && v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`), ago = (t, now) => { const m = Math.max(0, Math.round((now - t) / 6e4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

// What is asked for: the figures of a period, or the agents at work now. Only the one that is shown is listened to.
const TOPIC = { now: ['kpis:agents', '/api/kpis/agents'], then: ['kpis:focus', '/api/kpis/focus'] }, got = {}
let off = null, on = null
function hear() {
  const want = state.map === 'now' ? 'now' : 'then'
  if (on === want) return
  off?.(); on = want
  off = records.watch(...TOPIC[want], (d) => { got[want] = d; draw(true) })
  off.first.then(() => { if (!got[want]) { got[want] = { failed: true }; draw() } })
}
addEventListener('pagehide', () => off?.())

/** the blocks, and how to say them: { list, total, unit, live, had, how } */
function gathered() {
  const m = MAPS[state.map], live = state.map === 'now', how = live ? { group: ['project', 'feature', 'work', 'model'].includes(state.group) ? state.group : m.group, within: 'agent', size: 'tokens' } : possible({ group: state.group ?? m.group, within: state.within ?? m.within, size: state.size ?? m.size })
  const d = got[live ? 'now' : 'then'], p = live ? d : d?.[state.days], list = live ? agentsBy(p?.agents ?? [], how.group) : pivot(p?.rows ?? [], { ...how, had: p?.had })
  return { live, how, list, now: d?.now, failed: d?.failed, had: list.some((g) => g.prev != null), color: live && state.color === 'change' ? 'work' : state.color ?? m.color, unit: BY.find(([b]) => b === how.size)[2] }
}
const order = new Map() // which blocks come after which, by the block they are in: kept, so that they stay where they are
let drawn = null
function draw(move = false) {
  const G = gathered(), { live, how, list, unit, color } = G
  const shown = list.reduce((a, g) => a + g.value, 0), total = list.total ?? shown, before = list.was ?? 0
  const W = body.clientWidth, H = body.clientHeight, ranked = state.as === 'list' || (state.as === 'auto' && (W < 340 || H < 180))
  const share = (v, of) => (of ? v / of : 0), last = (v) => (before && v != null ? v / before : null)
  const amount = (x) => (live ? `${fmt('count', x.out)} tokens` : fmt(unit, x.value)), moved = (x) => { const now = share(x.value, total), was = last(x.prev); if (was == null) return ''; const d = (now - was) * 100; return Math.abs(d) < 0.5 ? '<em>same share</em>' : `<em>${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)} pts</em>` }
  // against the period before: more spent, or more tokens written, is red; more time or more commits, green
  const change = (x) => (x.prev == null ? null : x.prev === 0 ? Infinity : x.value / x.prev - 1), changeText = (c) => (c == null ? '' : c === Infinity ? 'new' : Math.abs(c) < 0.005 ? 'no change' : `${c > 0 ? '+' : '−'}${fmt('percent', Math.min(999, Math.abs(c) * 100))}`)
  const hue = (g, gi, x, xi) => { if (color === 'change') { const c = change(x); return c == null || Math.abs(c) < 0.005 ? '#8d97a8' : (c > 0) === (how.size === 'spend' || how.size === 'tokens') ? '#e5484d' : '#3fb950' } return color === 'work' ? WORK[x.work] ?? WORK.other : color === 'within' && how.within !== 'none' ? colorOf(how.within, x.name, xi) : colorOf(how.group, g.name, gi) }
  const strong = (x) => { if (color === 'change') { const c = change(x); return c == null ? 14 : 12 + 48 * Math.min(1, Math.abs(c)) } if (color !== 'group') return 38; const was = last(x.prev); return Math.max(13, Math.min(32, 20 + (was == null ? 0 : share(x.value, total) - was) * 300)) } // more of the whole than before: stronger
  const says = (x) => (live ? `${amount(x)} · ${ago(x.a, G.now)}` : color === 'change' && change(x) != null ? changeText(change(x)) : `${amount(x)} · ${pc(share(x.value, total))}`)
  const groupHue = (g, gi) => (color === 'group' ? colorOf(how.group, g.name, gi) : how.group === 'work' && color !== 'change' ? colorOf('work', g.name) : '#8d97a8')
  // a colour by what is inside is the same in every group: placed by its size over all of them
  const places = new Map(); if (color === 'within') { const sums = new Map(); for (const g of list) for (const x of g.parts) sums.set(x.name, (sums.get(x.name) ?? 0) + x.value); [...sums].sort((a, b) => b[1] - a[1]).forEach(([n], i) => places.set(n, i)) }
  const at = (x) => places.get(x.name) ?? 0
  if (!list.length) { drawn = null; const d = got[on]; body.innerHTML = `<div class=fo-none>${!d ? 'Reading the records…' : G.failed ? 'The records could not be read.' : live ? 'Nothing is at work now.' : how.group === 'feature' ? 'No work on a feature in this period.' : `No ${BY.find(([b]) => b === how.size)[1]} on record in this period.`}</div>` }
  else if (ranked) {
    drawn = null
    const top = Math.max(...list.map((g) => g.value))
    body.innerHTML = `<div class=fo-list>${list.map((g, i) => `<div class=fo-row style="--hue:${groupHue(g, i)}"><b>${esc(g.name)}</b><span>${amount(g)}</span><span>${live ? `${g.parts.length} at work` : `${pc(share(g.value, total))} ${moved(g)}`}</span><i><u style="width:${share(g.value, top) * 100}%"></u></i></div>`
      + (how.within === 'none' ? '' : g.parts.map((x) => `<div class="fo-row f" style="--hue:${hue(g, i, x, at(x))}"><b>${esc(x.name)}</b><span>${amount(x)}</span><span>${live ? ago(x.a, G.now) : color === 'change' ? changeText(change(x)) : pc(share(x.value, total))}</span><i><u style="width:${share(x.value, top) * 100}%"></u></i></div>`).join(''))).join('')}</div>`
  } else {
    if (!drawn) { body.innerHTML = '<div class=fo-map></div>'; drawn = body.firstChild }
    drawn.classList.toggle('move', move && drawn.childElementCount > 0)
    const HEAD = 22, flat = how.within === 'none', largest = Math.max(...list.flatMap((g) => g.parts.map((x) => x.value))), most = Math.min(84, 0.17 * Math.sqrt((largest / shown) * W * H)), seen = new Set()
    drawn.style.setProperty('--most', `${most.toFixed(1)}px`)
    const put = (key, cls, css, html, more = {}) => {
      let el = drawn.querySelector(`[data-key="${CSS.escape(key)}"]`)
      if (!el) { el = document.createElement('div'); el.dataset.key = key; drawn.append(el) }
      seen.add(key); el.className = cls; el.style.cssText = css
      if (el.said !== html) { el.innerHTML = html; el.said = html }
      for (const [k, v] of Object.entries(more)) el.setAttribute(k, v)
    }
    const places2 = (key, items, ...box) => { const l = live ? steady(order.get(key), items) : items; if (live) order.set(key, l.map((x) => x.key)); return squarify(l.map((x) => x.value), ...box, live).map((r) => ({ ...r, it: l[r.i] })) }
    for (const r of places2('', list, 0, 0, W, H)) {
      const g = r.it, gi = list.indexOf(g), room = !flat && r.h > HEAD + 24, id = `${how.group}:${g.key}`, y0 = room ? HEAD : 0
      if (room) put(`p ${id}`, 'fo-p', `left:${r.x}px;top:${r.y}px;width:${r.w}px;--hue:${groupHue(g, gi)}`, `<b>${esc(g.name)}</b><span>${amount(g)}${live ? '' : ` · ${pc(share(g.value, total))}`}</span>${live ? '' : color === 'change' ? `<em>${changeText(change(g))}</em>` : moved(g)}`)
      for (const c of places2(id, g.parts, r.x, r.y + y0, r.w, r.h - y0)) {
        const x = c.it, text = says(x), scale = Math.sqrt(x.value / largest) // a block's side grows as the root of its value, and so do its words
        let kind = c.w < 64 || c.h < 34 ? (c.w < 40 || c.h < 20 ? ' tiny' : ' small') : '', size = '', words = `<b>${esc(x.name)}</b><span>${text}</span>`
        if (!state.corner) {
          const l = label(x.name, text, { w: c.w - 2, h: c.h - 2, want: scale * most, measure })
          kind = l ? ` mid${l.cut ? ' cut' : ''}` : ''; size = l ? `;--scale:${scale.toFixed(3)};--fit:${l.fit.toFixed(1)}px` : ''; words = l ? `<b>${l.lines.map(esc).join('<br>')}</b>${l.value ? `<span>${text}</span>` : ''}` : ''
        }
        const was = last(x.prev), full = live ? `${amount(x)} in the last ten minutes · ${x.work} · at it for ${ago(x.a, G.now)}` : `${amount(x)} · ${pc(share(x.value, total))} of the whole${was == null ? '' : ` · was ${fmt(unit, x.prev)}, ${pc(was)}`}`
        put(`f ${id} ${x.key}`, `fo-f${kind}`, `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;--hue:${hue(g, gi, x, at(x))};--str:${strong(x).toFixed(0)}%${size}`, words, { tabindex: 0, 'aria-label': `${flat ? '' : `${g.name}, `}${x.name}, ${text}`, 'data-tip': flat ? x.name : `${g.name} · ${x.name}`, 'data-tip2': full })
      }
    }
    for (const el of [...drawn.children]) if (!seen.has(el.dataset.key)) el.remove()
  }
  const top = list[0], maps = Object.keys(MAPS), of = (l, v) => l.findIndex(([x]) => x === v)
  bar?.set({
    controls: [
      { title: 'the map', options: maps.map((k) => MAPS[k].name), on: maps.indexOf(state.map), pick: (i) => { Object.assign(state, { map: maps[i], group: null, within: null, size: null, color: null }); hear(); draw(true) } },
      ...(live ? [] : [{ title: 'what a block is as large as', options: BY.map(([, t]) => t), on: of(BY, how.size), pick: (i) => { state.size = BY[i][0]; draw(true) } }, { title: 'the period', options: PERIODS.map(([, t]) => t), on: of(PERIODS, state.days), pick: (i) => { state.days = PERIODS[i][0]; draw(true) } }]),
    ],
    stats: !top ? [] : live ? [['at work', list.reduce((n, g) => n + g.parts.length, 0)], ['tokens in 10 min', fmt('count', list.reduce((n, g) => n + g.out, 0))]] : [['most', `${esc(top.name)} ${pc(share(top.value, total))}`], ...(list.of > list.length ? [['features', `${list.length} of ${list.of}`]] : []), ['in all', fmt(unit, total)]],
  })
}
body.addEventListener('pointerover', (e) => { const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return } tip.innerHTML = `${esc(el.dataset.tip)}<span>${esc(el.dataset.tip2)}</span>`; tip.hidden = false; const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left + 8))}px`; tip.style.top = `${r.top + 26 + h > innerHeight ? Math.max(4, r.top - h - 4) : r.top + 26}px` })
body.addEventListener('pointerleave', () => { tip.hidden = true })
hear()
await off.first
new ResizeObserver(() => draw()).observe(body) // the blocks are laid out for the room there is
