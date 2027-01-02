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
// The page has every dashboard (stores/ui/boards.js), so another tab is opened where it is: nothing is loaded, and
// the monitor is not waited for. Its panels are drawn at once, each under its cover until its records are here. Back
// and
// Forward do the same. The layout editor and a draft are still pages of their own, and so is what comes after them.
import * as mobx from '../../vendor/mobx.esm.js'
import { INK } from '../../lib/palette.js'
import { GRIDS } from '../../lib/grids.js'
import { domain } from '../../lib/here.js'
import { loaded } from '../../lib/panel.js'
import { LISTED } from '../../lib/views.js'
import { Boards } from '../../stores/ui/boards.js'
import { Dashboard, DRAFT } from '../../stores/ui/dashboard.js'
import { VIEWS } from '../../views/index.js'
import { bar } from './bar.js'
import { keptOf, wasOn } from './configure.js'
import { designer } from './designer/designer.js'
import { newDashboard } from './designer/newdash.js'
import { knownOf } from './looking.js'
import { matrix } from './matrix.js'
import { arrive, leave } from './passage.js'
import { showing } from './showing.js'
import { tabStrip } from './tabs.js'

const ME = Math.random().toString(36).slice(2, 10) // this page, so it can tell its own changes from another's
const CAME = 'builder.draft.from' // the dashboard a draft was asked for from
const { dashboards } = domain
const again = () => location.reload(),
  to = (id) => `/d/${id}`,
  asked = () => /^\/d\/([\w-]+)/.exec(location.pathname)?.[1]
const RETRY = 2000 // ms: the monitor did not answer, and is asked again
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

const SILENT = `<p style="padding:24px;line-height:1.6;color:${INK.dim}">The monitor is not answering. Start it with <b style="color:${INK.text}">npm run dev:all</b>`

