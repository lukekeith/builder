// What the run that is picked did, step by step: a vertical timeline to review the work by. For a session, an agent
// run or a fleet run alike (the monitor reads it from the transcripts: /api/view/detail, monitor/detail.mjs).
//
// A step says what was done, never what was written: a file changed is its path and the lines in and out, a shell
// command is the line that describes it, a reply is its opening with the code left out. An agent that was sent out is
// one step that opens onto its own steps. A fleet run is a part for each of its runs, in the order they began.
// Which run: ?ids=<agent id>[,…] or ?fleet=<fleet run id>; on a dashboard, the one picked in the work list
// (store.focus.run). With nothing picked — or nothing on record for it — the view is empty.
import { store } from '../lib/store.js'
import { records, data } from '../lib/api.js'
import { scrollView, SV_CSS } from '../lib/scrollview.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const KIND = {
  ask: ['asked', '#e8ecf2'], say: ['said', '#6d778a'], edit: ['edited', '#00a888'], read: ['read', '#338ced'], search: ['searched', '#338ced'], shell: ['ran', '#9887ef'], tests: ['tests', '#d28e05'],
  commit: ['committed', '#3fb950'], agent: ['agent', '#e24d8b'], plan: ['plan', '#8d97a8'], skill: ['skill', '#8d97a8'], web: ['web', '#8d97a8'], tool: ['tool', '#8d97a8'], question: ['asked you', '#81c9fa'],
}
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const took = (ms) => (ms >= 3600000 ? `${+(ms / 3600000).toFixed(1)} h` : ms >= 60000 ? `${Math.round(ms / 60000)} min` : ms >= 1000 ? `${Math.round(ms / 1000)} s` : '')
const n = (k, one, many = one + 's') => `${k.toLocaleString('en-US')} ${k === 1 ? one : many}`
const delta = (e) => `${e.added ? `<b class=add>+${e.added}</b>` : ''}${e.removed ? `<b class=rem>−${e.removed}</b>` : ''}${e.created ? '<em>new</em>' : ''}`
const sums = (t) => [t.files ? `${n(t.files, 'file')} <b class=add>+${t.added}</b><b class=rem>−${t.removed}</b>` : '', t.commits ? n(t.commits, 'commit') : '', t.tests ? n(t.tests, 'test run') : '', t.agents ? n(t.agents, 'agent') : '', n(t.steps, 'step'), t.failed ? `<b class=bad>${t.failed} failed</b>` : ''].filter(Boolean).join('<i>·</i>')

