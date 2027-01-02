// The records of all that is running, in every project: the same list as Running now has (lib/running-now.js), and of
// each on it the agents it sent out. Those of features are in the feeds; a session's are read when it is on show.
import { ALL } from '../../lib/context.js'
import { itemsOf } from '../../lib/items.js'
import { Nothing } from '../../lib/panel.js'
import { lastEnded, rowsAt } from '../../lib/running-now.js'
import { DAY, MINUTE, SECOND } from '../../schema/units.js'
import { modelOf } from './model.js'

const OFTEN = 150 // ms: the list is made anew no more often than this, however fast the clock goes

/** paint(project) → { project: its name, color } · changed(): there is more to draw */
export async function everything(panel, { paint, changed }) {
  const { data, clock } = panel,
    feeds = {
      work: data.open('work'),
      fleet: data.open('fleet', { project: ALL }),
      activity: data.open('activity', { project: ALL }),
      waits: data.open('waits'),
    },
    records = { work: null, items: [], features: [], waits: [], sessions: null, only: null },
    sessions = new Map() // item key → { mark, model }, model null until it is read
  let models = new Map(), // feature → its model
    byFeature = new Map(), // name → its rows of the activity feed
    sums = new Map(), // session or run → how much it and its agents have done
    told = true,
    rows = [],
    at = NaN,
    when = 0
  const heard = data.watch('sessions', (d) => {
    records.sessions = d
    told = true
    changed()
  })
  await panel.still(Promise.all([...Object.values(feeds).map((f) => f.first), heard.first]))
  if (!feeds.work.value) throw new Nothing('The monitor has no work on record yet.')

  function take() {
    const { work, fleet, activity, waits } = Object.fromEntries(Object.entries(feeds).map(([k, f]) => [k, f.value]))
    Object.assign(records, {
      work,
      items: itemsOf(work),
      features: (fleet?.sessions ?? []).flatMap((s) => s.features),
      waits: waits?.open ?? [],
    })
    byFeature = new Map()
    for (const x of Object.values(activity?.sessions ?? {}).flat())
      (byFeature.get(x.feature) ?? byFeature.set(x.feature, []).get(x.feature)).push(x)
    sums = new Map()
    for (const u of work.units ?? []) {
      const id = u.id?.split('/')[0]
      if (id) sums.set(id, `${(parseInt(sums.get(id)) || 0) + u.n} ${u.b}`)
    }
    models = new Map()
    told = true
    changed()
  }
  take()
  for (const f of Object.values(feeds)) panel.react(() => f.value, take)

  const common = (project) => ({ ...paint(project), live: clock.live(), off: feeds.fleet.value?.off ?? [] })
  function featureOf(row) {
    const f = row.feature ?? { id: row.key, name: row.name, a: row.a, b: row.a, open: true, runs: [], size: null }
    if (!models.has(row.key))
      models.set(
        row.key,
        modelOf(f, byFeature.get(f.name) ?? [], {
          ...common(row.project),
          name: row.key,
          label: row.name,
          read: Date.parse(feeds.activity.value?.exported),
        }),
      )
    return models.get(row.key)
  }
  function sessionOf(row) {
    const { ids, k: kind, key } = row.item,
      mark = ids.map((id) => sums.get(id)).join(),
      had = sessions.get(key)
    if (had?.mark !== mark) read(row, kind, ids, { mark, model: had?.model ?? null })
    const bare = { id: key, name: row.name, alone: true, a: row.a, b: row.till, open: row.state !== 'over', runs: [] }
    return (
      sessions.get(key).model ?? { ...modelOf(bare, [], { ...common(row.project), name: key }), kind: wordOf(kind) }
    )
  }
  const wordOf = (kind) => (kind === 'run' ? 'agent run' : 'session')
  async function read(row, kind, ids, mine) {
    const { key } = row.item
    sessions.set(key, mine)
    const d = await data.selection([{ kind, ids }], { besides: true }).catch(() => null)
    if (sessions.get(key) !== mine) return // it has gone on, or is off the list
    const f = d?.fleet.sessions[0]?.features[0]
    if (!f) return void setTimeout(() => sessions.get(key) === mine && (mine.mark = null), 5 * SECOND)
    mine.model = {
      ...modelOf(f, d.activity.sessions[0] ?? [], {
        ...common(row.project),
        name: key,
        label: row.name,
        read: Date.parse(d.activity.exported),
      }),
      kind: wordOf(kind),
    }
    changed()
  }

  const until = clock.live()
  return {
    // a page of its own plays the last day
    start: until - DAY,
    until,
    /** of every agent of a feature, for what is usual */
    agents: () => [...byFeature.values()].flat().filter((x) => x.parent),
    get stops() {
      return feeds.activity.value?.stops ?? []
    },
    /** the work list's rows: what can be picked */
    items: () => records.items,
    /** what is running at a moment: [{ model, row }…], each project's together, and none moves while it runs */
    at(t) {
      const now = performance.now()
      if (told || Math.abs(t - at) >= MINUTE || (Math.abs(t - at) >= SECOND && now - when > OFTEN)) {
        told = false
        at = t
        when = now
        rows = rowsAt(records, t, clock.live()).sort(
          (x, y) =>
            (x.project < y.project ? -1 : x.project > y.project ? 1 : 0) || x.a - y.a || (x.key < y.key ? -1 : 1),
        )
        const here = new Set(rows.map((r) => r.item?.key))
        for (const key of sessions.keys()) if (!here.has(key)) sessions.delete(key)
      }
      return rows.map((row) => ({ row, model: row.item ? sessionOf(row) : featureOf(row) }))
    },
    mergedToday(t) {
      const day = new Date(t).setHours(0, 0, 0, 0)
      return records.features.filter((f) => !f.open && f.b >= day && f.b <= t).length
    },
    /** of each moment: how much is at work, a project more counting for most */
    busy(moments) {
      const units = (records.work.units ?? []).filter((u) => u.b >= moments[0])
      return moments.map((t) => {
        const on = units.filter((u) => u.a <= t && t <= u.b)
        return 10 * new Set(on.map((u) => u.p)).size + new Set(on.map((u) => u.id)).size
      })
    },
    last: (t) => lastEnded(records, t),
  }
}
