// Test runs: every run of every project's test service, live, in the column of the step it is at. A run is a glob. When
// it moves on it stretches across to the next column and pulls itself together there: straight along its row, always —
// it takes the first place on the left, and what stands there is pushed to the right (lib/testboard.js has the rules).
//
//   · a glob    in its project's color, with a ring of the same at half strength. In Result its color is how it ended
//   · beside it, where labels are on, its name and the time it has been at this step; amber past two thirds of its
//               command's time limit. A glob that shares its place says it under the pointer alone, as all do with
//               labels off
//   · pointed at: it is white, and the way it came is drawn along its row, with the time it spent at each step
//   · a run whose service does not say its step lies across all the steps it might be at, and is in no one of them
//   · in a narrow panel the steps of testing are one column, and the step is a word beside the glob
//
// It is still nearly all of the time: it is drawn while something moves, and else once a second, for the time.
// Records: panel.data.watch('tests') (monitor/feeds/tests.mjs). Always the present: it follows no clock.
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { projectColors } from '../../lib/projects.js'
import { ALL } from '../../lib/context.js'
import * as B from '../../lib/testboard.js'
import { painter } from './paint.js'
import { told } from './tip.js'

const TOP = 42, // the headings
  FOOT = 26, // what there was today
  SEVEN = 700 // the least width seven columns read well in

export async function mount(panel) {
  const set = panel.options
  let work = await panel.data.work(),
    colors = projectColors(work)
  panel.el.innerHTML = '<div class=tr><canvas></canvas><div class=tr-tip role=tooltip hidden></div></div>'
  const root = panel.el.querySelector('.tr'),
    tip = panel.el.querySelector('.tr-tip'),
    paper = canvas(null, { el: root.querySelector('canvas'), look: 'over' }),
    paint = painter({ set, color: (r) => colors.of(r.project) }),
    calm = matchMedia('(prefers-reduced-motion: reduce)')

  const board = B.board(),
    globs = new Map() // id → { run, at, to, out: it is leaving, and how much of it is left }
  let state = null,
    size = { w: 0, h: 0 },
    seen = 0, // when a frame was last drawn
    moving = false,
    over = null, // the run under the pointer
    pointer = null

  /** put what there is on the board, and give each glob the place it is to be at */
  function seat(jump = false) {
    if (!state || !size.w) return
    const project = panel.data.project(),
      runs = B.shown(state.runs, {
        now: Date.now(),
        green: +set.stay,
        project: project && project !== ALL ? project : null,
        commits: set.kinds === 'all',
      }),
      h = Math.max(20, size.h - TOP - FOOT),
      moved = new Set(B.seat(board, runs, { most: B.mostRows(h), fewest: B.fewestRows(h), narrow: size.w < SEVEN })),
      f = (paint.fit = B.fit(board, { w: size.w, h, top: TOP }))
    const here = new Set(runs.map((r) => r.id))
    for (const [id, g] of globs) if (!here.has(id)) g.gone ??= 1
    for (const run of runs) {
      const p = B.placeOf(board, run.id),
        to = { ...B.restOf(board, run.id, f), alone: p.of === 1, col: p.col }
      const had = globs.get(run.id)
      if (!had || had.gone) {
        // new, it grows where it stands
        globs.set(run.id, { run, to, at: { ...B.start(to), d: jump || calm.matches ? to.d : 0 } })
        continue
      }
      had.run = run
      had.to = to
      if (jump) Object.assign(had.at, B.start(to))
      else if (moved.has(run.id)) B.go(had.at)
    }
    if (over && !here.has(over)) over = null
    if (jump) for (const [id, g] of globs) if (g.gone) globs.delete(id)
    moving = true
  }

  function draw() {
    const { g, w, h } = paper.clear()
    paint.all(g, { w, h, now: Date.now(), state, globs, over })
  }
  function point() {
    over = null
    if (pointer)
      for (const [id, g] of globs) {
        const { front, back, y, d } = g.at,
          x = Math.max(Math.min(front, back), Math.min(Math.max(front, back), pointer.x))
        if (!g.gone && Math.hypot(pointer.x - x, pointer.y - y) <= d / 2 + 3) over = id
      }
    const g = globs.get(over)
    tip.hidden = !g
    if (!g) {
      root.style.cursor = ''
      return
    }
    root.style.cursor = fleetOf(g.run) ? 'pointer' : ''
    tip.innerHTML = told(g.run, Date.now())
    // under the times of the way it came, or over it all where there is no room
    const { y, d } = g.at,
      under = y + d / 2 + 24,
      top = under + tip.offsetHeight + 4 < size.h ? under : y - d / 2 - 10 - tip.offsetHeight
    tip.style.left = `${Math.max(4, Math.min(size.w - tip.offsetWidth - 4, pointer.x - 20))}px`
    tip.style.top = `${Math.max(4, top)}px`
  }

  panel.on(root, 'pointermove', (e) => {
    pointer = panel.point(e, root)
    point()
    moving = true
  })
  panel.on(root, 'pointerleave', () => {
    pointer = null
    point()
    moving = true
  })
  /** the fleet run a test was asked for in, for the panels that show one: the latest that has its feature */
  const fleetOf = (r) =>
    work.fleets.filter((f) => work.ids[f.p] === r.projectId && f.feats.includes(r.feature)).sort((a, b) => b.a - a.a)[0]
  panel.on(root, 'click', () => {
    const r = globs.get(over)?.run,
      f = r && fleetOf(r)
    if (f) panel.selection.set({ project: r.projectId, fleetRun: f.id, run: { kind: 'fleet', id: f.id } })
  })
  panel.data.on('work', async () => {
    work = await panel.data.work()
    colors = projectColors(work)
    moving = true
  })
  const heard = panel.data.watch('tests', (d) => {
    const first = !state
    state = d
    // not seen for a while, or never: everything is in its place, with nothing played back
    seat(first || document.hidden || performance.now() - seen > 1500)
  })
  await heard.first
  panel.observe(root, () => {
    const was = size
    size = { w: root.clientWidth, h: root.clientHeight }
    seat(!was.w || was.w !== size.w || was.h !== size.h)
  })
  panel.react(
    () => panel.context.project,
    () => seat(true),
  )
  // one that is over leaves by the time alone
  panel.every(1000, () => {
    seat()
    if (pointer) point()
  })
  panel.frame((now) => {
    const dt = seen ? (now - seen) / 1000 : 0
    seen = now
    if (!moving) return
    moving = false
    for (const [id, g] of globs) {
      if (g.gone) {
        g.gone -= calm.matches ? 1 : dt / 0.25
        if (g.gone <= 0) globs.delete(id)
        else moving = true
      }
    }
    const here = new Map([...globs].filter(([, g]) => !g.gone).map(([id, g]) => [id, g.at]))
    if (paint.fit && B.step(board, here, paint.fit, dt || 1 / 60, calm.matches)) moving = true
    draw()
  })
}
