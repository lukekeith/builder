// How long each agent's tool calls took, by what they were: for the treemap's shading (reports/kpis.mjs focusOf). This
// works it out and keeps nothing: who writes the calls keeps what they came to (index.mjs callTimes).
//
//   readCalls(db, starts, times, id)   into times, agent → for each of starts, ms after it in the order of ACTS
//                                      (app/lib/work.js); id: that agent's alone
import { ACT, ACTS } from '../../app/lib/work.js'

export function readCalls(db, starts, times = new Map(), id = null) {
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
  return times
}
