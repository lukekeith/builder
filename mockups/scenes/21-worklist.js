// Work list: every fleet run and every agent run on record as a list, most recent first — the fleet timeline's
// fleet runs, and the runs agents made on their own, as rows you can search.
//
// A row is a whole run, never a piece of one:
//   · a fleet run — the stretch a project's fleet was working, named by the features it built
//   · an agent run — a feature an agent built on its own, outside a fleet: its headless runs joined into one
//   · a session — one you ran yourself
// The slices of a fleet run (its headless run per feature) and the tasks inside any run (the implementers, reviewers
// and other agents it sent out) are not rows: they are what the views beside the list show.
//
// It is made to be a narrow panel down the side of a grid (320px, and it holds together below that):
//   · a search field and, beside it, a filter button. The search is plain text over what a row says: its project and
//     its features. Several words must all be found.
//   · what is filtered on is always on show under the search, as tags, each with a cross, and "Clear".
//   · the filter button opens the filter modal and does nothing else: a search over the
//     filters, Clear all and Show n runs on one row, then sections that fold: kind of work, projects (tabs, a search
//     of their own, a row per project with its colour and what there is of it, a checkbox), and when. What is chosen
//     there is a draft: Show applies it; closing any other way leaves the list as it was.
//   · a click on a row takes the grid's clock into that run — its middle — and brings the timelines' window round it,
//     so every view on the grid shows it. On a page of its own there is no such clock, and a click only marks the row.
//
// The list is virtualized (only the rows on screen exist) and scrolls in a scroll view of our own (lib/scrollview.js).
// The modal is drawn over the whole grid, not inside this panel (lib/layer.js).
// Records: every project's work, from the monitor (lib/api.js) — read again when it says they have changed. On a grid the list ends at
// the grid's now. Options: ?limit=30d (no further back than that, as the fleet timeline beside it).
import { store } from '../lib/store.js'
import { data } from '../lib/api.js'
import { projectColors, isWork } from '../lib/projects.js'
import { scrollView, SV_CSS } from '../lib/scrollview.js'
import { floatLayer } from '../lib/layer.js'

const WORK = await data.work()
if (!WORK) throw new Error('The monitor has no work on record yet.\nIs it running? npm run dev:all')

const q = new URLSearchParams(location.search), HOUR = 3600000, DAY = 24 * HOUR, ROW = 46
const LIMIT = (+/^(\d+)d$/.exec(q.get('limit') ?? '')?.[1] || 0) * DAY
/** a feature's name as words: cart-totals-page → Cart totals page */
const words = (slug) => { const s = slug.replace(/[-_]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1) }
const GAP = 20 * 60000 // headless runs of one feature closer together than this are one agent run (as a fleet run is told: monitor/collect/fleets.mjs)
const now = () => (store.shared ? store.live() : Date.now())
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const KINDS = [['fleet', 'fleet run'], ['run', 'agent run'], ['session', 'session']]
const kindName = Object.fromEntries(KINDS)
const fmtDay = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const fmtClock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const dur = (ms) => (ms >= DAY ? `${Math.floor(ms / DAY)} d ${Math.floor((ms % DAY) / HOUR)} h` : ms >= HOUR ? `${Math.floor(ms / HOUR)} h ${String(Math.floor((ms % HOUR) / 60000)).padStart(2, '0')} m` : `${Math.max(1, Math.round(ms / 60000))} min`)
const hours = (ms) => { const h = ms / HOUR; return h >= 10 ? `${Math.round(h).toLocaleString('en-US')} h` : `${h.toFixed(1)} h` }
const count = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

