// A dashboard, as the monitor keeps it (monitor/dashboards.mjs): a layout of panels, each a view with its options.
// This draws one — the grid (lib/gridview.js) under a thin bar — and writes back whatever is set on it:
//   · the bar: a tab for each dashboard and a "+" after the last that makes a new one; the open tab's mark renames,
//     duplicates or deletes it
//   · a panel's settings button: which view it shows, that view's options, its title, and whether it follows the
//     dashboard's focus or is pinned to one project
//   · sizes dragged to, choices made in a title bar, what a view asked to have kept: saved a moment after they change
// Another page showing the same dashboard is told of each change over the monitor's socket and takes it.
import { store } from './store.js'
import { records } from './api.js'
import { gridView } from './gridview.js'
import { select } from './select.js'
import { side } from './side.js'
import { swatch } from './swatch.js'
import { amount, offered } from './kpi.js'
import { scrollView } from './scrollview.js'
import { designer, floatbar, leave, arrive, matrix, lay, readSize, LAYOUT_ICON } from './designer.js'
import { SCENES } from './scenes.js'
import { ALL, providedBy } from './context.js'
import { GRIDS } from './grids.js'
import { GEAR, BAR, titlebar } from './titlebar.js'
// Builder's mark (logo.svg, the favicon too): a cube drawn as its edges, seen from a corner; the three edges behind it fainter
const LOGO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 12V3M12 12l-7.8 4.5M12 12l7.8 4.5" opacity=".35"/><path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M12 21v-9M12 12L4.2 7.5M12 12l7.8-4.5"/></svg>'

const ME = Math.random().toString(36).slice(2, 10) // this page, so it can tell its own changes from another's
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const call = async (method, path, body) => { try { const r = await fetch(path, { method, cache: 'no-store', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) } } catch { return { ok: false, status: 0, body: null } } }
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const parse = (t) => { try { return typeof t === 'string' ? JSON.parse(t) : t } catch { return null } }

