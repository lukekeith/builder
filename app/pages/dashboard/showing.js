// One dashboard on show: its panels, with a session of their own (its clock, its timelines, what is picked), and
// what is
// done to them. The page has one at a time (index.js), and lets go of all of it to show another.
//
//   const s = showing(root, { board, domain, known, again })
//     known    the projects and what runs now, as the page has them (looking.js) · again()   the page is loaded again
//   s.session
//   s.ready          settles once what a link names is picked
//   s.draw()         its panels are on the page, each under its cover until it has something to show
//   s.configure()    configure mode (configure.js)
//   s.dispose()      it goes, and leaves nothing running → true where it was being configured: its changes are held
import * as mobx from '../../vendor/mobx.esm.js'
import { providedBy } from '../../lib/context.js'
import { gridView } from '../../lib/gridview.js'
import { address } from '../../lib/here.js'
import { without } from '../../lib/layout.js'
import { LISTED } from '../../lib/views.js'
import { Session } from '../../stores/session/index.js'
import { configure, wasOn } from './configure.js'
import { looking } from './looking.js'
import { closeSettings, panelSettings } from './settings.js'

const TYPED = 'input, textarea, select, [contenteditable]'
const OVER = '.dialog, .menu, .troubles, .select-menu, .outline, .split-dragging' // what has the keys while it is there

export function showing(root, { board, domain, known, again }) {
  const session = new Session(),
    linked = address.all('run'),
    offs = []
  let grid = null,
    configuring = null,
    gone = false
  const provide = () =>
    session.selection.provide(
      providedBy(
        board.cells.map((c) => c.m),
        LISTED,
      ),
    )
  provide()
  const look = looking({
    domain,
    session,
    known,
    focus: board.focus,
    everything: LISTED.some((v) => v.name === 'running-now' && v.approved),
  })
  offs.push(
    look.dispose,
    mobx.reaction(
      () => session.selection.now,
      (f) => board.keepFocus(f),
    ),
  )
  const settings = async (c) => {
    const vizzes = (known.views ??= (await domain.dashboards.views()).body) ?? []
    if (gone) return
    panelSettings(c, {
      session,
      domain,
      linked,
      root,
      board,
      grid,
      vizzes,
      projects: known.projects,
      refreshed: provide,
      again,
    })
  }
  const remove = async (c) => {
    const layout = without(board.tree, c)
    if (layout) {
      await board.relayout(layout)
      again()
    }
  }
  const cover = () => {
    if (!grid || configuring || gone) return
    configuring = configure(root, {
      board,
      grid,
      settings,
      remove,
      again,
      gone: () => {
        configuring = null
      },
    })
  }
  const undo = (e) => {
    if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
    // a field has an undo of its own; what is open over the panels has the keys; a line in hand is let go of first
    if (configuring || e.defaultPrevented || e.target.closest?.(TYPED) || document.querySelector(OVER)) return
    if (!board.undo()) return
    e.preventDefault()
    grid.set()
  }
  return {
    session,
    ready: look.ready,
    draw() {
      if (gone) return
      grid = gridView(root, board.tree, {
        session,
        domain,
        linked,
        changed: (what, node) => board.changed(what, node),
        moving: () => board.moving(),
        settings,
      })
      addEventListener('keydown', undo)
      offs.push(() => removeEventListener('keydown', undo))
      if (wasOn(board.id)) queueMicrotask(cover)
    },
    configure: cover,
    dispose() {
      const held = !!configuring
      gone = true
      closeSettings()
      configuring?.dispose()
      for (const off of offs.splice(0)) off()
      grid?.dispose()
      root.replaceChildren()
      return held
    },
  }
}
