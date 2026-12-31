// One of the ready-made dashboards (lib/grids.js), drawn by itself: grid.html, and the catalog's stage and list.
//   grid(root, G, { domain, session }) → { shown, drawn, pause(on), dispose() } session: one of its own unless it is
//   given one
import { gridView } from '../../lib/gridview.js'
import { Session } from '../../stores/session/index.js'

export function grid(root, G, { domain, session = new Session() }) {
  // what the viewer sets — sizes dragged to, choices made in a title bar — is kept in the layout itself, and that is
  // kept per layout in this browser (the dashboard keeps its own on the server: index.html). v2: the whole tree.
  const KEY = `builder-viz-grid:v2:${G.id}`,
    shape = (n) => (n.split ? `${n.split}(${n.parts.map(shape)})` : `${n.m}${JSON.stringify(n.params ?? {})}`)
  let layout = structuredClone(G.layout),
    view = null,
    gone = false,
    still = false
  try {
    const kept = JSON.parse(localStorage.getItem(KEY))
    if (kept && shape(kept) === shape(G.layout)) layout = kept
  } catch {
    /* a layout that has been changed in lib/grids.js starts over */
  }
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(layout))
    } catch {
      /* no storage: it lasts as long as the page */
    }
  }

  // one clock for every cell (stores/session). While a fleet is running it is the real clock: now is now. With none
  // running it is set to somewhere in the middle of the latest long fleet run — a different moment each time the grid
  // loads — and runs from there a second a second
  async function moment() {
    const d = await domain.feeds.read('fleet'),
      s = d && (d.sessions[d.default] ?? d.sessions.at(-1))
    if (d?.sessions.at(-1)?.open) session.clock.setTime(Date.now(), 1)
    // no fleet export: each view keeps its own time
    else if (s) session.clock.setTime(Math.round(s.a + (s.b - s.a) * (0.35 + 0.35 * Math.random())), 1)
  }
  const drawn = (async () => {
    if (G.moment === 'mid-run') await moment()
    if (gone) return
    view = gridView(root, layout, { session, domain, changed: keep })
    if (still) view.pause(true)
  })()
  return {
    drawn,
    get shown() {
      return !!view
    },
    pause(on) {
      still = on
      view?.pause(on)
    },
    dispose() {
      gone = true
      view?.dispose()
      view = null
    },
  }
}
