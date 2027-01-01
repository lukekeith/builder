// How long each agent's tool calls took, by what they were: for the treemap's shading (reports/kpis.mjs focusOf). There
// are hundreds of thousands of them and only the agents at work make more, so what each came to is kept, and worked out
// again for those whose calls were written since.
//
//   callTimes(db, starts)   agent → for each of starts, ms after it in the order of ACTS (app/lib/work.js). Not to be
//                           changed: it is the one that is kept
//   callsMoved(db, id)      whoever writes or deletes calls says whose; no id: anyone's
// Another program writing to the same database (cli.mjs) is noticed by SQLite's own count of that, and all is read
// again.
import { ACT, ACTS } from '../../app/lib/work.js'

const MANY = 300 // agents moved at once: reading all of them again is quicker
const kept = new WeakMap() // db → { key, version, moved: Set, all, times }

export function callsMoved(db, id = null) {
  const k = kept.get(db)
  if (!k) return
  if (id == null) k.all = true
  else k.moved.add(id)
}

export function callTimes(db, starts) {
  const key = starts.join(),
    version = db.get('pragma data_version')?.data_version,
    had = kept.get(db)
  const read = (times, id) => {
    const cols = starts.map((_, i) => `sum(case when at > ? then ms else 0 end) p${i}`).join(', ')
    for (const r of db.all(
      `select agent_id id, band, ${cols} from call where at > ?${id == null ? '' : ' and agent_id = ?'} group by 1, 2`,
      ...starts,
      Math.min(...starts),
      ...(id == null ? [] : [id]),
    )) {
      if (!(r.band in ACT)) continue
      const t =
        times.get(r.id) ??
        times
          .set(
            r.id,
            starts.map(() => new Array(ACTS.length).fill(0)),
          )
          .get(r.id)
      starts.forEach((_, i) => {
        t[i][ACT[r.band]] += r[`p${i}`]
      })
    }
  }
  if (had && !had.all && had.key === key && had.version === version && had.moved.size <= MANY) {
    for (const id of had.moved) {
      had.times.delete(id)
      read(had.times, id)
    }
    had.moved.clear()
    return had.times
  }
  const times = new Map()
  read(times)
  kept.set(db, { key, version, moved: new Set(), all: false, times })
  return times
}
