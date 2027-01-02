// A dashboard, as the monitor keeps it (monitor/dashboards/dashboards.mjs): a layout of panels, each a view with its
// options. This draws one — the grid (lib/gridview.js) under a thin bar (bar.js, tabs.js) — and writes back whatever is
// set on it (stores/ui/dashboard.js):
//   · the bar: a tab for each dashboard and a "+" after the last that makes a new one; the open tab's mark renames,
//     duplicates or deletes it
//     The + asks for its layout over the dashboard that is open (designer/newdash.js), and makes it once one is
//     chosen. One drawn by hand is only a draft (/d/new?draw) until it is drawn or named: nothing is kept of it
//     before, so going to another tab, or Escape, leaves no trace of it
//   · a panel's settings button (settings.js): which view it shows, that view's options, its title, and whether it
//     follows the
//     dashboard's focus or is pinned to one project
//   · ⌘Z takes back the last line dragged, and the ones before it
//   · sizes dragged to, choices made in a title bar, what a view asked to have kept: saved a moment after they change
// Another page showing the same dashboard is told of each change over the monitor's socket and takes it.
import { INK } from '../../lib/palette.js'
import * as mobx from '../../vendor/mobx.esm.js'
import { providedBy } from '../../lib/context.js'
import { GRIDS } from '../../lib/grids.js'
import { gridView } from '../../lib/gridview.js'
import { address, domain, session } from '../../lib/here.js'
import { without } from '../../lib/layout.js'
import { LISTED } from '../../lib/views.js'
import { Dashboard, DRAFT } from '../../stores/ui/dashboard.js'
import { bar } from './bar.js'
import { configure, keptOf, wasOn } from './configure.js'
import { designer } from './designer/designer.js'
import { newDashboard } from './designer/newdash.js'
import { looking } from './looking.js'
import { matrix } from './matrix.js'
import { arrive, leave } from './passage.js'
import { panelSettings } from './settings.js'
import { tabStrip } from './tabs.js'

const ME = Math.random().toString(36).slice(2, 10) // this page, so it can tell its own changes from another's
const CAME = 'builder.draft.from' // the dashboard a draft was asked for from
const { dashboards } = domain
const again = () => location.reload(),
  to = (id) => `/d/${id}`
/** something said in this tab, or in this browser: gone where there is no storage */
const say = (store, key, value) => {
  try {
    value == null ? store().removeItem(key) : store().setItem(key, value)
  } catch {
    /* not kept */
  }
}
const said = (store, key) => {
  try {
    return store().getItem(key)
  } catch {
    return null
  }
}
const tab = () => sessionStorage

