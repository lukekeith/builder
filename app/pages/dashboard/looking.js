// What the dashboard's panels look at: one clock for every panel, the real one; and one thing looked at
// (selection.context) — what was
// picked last, where a panel can pick: kept with the dashboard, or with none kept the project whose fleet is running
// now — else everything.
//   looking({ domain, session, focus }) → { projects } focus: what was kept · projects: those there are, more as they
//   are heard of
import * as mobx from '../../vendor/mobx.esm.js'

export async function looking({ domain, session, focus = null }) {
  const { dashboards } = domain,
    { selection } = session
  session.clock.setTime(Date.now(), 1)
  const projects = (await dashboards.projects()).body ?? []
  const kept = focus?.project && projects.some((p) => p.id === focus.project) ? focus : null
  const at = (await dashboards.focus()).body ?? {}
  selection.pick({
    project: kept?.project ?? at.project ?? null,
    fleetRun: kept?.fleetRun ?? null,
    run: focus?.run ?? null,
    more: focus?.more ?? [],
    seen: focus?.seen ?? null,
  })
  // A fleet run that starts is looked at, at once and with no reload of the page: the dashboard moves to it the first
  // time it hears of it (`seen` is the last one it moved to — so picking other work afterwards is not undone).
  const follow = (running) => {
    if (running?.id && running.id !== selection.now.seen && projects.some((p) => p.id === running.project))
      selection.pick({
        project: running.project,
        fleetRun: running.id,
        run: { kind: 'fleet', id: running.id },
        seen: running.id,
      })
  }
  // What is picked in the work list is in the address — ?run=fleet:<fleet run> · session:<session>:<when> · run:<agent
  // run>:<when>, once for each — so the address can be copied and opens on the same thing (the work list reads it:
  // views/21-worklist/draw.js).
  const linked = new URLSearchParams(location.search).get('run')
  if (linked)
    // a link is to what it names: a fleet running now does not take its place
    selection.pick({ seen: at.running?.id ?? selection.now.seen })
  else follow(at.running)
  const linkOf = (r) =>
    !r ? null : r.kind === 'fleet' ? `fleet:${r.id}` : `${r.kind}:${r.ids?.[0] ?? ''}:${r.at ?? ''}`
  const address = (l) => {
    const u = new URL(location.href)
    u.searchParams.delete('run')
    for (const r of l) u.searchParams.append('run', linkOf(r))
    if (u.href !== location.href) history.replaceState(null, '', u)
  }
  if (!linked || !selection.provided.length) address(selection.context.runs)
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