export async function dashboard(root, top) {
  const want = asked(),
    designs = new URLSearchParams(location.search).has('design')
  // what it cannot do without is asked for at once, not one after another
  const [{ body: list }, wanted, known] = await Promise.all([
    dashboards.list(),
    want && want !== DRAFT ? dashboards.get(want) : null,
    knownOf(domain),
  ])
  if (!list?.length) {
    root.innerHTML = `${SILENT}, then load this page again.</p>`
    return
  }
  const id = want === DRAFT || list.some((d) => d.id === want) ? want : list[0].id
  if (want && want !== id) history.replaceState(null, '', '/')
  const boards = new Boards(dashboards, domain.feeds, {
    by: ME,
    list,
    held: (of) => (designs ? null : keptOf(of)),
    again,
    gone: () => location.replace('/'),
  })
  const draft = id === DRAFT ? new Dashboard(dashboards, { by: ME, id, list, again }) : null
  if (!draft) {
    if (wanted?.ok && id === want) boards.keep(wanted.body)
    const { board } = await boards.load(id)
    if (!board) {
      root.innerHTML = `${SILENT}, then load this page again.</p>`
      return
    }
    boards.show(id)
  }
  const at = () => draft ?? boards.now
  mobx.autorun(() => {
    document.title = `${at().title} · Builder`
  })
  matrix(root) // the points behind everything: seen through empty panels, and the drawing board's own
  addEventListener('pagehide', () => boards.leave()) // leaving with a change not yet written: it is sent on the way out

  // ── the panels, unless this page is a drawing board ──
  const { blank } = at(),
    drawn = !blank && !designs
  let on = null,
    turn = 0
  const show = () => {
    on = showing(root, { board: boards.now, domain, known, again })
    window.BUILDER.session = on.session
    return on
  }
  /** the dashboard the address names now, in place of the one on show */
  async function open(id) {
    const mine = ++turn
    if (on?.dispose()) boards.forget(boards.now.id) // what is held of it is put on it again when it comes back
    if (boards.get(id)?.unsaved && !wasOn(id)) boards.forget(id) // another has been configured since: that is let go
    on = null
    boards.show(id)
    if (boards.now.coming) {
      const { board, status } = await boards.load(id)
      if (mine !== turn) return
      if (status === 404) return location.replace('/')
      if (!board) {
        root.innerHTML = `${SILENT}: this dashboard opens as soon as it does.</p>`
        setTimeout(() => mine === turn && open(id), RETRY)
        return
      }
      boards.show(id)
    }
    if (boards.now.blank) return again() // it has no layout: it opens on the drawing board
    show().draw()
  }
  const go = (other, { apart = false } = {}) => {
    if (apart) return window.open(to(other))
    if (draft) return abandon(to(other))
    if (!drawn) return (location.href = to(other))
    history.pushState(null, '', to(other))
    open(other)
  }
  if (drawn) {
    const first = show()
    addEventListener('popstate', () => open(asked() ?? at().all[0].id))
    first.ready.then(() => {
      first.draw()
      if (on === first) arrive(root) // out of the layout editor: the views come in
    })
    // the others, and what draws their views, are here by the time they are asked for
    mobx.reaction(
      () => at().all.map((d) => d.id),
      async (ids) => {
        await boards.warm(ids)
        for (const name of new Set(ids.flatMap((of) => boards.get(of)?.cells.map((c) => c.m) ?? []))) {
          const view = VIEWS[LISTED.find((x) => x.id === name)?.name]
          if (view) await loaded(view).catch(() => {}) // it says so itself, where it is drawn
        }
      },
      { fireImmediately: true, equals: mobx.comparer.structural },
    )
  }

  // ── its layout ──
  const edit = () =>
    leave(root, () => {
      location.href = `${to(at().id)}?design`
    })
  /**
   * the layout editor's answer is written, and the page drawn from it; one changed elsewhere meanwhile is taken instead
   */
  const write = async (body, then = again) => {
    const r = await at().change(body)
    if (r.ok || r.status === 409) then()
  }
  const makeAndOpen = async (body) => {
    const made = await at().make(body)
    if (made) location.replace(to(made))
  }
  // the ready-made ones that ship with Builder (lib/grids.js): the monitor plants one, panels, views and settings
  const ready = GRIDS.map((g) => ({ id: g.id, name: g.title, note: g.about, tree: pictured(g.layout) }))
  let drawing = null,
    strip = null
  if (!blank && designs) {
    const back = () => leave(root, () => location.replace(to(id)))
    designer(root, {
      start: onBoard(at().layout, at().panels),
      cancel: back,
      done: (layout) => write({ layout }, back),
    })
  } else if (blank) {
    // a dashboard with no layout opens on the designer: a layout is picked or drawn, and it becomes the dashboard's —
    // every panel empty until a view is chosen for it
    const escape = () => {
      if (strip.busy || document.querySelector('.troubles')) return
      const from = said(tab, CAME)
      location.replace(at().others.some((x) => x.id === from) ? to(from) : '/')
    }
    drawing = designer(root, {
      presets: ready,
      draw: draft && new URLSearchParams(location.search).has('draw'),
      escape: draft ? escape : null,
      preset: (preset) => (draft ? makeAndOpen({ preset }) : write({ preset })),
      done: (layout) => (draft ? makeAndOpen({ layout }) : write({ layout })),
    })
  }

  // ── the bar ──
  /** away from a draft: what has been drawn is kept */
  async function abandon(href) {
    await draft.settle(drawing?.drawn())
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
    at,
    can: () => ({ design: drawn && !at().coming, configure: drawn && !at().coming }),
    go,
    made(saved) {
      if (drawn) {
        boards.keep(saved)
        at().put([...at().others, { id: saved.id, title: saved.title }])
      }
      go(saved.id)
    },
    add: () =>
      newDashboard({
        presets: ready,
        async make(body) {
          const made = await at().make({ title: 'New dashboard', ...body })
          if (made) location.href = to(made)
          return !!made
        },
        custom() {
          say(tab, CAME, at().id)
          location.href = `${to(DRAFT)}?draw`
        },
      }),
    named: () => {
      const layout = drawing.drawn()
      makeAndOpen({ title: draft.title, ...(layout ? { layout } : null) })
    },
    on: (what) => (what === 'design' ? edit() : what === 'configure' ? on?.configure() : location.replace('/')),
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