document.title = '24 Run detail — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>${SV_CSS}
  .dt { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; font-size: 12px; line-height: 1.45; color: var(--text); background: var(--bg); }
  .dt-body { flex: 1 1 0; min-height: 0; position: relative; display: flex; flex-direction: column; }
  .dt-ex { flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-bottom: 1px solid #333945; color: var(--dim); font-size: 11px; }
  .dt-ex button { font: inherit; color: var(--dim); background: none; border: 1px solid #333945; border-radius: 4px; padding: 2px 8px; cursor: pointer; }
  .dt-ex button.on { color: var(--text); background: #1a1f29; }
  .dt-none { padding: 28px 16px; color: var(--dim); text-align: center; }
  .dt-win { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
  .dt-pin { position: absolute; left: 0; right: 0; top: 0; z-index: 2; }
  .dt-part > header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; padding: 8px 12px; background: #06080c; border-bottom: 1px solid #333945; }
  .dt-part > header b { font-weight: 600; }
  .dt-part > header span { color: var(--dim); font-size: 11px; }
  .dt-part > header .tot { margin-left: auto; }
  .dt .tot i, .dt .ag i { font-style: normal; margin: 0 6px; opacity: .5; }
  .dt b.add { color: #3fb950; font-weight: 500; margin-left: 6px; font-variant-numeric: tabular-nums; } .dt b.rem { color: #e5484d; font-weight: 500; margin-left: 4px; font-variant-numeric: tabular-nums; } .dt b.bad { color: #e5484d; font-weight: 500; }
  .dt em { font-style: normal; color: var(--dim); margin-left: 6px; font-size: 11px; }
  .dt-day { padding: 10px 12px 4px 68px; color: var(--dim); font-size: 11px; letter-spacing: .04em; text-transform: uppercase; }
  /* a step: when · a mark on the rail, in the colour of its kind · what */
  .dt-it { display: grid; grid-template-columns: 44px 14px minmax(0, 1fr); column-gap: 5px; padding: 3px 12px 3px 8px; }
  .dt-it > time { color: #6d778a; font-size: 11px; text-align: right; font-variant-numeric: tabular-nums; padding-top: 1px; cursor: pointer; }
  .dt-it > time:hover { color: var(--text); }
  .dt-it > i { position: relative; }
  .dt-it > i::before { content: ''; position: absolute; left: 6px; top: -3px; bottom: -3px; width: 1px; background: #333945; }
  .dt-it > i::after { content: ''; position: absolute; left: 3px; top: 6px; width: 7px; height: 7px; border-radius: 50%; background: var(--c); }
  .dt-it > div { min-width: 0; overflow-wrap: anywhere; }
  .dt-it .k { color: var(--dim); margin-right: 6px; }
  .dt-it .f { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
  .dt-it ul { margin: 2px 0 0; padding: 0; list-style: none; color: var(--dim); }
  .dt-it li.done { text-decoration: line-through; opacity: .6; }
  .dt-it.ask { padding-top: 18px; padding-bottom: 6px; background: linear-gradient(#333945, #333945) 0 9px / 100% 1px no-repeat; }
  .dt-it.ask > div { font-weight: 500; white-space: pre-wrap; }
  .dt-it.say > div { color: #aeb7c6; white-space: pre-wrap; }
  .dt-it.ask > div, .dt-it.say > div { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; cursor: pointer; }
  .dt-it.open > div { display: block; }
  .dt-it.failed > i::after { background: #e5484d; }
  /* running now: a white dot that breathes */
  .dt-it.running > i::after { background: #fff; animation: dt-on 1.4s ease-in-out infinite; }
  .dt-part > header b.on { display: inline-block; width: 7px; height: 7px; margin-right: 7px; border-radius: 50%; background: #fff; animation: dt-on 1.4s ease-in-out infinite; vertical-align: 1px; }
  @keyframes dt-on { 50% { opacity: .25; } }
  .dt-it .ag { cursor: pointer; }
  .dt-it .ag::before { content: '▸'; display: inline-block; width: 12px; color: var(--dim); }
  .dt-it.open .ag::before { content: '▾'; }
  .dt-it.sub { margin-left: 56px; border-left: 1px solid #333945; grid-template-columns: 38px 14px minmax(0, 1fr); padding-left: 4px; }
  .dt-cut { padding: 8px 12px 0 68px; color: var(--dim); font-size: 11px; }
</style>`)
const app = document.getElementById('app')
app.innerHTML = `<div class=dt style="padding-top:${+q.get('top') || 0}px"><div class=dt-body></div></div>`
const list = scrollView()
app.querySelector('.dt-body').append(list.el)
const bar = (() => { try { return q.has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()

// On a page of its own (the catalog) nothing is picked, so it shows examples from the records: the latest session,
// fleet run and agent run with enough in them to read, one at a time.
let EX = null
if (!store.shared && !q.get('ids') && !q.get('fleet')) {
  const w = await data.work().catch(() => null), last = (k) => (w?.units ?? []).filter((u) => u.k === k && u.id && u.n >= 15).sort((x, y) => y.b - x.b)[0]
  const fleet = (w?.fleets ?? []).slice().sort((x, y) => y.a - x.a)[0], ses = last('session'), run = last('run')
  const list = [ses && ['Latest session', `/api/view/detail?ids=${encodeURIComponent(ses.id)}`], fleet && ['Latest fleet run', `/api/view/detail?fleet=${encodeURIComponent(fleet.id)}`], run && ['Latest agent run', `/api/view/detail?ids=${encodeURIComponent(run.id)}`]].filter(Boolean)
  if (list.length) {
    EX = { src: list[0][1] }
    const tabs = document.createElement('div')
    tabs.className = 'dt-ex'
    tabs.innerHTML = `<span>example</span>${list.map(([name], i) => `<button data-i=${i}${i ? '' : ' class=on'}>${name}</button>`).join('')}`
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; EX.src = list[+b.dataset.i][1]; for (const x of tabs.querySelectorAll('button')) x.classList.toggle('on', x === b); load(true) })
    app.querySelector('.dt').prepend(tabs)
  }
}
/** which run to show: asked for in the address, or picked on the dashboard — as the address of its record, or null */
const source = () => {
  if (q.get('fleet')) return `/api/view/detail?fleet=${encodeURIComponent(q.get('fleet'))}`
  if (q.get('ids')) return `/api/view/detail?ids=${q.get('ids').split(',').map(encodeURIComponent).join(',')}`
  if (EX) return EX.src
  const r = store.shared ? store.focus?.run : null
  if (!r) return null
  return r.kind === 'fleet' ? (r.id ? `/api/view/detail?fleet=${encodeURIComponent(r.id)}` : null) : r.ids?.length ? `/api/view/detail?ids=${r.ids.map(encodeURIComponent).join(',')}` : null
}

const open = new Set() // the steps that are opened out: an agent's own steps, a long reply in full
function item(it, key, sub = false) {
  const [word, c] = KIND[it.kind] ?? ['', '#8d97a8'], dur = took(it.ms ?? 0), isOpen = open.has(key)
  let body = ''
  if (it.kind === 'ask' || it.kind === 'say') body = esc(it.text)
  else if (it.kind === 'edit') body = `<span class=k>${it.created ? 'created' : 'edited'}</span><span class=f>${esc(it.file)}</span>${delta(it)}`
  else if (it.kind === 'read') body = `<span class=k>read</span>${it.files.length === 1 ? `<span class=f>${esc(it.files[0])}</span>` : `${n(it.files.length, 'file')}<ul>${it.files.slice(0, isOpen ? 200 : 4).map((f) => `<li class=f>${esc(f)}</li>`).join('')}${!isOpen && it.files.length > 4 ? `<li>and ${it.files.length - 4} more</li>` : ''}</ul>`}`
  else if (it.kind === 'agent') body = `<span class=ag><span class=k>agent${it.sub ? ` · ${esc(it.sub)}` : ''}</span>${esc(it.text)}${it.totals ? `<em>${sums(it.totals)}</em>` : '<em>still out, or its record is gone</em>'}</span>`
  else body = `<span class=k>${word}</span>${esc(it.text)}${it.list ? `<ul>${it.list.map((t) => `<li${t.done ? ' class=done' : ''}>${esc(t.text)}</li>`).join('')}</ul>` : ''}`
  if (it.files && it.kind !== 'read') body += `<ul>${it.files.map((f) => `<li><span class=f>${esc(f.file)}</span>${delta(f)}</li>`).join('')}</ul>`
  if (it.kind !== 'ask' && it.kind !== 'say' && (dur || it.failed)) body += `<em>${it.failed ? '<b class=bad>failed</b> ' : ''}${dur && (it.ms ?? 0) >= 2000 ? dur : ''}${it.background ? ' · in the background' : ''}</em>`
  return `<div class="dt-it ${it.kind}${sub ? ' sub' : ''}${it.failed ? ' failed' : ''}${it.running ? ' running' : ''}${isOpen ? ' open' : ''}" data-key="${key}" style="--c:${c}"><time data-at=${it.at} title="${esc(day(it.at))} · take the dashboard's clock here">${clock(it.at)}</time><i></i><div>${body}</div></div>`
}
const head = (p) => `<header><b>${p.going ? '<b class=on title="running now"></b>' : ''}${esc(p.title ?? (D.kind === 'fleet' ? p.sub.split(' · ')[0] : D.kind === 'run' ? 'Agent run' : 'Session'))}</b><span>${esc(D.kind === 'fleet' ? p.sub.split(' · ').slice(1).join(' · ') : p.sub)}</span><span>${day(p.a)} · ${clock(p.a)} – ${clock(p.b)}</span><span class=tot>${sums(p.totals)}</span></header>`

// ── the rows ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Everything there is to show is one flat list of rows — a part's heading, a day, a step, an opened agent's steps —
// and only the rows in view (and a few either side) are in the page, however many there are. A row's height is a
// guess until it has been drawn once, then what it measured; the part being read is named in a bar pinned on top.
const TZ = new Date().getTimezoneOffset() * 60000
let D = null, ROWS = [], H = new Float64Array(0), OFF = new Float64Array(1), drawn = '', stick = false
const seen = new Map() // row → the height it measured at this width
const hkey = (r) => r.key + (open.has(r.key) ? '+' : '')
function guess(r) {
  if (r.t !== 'item') return r.t === 'head' ? 34 : r.t === 'day' ? 30 : r.t === 'none' ? 64 : 26
  const it = r.it, per = Math.max(20, (list.viewport.clientWidth - (r.sub ? 150 : 90)) / 6.3)
  if (it.kind === 'ask' || it.kind === 'say') { const lines = it.text.split('\n').reduce((k, l) => k + Math.max(1, Math.ceil(l.length / per)), 0); return (open.has(r.key) ? lines : Math.min(4, lines)) * 17.4 + (it.kind === 'ask' ? 24 : 6) }
  const under = (it.kind === 'read' ? (it.files.length > 1 ? Math.min(it.files.length, open.has(r.key) ? 200 : 5) : 0) : (it.files?.length ?? 0)) + (it.list?.length ?? 0)
  return 23.4 + under * 17.4
}
function flatten() {
  ROWS = []
  for (const [pi, p] of (D?.parts ?? []).entries()) {
    ROWS.push({ t: 'head', key: `h${pi}`, p, pi })
    if (p.cut) ROWS.push({ t: 'cut', key: `c${pi}`, p, pi })
    let d = null
    for (let i = 0; i < p.items.length; i++) {
      const it = p.items[i], dd = Math.floor((it.at - TZ) / 86400000), key = `${pi}.${i}`
      if (dd !== d) { d = dd; ROWS.push({ t: 'day', key: `d${pi}.${dd}`, at: it.at, pi }) }
      ROWS.push({ t: 'item', key, it, pi })
      if (it.kind !== 'agent' || !it.items || !open.has(key)) continue
      for (let j = 0; j < it.items.length; j++) ROWS.push({ t: 'item', key: `${key}.${j}`, it: it.items[j], pi, sub: true })
      if (!it.items.length) ROWS.push({ t: 'none', key: `${key}.n`, text: 'It left no steps on record.', pi })
    }
    if (!p.items.length) ROWS.push({ t: 'none', key: `n${pi}`, text: 'Nothing happened in it.', pi })
  }
  H = new Float64Array(ROWS.length)
  for (let i = 0; i < ROWS.length; i++) H[i] = seen.get(hkey(ROWS[i])) ?? guess(ROWS[i])
  sum()
}
function sum() { OFF = new Float64Array(ROWS.length + 1); for (let i = 0; i < ROWS.length; i++) OFF[i + 1] = OFF[i] + H[i]; list.content.style.height = OFF[ROWS.length] + 'px'; list.refresh() }
/** the row that lies across this height */
const at = (y) => { let lo = 0, hi = ROWS.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (OFF[m] <= y) lo = m; else hi = m - 1 } return lo }
const html = (r) => (r.t === 'item' ? item(r.it, r.key, r.sub) : r.t === 'head' ? `<section class=dt-part>${head(r.p)}</section>` : r.t === 'day' ? `<div class=dt-day>${day(r.at)}</div>` : r.t === 'cut' ? `<div class=dt-cut>${n(r.p.cut, 'earlier step')} not shown</div>` : `<div class=dt-none>${r.text}</div>`)
const win = document.createElement('div'), pinned = document.createElement('div')
win.className = 'dt-win'; pinned.className = 'dt-part dt-pin'
list.content.append(win); app.querySelector('.dt-body').append(pinned)
let pin = ''
function rows(force = false, again = 0) {
  const v = list.viewport
  if (!ROWS.length) { win.innerHTML = ''; pinned.hidden = true; drawn = ''; return }
  if (stick) v.scrollTop = OFF[ROWS.length]
  const top = v.scrollTop, first = at(top), i0 = Math.max(0, first - 10), i1 = Math.min(ROWS.length, at(top + v.clientHeight) + 11), key = `${i0}:${i1}`
  if (key !== drawn || force) {
    drawn = key
    win.style.transform = `translateY(${OFF[i0]}px)`
    win.innerHTML = ROWS.slice(i0, i1).map(html).join('')
    // what was drawn is measured: a row that is not the height it was taken for moves the rows after it, and the
    // place being read stays where it is
    let moved = 0, changed = false
    for (let k = 0, el = win.firstElementChild; el; el = el.nextElementSibling, k++) {
      const i = i0 + k, h = el.getBoundingClientRect().height
      seen.set(hkey(ROWS[i]), h)
      if (Math.abs(h - H[i]) < 0.5) continue
      if (i < first) moved += h - H[i]
      H[i] = h; changed = true
    }
    if (changed) { sum(); win.style.transform = `translateY(${OFF[i0]}px)`; if (stick) v.scrollTop = OFF[ROWS.length]; else if (moved) v.scrollTop = top + moved; if (again < 3) return rows(true, again + 1) }
  }
  const p = D.parts[ROWS[first].pi], k = `${ROWS[first].pi}:${p.going}:${JSON.stringify(p.totals)}`
  pinned.hidden = false
  if (k !== pin) { pin = k; pinned.innerHTML = head(p) }
}
list.viewport.addEventListener('scroll', () => { const v = list.viewport; stick = ROWS.length > 0 && v.scrollHeight - v.scrollTop - v.clientHeight < 24; rows() }, { passive: true })
let width = 0
new ResizeObserver(() => { const w = list.viewport.clientWidth; if (w !== width) { width = w; seen.clear(); if (D) flatten() } rows(true) }).observe(list.viewport)

let shown = ''
function draw() {
  const none = list.content.querySelector(':scope > .dt-none')
  none?.remove()
  flatten(); pin = ''
  if (!ROWS.length) { list.content.insertAdjacentHTML('beforeend', `<div class=dt-none>${D ? 'Nothing on record for this run.' : 'Nothing is picked.'}</div>`); bar?.set({ stats: [] }); return rows(true) }
  rows(true)
  const t = D.totals
  bar?.set({ stats: [[D.kind === 'fleet' ? 'fleet run' : D.kind === 'run' ? 'agent run' : 'session', esc(D.title ?? D.project)], ['files changed', t.files], ['lines', `<span style="color:#3fb950">+${t.added}</span> <span style="color:#e5484d">−${t.removed}</span>`], ['commits', t.commits], ['test runs', t.tests], ['agents', t.agents], ['steps', t.steps]] })
}
let off = null, busy = false, want = false
async function load(fresh = false) {
  if (busy) { want = true; return }
  busy = true
  const src = source()
  if (fresh) { open.clear(); seen.clear(); D = null; stick = false; draw() }
  const d = src ? await records.json(src) : null // from the page's records (lib/api.js): the monitor's database, told of changes over its socket
  if (d && +q.get('repeat') > 1) for (const p of d.parts) p.items = Array.from({ length: +q.get('repeat') }, () => p.items).flat() // ?repeat=<n>: the same steps n times over, to try the view at size
  busy = false
  if (src !== source()) return load(true) // another was picked while this one was read
  const key = JSON.stringify(d?.parts.map((p) => [p.id, p.items.length, p.b, p.items.at(-1)?.ms, p.going, p.items.at(-1)?.running]) ?? null)
  if (key !== shown || fresh) {
    shown = key; D = d
    if (fresh) { stick = !!d && Date.now() - d.b < 300000; if (!stick) list.viewport.scrollTop = 0 } // a run still going opens on its latest step, a finished one at its start
    draw() // reading the end, it stays on the end as more is done
  }
  // hear of more being done in its project (a run still going): read again
  if (fresh) { off?.(); off = d?.projectId ? records.on(`project:${d.projectId}`, () => load()) : null }
  if (want) { want = false; load() }
}
addEventListener('pagehide', () => off?.())
list.content.addEventListener('click', (e) => {
  const t = e.target.closest('time')
  if (t && store.shared) return store.seek(+t.dataset.at)
  const it = e.target.closest('.dt-it'), k = it?.dataset.key
  if (!k || !it.matches('.ask, .say, .agent, .read')) return
  if (open.has(k)) open.delete(k); else open.add(k)
  stick = false; flatten(); rows(true)
})
if (store.shared && !q.get('ids') && !q.get('fleet')) { const stop = store.mobx.reaction(() => JSON.stringify(store.focus?.run ?? null), () => load(true)); addEventListener('pagehide', stop) }
load(true)
