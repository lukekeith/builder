// The records of what is picked, or of one fleet run: the one chosen here, or the one of the moment on the clock.
import { ALL } from '../../lib/context.js'
import { Nothing } from '../../lib/panel.js'
import { modelOf } from './model.js'

/** picks: panel.context.runs · all: no one project is looked at · paint and changed: as everything.js has them */
export async function chosen(panel, { picks, all, paint, changed }) {
  const { data, clock } = panel,
    read = async () => {
      const picked = picks.length ? await data.selection(picks) : null
      if (picked) return { ...picked, picked: true }
      const [fleet, activity] = await Promise.all(
        all ? ['fleet', 'activity'].map((feed) => data.read(feed, { project: ALL })) : [data.fleet(), data.activity()],
      )
      return { fleet, activity, picked: false }
    },
    runAt = (sessions) =>
      Math.max(
        0,
        sessions.findLastIndex((s) => s.a <= clock.now()),
      )
  const { fleet, activity, picked } = await read()
  if (!fleet?.sessions.length || !activity) throw new Nothing('No fleet has run in this project yet.')
  const id = picked
      ? 0
      : clock.shared
        ? runAt(fleet.sessions)
        : fleet.sessions[panel.options.s]
          ? panel.options.s
          : fleet.default,
    start = fleet.sessions[id].a
  let sessions = [],
    stops = [],
    others = [],
    models = []
  function take({ fleet, activity }) {
    const rows = activity.sessions[id] ?? [],
      about = { read: Date.parse(activity.exported), live: clock.live(), off: fleet.off ?? [] }
    sessions = fleet.sessions
    stops = activity.stops ?? []
    others = Object.values(activity.sessions).flatMap((l) => l.filter((x) => x.parent))
    models = sessions[id].features.map((f) => ({
      model: modelOf(f, rows, { ...about, ...paint(f.project ?? fleet.id) }),
      row: null,
    }))
  }
  take({ fleet, activity })

  let asked = 0
  data.on(picked ? 'work' : 'project', async () => {
    const mine = ++asked,
      next = await read()
    if (mine !== asked || !next.fleet || !next.activity) return
    if (next.picked !== picked || next.fleet.sessions[id]?.a !== start)
      return panel.restart('the fleet runs have changed')
    take(next)
    changed()
  })
  return {
    id,
    start,
    until: fleet.sessions[id].b,
    project: fleet.project,
    get sessions() {
      return sessions
    },
    get stops() {
      return stops
    },
    agents: () => others,
    at: () => models,
    last: () => null,
    /** the clock has gone to another fleet run */
    strayed: () => clock.shared && !picked && runAt(sessions) !== id,
  }
}