export const TOP = 36 // px: the bar over the grid
const CSS = `
  #top { position: fixed; inset: 0 0 auto 0; height: ${TOP}px; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 0; border-bottom: 1px solid var(--rule); background: #080b11; user-select: none; -webkit-user-select: none; }
  #top button { all: unset; cursor: pointer; box-sizing: border-box; }
  #top .logo { flex: none; display: grid; place-items: center; width: ${TOP}px; height: 100%; margin-right: -8px; border-right: 1px solid var(--rule); color: var(--text); }
  #top .tabs { display: flex; align-items: stretch; height: 100%; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  #top .tabs::-webkit-scrollbar { display: none; }
  #top .tab { position: relative; display: flex; align-items: center; gap: 7px; flex: none; max-width: 220px; height: 100%; padding: 0 14px; border-right: 1px solid var(--rule); color: var(--dim); font-size: 12.5px; font-weight: 600; white-space: nowrap; }
  #top .tab > span { overflow: hidden; text-overflow: ellipsis; }
  #top .tabs.sorting, #top .tabs.sorting .tab { cursor: grabbing; user-select: none; }
  #top .tab.moving { opacity: .35; }
  #top .tab.ghost { position: fixed; z-index: 50; box-sizing: border-box; pointer-events: none; background: #1a1f29; color: var(--text); border: 1px solid #454d5c; cursor: grabbing; opacity: .9; }
  #top .tab.ghost .more { display: none; }
  #top .tabmark { position: fixed; z-index: 51; width: 2px; background: #338ced; pointer-events: none; }
  #top .tabmark[hidden] { display: none; }
  #top .tab:hover { color: var(--text); background: rgba(255, 255, 255, .04); }
  #top .tab.on { color: var(--text); background: var(--bg, #0a0d13); cursor: default; }
  #top .tab.on::after { content: ''; position: absolute; inset: auto 0 -1px 0; height: 2px; background: #e8ecf2; }
  #top .tab .more { display: grid; place-items: center; width: 18px; height: 18px; margin-right: -6px; border-radius: 5px; cursor: pointer; opacity: .6; }
  #top .tab .more::before { content: ''; width: 5px; height: 5px; margin-top: -3px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  #top .tab .more:hover, #top .tab .more.open { opacity: 1; background: rgba(255, 255, 255, .1); }
  #top .tab.add { padding: 0 13px; border-right: 0; font-size: 17px; font-weight: 400; line-height: 1; }
  /* renaming: the name itself becomes editable, in place — same letters, same width, nothing drawn round it */
  #top input { all: unset; box-sizing: content-box; field-sizing: content; min-width: 1ch; max-width: 100%; font: inherit; color: inherit; cursor: text; }
  #top .sp { flex: 1; }
  #top .link { display: flex; align-items: center; gap: 6px; color: var(--dim); }
  #top .link i { width: 6px; height: 6px; border-radius: 50%; background: #5a6475; }
  #top .link.live i { background: #00a888; }
  #top .link.polling i { background: #d28e05; }
  /* a tab's menu, drawn as a title bar's dropdown is (lib/select.js, .sel-menu.flat): square, one line round it, each
     choice a 32px row 8px in, white at 70% and full white under the pointer. Delete stands apart: a line above it, in red. */
  .dmenu { position: fixed; z-index: 60; top: ${TOP}px; left: 12px; box-sizing: border-box; min-width: 160px; max-width: 360px; padding: 0; border: 1px solid #333945; border-radius: 0; background: #06080c; display: flex; flex-direction: column; gap: 0; font-size: 12px; line-height: 16px; }
  .dmenu button { all: unset; cursor: pointer; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 8px; color: rgba(255, 255, 255, .7); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dmenu button:hover { color: #fff; background: rgba(255, 255, 255, .1); }
  .dmenu button.on { color: #06080c; background: #fff; }
  .dmenu button[disabled] { opacity: .4; pointer-events: none; }
  .dmenu hr { border: 0; border-top: 1px solid #333945; margin: 0; width: 100%; }
  .dmenu button.del, .dmenu button[data-do=ask] { color: #e5484d; }
  .dmenu button.del:hover, .dmenu button[data-do=ask]:hover { color: #ff6b70; background: rgba(229, 72, 77, .14); }
  .dmenu .ask { padding: 8px; color: #e8ecf2; line-height: 16px; white-space: normal; }
  .dmenu .row { display: flex; gap: 0; padding: 0; border-top: 1px solid #333945; }
  .dmenu .row button { flex: 1; justify-content: center; font-weight: 600; }
  .dmenu .row button + button { border-left: 1px solid #333945; }
  /* configure mode: every panel under a dark cover, with its name and a row of tools — cells as a title bar's are */
  .cfgo { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; padding: 4px 12px; box-sizing: border-box; overflow: hidden; background: rgba(6, 8, 12, .8); color: #e8ecf2; font-size: 12px; line-height: 16px; user-select: none; -webkit-user-select: none; }
  .cfgo b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .cfgo span { color: #8d97a8; white-space: nowrap; margin-top: -12px; }
  .cfgo.thin { flex-direction: row; gap: 12px; } /* a strip too low for the name over the tools: side by side */
  .cfgo.thin span { margin-top: 0; }
  .cfgt { flex: none; display: flex; border: 1px solid #333945; background: #06080c; }
  .cfgo .cfgt.cfgt button { all: unset; cursor: pointer; box-sizing: border-box; min-width: 32px; height: 32px; padding: 0 8px; display: grid; place-content: center; color: rgba(255, 255, 255, .7); font-weight: 600; white-space: nowrap; }
  .cfgo .cfgt.cfgt button + button { border-left: 1px solid #333945; }
  .cfgo .cfgt.cfgt button:hover { color: #fff; background: rgba(255, 255, 255, .1); }
  .cfgo .cfgt.cfgt button.del { color: #e5484d; }
  .cfgo .cfgt.cfgt button.del:hover { color: #ff6b70; background: rgba(229, 72, 77, .14); }
  .cfgo .cfgt.cfgt button[disabled] { opacity: .35; pointer-events: none; }
  .cfgt svg { width: 16px; height: 16px; display: block; }
  .dmenu .row button.del:hover { background: #e24d5b; color: #fff; }
  .scrim { position: fixed; inset: 0; z-index: 70; background: rgba(4, 6, 10, .55); opacity: 0; transition: opacity .16s ease-out; }
  .pm { position: fixed; z-index: 71; left: 50%; top: 12vh; width: min(480px, calc(100vw - 24px)); max-height: 76vh; display: flex; flex-direction: column; margin-left: max(-240px, calc(-50vw + 12px)); border: 1px solid rgba(255, 255, 255, .16); border-radius: 10px; background: #0b0f17; box-shadow: 0 18px 60px rgba(0, 0, 0, .6); opacity: 0; transform: translateY(-6px) scale(.985); transition: opacity .16s ease-out, transform .18s cubic-bezier(.2, .8, .2, 1); font-size: 12px; }
  .scrim.in { opacity: 1; } .pm.in { opacity: 1; transform: none; }
  @media (prefers-reduced-motion: reduce) { .scrim, .pm { transition: none; } }
  .pm button { all: unset; cursor: pointer; box-sizing: border-box; }
  .pm .bar { display: flex; align-items: center; gap: 8px; padding: 14px; border-bottom: 1px solid rgba(255, 255, 255, .1); }
  .pm .bar b { flex: 1; font-size: 14px; }
  .pm .btn { height: 30px; padding: 0 12px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; font-weight: 600; line-height: 28px; white-space: nowrap; }
  .pm .btn:hover { border-color: rgba(255, 255, 255, .3); }
  .pm .btn.go { border-color: #e8ecf2; background: #e8ecf2; color: #06080c; }
  .pm .btn.go:hover { background: #fff; }
  .pm .body { padding: 6px 14px 14px; }
  .pm h4 { margin: 14px 0 8px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #6d778a; }
  .pm .f { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 10px; align-items: center; min-height: 34px; }
  .pm .f > span { color: #aab3c2; }
  .pm .f > .sel { justify-self: start; }
  .pm .f small { grid-column: 2; margin-top: -4px; color: #6d778a; }
  .pm input[type=text], .pm input[type=number] { box-sizing: border-box; width: 100%; height: 28px; padding: 0 8px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; outline: none; background: transparent; color: #e8ecf2; font: inherit; }
  .pm input:hover { border-color: rgba(255, 255, 255, .26); } .pm input:focus { border-color: rgba(255, 255, 255, .55); }
  .pm input[aria-invalid] { border-color: #e5484d !important; }
  .pm input::placeholder { color: #6d778a; }
  .pm .q { margin: 2px 0 0; color: #6d778a; line-height: 1.4; }
  /* panel settings: wide — the views to choose from on the left (searched, each drawn small in this panel's own shape,
     the ones that suit the shape first), the one chosen on the right: how it will look, then its options */
  .pm.big { top: 5vh; width: min(1240px, calc(100vw - 48px)); height: min(820px, 90vh); max-height: none; margin-left: calc(min(1240px, 100vw - 48px) / -2); }
  .pm.big .cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); }
  .pm .vl { display: flex; flex-direction: column; min-height: 0; border-right: 1px solid rgba(255, 255, 255, .1); }
  .pm .vl .find { padding: 12px 14px 8px; display: grid; gap: 8px; }
  .pm .vl .find input { height: 32px; }
  .pm .vl .find small { color: #6d778a; }
  .pm .vl .list { padding: 4px 14px 14px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-content: start; }
  .pm .vl .none { grid-column: 1 / -1; padding: 24px 0; color: #6d778a; text-align: center; }
  .pm .vc { min-width: 0; display: flex; flex-direction: column; gap: 8px; padding: 8px; border: 1px solid rgba(255, 255, 255, .1); border-radius: 9px; }
  .pm .vc:hover { border-color: rgba(255, 255, 255, .3); }
  .pm .vc.on { border-color: #e8ecf2; background: rgba(255, 255, 255, .05); }
  .pm .vc b { font-size: 13px; }
  .pm .vc p { margin: 0; color: #8d97a8; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .pm .vc .fit { font-size: 11px; font-weight: 600; color: #6d778a; }
  .pm .vc .fit.ok { color: #4cc38a; }
  /* a view drawn for show: at the panel's own size, scaled down to fit, and not to be used — nothing in it takes a
     press, a wheel or the keyboard */
  .pm .shot { position: relative; display: grid; place-items: center; height: 132px; border-radius: 6px; background: #06080c; overflow: hidden; }
  .pm .shot > i { display: block; position: relative; overflow: hidden; outline: 1px solid rgba(255, 255, 255, .12); }
  .pm .shot iframe { position: absolute; left: 0; top: 0; border: 0; transform-origin: 0 0; pointer-events: none; }
  .pm .pv { display: flex; flex-direction: column; min-height: 0; }
  .pm .pv .shot { flex: none; height: 44%; margin: 14px 14px 0; border-radius: 8px; }
  .pm .pv .cap { margin: 8px 14px 0; display: flex; gap: 8px; color: #6d778a; }
  .pm .pv .cap b { color: #e8ecf2; font-size: 13px; }
  .pm .pv .cap i { flex: 1; }
  .pm .pv .pickone { margin: auto; color: #6d778a; }
  .pm .btn[disabled] { opacity: .4; pointer-events: none; }
  .pm .err { color: #ff8a94; padding: 0 14px 12px; }
`

