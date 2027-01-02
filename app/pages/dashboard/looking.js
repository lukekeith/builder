// What the dashboard's panels look at: one clock for every panel, the real one; and one thing looked at
// (selection.context) — what was picked last, where a panel can pick: kept with the dashboard.
// With `everything` (Running now is approved) no run picked is everything, in all projects: it opens so, whichever
// project it was left on, and a fleet that starts changes nothing. A kept pick the dashboard made by itself is let go,
// and where only a run can be picked and one is, the project stays that run's.
// Without, it opens on the project whose fleet is running now, and a fleet that starts is looked at and picked.
// A link (?run=) is read by the work list, and here where a dashboard can pick a run and has no work list.
//   await knownOf(domain) → { projects, at }   the projects there are, more as they are heard of, and what runs now:
//   the
//   page has them once, for every dashboard it shows
//   looking({ domain, session, known, focus, everything }) → { ready, dispose() } focus: what was kept · ready: what a
//   link names is picked. It asks the monitor for nothing but that
import * as mobx from '../../vendor/mobx.esm.js'
import { asRun, itemsOf, turnTo } from '../../lib/items.js'

export async function knownOf({ dashboards }) {
  const [projects, at] = await Promise.all([dashboards.projects(), dashboards.focus()])
  return { projects: projects.body ?? [], at: at.body ?? {} }
}

export function looking({ domain, session, known, focus = null, everything = false }) {
  const { dashboards } = domain,
    { selection, clock, timelines } = session,
    { projects, at } = known
  let gone = false
  session.clock.setTime(Date.now(), 1)
  const kept = focus?.project && projects.some((p) => p.id === focus.project) ? focus : null
  // a fleet run the dashboard moved to is no pick of the owner's
  const byItself = everything && focus?.run?.kind === 'fleet' && focus.run.id === focus.seen && focus.picked !== true
  const run = byItself ? null : (focus?.run ?? null)
  const all = () => everything && selection.provided?.includes('run') // no run picked is everything
  const whole = all() && !run
  selection.pick({
    project: whole ? null : (kept?.project ?? at.project ?? null),
    fleetRun: whole ? null : (kept?.fleetRun ?? null),
    run,
    more: byItself ? [] : (focus?.more ?? []),
    seen: focus?.seen ?? null,
    picked: !!(run && focus.picked),
    among: (run && focus.among) || null,
  })
  // A fleet run that starts is looked at (unless all is), at once and with no reload: the dashboard moves to it the
  // first time it hears of it (`seen` is the last one it moved to — so picking other work afterwards is not undone).
  const follow = (running) => {
    if (!running?.id || running.id === selection.now.seen || !projects.some((p) => p.id === running.project)) return
    // All is looked at, or, where only a run can be picked, that run's project: the fleet is only marked as heard of
    if (all() && (!selection.now.run || !selection.provided.includes('project')))
      return selection.pick({ seen: running.id })
    selection.pick({
      project: running.project,
      fleetRun: running.id,
      seen: running.id,
      ...(everything ? null : { run: { kind: 'fleet', id: running.id }, picked: false }),
    })
  }
  // What is picked in the work list is in the address — ?run=fleet:<fleet run> · session:<session>:<when> · run:<agent
  // run>:<when>, once for each — so the address can be copied and opens on the same thing (the work list reads it:
  // views/worklist/draw.js).
  const linked = new URLSearchParams(location.search).getAll('run')
  /** what the address names, of what is on record: picked, and the clock taken where it has to be to show it */
  const pickLinked = async () => {
    const work = await domain.feeds.read('work')
    if (!work || gone) return
    const items = itemsOf(work),
      [first, ...rest] = linked.map((k) => items.find((x) => x.key === k)).filter(Boolean)
    if (!first) return
    const turn = turnTo(first, { items, now: clock.now(), live: clock.live(), span: timelines.viewSpan })
    selection.pick({
      project: work.ids[first.p],
      ...(first.k === 'fleet' ? { fleetRun: first.id } : null),
      run: asRun(first),
      more: rest.map(asRun),
      took: !!turn,
    })
    if (!turn) return
    clock.seek(turn.at)
    // the timelines are laid out after this: their window is moved once they are there
    timelines.look(turn.end)
    if (!timelines.list.length)
      mobx.when(
        () => timelines.list.length > 0,
        () => timelines.look(turn.end),
      )
  }
  let ready = Promise.resolve()
  if (linked.length) {
    // a link is to what it names: a fleet running now does not take its place
    selection.pick({ seen: at.running?.id ?? selection.now.seen })
    if (selection.provided.includes('run') && !selection.provided.includes('project')) ready = pickLinked()
  } else follow(at.running)
  const linkOf = (r) =>
    !r ? null : r.kind === 'fleet' ? `fleet:${r.id}` : `${r.kind}:${r.ids?.[0] ?? ''}:${r.at ?? ''}`
  const address = (l) => {
    const u = new URL(location.href)
    u.searchParams.delete('run')
    for (const r of l) u.searchParams.append('run', linkOf(r))
    if (u.href !== location.href) history.replaceState(null, '', u)
  }
  if (!linked.length || !selection.provided.length) address(selection.context.runs)
  const unwatch = mobx.reaction(
    () => selection.context.runs.map(linkOf).join(),
    () => address(selection.context.runs),
  )
  const unhear = domain.feeds.on('work', async () => {
    const r = await dashboards.focus()
    if (r.ok && r.body?.running && !projects.some((p) => p.id === r.body.running.project))
      // a project first heard of with this run
      projects.push(...((await dashboards.projects()).body ?? []).filter((p) => !projects.some((x) => x.id === p.id)))
    if (!r.ok) return
    known.at = r.body ?? {}
    if (!gone) follow(known.at.running)
  })
  return {
    ready,
    dispose() {
      gone = true
      unwatch()
      unhear()
    },
  }
}