// ── the page ──────────────────────────────────────────────────────────────────────────────────────────────────────
const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.500 4.500"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>',
}
document.title = '21 Work list — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>
  .wl { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; font-size: 12px; line-height: 1.3; color: var(--text); background: var(--bg); user-select: none; -webkit-user-select: none; }
  #app:not(.widget) .wl { inset: 0 auto 0 0; width: 320px; border-right: 1px solid var(--rule); } /* on a page of its own: the panel, at the width it is made for */
  .wl svg { width: 14px; height: 14px; display: block; flex: none; }
  /* search and the filter button: one row, 8px apart */
  .wl-top { flex: none; display: flex; gap: 8px; padding: 10px 10px 8px; }
  .wl-box { flex: 1 1 0; min-width: 0; display: flex; align-items: center; gap: 7px; height: 30px; box-sizing: border-box; padding: 0 8px; border: 1px solid var(--rule); border-radius: 8px; background: var(--panel); color: var(--dim); cursor: text; transition: border-color .12s; }
  .wl-box:hover { border-color: rgba(255, 255, 255, .22); }
  .wl-box:focus-within { border-color: rgba(255, 255, 255, .5); }
  .wl-box input { flex: 1 1 0; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: transparent; color: var(--text); font: inherit; user-select: text; -webkit-user-select: text; }
  .wl-box input::placeholder { color: var(--dim); opacity: .75; }
  .wl-box input::-webkit-search-cancel-button { appearance: none; }
  :where(.wl) button { all: unset; cursor: pointer; box-sizing: border-box; } /* :where — so each button's own class still decides its look */
  .wl-clear { display: grid; place-content: center; width: 18px; height: 18px; border-radius: 5px; color: var(--dim); }
  .wl-clear:hover { color: var(--text); background: rgba(255, 255, 255, .08); }
  .wl-clear[hidden] { display: none; }
  .wl-fbtn { position: relative; flex: none; display: grid; place-content: center; width: 30px; height: 30px; border: 1px solid var(--rule); border-radius: 8px; background: var(--panel); color: var(--dim); }
  .wl-fbtn:hover { color: var(--text); border-color: rgba(255, 255, 255, .22); }
  .wl-fbtn.on, .wl-fbtn.open { color: var(--text); background: rgba(255, 255, 255, .09); }
  .wl-fbtn b { position: absolute; top: -5px; right: -5px; min-width: 14px; height: 14px; padding: 0 3px; box-sizing: border-box; border-radius: 7px; background: #e8ecf2; color: #06080c; font-size: 9.500px; font-weight: 700; line-height: 14px; text-align: center; }
  .wl-fbtn b:empty { display: none; }
  /* what is chosen: tags, each with a cross */
  .wl-tags { flex: none; display: flex; flex-wrap: wrap; gap: 5px; padding: 0 10px 8px; }
  .wl-tags:empty { display: none; }
  .wl-tag { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; height: 22px; padding: 0 3px 0 7px; box-sizing: border-box; border: 1px solid var(--rule); border-radius: 6px; background: rgba(255, 255, 255, .05); white-space: nowrap; }
  .wl-tag span { overflow: hidden; text-overflow: ellipsis; }
  .wl-tag i, .wl-row i, .wl-proj i { flex: none; width: 8px; height: 8px; border-radius: 2px; }
  .wl-tag button { display: grid; place-content: center; width: 16px; height: 16px; border-radius: 4px; color: var(--dim); }
  .wl-tag button:hover { color: var(--text); background: rgba(255, 255, 255, .1); }
  .wl-tag svg { width: 10px; height: 10px; }
  .wl-link { height: 22px; padding: 0 6px; border-radius: 6px; color: var(--dim); line-height: 22px; }
  .wl-link:hover { color: var(--text); background: rgba(255, 255, 255, .07); }
  .wl-count { flex: none; display: flex; justify-content: space-between; gap: 8px; padding: 0 12px 6px; color: var(--dim); font-size: 11px; white-space: nowrap; border-bottom: 1px solid var(--rule); }
  .wl-count span { overflow: hidden; text-overflow: ellipsis; }
  .wl-body { position: relative; flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  /* the rows: placed by hand, only those on screen */
  .wl-row { position: absolute; left: 0; right: 0; height: ${ROW}px; box-sizing: border-box; display: grid; grid-template-columns: 4px minmax(0, 1fr); column-gap: 10px; align-content: center; padding: 0 12px 0 12px; border-bottom: 1px solid rgba(255, 255, 255, .05); cursor: pointer; }
  .wl-row:hover { background: rgba(255, 255, 255, .045); }
  .wl-row.sel { background: rgba(255, 255, 255, .1); }
  .wl-row.over b, .wl-row.over > i { opacity: .55; } /* picked while it ran, and now over: kept in the list, muted */
  .wl-row i { width: 4px; height: 28px; border-radius: 2px; grid-row: span 2; align-self: center; } /* the project's colour: a thin bar down the row's two lines */
  .wl-a { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .wl-a b { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .wl-row.fleet .wl-a b { font-weight: 600; }
  .wl-a .wl-up { color: var(--ink, #e8ecf2); font-variant-numeric: tabular-nums; } /* still going: the time it has been, counting up */
  .wl-a span { flex: none; color: var(--dim); font-size: 11px; font-variant-numeric: tabular-nums; }
  .wl-b { grid-column: 2; display: flex; align-items: baseline; gap: 8px; min-width: 0; color: var(--dim); font-size: 11px; }
  .wl-b em { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-style: normal; }
  .wl-b span { flex: none; font-variant-numeric: tabular-nums; }
  .wl-none { padding: 22px 14px; color: var(--dim); text-align: center; }
</style>`)
const app = document.getElementById('app')
app.innerHTML = `<div class=wl>
  <div class=wl-top>
    <label class=wl-box>${ICON.search}<input type=search placeholder="Search work…" spellcheck=false autocomplete=off aria-label="Search work"><button class=wl-clear tabindex=-1 title="clear the search" hidden>${ICON.x}</button></label>
    <button class=wl-fbtn tabindex=-1 title="Filters" aria-label="Filters" aria-haspopup=dialog>${ICON.filter}<b></b></button>
  </div>
  <div class=wl-tags></div>
  <div class=wl-count><span class=n></span><span>most recent first</span></div>
  <div class=wl-body>
  </div>
</div>`
const $ = (s) => app.querySelector(s), input = $('.wl-top input'), clearBtn = $('.wl-clear'), fbtn = $('.wl-fbtn'), tags = $('.wl-tags'), body = $('.wl-body')
const list = scrollView()
body.append(list.el)

// ── the records ───────────────────────────────────────────────────────────────────────────────────────────────────
let PROJECTS = [], IDS = [], FLEETS = new Set(), COLOR = [], ITEMS = [], SUM = [], exported = ''
/** take an export: one item per fleet run and per agent run, newest first, each with the text a search looks in */
function take(w) {
  exported = w.exported; PROJECTS = w.projects ?? []; IDS = w.ids ?? []; FLEETS = new Set((w.fleets ?? []).map((f) => f.p)); COLOR = projectColors(w).color
  const fleets = (w.fleets ?? []).map((f) => ({ k: 'fleet', id: f.id, key: `fleet:${f.id}`, p: f.p, a: f.a, b: f.b, open: !!f.open, title: null, sub: [count(f.feats.length, 'feature'), ...(f.between ? ['between runs'] : [])], feats: f.feats, text: `${PROJECTS[f.p]} fleet run ${f.feats.join(' ')} ${f.feats.map(words).join(' ')}`.toLowerCase() }))
  // a headless run inside a fleet run of its project, for a feature of that run, is a slice of it: not a row
  const slice = (u) => fleets.some((f) => f.p === u.p && u.a < f.b + GAP && u.b > f.a - GAP && (!u.feature || f.feats.includes(u.feature)))
  const top = (w.units ?? []).filter((u) => isWork(u) && u.k !== 'agent' && !(u.k === 'run' && slice(u))).sort((x, y) => x.a - y.a) // an agent sent out by a run is a task of it: not a row
  // what is left of the headless runs: joined, per feature, into the agent run they were
  const units = [], open = new Map()
  for (const u of top) {
    const key = u.k === 'run' ? `${u.p}:${u.feature ?? ''}` : u.id ? `s:${u.id}` : null, last = key && open.get(key) // a session's stretches of work close together are one row too
    if (last && u.a <= last.b + GAP) { last.b = Math.max(last.b, u.b); last.n++; if (u.id && !last.ids.includes(u.id)) last.ids.push(u.id); continue }
    const it = { k: u.k, ids: u.id ? [u.id] : [], key: `${u.k}:${u.id ?? ''}:${u.a}`, p: u.p, a: u.a, b: Math.max(u.b, u.a + 30000), n: 1, title: u.feature ? words(u.feature) : u.title || (u.k === 'run' ? 'Agent run' : 'Session'), sub: [kindName[u.k]], feats: null, text: `${PROJECTS[u.p]} ${kindName[u.k]} ${u.feature ?? ''} ${u.feature ? words(u.feature) : ''} ${u.title ?? ''}`.toLowerCase() }
    units.push(it); if (key) open.set(key, it)
  }
  ITEMS = units.concat(fleets).sort((x, y) => y.a - x.a)
  SEL = (SELKEY && ITEMS.find((it) => it.key === SELKEY)) ?? chosenRun() // the same one, in the records as they now are
  if (!LINK.length) also()
  // opened from a link to one run (?run= in the dashboard's address): go to it, once the records are in
  if (LINK.length) { const [it, ...rest] = LINK.map((k) => ITEMS.find((x) => x.key === k)).filter(Boolean); LINK = []; if (it) { SEL = it; SELKEY = it.key; apply(); go(it, rest); return requestAnimationFrame(() => reveal(SHOWN.indexOf(it))) } }
  apply()
}

// ── what is on show ───────────────────────────────────────────────────────────────────────────────────────────────
let LINK = (() => { try { return store.shared && window.parent !== window ? new URLSearchParams(window.parent.location.search).getAll('run') : [] } catch { return [] } })()
let MORE = new Set() // the keys of those picked besides SEL, the one picked last
let Q = '', SHOWN = [], SEL = null, SELKEY = null, WINDOW = [] // WINDOW: the items there are to choose from (before now, inside the limit) · SHOWN: those the search and filters leave
const blank = () => ({ kinds: new Set(), projects: new Set(), when: new Set() }) // nothing chosen in a group: all of it · when: NOW what is running, or the last so many days — several: what all of them take
const NOW = -1, QUIET = 5 * 60000
const WHEN = [[NOW, 'Running now'], [0, 'Any time'], [1, 'Last 24 hours'], [7, 'Last 7 days']]
/** is it running? A fleet run says so itself; an agent run or a session is, while its last work is no older than five minutes */
const going = (it, T) => it.open || it.b > T || (it.k !== 'fleet' && T - it.b < QUIET)
const copy = (f) => ({ kinds: new Set(f.kinds), projects: new Set(f.projects), when: new Set(f.when) })
const chosen = (f) => f.kinds.size + f.projects.size + f.when.size
const whens = (v) => new Set((Array.isArray(v) ? v : v ? [v] : []).filter((d) => WHEN.some(([x]) => x === d && x))) // as kept: a list — or, from before there could be several, one number
let PICK = { ...blank(), when: new Set([NOW, 1]) } // the list opens on what is running now, of the last day — fleet runs, agent runs, sessions; its tags, or Clear, show the rest
// On a grid that keeps things (lib/gridview.js) the filters are kept, and the list opens as it was left. Projects are
// kept by name: their numbers change from one reading of the records to the next.
const MEMORY = (() => { try { return window.frameElement?.memory ?? null } catch { return null } })()
let wanted = MEMORY?.data?.projects ?? null // the names kept, until the records are in and they can be found
if (MEMORY?.data) PICK = { kinds: new Set(MEMORY.data.kinds ?? []), projects: new Set(), when: whens(MEMORY.data.when) }
let remembered = MEMORY?.data ? JSON.stringify(MEMORY.data) : null // null: it opens as it comes, which is nothing to keep
function remember() {
  if (!MEMORY) return
  const data = { kinds: [...PICK.kinds], projects: [...PICK.projects].map((p) => PROJECTS[p]).filter(Boolean), when: [...PICK.when] }
  if (remembered === null) { remembered = JSON.stringify(data); return }
  if (JSON.stringify(data) !== remembered) { remembered = JSON.stringify(data); MEMORY.save(data) }
}
/** the items of the window a set of filters and the search leave */
const pass = (f) => { const T = now(), days = Math.max(0, ...f.when), since = T - days * DAY, live = f.when.has(NOW), words = Q.toLowerCase().split(/\s+/).filter(Boolean); return WINDOW.filter((it) => (!f.kinds.size || f.kinds.has(it.k)) && (!f.projects.size || f.projects.has(it.p)) && (it === SEL || MORE.has(it.key) || ((!days || it.b >= since) && (!live || going(it, T)))) && words.every((wd) => it.text.includes(wd))) }
function apply() {
  if (wanted && PROJECTS.length) { PICK.projects = new Set(wanted.map((n) => PROJECTS.indexOf(n)).filter((p) => p >= 0)); wanted = null }
  if (!wanted) remember()
  const T = now(), lo = LIMIT ? T - LIMIT : -Infinity
  WINDOW = ITEMS.filter((it) => it.a < T && it.b >= lo)
  WINDOW = WINDOW.filter((it) => going(it, T)).concat(WINDOW.filter((it) => !going(it, T))) // what is still going leads, whenever it began
  SHOWN = pass(PICK)
  // what there is of each project, for the filter: fleet runs and their time, agent runs and theirs
  SUM = PROJECTS.map((name, p) => ({ p, name, fleets: 0, fleetMs: 0, runs: 0, sessions: 0, ms: 0 }))
  for (const it of WINDOW) { const s = SUM[it.p], ms = Math.min(it.b, T) - it.a; s.ms += ms; if (it.k === 'fleet') { s.fleets++; s.fleetMs += ms } else if (it.k === 'run') s.runs++; else s.sessions++ }
  const n = chosen(PICK)
  $('.wl-count .n').textContent = SHOWN.length === WINDOW.length ? count(WINDOW.length, 'run') : `${SHOWN.length.toLocaleString('en-US')} of ${count(WINDOW.length, 'run')}`
  fbtn.classList.toggle('on', n > 0); fbtn.querySelector('b').textContent = n || ''
  clearBtn.hidden = !Q
  tags.innerHTML = [...PICK.kinds].map((k) => `<span class=wl-tag><span>${kindName[k]}</span><button data-kind="${k}" tabindex=-1 title="remove">${ICON.x}</button></span>`).join('')
    + [...PICK.projects].map((p) => `<span class=wl-tag><i style="background:${COLOR[p]}"></i><span>${esc(PROJECTS[p])}</span><button data-project="${p}" tabindex=-1 title="remove">${ICON.x}</button></span>`).join('')
    + WHEN.filter(([d]) => PICK.when.has(d)).map(([d, name]) => `<span class=wl-tag><span>${name.toLowerCase()}</span><button data-when="${d}" tabindex=-1 title="remove">${ICON.x}</button></span>`).join('')
    + (n ? '<button class=wl-link data-do=clear tabindex=-1>Clear</button>' : '')
  list.content.style.height = SHOWN.length * ROW + 'px'
  drawn = ''; rows(); if (modal.open) modal.update()
}

// ── the list: only the rows on screen ─────────────────────────────────────────────────────────────────────────────
let drawn = ''
/** a past run's day, short: 12/15 — or, for one of today, the time it began */
const day = (it) => { const d = new Date(it.a); return fmtDay(now()) === fmtDay(it.a) ? fmtClock(it.a) : `${d.getMonth() + 1}/${d.getDate()}` }
/** how long it took, short: 25m · 1.5h · 2.1d */
const took = (ms) => (ms >= DAY ? `${+(ms / DAY).toFixed(1)}d` : ms >= HOUR ? `${+(ms / HOUR).toFixed(1)}h` : `${Math.max(1, Math.round(ms / 60000))}m`)
const when = (it) => { const today = fmtDay(now()) === fmtDay(it.a); return today ? fmtClock(it.a) : `${fmtDay(it.a)} · ${fmtClock(it.a)}` }
/** a fleet run is named by its features — the one the search found first, so it is on show */
function title(it) {
  if (!it.feats) return it.title
  const asked = Q.toLowerCase().split(/\s+/).filter(Boolean), hit = asked.length ? it.feats.filter((f) => asked.some((wd) => `${f} ${words(f)}`.toLowerCase().includes(wd))) : []
  return hit.concat(it.feats.filter((f) => !hit.includes(f))).map(words).join(', ')
}
/** how long a run still going has been going, as a clock that counts up: 00:23:41 */
const since = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
setInterval(() => { const T = now(); for (const el of list.content.querySelectorAll('.wl-up')) el.textContent = since(T - el.dataset.a) }, 1000)
function rows() {
  const top = list.viewport.scrollTop, h = list.viewport.clientHeight, i0 = Math.max(0, Math.floor(top / ROW) - 4), i1 = Math.min(SHOWN.length, Math.ceil((top + h) / ROW) + 4), key = `${i0}:${i1}:${SHOWN.length}`
  if (key === drawn) return
  drawn = key
  if (!SHOWN.length) { list.content.innerHTML = `<div class=wl-none>${!WINDOW.length ? 'No work on record here.' : PICK.when.size && !Q && chosen(PICK) === PICK.when.size ? (PICK.when.has(NOW) && PICK.when.size === 1 ? 'Nothing is running now.' : 'Nothing running, and no work in that time.') + '<br>Remove the tags above to see past work.' : 'Nothing matches.'}</div>`; return }
  const T = now()
  let s = ''
  for (let i = i0; i < i1; i++) {
    // two lines: what it is and whose on the left; on the right, when — a run still going its clock over what it is
    // (1 feature), a past one its day over how long it took
    const it = SHOWN[i], on = going(it, T), over = (it === SEL || MORE.has(it.key)) && !on && PICK.when.has(NOW), what = it.sub.join(' · '), full = `${what} · started ${when(it)} · ${on ? 'still going' : `took ${dur(it.b - it.a)}`}${store.shared ? ` · ${CMD}click to pick several` : ''}`
    s += `<div class="wl-row${it.k === 'fleet' ? ' fleet' : ''}${it === SEL || MORE.has(it.key) ? ' sel' : ''}${over ? ' over' : ''}" data-i=${i} style="top:${i * ROW}px" title="${esc(full)}"><i style="background:${COLOR[it.p]}"></i><div class=wl-a><b>${esc(title(it))}</b>${on ? `<span class=wl-up data-a=${it.a}>${since(T - it.a)}</span>` : `<span>${over ? 'done · ' : ''}${day(it)}</span>`}</div><div class=wl-b><em>${esc(PROJECTS[it.p])}</em><span>${on ? esc(what) : took(it.b - it.a)}</span></div></div>`
  }
  list.content.innerHTML = s
}
list.viewport.addEventListener('scroll', rows, { passive: true })
new ResizeObserver(() => { drawn = ''; rows() }).observe(list.viewport)

/** the item the dashboard says is picked (store.context.run), if it is in the records */
function chosenRun() {
  const r = store.shared ? store.context.run : null
  if (!r) return null
  const it = itemOf(r)
  if (it) SELKEY = it.key
  return it ?? null
}
const CMD = /Mac/.test(navigator.platform) ? '⌘-' : 'Ctrl-'
const asRun = (it) => (it.k === 'fleet' ? { kind: 'fleet', id: it.id } : { kind: it.k, ids: it.ids, at: it.a })
const itemOf = (r) => (r.kind === 'fleet' ? ITEMS.find((x) => x.k === 'fleet' && x.id === r.id) : ITEMS.find((x) => x.k !== 'fleet' && x.a === r.at && x.ids.some((id) => r.ids?.includes(id))) ?? ITEMS.find((x) => x.k !== 'fleet' && x.ids.some((id) => r.ids?.includes(id))))
/** the others the dashboard says are picked */
function also() { MORE = new Set(store.shared ? store.context.runs.slice(1).map((r) => itemOf(r)?.key).filter((k) => k && k !== SELKEY) : []) }
/** with ⌘ (or Ctrl): one more, or, when it is picked already, one less — the last one stays */
function toggle(it) {
  const others = [...MORE].map((k) => ITEMS.find((x) => x.key === k)).filter(Boolean)
  if (it === SEL) return others.length ? go(others[0], others.slice(1)) : undefined
  if (!MORE.has(it.key)) return go(it, SEL ? [SEL, ...others] : others)
  MORE.delete(it.key); drawn = ''; rows()
  store.setFocus({ more: others.filter((x) => x !== it).map(asRun) })
}
/** to a run: the grid's clock goes to its middle, the timelines' window round it — and every view follows the clock */
function go(it, more = []) {
  SEL = it; SELKEY = it.key; MORE = new Set(store.shared ? more.map((x) => x.key) : []); drawn = ''; rows()
  if (!store.shared) return
  // Still going: to now, where it is. And a dashboard that is live stays live when what is picked reaches the present
  // or nearly — a session between two turns is not "going", but it is not the past either; only a run that ended a
  // while ago takes the clock back to itself.
  const wasLive = store.playing && store.pace === 1 && store.viewEnd == null && store.live() - store.now() < 5000
  if (it.open || (wasLive && it.b >= store.live() - HOUR)) { store.look(null); store.seek(store.live()) } else {
    const m = it.a + (Math.min(it.b, now()) - it.a) / 2, end = Math.min(it.b + HOUR / 2, m + (store.viewSpan ?? 12 * HOUR) / 2)
    store.look(end >= store.live() - 60000 ? null : end)
    store.seek(m)
  }
  // and the dashboard looks at that run's project: the views of one project's fleet load it (a project no fleet has run in has nothing for them to show)
  // and what was picked, by kind: a panel that shows a run draws a fleet run or a session as that kind is drawn (scenes/23-run.js)
  const run = asRun(it), picks = { run, more: more.map(asRun) }
  if (FLEETS.has(it.p) && IDS[it.p]) store.setFocus({ project: IDS[it.p], fleetRun: it.k === 'fleet' ? it.id ?? null : store.focus?.fleetRun ?? null, ...picks })
  else store.setFocus(picks)
}
list.content.addEventListener('click', (e) => { const r = e.target.closest('.wl-row'); if (r) (store.shared && (e.metaKey || e.ctrlKey) ? toggle : go)(SHOWN[+r.dataset.i]) })
// what was running and has stopped leaves the list of what is running, with no news from the records needed
setInterval(() => { if (PICK.when.size && ITEMS.length && !document.querySelector('.wl-modal, .fm')) apply() }, 30000)
/** bring a row on screen */
const reveal = (i) => { const top = i * ROW, v = list.viewport; if (top < v.scrollTop) v.scrollTop = top; else if (top + ROW > v.scrollTop + v.clientHeight) v.scrollTop = top + ROW - v.clientHeight }

// ── search ────────────────────────────────────────────────────────────────────────────────────────────────────────
input.addEventListener('input', () => { Q = input.value; list.viewport.scrollTop = 0; apply() })
clearBtn.addEventListener('click', (e) => { e.preventDefault(); input.value = Q = ''; apply(); input.focus() })
input.addEventListener('keydown', (e) => { // down and up walk the list from the field; Enter goes to the marked row, or the first
  if (e.key === 'Escape') { input.value = Q = ''; return apply() }
  if (!SHOWN.length || !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return
  e.preventDefault()
  const at = SHOWN.indexOf(SEL)
  if (e.key === 'Enter') return go(SHOWN[Math.max(0, at)])
  const to = Math.max(0, Math.min(SHOWN.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))
  SEL = SHOWN[to]; reveal(to); drawn = ''; rows()
})

// ── the filter modal ──────────────────────────────────────────────────────────────────────────────────────────────
// It opens under the filter button, over a scrim, 520px wide — over the whole grid, not in
// this panel. One row: a search over the filters, Clear all, Show n runs. Then sections that fold, each with how many
// of its filters are chosen. What is chosen is a draft: Show applies it; the scrim, Escape and the button discard it.
const MODAL_CSS = SV_CSS + `
  * { box-sizing: border-box; }
  button { all: unset; cursor: pointer; box-sizing: border-box; }
  svg { width: 14px; height: 14px; display: block; flex: none; }
  /* shown and hidden with a short fade; the panel also settles down from just under the button (class .in, set when it opens and taken off when it closes) */
  .scrim { position: absolute; inset: 0; background: rgba(4, 6, 10, .55); opacity: 0; transition: opacity .16s ease-out; }
  .fm { opacity: 0; transform: translateY(-6px) scale(.985); transform-origin: 0 0; transition: opacity .16s ease-out, transform .18s cubic-bezier(.2, .8, .2, 1); }
  .in.scrim { opacity: 1; }
  .in.fm { opacity: 1; transform: none; }
  @media (prefers-reduced-motion: reduce) { .scrim, .fm { transition: none; } }
  .fm { position: absolute; display: flex; flex-direction: column; border: 1px solid rgba(255, 255, 255, .16); border-radius: 10px; background: #0b0f17; box-shadow: 0 18px 60px rgba(0, 0, 0, .6); overflow: hidden; user-select: none; -webkit-user-select: none; }
  .bar { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; align-items: center; padding: 14px; border-bottom: 1px solid rgba(255, 255, 255, .1); }
  .box { min-width: 0; display: flex; align-items: center; gap: 7px; height: 30px; padding: 0 8px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; color: #8d97a8; cursor: text; transition: border-color .12s; }
  .box:hover { border-color: rgba(255, 255, 255, .26); }
  .box:focus-within { border-color: rgba(255, 255, 255, .55); }
  .box input { flex: 1 1 0; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: transparent; color: #e8ecf2; font: inherit; }
  .box input::placeholder { color: #8d97a8; opacity: .75; }
  .box input::-webkit-search-cancel-button { appearance: none; }
  .btn { height: 30px; padding: 0 12px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; font-weight: 600; line-height: 28px; white-space: nowrap; }
  .btn:hover { border-color: rgba(255, 255, 255, .3); }
  .btn.go { border-color: #e8ecf2; background: #e8ecf2; color: #06080c; }
  .btn.go:hover { background: #fff; }
  section { transition: background-color .12s; }
  section:hover { background: rgba(255, 255, 255, .025); }
  section + section { border-top: 1px solid rgba(255, 255, 255, .1); }
  section[hidden] { display: none; }
  .fold { display: flex; align-items: center; gap: 8px; width: 100%; padding: 14px; color: #c3cbd8; font-size: 14px; font-weight: 600; line-height: 20px; }
  .fold[aria-expanded=true], section:hover .fold { color: #fff; }
  .fold em { font-style: normal; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: rgba(255, 255, 255, .12); color: #e8ecf2; font-size: 10.5px; font-weight: 600; line-height: 16px; text-align: center; }
  .fold em:empty { display: none; }
  .fold svg { margin-left: auto; color: #6d778a; transition: transform .15s; }
  .fold[aria-expanded=true] svg { transform: rotate(180deg); }
  .content { padding: 0 14px 14px; }
  .fold[aria-expanded=false] + .content { display: none; }
  .chips, .tabs { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 9px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; color: #aab3c2; white-space: nowrap; }
  .chip:hover { color: #fff; border-color: rgba(255, 255, 255, .3); }
  .chip.on { color: #fff; background: rgba(255, 255, 255, .12); border-color: rgba(255, 255, 255, .45); }
  .chip em { font-style: normal; font-size: 11px; opacity: .7; font-variant-numeric: tabular-nums; }
  .tabs { margin-bottom: 8px; }
  .content > .box { margin-bottom: 6px; }
  .plist { display: flex; flex-direction: column; }
  .proj { display: grid; grid-template-columns: 26px minmax(0, 1fr) 16px; column-gap: 10px; align-items: center; width: 100%; height: 44px; padding: 0 10px 0 2px; border-radius: 6px; }
  .proj:hover { background: rgba(255, 255, 255, .05); }
  .proj > i { display: grid; place-content: center; width: 26px; height: 26px; border-radius: 6px; color: #06080c; font-style: normal; font-size: 10px; font-weight: 700; letter-spacing: .02em; }
  .proj b { display: block; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .proj small { display: block; margin-top: 2px; color: #8d97a8; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .proj u { display: grid; place-content: center; width: 16px; height: 16px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 4px; text-decoration: none; }
  .proj u svg { width: 11px; height: 11px; opacity: 0; color: #06080c; }
  .proj.on u { border-color: #e8ecf2; background: #e8ecf2; }
  .proj.on u svg { opacity: 1; }
  .seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 2px; padding: 2px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; }
  .seg button { height: 26px; border-radius: 6px; color: #aab3c2; text-align: center; white-space: nowrap; }
  .seg button:hover { color: #fff; }
  .seg button.on { background: #e8ecf2; color: #06080c; font-weight: 600; }
  .none { padding: 14px; color: #8d97a8; }
`
const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5l6 6 6-6"/></svg>'
const code = (name) => { const parts = name.split(/[^a-zA-Z0-9]+/).filter(Boolean); return (parts.length > 1 ? parts.map((x) => x[0]).join('') : name).slice(0, 3).toUpperCase() }
const PROW = 44, PMAX = 6.5 // a project's row, and how many are on show before its list scrolls
const SECTIONS = [
  { key: 'kind', title: 'Kind of work', words: () => KINDS.map(([, n]) => n), open: true },
  { key: 'projects', title: 'Projects', words: () => PROJECTS, open: true },
  { key: 'when', title: 'When', words: () => WHEN.map(([, n]) => n).concat('time', 'date', 'recent'), open: false },
]
const modal = (() => {
  let layer = null, hiding = 0, DRAFT = blank(), find = '', pfind = '', ptab = 'all', folds = {}
  const outer = scrollView(), inner = scrollView()
  const $m = (s) => layer.root.querySelector(s)
  function make() {
    layer = floatLayer(MODAL_CSS)
    const wrap = document.createElement('div')
    wrap.innerHTML = `<div class=scrim></div><div class=fm role=dialog aria-label="Filters">
      <div class=bar><label class=box>${ICON.search}<input class=find type=search placeholder="Search all filters" spellcheck=false autocomplete=off aria-label="Search all filters"></label><button class=btn data-do=clear>Clear all</button><button class="btn go" data-do=apply></button></div>
    </div>`
    layer.root.append(...wrap.children)
    $m('.fm').append(outer.el)
    outer.content.innerHTML = SECTIONS.map((s) => `<section data-s="${s.key}"><button class=fold data-fold="${s.key}"><span>${s.title}</span><em></em>${CHEVRON}</button><div class=content></div></section>`).join('') + '<div class=none hidden>No filters match</div>'
    const sec = (k) => outer.content.querySelector(`[data-s="${k}"] .content`)
    sec('kind').innerHTML = '<div class=chips></div>'
    sec('projects').innerHTML = `<div class=tabs></div><label class=box>${ICON.search}<input class=pfind type=search placeholder="Search projects" spellcheck=false autocomplete=off aria-label="Search projects"></label><div class=plist></div>`
    sec('projects').querySelector('.plist').append(inner.el)
    sec('when').innerHTML = '<div class=seg></div>'
    $m('.scrim').addEventListener('pointerdown', () => close())
    $m('.find').addEventListener('input', (e) => { find = e.target.value.trim().toLowerCase(); update() })
    $m('.pfind').addEventListener('input', (e) => { pfind = e.target.value.trim().toLowerCase(); inner.viewport.scrollTop = 0; update() })
    layer.root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') done() })
    layer.root.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) return
      const d = b.dataset
      if (d.do === 'apply') return done()
      if (d.do === 'clear') DRAFT = blank()
      else if (d.fold) { if (!find) folds[d.fold] = b.getAttribute('aria-expanded') !== 'true' }
      else if (d.kind) flip(DRAFT.kinds, d.kind)
      else if (d.project) flip(DRAFT.projects, +d.project)
      else if (d.when) { if (+d.when === 0) DRAFT.when.clear(); else { flip(DRAFT.when, +d.when); if (+d.when > 0) for (const x of [...DRAFT.when]) if (x > 0 && x !== +d.when) DRAFT.when.delete(x) } } // any time: none of them · one length of time at once, with or without what is running
      else if (d.tab) { ptab = d.tab; inner.viewport.scrollTop = 0 }
      update()
    })
  }
  /** draw what the draft is: every chip, tab, row and count — the fields keep their text and their focus */
  function update() {
    const n = Object.fromEntries(KINDS.map(([k]) => [k, 0]))
    for (const it of WINDOW) n[it.k]++
    for (const s of SECTIONS) {
      const el = outer.content.querySelector(`[data-s="${s.key}"]`), hit = !find || [s.title, ...s.words()].some((t) => t.toLowerCase().includes(find))
      el.hidden = !hit
      el.querySelector('.fold').setAttribute('aria-expanded', find ? true : folds[s.key] ?? s.open) // a match shows open while there is text; its own fold is left as it was
      el.querySelector('.fold em').textContent = (s.key === 'kind' ? DRAFT.kinds.size : s.key === 'projects' ? DRAFT.projects.size : DRAFT.when.size) || ''
    }
    outer.content.querySelector('.none').hidden = SECTIONS.some((s) => !outer.content.querySelector(`[data-s="${s.key}"]`).hidden)
    $m('.chips').innerHTML = KINDS.map(([k, name]) => `<button class="chip${DRAFT.kinds.has(k) ? ' on' : ''}" data-kind="${k}">${name}<em>${n[k].toLocaleString('en-US')}</em></button>`).join('')
    const all = SUM.filter((s) => s.fleets + s.runs + s.sessions > 0).sort((x, y) => y.ms - x.ms), tabs = [['all', 'All', all], ['fleet', 'With fleet runs', all.filter((s) => s.fleets)], ['solo', 'No fleet runs', all.filter((s) => !s.fleets)]]
    $m('.tabs').innerHTML = tabs.map(([id, name, of]) => `<button class="chip${ptab === id ? ' on' : ''}" data-tab="${id}">${name}<em>${of.length}</em></button>`).join('')
    const shown = tabs.find(([id]) => id === ptab)[2].filter((s) => !pfind || s.name.toLowerCase().includes(pfind))
    inner.el.parentNode.style.height = Math.min(shown.length || 1, PMAX) * PROW + 'px'
    inner.content.innerHTML = shown.map((s) => {
      const sub = [s.fleets ? `${count(s.fleets, 'fleet run')} · ${hours(s.fleetMs)}` : null, s.runs ? count(s.runs, 'agent run') : null, s.sessions ? count(s.sessions, 'session') : null, `${hours(s.ms)} in all`].filter(Boolean).join(' · ')
      return `<button class="proj${DRAFT.projects.has(s.p) ? ' on' : ''}" data-project="${s.p}" title="${esc(s.name)}: ${sub}"><i style="background:${COLOR[s.p]}">${esc(code(s.name))}</i><span><b>${esc(s.name)}</b><small>${sub}</small></span><u>${ICON.check}</u></button>`
    }).join('') || '<div class=none>No project by that name.</div>'
    $m('.seg').innerHTML = WHEN.map(([d, name]) => `<button class="${(d === 0 ? !DRAFT.when.size : DRAFT.when.has(d)) ? 'on' : ''}" data-when="${d}">${name}</button>`).join('')
    $m('.go').textContent = `Show ${count(pass(DRAFT).length, 'run')}`
    place(); inner.refresh(); outer.refresh()
  }
  /** under the filter button — under the tags, when there are any, so what is applied stays on show — its left edge on the panel's */
  function place() {
    const b = layer.rect(tags.childElementCount ? tags : fbtn), box = layer.rect(app.querySelector('.wl-top')), { w, h } = layer.size(), fm = $m('.fm'), width = Math.min(520, w - 16)
    fm.style.width = width + 'px'
    fm.style.left = Math.max(8, Math.min(box.left + 10, w - width - 8)) + 'px'
    fm.style.top = b.bottom + 6 + 'px'
    fm.style.maxHeight = Math.max(200, h - b.bottom - 6 - 12) + 'px'
  }
  function open() {
    if (!layer) make()
    DRAFT = copy(PICK); find = pfind = ''; ptab = 'all'; folds = {}
    $m('.find').value = $m('.pfind').value = ''
    clearTimeout(hiding); layer.show(true); api.open = true; fbtn.classList.add('open'); fbtn.setAttribute('aria-expanded', true)
    update(); outer.viewport.scrollTop = 0
    $m('.fm').getBoundingClientRect() // the start of the transition is drawn before its end is asked for
    for (const el of [$m('.scrim'), $m('.fm')]) el.classList.add('in')
    $m('.find').focus()
  }
  /** shut, the draft dropped */
  function close() {
    if (!api.open) return
    for (const el of [$m('.scrim'), $m('.fm')]) el.classList.remove('in')
    layer.host.style.pointerEvents = 'none' // the grid is back in reach at once; the layer goes when it has faded
    hiding = setTimeout(() => layer.show(false), 200); api.open = false; fbtn.classList.remove('open'); fbtn.setAttribute('aria-expanded', false) }
  /** the draft becomes what is filtered on */
  function done() { PICK = copy(DRAFT); close(); list.viewport.scrollTop = 0; apply() }
  const api = { open: false, toggle: () => (api.open ? close() : open()), update, close }
  return api
})()
const flip = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v) }
fbtn.addEventListener('click', () => modal.toggle())
addEventListener('resize', () => { if (modal.open) modal.update() }) // it stays open, put again where the button now is
// the tags under the search: a cross takes that filter off, Clear takes them all off
tags.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.do === 'clear') PICK = blank()
  else if (b.dataset.kind) PICK.kinds.delete(b.dataset.kind)
  else if (b.dataset.project) PICK.projects.delete(+b.dataset.project)
  else if ('when' in b.dataset) PICK.when.delete(+b.dataset.when)
  list.viewport.scrollTop = 0; apply()
})

take(WORK)
// The records are read again when the monitor says they have changed.
let asking = false
async function refresh() {
  if (asking || document.hidden) return
  asking = true
  const w = await data.work()
  if (w && w.exported !== exported) take(w); else apply()
  asking = false
}
data.on('work', refresh)
setInterval(() => { if (!asking && !document.hidden) apply() }, 30000) // the grid's now has moved on: runs that have started since come in