export async function dashboard(root, top) {
  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`)
  const list = (await call('GET', '/api/dashboards')).body
  if (!list?.length) { root.innerHTML = '<p style="padding:24px;line-height:1.6;color:#8d97a8">The monitor is not answering. Start it with <b style="color:#e8ecf2">npm run dev:all</b>, then load this page again.</p>'; return }
  const want = /^\/d\/([\w-]+)/.exec(location.pathname)?.[1], id = list.some((d) => d.id === want) ? want : list[0].id
  if (want && want !== id) history.replaceState(null, '', '/')
  const d = (await call('GET', `/api/dashboards/${id}`)).body
  let rev = d.rev, title = d.title
  document.title = `${title} · Builder`

  // the layout as the grid draws it: each leaf carries its panel
  const leaf = (p) => (p ? { id: p.id, m: p.viz, params: p.config ?? {}, title: p.title, tags: p.tags, picks: p.picks, memory: p.memory, pin: p.pin, fixed: p.fixed, clear: p.clear, bare: p.bare, live: p.live } : { m: '?' })
  const tied = (n) => (n.ties?.some(Boolean) ? { ties: n.ties } : null) // lines of this split held to other lines (lib/gridview.js)
  const grow = (n) => (n.split ? { split: n.split, sizes: n.sizes, parts: n.parts.map(grow), ...(n.fixed ? { fixed: n.fixed } : null), ...tied(n) } : leaf(d.panels[n.panel]))
  const shrink = (n) => (n.split ? { split: n.split, sizes: n.sizes, parts: n.parts.map(shrink), ...(n.fixed ? { fixed: n.fixed } : null), ...tied(n) } : { panel: n.id })
  const leaves = (n, out = []) => { if (n.split) n.parts.forEach((p) => leaves(p, out)); else out.push(n); return out }
  const blank = !d.layout?.split && !d.layout?.panel // no layout yet: a dashboard just added, still to be designed
  matrix(root) // the points behind everything: seen through empty panels, and the drawing board's own
  const designing = !blank && new URLSearchParams(location.search).has('design') // ?design: this dashboard's layout back on the drawing board
  const tree = blank ? { split: 'row', sizes: [], parts: [] } : grow(d.layout)
  let known = JSON.stringify(d.layout)

  // one clock for every panel, the real one; and one thing looked at (store.context): what was picked last, where a
  // panel can pick — kept with the dashboard, or with none kept the project whose fleet is running now — else everything
  const provide = () => store.setProvided(providedBy(leaves(tree).map((c) => c.m), SCENES))
  provide()
  store.setTime(Date.now(), 1)
  const projects = (await call('GET', '/api/projects')).body ?? []
  let focus = d.focus?.project && projects.some((p) => p.id === d.focus.project) ? d.focus : null
  const at = (await call('GET', '/api/focus')).body ?? {}
  focus ??= { project: at.project ?? null, fleetRun: null }
  store.setFocus({ project: focus.project, fleetRun: focus.fleetRun ?? null, run: d.focus?.run ?? null, more: d.focus?.more ?? [], seen: d.focus?.seen ?? null })
  // A fleet run that starts is looked at, at once and with no reload of the page: the dashboard moves to it the first
  // time it hears of it (`seen` is the last one it moved to — so picking other work afterwards is not undone).
  const follow = (running) => { if (running?.id && running.id !== store.focus.seen && projects.some((p) => p.id === running.project)) store.setFocus({ project: running.project, fleetRun: running.id, run: { kind: 'fleet', id: running.id }, seen: running.id }) }
  // What is picked in the work list is in the address — ?run=fleet:<fleet run> · session:<session>:<when> · run:<agent
  // run>:<when>, once for each — so the address can be copied and opens on the same thing (the work list reads it: scenes/21-worklist.js).
  const linked = new URLSearchParams(location.search).get('run')
  if (linked) store.setFocus({ seen: at.running?.id ?? store.focus.seen }) // a link is to what it names: a fleet running now does not take its place
  else follow(at.running)
  const linkOf = (r) => (!r ? null : r.kind === 'fleet' ? `fleet:${r.id}` : `${r.kind}:${r.ids?.[0] ?? ''}:${r.at ?? ''}`)
  const address = (l) => { const u = new URL(location.href); u.searchParams.delete('run'); for (const r of l) u.searchParams.append('run', linkOf(r)); if (u.href !== location.href) history.replaceState(null, '', u) }
  if (!linked || !store.provided.length) address(store.context.runs)
  store.mobx.reaction(() => store.context.runs.map(linkOf).join(), () => address(store.context.runs))
  records.on('work', async () => {
    const r = await call('GET', '/api/focus')
    if (r.ok && r.body?.running && !projects.some((p) => p.id === r.body.running.project)) projects.push(...((await call('GET', '/api/projects')).body ?? []).filter((p) => !projects.some((x) => x.id === p.id))) // a project first heard of with this run
    if (r.ok) follow(r.body?.running)
  })

  // ── saving: a moment after the last change, so a drag or a run of choices is one write ──
  const waits = new Map()
  const later = (key, make) => { clearTimeout(waits.get(key)?.timer); waits.set(key, { make, timer: setTimeout(() => { waits.delete(key); const w = make(); send(w.path, w.body) }, 400) }) }
  let chain = Promise.resolve()
  const send = (path, body) => (chain = chain.then(async () => {
    const mine = path.includes('/dashboards/'), r = await call('PATCH', path, mine ? { ...body, rev } : body)
    if (mine && r.ok) rev = r.body.rev
    else if (mine && r.status === 409) location.reload() // changed elsewhere since this page read it: take that
  }))
  const dash = (body) => ({ path: `/api/dashboards/${id}`, body: { ...body, by: ME } })
  const changed = (what, node) => {
    if (what === 'sizes') later('layout', () => { const layout = shrink(tree); known = JSON.stringify(layout); return dash({ layout }) })
    else if (node.id) later(`${what}:${node.id}`, () => ({ path: `/api/panels/${node.id}`, body: { [what]: node[what] ?? null, by: ME } }))
  }
  store.mobx.reaction(() => store.focus, (f) => later('focus', () => dash({ focus: { project: f.project, fleetRun: f.fleetRun ?? null, run: f.run ?? null, more: f.more ?? [], seen: f.seen ?? null } })))
  // leaving with a change not yet written: it is sent on the way out
  addEventListener('pagehide', () => { for (const [, w] of waits) { clearTimeout(w.timer); const x = w.make(); navigator.sendBeacon?.(x.path, new Blob([JSON.stringify(x.path.includes('/dashboards/') ? { ...x.body, rev } : x.body)], { type: 'application/json' })) } waits.clear() })

  const grid = blank || designing ? null : gridView(root, tree, { changed, settings: (c) => panelSettings(c) })
  // a dashboard with no layout opens on the designer (lib/designer.js): a layout is picked or drawn, and it becomes
  // the dashboard's — every panel empty until a view is chosen for it
  // a dashboard still being put together — a panel of it has no view yet — keeps the tools at hand: the same floating
  // bar the designer has, its layout editor off; pressing it goes back to the drawing board
  // Hide puts the bar away for this dashboard — a panel may be left empty on purpose — until its layout is edited
  // again; the way back to the editor is then the dashboard's own menu (Edit layout).
  const DONE = `builder.designer.done:${id}`, put = (v) => { try { v ? localStorage.setItem(DONE, '1') : localStorage.removeItem(DONE) } catch { /* not kept */ } }
  const putAway = (() => { try { return !!localStorage.getItem(DONE) } catch { return false } })()
  if (designing) put(false)
  if (grid && !putAway && leaves(tree).some((c) => c.m === 'empty')) {
    const fb = floatbar(root, `<button data-do=design title="the layout editor: move, add or join panels">${LAYOUT_ICON}Layout</button><i class=sep></i><button data-do=away title="put this bar away — Edit layout in the dashboard's menu brings the editor back">Hide</button>`, 'builder.designer.bar')
    fb.addEventListener('click', (e) => {
      if (e.target.closest('[data-do=design]')) leave(root, () => { location.href = `/d/${id}?design` })
      else if (e.target.closest('[data-do=away]')) { put(true); fb.remove() }
    })
  } else if (grid) arrive(root) // out of the layout editor with every panel filled: no bar, the views still come in
  if (designing) {
    const name = (p) => (p?.viz && p.viz !== 'empty' ? p.title || SCENES.find((x) => x.id === p.viz)?.title || p.viz : null)
    const board = (n) => (n.split ? { split: n.split, sizes: [...n.sizes], parts: n.parts.map(board), ...(n.fixed ? { fixed: n.fixed } : null) } : { panel: n.panel, name: name(d.panels[n.panel]), ...(d.panels[n.panel]?.fixed ? { fixed: d.panels[n.panel].fixed } : null) })
    const back = () => leave(root, () => location.replace(`/d/${id}`))
    designer(root, { start: board(d.layout), cancel: back, done: async (layout) => { const r = await call('PATCH', `/api/dashboards/${id}`, { layout, rev, by: ME }); if (r.ok || r.status === 409) back() } })
  }
  // a new dashboard can also be one of the ready-made ones that ship with Builder (lib/grids.js): the monitor plants it,
  // panels, views and settings. For its picture, sizes held in pixels are brought down to the picture's scale.
  const mini = (n, kind = 'row') => (n.split ? { split: n.split, sizes: n.sizes, parts: n.parts.map((p) => mini(p, n.split)), ...(n.fixed ? { fixed: n.fixed * (kind === 'row' ? 132 / 1600 : 82 / 960) } : null) } : n.fixed ? { fixed: n.fixed * (kind === 'row' ? 132 / 1600 : 82 / 960) } : {})
  if (blank) designer(root, {
    presets: GRIDS.map((g) => ({ id: g.id, name: g.title, note: g.about, tree: mini(g.layout) })),
    preset: async (pid) => { const r = await call('PATCH', `/api/dashboards/${id}`, { preset: pid, rev, by: ME }); if (r.ok || r.status === 409) location.reload() },
    done: async (layout) => { const r = await call('PATCH', `/api/dashboards/${id}`, { layout, rev, by: ME }); if (r.ok || r.status === 409) location.reload() },
  })

  // ── another page changed this dashboard: take it ──
  records.on(`dashboard:${id}`, (m) => {
    if (!m || m.data?.by === ME) return
    if (m.entity === 'dashboard') {
      if (m.op === 'del') return location.replace('/')
      rev = m.data.rev
      if (m.data.title !== title || JSON.stringify(parse(m.data.layout)) !== known) location.reload()
    } else if (m.entity === 'panel' && m.op === 'put') {
      const c = leaves(tree).find((x) => x.id === m.id)
      if (!c) return
      if (m.data.viz !== c.m || !same(parse(m.data.config), c.params) || (m.data.title ?? null) !== (c.title ?? null) || (m.data.pin_project_id ?? null) !== (c.pin ?? null)) return location.reload()
      c.picks = parse(m.data.picks); c.memory = parse(m.data.memory) // what was chosen there is what is kept: a later write from here does not undo it
    }
  })

  // ── the bar: a tab for each dashboard, and a "+" after the last one that makes another ──
  // The tab of the dashboard on show carries a small mark that opens what can be done with it (rename, duplicate,
  // delete); double-clicking its name renames it too.
  top.innerHTML = `<a class=logo href="/" title="Builder" aria-label="Builder">${LOGO}</a><nav class=tabs role=tablist></nav><i class=sp></i><span class=link title="how this page hears of changes"><i></i><span></span></span>`
  const tabs = top.querySelector('.tabs'), link = top.querySelector('.link')
  const said = { live: 'live', polling: 'checking every 5 s', idle: 'connecting…' }
  setInterval(() => { link.className = `link ${records.state}`; link.lastChild.textContent = said[records.state] ?? '' }, 1000)
  let all = list, menu = null, editing = false
  const draw = () => {
    tabs.innerHTML = all.map((x) => `<button role=tab class="tab${x.id === id ? ' on' : ''}" aria-selected="${x.id === id}" data-go="${esc(x.id)}" title="${esc(x.id === id ? title : x.title)}"><span>${esc(x.id === id ? title : x.title)}</span>${x.id === id ? '<i class=more title="rename, duplicate or delete"></i>' : ''}</button>`).join('') + `<button class="tab add" data-do=new title="new dashboard" aria-label="new dashboard">+</button>`
    tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  draw()
  // dashboards made, renamed or removed in another window show up when this one is looked at again
  const fresh = async () => { const r = await call('GET', '/api/dashboards'); if (r.ok && r.body?.length && !editing && !menu && !pull) { all = r.body; draw() } }
  addEventListener('focus', fresh); document.addEventListener('visibilitychange', () => { if (!document.hidden) fresh() })
  const shut = () => { menu?.remove(); menu = null; tabs.querySelector('.more')?.classList.remove('open'); removeEventListener('pointerdown', away, true); removeEventListener('blur', shut); removeEventListener('keydown', key, true) }
  const away = (e) => { if (!menu?.contains(e.target) && !e.target.closest?.('.more')) shut() }
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut() } }
  const goTo = (to) => { location.href = `/d/${to}` }
  function open(tab) {
    menu = document.createElement('div'); menu.className = 'dmenu'
    { const r = tab.getBoundingClientRect(); menu.style.left = `${Math.max(0, Math.min(r.left, innerWidth - 250))}px`; menu.style.minWidth = `${Math.max(160, Math.round(r.width) + 1)}px` } // hung from its tab, flush, at least as wide
    const main = () => { menu.innerHTML = `<button data-do=rename>Rename</button><button data-do=copy>Duplicate</button><button data-do=design ${blank || designing ? 'disabled' : ''}>Edit layout</button><button data-do=config ${grid ? '' : 'disabled'}>Configure</button><hr><button data-do=ask ${all.length < 2 ? 'disabled title="the last dashboard is kept"' : ''}>Delete…</button>` }
    main()
    menu.addEventListener('click', async (e) => {
      const what = e.target.closest('button')?.dataset.do; if (!what) return
      if (what === 'copy') { const r = await call('POST', '/api/dashboards', { from: id, by: ME }); if (r.ok) goTo(r.body.id) }
      else if (what === 'rename') { shut(); rename() }
      else if (what === 'config') { shut(); configure() }
      else if (what === 'design') { shut(); leave(root, () => { location.href = `/d/${id}?design` }) }
      else if (what === 'ask') menu.innerHTML = `<div class=ask>Delete “${esc(title)}”? Its panels and their settings go with it.</div><div class=row><button data-do=keep>Keep</button><button class=del data-do=del>Delete</button></div>`
      else if (what === 'keep') main()
      else if (what === 'del') { const r = await call('DELETE', `/api/dashboards/${id}`); if (r.ok) location.replace('/'); else main() }
    })
    document.body.append(menu); tabs.querySelector('.more')?.classList.add('open')
    addEventListener('pointerdown', away, true); addEventListener('blur', shut); addEventListener('keydown', key, true) // a press in a panel takes the focus away: that closes it too
  }
  // A tab is dragged along the bar to another place among the tabs, and the order is kept (PATCH /api/dashboards).
  let pull = null, pulled = false
  const tabOf = (did) => [...tabs.querySelectorAll('.tab[data-go]')].find((t) => t.dataset.go === did)
  tabs.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.tab[data-go]')
    if (!b || editing || e.button !== 0 || e.target.closest('.more') || all.length < 2) return
    pull = { id: b.dataset.go, x: e.clientX, moved: false, from: all.map((d) => d.id).join() }
  })
  // The tab picked up follows the pointer exactly — a copy of it, lifted off the bar — while the tab itself stays, dimmed,
  // where it was; a blue line between two tabs says where it will go. Nothing moves until it is let go.
  const slot = (x) => { // the place among the tabs the pointer is at: before the first tab whose middle is right of it
    const els = [...tabs.querySelectorAll('.tab[data-go]')]
    let k = els.findIndex((el) => { const r = el.getBoundingClientRect(); return x < r.left + r.width / 2 })
    if (k < 0) k = els.length
    return { k, els }
  }
  addEventListener('pointermove', (e) => {
    if (!pull) return
    if (!pull.moved && Math.abs(e.clientX - pull.x) < 6) return
    const mine = tabOf(pull.id)
    if (!mine) return
    if (!pull.moved) {
      pull.moved = true; shut(); tabs.classList.add('sorting'); mine.classList.add('moving')
      const r = mine.getBoundingClientRect()
      pull.dx = pull.x - r.left; pull.top = r.top
      pull.ghost = mine.cloneNode(true); pull.ghost.classList.remove('moving'); pull.ghost.classList.add('ghost')
      Object.assign(pull.ghost.style, { width: `${r.width}px`, height: `${r.height}px`, top: `${r.top}px` })
      pull.mark = Object.assign(document.createElement('i'), { className: 'tabmark' })
      top.append(pull.ghost, pull.mark)
    }
    pull.ghost.style.left = `${e.clientX - pull.dx}px`
    const { k, els } = slot(e.clientX), i = all.findIndex((d) => d.id === pull.id)
    pull.to = k > i ? k - 1 : k // where it lands once it is taken out of where it was
    const edge = k < els.length ? els[k].getBoundingClientRect().left : els[els.length - 1].getBoundingClientRect().right
    pull.mark.hidden = pull.to === i // dropped here, it stays where it is: no line
    Object.assign(pull.mark.style, { left: `${edge - 1}px`, top: `${pull.top}px`, height: `${pull.ghost.offsetHeight}px` })
  })
  const letGo = async (e) => {
    if (!pull) return
    const p = pull; pull = null
    tabs.classList.remove('sorting'); tabs.querySelector('.moving')?.classList.remove('moving'); p.ghost?.remove(); p.mark?.remove()
    if (!p.moved) return
    pulled = true; setTimeout(() => { pulled = false }) // the click that ends a drag opens nothing
    const i = all.findIndex((d) => d.id === p.id)
    if (e.type === 'pointercancel' || p.to == null || p.to === i) return
    all.splice(p.to, 0, ...all.splice(i, 1)); draw()
    const r = await call('PATCH', '/api/dashboards', { order: all.map((d) => d.id) })
    if (r.ok && r.body?.length) { all = r.body; draw() }
  }
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo)
  tabs.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || editing || pulled) return
    if (b.dataset.do === 'new') { const r = await call('POST', '/api/dashboards', { title: 'New dashboard', blank: true, by: ME }); if (r.ok) goTo(r.body.id); return } // it opens on the designer
    if (b.dataset.go !== id) return goTo(b.dataset.go)
    if (e.target.closest('.more')) menu ? shut() : open(b)
  })
  tabs.addEventListener('dblclick', (e) => { if (e.target.closest('.tab.on') && !e.target.closest('.more') && !editing) { shut(); rename() } })
  function rename() {
    const label = tabs.querySelector('.tab.on span'); if (!label) return
    const box = document.createElement('input'); box.type = 'text'; box.value = title; box.maxLength = 80; box.setAttribute('aria-label', 'dashboard name')
    if (!globalThis.CSS.supports('field-sizing', 'content')) { const fit = () => { box.style.width = `${Math.max(1, box.value.length)}ch` }; box.style.width = `${label.getBoundingClientRect().width}px`; box.addEventListener('input', fit) } // a browser that cannot size a field to its text
    editing = true; label.replaceWith(box); box.focus(); box.select()
    let done = false
    const end = (keep) => {
      if (done) return; done = true; editing = false
      const next = box.value.trim()
      if (keep && next && next !== title) {
        title = next; document.title = `${title} · Builder`
        all = all.map((x) => (x.id === id ? { ...x, title } : x))
        send(`/api/dashboards/${id}`, { title, by: ME })
      }
      draw()
    }
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false) })
    box.addEventListener('click', (e) => e.stopPropagation())
    box.addEventListener('blur', () => end(true))
  }

  // ── a panel's settings: the view, its options, its title, what it looks at ──
  let vizzes = null, modal = null
  // ── configure mode (the tab's menu → Configure): every panel under a dark cover with its tools on it — settings, and
  // delete, which asks first. It is how a panel with nothing to press is reached: one with no title bar, a thin strip.
  // It lasts until it is left (the floating button, or Escape) — over a reload too, which a change of size or a delete brings.
  const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/></svg>'
  const CFG = 'builder.configure'
  let configuring = null
  function configure() {
    if (!grid || configuring) return
    try { sessionStorage.setItem(CFG, id) } catch { /* no storage: the mode ends with the page */ }
    const bar = floatbar(root, `<button class=on data-do=done title="configure mode — press to leave it (Esc)">${GEAR}Configure</button>`, 'builder.configure.bar')
    const name = (c) => c.title || SCENES.find((x) => x.id === c.m)?.title || (c.m === 'empty' ? 'Empty panel' : c.m)
    const tools = (o) => { o.innerHTML = `<b>${esc(name(o.c))}</b><div class=cfgt role=toolbar><button data-do=set title="Settings" aria-label="settings for ${esc(name(o.c))}">${GEAR}</button><button class=del data-do=ask title="${leaves(tree).length < 2 ? 'the last panel is kept' : 'Delete this panel'}" aria-label="delete ${esc(name(o.c))}" ${leaves(tree).length < 2 ? 'disabled' : ''}>${TRASH}</button></div>` }
    const cover = () => { for (const c of leaves(tree)) { const el = grid.el(c); if (!el || el.querySelector(':scope > .cfgo')) continue; const o = document.createElement('div'); o.className = 'cfgo' + (el.clientHeight < 88 ? ' thin' : ''); o.c = c; tools(o); el.append(o) } }
    const click = (e) => {
      const o = e.target.closest('.cfgo'), what = e.target.closest('button')?.dataset.do
      if (o && !e.target.closest('.cfgt')) return done() // a press on the cover itself, off the tools: out of configure mode
      if (!o || !what) return
      if (what === 'set') panelSettings(o.c)
      else if (what === 'ask') o.innerHTML = `<b>Delete “${esc(name(o.c))}”?</b><span>Its settings go with it.</span><div class=cfgt><button data-do=keep>Keep</button><button class=del data-do=del>Delete</button></div>`
      else if (what === 'keep') tools(o)
      else if (what === 'del') removePanel(o.c)
    }
    const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.pm, .dmenu, .sel-menu')) done() }
    const seen = new MutationObserver(cover) // a panel drawn again (its settings applied) is covered again
    const done = () => { try { sessionStorage.removeItem(CFG) } catch { /* nothing kept */ } seen.disconnect(); root.removeEventListener('click', click); removeEventListener('keydown', key); bar.remove(); for (const o of root.querySelectorAll('.cfgo')) o.remove(); configuring = null }
    root.addEventListener('click', click); addEventListener('keydown', key)
    bar.addEventListener('click', (e) => { if (e.target.closest('[data-do=done]')) done() })
    seen.observe(root, { childList: true, subtree: true }); cover()
    configuring = { done }
  }
  /** a panel taken off the dashboard: the others in its row share the room; a row left with one panel is that panel */
  async function removePanel(c) {
    const path = (n, trail = []) => (n === c ? trail : n.split ? n.parts.map((k) => path(k, [...trail, n])).find(Boolean) ?? null : null)
    const trail = path(tree), par = trail?.at(-1), gp = trail?.at(-2); if (!par) return
    const i = par.parts.indexOf(c); par.parts.splice(i, 1); par.sizes.splice(i, 1)
    let top = tree
    if (par.parts.length === 1) { // the one left takes the place of the pair — and the fixed size the pair had, which was along the split they sat in
      const only = par.parts[0]
      if (only.split) { if (par.fixed) only.fixed = par.fixed; else delete only.fixed } else only.refix = par.fixed ?? null
      if (gp) gp.parts[gp.parts.indexOf(par)] = only; else top = only
    }
    const out = (n) => (n.split ? { split: n.split, sizes: n.sizes, parts: n.parts.map(out), ...(n.fixed ? { fixed: n.fixed } : null) } : { panel: n.id, ...('refix' in n ? { fixed: n.refix } : null) })
    const layout = out(top); known = JSON.stringify(layout)
    await send(`/api/dashboards/${id}`, { layout, by: ME })
    location.reload()
  }
  try { if (grid && sessionStorage.getItem(CFG) === id) queueMicrotask(configure) } catch { /* no storage */ }

  async function panelSettings(c) {
    vizzes ??= (await call('GET', '/api/vizzes')).body ?? []
    closeModal(true)
    const draft = { viz: c.m, title: c.title ?? '', config: { ...(c.params ?? {}) }, pin: c.pin ?? null, bar: c.bare ? 'hidden' : c.clear ? 'above' : 'over', live: c.live !== false } // bar: where the title bar is — over the view's top edge, above the view, or not there
    const scrim = document.createElement('div'), el = document.createElement('div')
    scrim.className = 'scrim'; el.className = 'pm big'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'panel settings')
    // the panel's own size and shape: every view is shown in it, and the ones that suit it come first
    const size = grid.box(c) ?? { width: 800, height: 450 }, PW = Math.max(40, size.width), PH = Math.max(40, size.height), shape = PW / PH
    // only the views approved for dashboards are offered (lib/scenes.js), and the one the panel already has
    const off = (v) => { const [lo, hi] = v.fit ?? [0, Infinity]; return shape < lo ? -Math.log(lo / shape) : shape > hi ? Math.log(shape / hi) : 0 } // 0: it suits; under: the panel is too narrow for it; over: too wide
    const ranked = vizzes.filter((v) => v.approved || v.id === c.m).map((v, i) => ({ v, i, off: off(v) })).sort((p, n) => Math.abs(p.off) - Math.abs(n.off) || p.i - n.i)
    // The panel's width and height, as the layout editor has them: each is the size of a part of the split it sits in —
    // the panel itself, or the row or column it is in. One can be set when it is not the whole dashboard's and there
    // is another part beside it to take up or give the room.
    const BW = root.clientWidth || 1, BH = root.clientHeight || 1, at = new Map(), up = new Map()
    lay(tree, { x0: 0, y0: 0, x1: BW, y1: BH }, (n, r, par, i) => { at.set(n, r); if (par) up.set(n, [par, i]) })
    const sized = (kind) => {
      for (let n = c; ;) {
        const pr = up.get(n); if (!pr) return null
        if (pr[0].split === kind) { const [par, i] = pr, hz = kind === 'row', r = at.get(n), rp = at.get(par), px = hz ? r.x1 - r.x0 : r.y1 - r.y0; return { node: n, par, i, px, of: hz ? rp.x1 - rp.x0 : rp.y1 - rp.y0, board: hz ? BW : BH, others: par.parts.filter((x, k) => k !== i && !(x.fixed > 0)).length, shared: n !== c, text: n.fixed > 0 ? `${Math.round(n.fixed)}px` : `${+((px / (hz ? BW : BH)) * 100).toFixed(1)}%` } }
        n = pr[0]
      }
    }
    const SZ = { row: sized('row'), col: sized('col') }
    draft.size = { row: SZ.row?.text ?? '', col: SZ.col?.text ?? '' }
    /** a part given a size: so many px (it is held to them), or a share of the dashboard (the parts beside it that are not held share the rest as they did) */
    const resize = (z, v) => {
      const { node, par, i, of, board } = z, LEAST = 60, flex = par.parts.map((_, k) => k).filter((k) => k !== i && !(par.parts[k].fixed > 0))
      const room = of - par.parts.reduce((a, x, k) => a + (k !== i && x.fixed > 0 ? x.fixed : 0), 0), px = Math.max(LEAST, Math.min(v.unit === 'px' ? v.value : (board * v.value) / 100, room - LEAST * flex.length))
      if (v.unit === 'px') { node.fixed = Math.round(px); par.sizes[i] = 0; return }
      node.fixed = null
      const rest = room - px, had = flex.reduce((a, k) => a + (par.sizes[k] || 0), 0)
      for (const k of flex) par.sizes[k] = +(((had ? par.sizes[k] / had : 1 / flex.length) * rest * 100) / room).toFixed(3)
      par.sizes[i] = +((px * 100) / room).toFixed(3)
    }
    const fitSays = (o) => (o === 0 ? 'Fits this panel' : Math.abs(o) < 0.5 ? 'Close fit' : o < 0 ? 'Better in a wider panel' : 'Better in a taller panel')
    const ratio = shape >= 1 ? `${+shape.toFixed(1)} : 1` : `1 : ${+(1 / shape).toFixed(1)}`
    el.innerHTML = `<div class=bar><b>Panel settings</b><button class=btn data-do=cancel>Cancel</button><button class="btn go" data-do=apply>Apply</button></div>
      <div class=cols><div class=vl><div class=find><input type=text placeholder="Search views" aria-label="search views" spellcheck=false><small>This panel is ${Math.round(PW)} × ${Math.round(PH)} (${ratio}) · the views that suit that shape come first</small></div></div>
      <div class=pv><div class=shot></div><div class=cap></div></div></div><div class=err hidden></div>`
    // both sides scroll in scroll views of our own (lib/scrollview.js): the views on the left, the chosen one's options on the right
    const lsv = scrollView(), bsv = scrollView(), list = lsv.content, body = bsv.content
    list.classList.add('list'); body.classList.add('body'); el.querySelector('.vl').append(lsv.el); el.querySelector('.pv').append(bsv.el)
    const find = el.querySelector('.find input'), shot = el.querySelector('.pv .shot'), cap = el.querySelector('.pv .cap'), err = el.querySelector('.err'), go = el.querySelector('[data-do=apply]')
    // A view drawn for show in `box`: its frame is the panel's size (no bigger than `most` on its long side, the shape
    // kept), scaled down to fit — so it is laid out as it would be in the panel. Not to be used: it takes no press,
    // wheel or key.
    // `as` (the chosen view's own preview): the panel as it will be — { w, h } its size, bar where its title bar is,
    // title what the bar says — so the bar is drawn too, and the view under it hands it its controls and figures.
    const show = (box, viz, config, most, lazy, as = null) => {
      const pw = as?.w ?? PW, ph = as?.h ?? PH
      const k0 = Math.min(1, most / Math.max(pw, ph)), vw = Math.round(pw * k0), vh = Math.round(ph * k0)
      const bw = box.clientWidth || 236, bh = box.clientHeight || 132, k = Math.min((bw - 2) / vw, (bh - 2) / vh, 1)
      const wrap = document.createElement('i'), frame = document.createElement('iframe')
      wrap.style.cssText = `width:${Math.floor(vw * k)}px;height:${Math.floor(vh * k)}px`
      const set = Object.fromEntries(Object.entries(config ?? {}).filter(([, v]) => v !== '' && v != null))
      frame.title = `${viz.title}, a preview`; frame.tabIndex = -1; frame.inert = true; frame.setAttribute('aria-hidden', 'true')
      if (lazy) frame.loading = 'lazy'
      frame.pin = draft.pin ?? null; frame.noLive = as?.live === false; frame.memory = { data: null, save() {} }
      const barred = as && as.bar !== 'hidden'
      frame.src = `view.html?${new URLSearchParams({ m: viz.id, ...set, ...(barred && as.bar === 'above' ? { top: BAR } : null) })}&embed&widget`
      if (!barred) { frame.style.cssText = `width:${vw}px;height:${vh}px;transform:scale(${k})`; wrap.append(frame) } else {
        const stage = document.createElement('div'), bar = titlebar({ title: as.title || viz.title, clock: as.live === false ? null : 'now' })
        stage.inert = true; stage.style.cssText = `position:absolute;left:0;top:0;width:${vw}px;height:${vh}px;transform:scale(${k});transform-origin:0 0;pointer-events:none`
        frame.style.cssText = `width:${vw}px;height:${vh}px`; frame.titlebar = bar
        stage.append(frame, bar.el); wrap.append(stage)
      }
      box.replaceChildren(wrap)
    }
    /** the size the panel would be with what is typed for its width and height (a size that cannot be read changes nothing) */
    const wanted = () => {
      const one = (kind, now) => { const z = SZ[kind], t = (draft.size[kind] ?? '').trim(), v = z?.others && t && t !== z.text ? readSize(t) : null; return v ? Math.max(40, now * ((v.unit === 'px' ? v.value : (z.board * v.value) / 100) / z.px)) : now }
      return { w: one('row', PW), h: one('col', PH) }
    }
    const field = (label, control, hint) => { const f = document.createElement('label'); f.className = 'f'; f.innerHTML = `<span>${esc(label)}</span>`; f.append(control); if (hint) f.insertAdjacentHTML('beforeend', `<small>${esc(hint)}</small>`); return f }
    const input = (type, value, on, placeholder = '') => { const i = document.createElement('input'); i.type = type; i.value = value ?? ''; i.placeholder = placeholder; i.addEventListener('input', () => on(i.value)); return i }
    let again = 0
    const preview = (wait = 0) => { clearTimeout(again); again = setTimeout(() => { const v = vizzes.find((x) => x.id === draft.viz); if (v && el.isConnected) show(shot, v, draft.config, 1400, false, { ...wanted(), bar: draft.bar, live: draft.live, title: draft.title.trim() }) }, wait) }
    // the views: searched by name, by what they answer, by id; in the order of how well they suit the panel
    function cards() {
      const want = find.value.trim().toLowerCase(), hits = ranked.filter(({ v }) => !want || `${v.title} ${v.question} ${v.id}`.toLowerCase().includes(want))
      list.replaceChildren()
      if (!hits.length) list.innerHTML = '<p class=none>No view matches that.</p>'
      for (const { v, off: o } of hits) {
        const b = document.createElement('button')
        b.className = `vc${v.id === draft.viz ? ' on' : ''}`; b.dataset.viz = v.id
        b.innerHTML = `<span class=shot></span><b>${esc(v.title)}</b><p>${esc(v.question ?? '')}</p><span class="fit${o === 0 ? ' ok' : ''}">${fitSays(o)}</span>`
        list.append(b)
        show(b.firstChild, v, {}, 900, true)
      }
    }
    function draw() {
      const v = vizzes.find((x) => x.id === draft.viz)
      for (const b of list.querySelectorAll('.vc')) b.classList.toggle('on', b.dataset.viz === draft.viz)
      go.disabled = !v
      body.replaceChildren()
      if (!v) { shot.replaceChildren(); cap.innerHTML = ''; body.innerHTML = '<p class=q style="padding:14px 0">Choose a view on the left. Each is drawn in this panel\'s shape.</p>'; return }
      cap.innerHTML = `<b>${esc(v.title)}</b><i></i><span>Preview · not interactive</span>`
      preview()
      if (v.question) body.insertAdjacentHTML('beforeend', `<p class=q style="margin-top:10px">${esc(v.question)}</p>`)
      body.append(field('Title', input('text', draft.title, (t) => { draft.title = t; preview(400) }, v.title ?? '')))
      body.append(field('Title bar', select({ mode: 'buttons', title: 'title bar', options: [{ id: 'over', name: 'over the view' }, { id: 'above', name: 'above the view' }, { id: 'hidden', name: 'hidden' }], value: draft.bar, onPick: (to) => { draft.bar = to; draw() } }).el, draft.bar === 'hidden' ? 'With no title bar there is no settings button on the panel: double-click the panel to open these settings again.' : 'Above: for a view whose own headings run along its top edge. Hidden: for a thin strip, such as the timeline.'))
      if (draft.bar !== 'hidden' || v.live) body.append(field('Live button', select({ mode: 'buttons', title: 'live button', options: [{ id: 'show', name: 'shown' }, { id: 'hide', name: 'hidden' }], value: draft.live ? 'show' : 'hide', onPick: (to) => { draft.live = to === 'show'; preview() } }).el, 'Lit while the panel shows what is happening now; pressing it goes back to now.'))
      body.insertAdjacentHTML('beforeend', '<h4>Size</h4>')
      for (const [kind, word, group] of [['row', 'Width', 'column'], ['col', 'Height', 'row']]) {
        const z = SZ[kind]
        if (z?.others) body.append(field(word, input('text', draft.size[kind], (t) => { draft.size[kind] = t; preview(600) }, z.text), `${z.shared ? `The ${word.toLowerCase()} of the ${group} this panel is in. ` : ''}Pixels (500 or 500px) hold it to that size; a share of the dashboard (50% or 0.5) lets it stretch.`))
        else { const still = document.createElement('span'); still.style.color = '#6d778a'; still.textContent = z ? `${z.text} · takes what the others leave` : `100% · the whole dashboard's`; body.append(field(word, still)) }
      }
      if (v.options.length) body.insertAdjacentHTML('beforeend', '<h4>Options</h4>')
      const leads = new Set((v.options ?? []).flatMap((o) => Object.keys(o.when ?? {}))) // options others depend on: the form is drawn again when one is set
      for (const o of v.options ?? []) {
        if (!offered(o, draft.config, v.options)) continue
        const now = draft.config[o.key] ?? o.default ?? ''
        if (o.type === 'note') body.append(field(o.title, Object.assign(document.createElement('span'), { textContent: o.says, style: 'color:#8d97a8' }))) // chosen on the panel itself, not here
        else if (o.type === 'choice') body.append(field(o.title, select({ mode: o.values.length > 3 ? 'dropdown' : 'buttons', title: o.title, options: o.values.map((id, i) => ({ id, name: o.names?.[i] ?? id })), value: String(now), onPick: (to) => { draft.config[o.key] = to; if (leads.has(o.key)) draw(); else preview() } }).el, o.hint))
        else if (o.type === 'color') body.append(field(o.title, swatch({ value: String(now), title: o.title, onPick: (to) => { draft.config[o.key] = to; preview() } }).el, o.hint))
        else if (o.type === 'amount') { // held to what it can be: anything else is said to be wrong and not taken
          const f = field(o.title, input('text', now, (t) => { const got = amount(t), box = f.querySelector('input'), says = f.querySelector('small'); box.toggleAttribute('aria-invalid', !got.ok); says.textContent = got.why ?? o.hint; says.style.color = got.ok ? '' : '#f2767a'; if (got.ok) { draft.config[o.key] = t.trim(); preview(500) } }, 'such as 3M'), o.hint)
          body.append(f)
        }
        else if (o.type === 'side') body.append(field(o.title, side({ value: String(now), title: o.title, onPick: (to) => { draft.config[o.key] = to; preview() } }).el, o.hint))
        else body.append(field(o.title, input(o.type === 'number' ? 'number' : 'text', now, (t) => { draft.config[o.key] = t.trim(); preview(500) }, o.type === 'number' ? String(o.default ?? '') : ''), o.hint))
      }
      body.insertAdjacentHTML('beforeend', '<h4>Looks at</h4>')
      const withFleets = projects.filter((p) => p.fleet_runs)
      body.append(field('Project', select({ mode: 'dropdown', title: 'project', options: [{ id: '', name: 'Follows the dashboard' }, { id: ALL, name: 'All projects' }, ...withFleets.map((p) => ({ id: p.id, name: `Pinned to ${p.name}` }))], value: draft.pin ?? '', onPick: (to) => { draft.pin = to || null; preview() } }).el, 'A pinned panel keeps to its project whatever is selected elsewhere on the dashboard.'))
    }
    list.addEventListener('click', (e) => { const to = e.target.closest('.vc')?.dataset.viz; if (!to || to === draft.viz) return; draft.viz = to; draft.config = {}; draft.bar = vizzes.find((x) => x.id === to)?.bare ? 'hidden' : draft.bar === 'hidden' ? 'over' : draft.bar; draw() }) // a strip comes without a title bar
    find.addEventListener('input', cards)
    const apply = async () => {
      const v = vizzes.find((x) => x.id === draft.viz), config = {}
      if (!v) return
      for (const [k, val] of Object.entries(draft.config)) { const o = v?.options.find((x) => x.key === k); if (val !== '' && val != null && String(val) !== String(o?.default ?? '')) config[k] = String(val) } // only what differs from the view's own defaults is kept
      const swapped = draft.viz !== c.m, next = { viz: draft.viz, config, title: draft.title.trim() || null, pin: draft.pin, bare: draft.bar === 'hidden' ? 1 : 0, clear: draft.bar === 'above' ? 1 : 0, live: draft.live ? 1 : 0, ...(swapped ? { picks: null, tags: null, memory: null } : null), by: ME }
      // a width or height that was typed over: the layout changes, and with it the page is drawn again
      const todo = []
      for (const kind of ['row', 'col']) {
        const z = SZ[kind], t = draft.size[kind].trim()
        if (!z?.others || t === z.text || t === '') continue
        const to = readSize(t)
        if (!to) { err.hidden = false; err.textContent = `${kind === 'row' ? 'Width' : 'Height'}: a number of pixels (500 or 500px) or a share of the dashboard (50% or 0.5).`; return }
        todo.push([z, to])
      }
      const moved = todo.length > 0
      for (const [z, to] of todo) resize(z, to) // both read before either is applied: a bad one leaves the layout as it was
      if (moved) next.fixed = c.fixed > 0 ? c.fixed : null
      const r = await call('PATCH', `/api/panels/${c.id}`, next)
      if (!r.ok) { err.hidden = false; err.textContent = r.body?.error ?? 'Not saved: the monitor did not answer.'; return }
      if (moved) { const layout = shrink(tree); known = JSON.stringify(layout); await send(`/api/dashboards/${id}`, { layout, by: ME }); return location.reload() }
      Object.assign(c, { m: next.viz, params: config, title: next.title, pin: next.pin, bare: !!next.bare, clear: !!next.clear, live: !!next.live }, swapped ? { picks: null, tags: null, memory: null } : null)
      provide() // another view may pick what the last one did not, or the other way round
      closeModal(); grid.refresh(c)
    }
    el.addEventListener('click', (e) => { const what = e.target.closest('[data-do]')?.dataset.do; if (what === 'cancel') closeModal(); else if (what === 'apply') apply() })
    scrim.addEventListener('pointerdown', () => closeModal())
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeModal() } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') apply() }
    addEventListener('keydown', onKey, true)
    document.body.append(scrim, el)
    el.getBoundingClientRect() // the start of the transition is drawn before its end is asked for
    scrim.classList.add('in'); el.classList.add('in')
    modal = { scrim, el, onKey }
    cards(); draw(); find.focus() // once it is on the page: the previews are sized from the boxes they sit in
  }
  function closeModal(now = false) {
    if (!modal) return
    const { scrim, el, onKey } = modal; modal = null
    removeEventListener('keydown', onKey, true)
    scrim.classList.remove('in'); el.classList.remove('in'); scrim.style.pointerEvents = el.style.pointerEvents = 'none'
    setTimeout(() => { scrim.remove(); el.remove() }, now ? 0 : 200)
  }
}
