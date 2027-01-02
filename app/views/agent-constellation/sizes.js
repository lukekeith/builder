// What an agent is sized by: one of the datasets a run can be held to (schema/datasets.js). How long it worked and its
// tool calls are in the records there are. The rest is the `measure` feed's, in bins of ten minutes, so how much there
// was at a moment between is its share of one.
import { amountBy, callsBy, callTimes, keyOf } from '../../lib/constellation.js'
import { MEASURES } from '../../lib/density.js'
import { DATASETS } from '../../schema/datasets.js'

/**
 * → { id, title, by(agent, t): how much by then · whole(row): an ended one's, out of the activity feed · own(model, t):
 * a session's own · said(n): in words, null for time · short(n) · notch(agent, n): how much it had at its n-th call, or
 * null where that is not known · stop(): others are used now }
 */
export async function sizesOf(panel, id, changed) {
  const about = { id, title: DATASETS[id].title.toLowerCase(), said: null, short: null, notch: null, stop() {} }
  if (id === 'active-time')
    return {
      ...about,
      by: (x) => x.took,
      whole: (x) => x.b - x.a,
      own: () => 0,
      notch: (x, n) => x.calls[n] - x.a,
    }
  const { said, tick } = MEASURES[id],
    words = { ...about, said, short: id === 'spend' ? said : tick }
  if (id === 'tool-calls')
    return {
      ...words,
      by: (x) => x.n,
      whole: (x) => callTimes(x).length,
      own: ({ calls }, t) => callsBy({ calls }, t),
      notch: (x, n) => n + 1,
    }

  let bins = new Map(),
    step = 1,
    used = true
  async function read() {
    const d = await panel.data.read('measure', { of: id }).catch(() => null)
    if (!d || !used) return
    step = d.step
    bins = new Map(
      Object.entries(d.runs).map(([run, list]) => {
        const at = run.indexOf('/')
        return [keyOf({ id: run, parent: at < 0 ? null : run.slice(0, at) }), list]
      }),
    )
    changed()
  }
  await read()
  const stop = () => (used = false)
  panel.data.on('work', () => used && read())
  panel.cleanup(stop)
  return {
    ...words,
    stop,
    by: (x, t) => amountBy(bins.get(x.key), step, x, t),
    whole: (x) => amountBy(bins.get(keyOf(x)), step, x, Infinity),
    own: ({ alone, f }, t) =>
      alone ? f.runs.reduce((n, r) => n + amountBy(bins.get(keyOf({ id: r.id, parent: null })), step, r, t), 0) : 0,
  }
}