export async function dashboard(root, top) {
  const list = (await dashboards.list()).body
  if (!list?.length) {
    root.innerHTML = `<p style="padding:24px;line-height:1.6;color:${INK.dim}">The monitor is not answering. Start it with <b style="color:${INK.text}">npm run dev:all</b>, then load this page again.</p>`
    return
  }
  const want = /^\/d\/([\w-]+)/.exec(location.pathname)?.[1],
    id = want === DRAFT || list.some((d) => d.id === want) ? want : list[0].id
  if (want && want !== id) history.replaceState(null, '', '/')
  const board = new Dashboard(dashboards, {
      by: ME,
      id,
      saved: id === DRAFT ? null : (await dashboards.get(id)).body,
      list,
      again,
      held: new URLSearchParams(location.search).has('design') ? null : keptOf(id),
    }),
    { draft, blank } = board
  mobx.autorun(() => {
    document.title = `${board.title} · Builder`
  })
  matrix(root) // the points behind everything: seen through empty panels, and the drawing board's own
  // ?design: this dashboard's layout back on the drawing board
  const designing = !blank && new URLSearchParams(location.search).has('design')

  const provide = () =>
    session.selection.provide(
      providedBy(
        board.cells.map((c) => c.m),
        LISTED,
      ),
    )
  provide()
  const { projects } = await looking({
    domain,
    session,
    focus: board.focus,
    everything: LISTED.some((v) => v.name === 'running-now' && v.approved),
  })
  mobx.reaction(
    () => session.selection.now,
    (f) => board.keepFocus(f),
  )
  addEventListener('pagehide', () => board.leave()) // leaving with a change not yet written: it is sent on the way out

  // ── the panels ──
  let vizzes = null,
    configuring = false
  const settings = async (c) => {
    vizzes ??= (await dashboards.views()).body ?? []
    panelSettings(c, {
      session,
      domain,
      linked: address.all('run'),
      root,
      board,
      grid,
      vizzes,
      projects,
      refreshed: provide,
      again,
    })
  }
  const grid =
    blank || designing
      ? null
      : gridView(root, board.tree, {
          session,
          domain,
          linked: address.all('run'),
          changed: (what, node) => board.changed(what, node),
          moving: () => board.moving(),
          settings,
        })
  const remove = async (c) => {
    const layout = without(board.tree, c)
    if (layout) {
      await board.relayout(layout)
      again()
    }
  }
  const cover = () => {
    if (!grid || configuring) return
    configuring = true
    configure(root, {
      board,
      grid,
      settings,
      remove,
      again,
      gone: () => {
        configuring = false
      },
    })
  }
  if (grid && wasOn(id)) queueMicrotask(cover)
  if (grid)
    addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
      // a field has an undo of its own; what is open over the panels has the keys; a line in hand is let go of first
      if (configuring || e.defaultPrevented || e.target.closest?.('input, textarea, select, [contenteditable]')) return
      if (document.querySelector('.dialog, .menu, .troubles, .select-menu, .outline, .split-dragging')) return
      if (!board.undo()) return
      e.preventDefault()
      grid.set()
    })

  // ── its layout ──
  const edit = () =>
    leave(root, () => {
      location.href = `${to(id)}?design`
    })
  if (grid) arrive(root) // out of the layout editor: the views come in
  /**
   * the layout editor's answer is written, and the page drawn from it; one changed elsewhere meanwhile is taken instead
   */
  const write = async (body, then = again) => {
    const r = await board.change(body)
    if (r.ok || r.status === 409) then()
  }
  const makeAndOpen = async (body) => {
    const made = await board.make(body)
    if (made) location.replace(to(made))
  }
  // the ready-made ones that ship with Builder (lib/grids.js): the monitor plants one, panels, views and settings
  const ready = GRIDS.map((g) => ({ id: g.id, name: g.title, note: g.about, tree: pictured(g.layout) }))
  let drawing = null,
    strip = null
  if (designing) {
    const back = () => leave(root, () => location.replace(to(id)))
    designer(root, {
      start: onBoard(board.layout, board.panels),
      cancel: back,
      done: (layout) => write({ layout }, back),
    })
  } else if (blank) {
    // a dashboard with no layout opens on the designer: a layout is picked or drawn, and it becomes the dashboard's —
    // every panel empty until a view is chosen for it
    const escape = () => {
      if (strip.busy || document.querySelector('.troubles')) return
      const from = said(tab, CAME)
      location.replace(board.others.some((x) => x.id === from) ? to(from) : '/')
    }
    drawing = designer(root, {
      presets: ready,
      draw: draft && new URLSearchParams(location.search).has('draw'),
      escape: draft ? escape : null,
      preset: (preset) => (draft ? makeAndOpen({ preset }) : write({ preset })),
      done: (layout) => (draft ? makeAndOpen({ layout }) : write({ layout })),
    })
  }

  // ── another page changed this dashboard: take it ──
  domain.feeds.on(`dashboard:${id}`, (m) => {
    if (m && board.take(m) === 'gone') location.replace('/')
  })

  // ── the bar ──
  /** away from a draft: what has been drawn is kept */
  const abandon = async (href) => {
    await board.settle(drawing?.drawn())
    location.replace(href)
  }
  const over = bar(top, { domain })
  if (draft)
    over.logo.addEventListener('click', (e) => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault()
        abandon('/')
      }
    })
  strip = tabStrip(over.tabs, {
    board,
    can: { design: !blank && !designing, configure: !!grid },
    go: (other) => (draft ? abandon(to(other)) : (location.href = to(other))),
    add: () =>
      newDashboard({
        presets: ready,
        async make(body) {
          const made = await board.make({ title: 'New dashboard', ...body })
          if (made) location.href = to(made)
          return !!made
        },
        custom() {
          say(tab, CAME, id)
          location.href = `${to(DRAFT)}?draw`
        },
      }),
    named: () => {
      const layout = drawing.drawn()
      makeAndOpen({ title: board.title, ...(layout ? { layout } : null) })
    },
    on: (what) => (what === 'design' ? edit() : what === 'configure' ? cover() : location.replace('/')),
  })
}
/** a saved layout as the layout editor starts from it: each panel by its name */
function onBoard(layout, panels) {
  const name = (p) =>
    p?.viz && p.viz !== 'empty' ? p.title || LISTED.find((x) => x.id === p.viz)?.title || p.viz : null
  const of = (n) =>
    n.split
      ? {
          split: n.split,
          sizes: [...n.sizes],
          parts: n.parts.map(of),
          ...(n.fixed ? { fixed: n.fixed } : null),
          ...(n.ties ? { ties: [...n.ties] } : null),
        }
      : {
          panel: n.panel,
          name: name(panels[n.panel]),
          ...(panels[n.panel]?.fixed ? { fixed: panels[n.panel].fixed } : null),
        }
  return of(layout)
}
/** a layout for its picture, 132 by 82: sizes held in pixels are brought down to the picture's scale */
function pictured(n, kind = 'row') {
  const fixed = n.fixed ? { fixed: n.fixed * (kind === 'row' ? 132 / 1600 : 82 / 960) } : null
  return n.split
    ? { split: n.split, sizes: n.sizes, parts: n.parts.map((p) => pictured(p, n.split)), ...fixed }
    : { ...fixed }
}
