// What the dashboard's panels look at: one clock for every panel, the real one; and one thing looked at
// (selection.context) — what was picked last, where a panel can pick: kept with the dashboard, or with none kept the
// project whose fleet is running now — else everything.
// A fleet that starts is looked at: its project and fleet run. With `everything` (Running now is approved) Run stays on
// all that is at work, and a kept pick the dashboard made by itself is let go; without, the fleet is picked. With
// `everything`, where only a run can be picked and one is, the project stays that run's.
// A link (?run=) is read by the work list, and here where a dashboard can pick a run and has no work list.
//   looking({ domain, session, focus, everything }) → { projects } focus: what was kept · projects: those there are,
//   more as they are heard of
import * as mobx from '../../vendor/mobx.esm.js'
import { asRun, itemsOf, turnTo } from '../../lib/items.js'

export async function looking({ domain, session, focus = null, everything = false }) {
  const { dashboards } = domain,
    { selection, clock, timelines } = session
  session.clock.setTime(Date.now(), 1)
  const projects = (await dashboards.projects()).body ?? []
  const kept = focus?.project && projects.some((p) => p.id === focus.project) ? focus : null
  const at = (await dashboards.focus()).body ?? {}
  // a fleet run the dashboard moved to is no pick of the owner's
  const byItself = everything && focus?.run?.kind === 'fleet' && focus.run.id === focus.seen && focus.picked !== true
  const run = byItself ? null : (focus?.run ?? null)
  selection.pick({
    project: kept?.project ?? at.project ?? null,
    fleetRun: kept?.fleetRun ?? null,
    run,
    more: byItself ? [] : (focus?.more ?? []),
    seen: focus?.seen ?? null,
    picked: !!(run && focus.picked),
  })
  // A fleet run that starts is looked at, at once and with no reload of the page: the dashboard moves to it the first
  // time it hears of it (`seen` is the last one it moved to — so picking other work afterwards is not undone).
  const follow = (running) => {
    if (!running?.id || running.id === selection.now.seen || !projects.some((p) => p.id === running.project)) return
    // Where only a run can be picked and one is, the project shown is that run's: the fleet is only marked as heard of
    if (everything && selection.now.run && !selection.provided.includes('project'))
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
    if (!work) return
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
  if (linked.length) {
    // a link is to what it names: a fleet running now does not take its place
    selection.pick({ seen: at.running?.id ?? selection.now.seen })
    if (selection.provided.includes('run') && !selection.provided.includes('project')) await pickLinked()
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
  mobx.reaction(
    () => selection.context.runs.map(linkOf).join(),
    () => address(selection.context.runs),
  )
  domain.feeds.on('work', async () => {
    const r = await dashboards.focus()
    if (r.ok && r.body?.running && !projects.some((p) => p.id === r.body.running.project))
      // a project first heard of with this run
      projects.push(...((await dashboards.projects()).body ?? []).filter((p) => !projects.some((x) => x.id === p.id)))
    if (r.ok) follow(r.body?.running)
  })
  return { projects }
}
