// What is going on now, for each of Spread's peaks: the tokens a second it is writing, or how many runs are at work.
// Its height follows that, and so does how fast what flows over the land goes.
//
//   const p = pulse(panel, { heard })    heard(): it has moved
//     p.want()                 tokens are asked for from here on, if they were not
//     p.tokens({ at, runs, project, keyOf })  → key → { now, most }   tokens a second, and the most of the last while
//                              at: looking back, that moment, or null · runs: the work feed's, as density.js has them
//                              project: only that one's (its name), or null · keyOf({ project, work, model })
//   heightOf(v, most)          → { tall, warm }: one with nothing going on is a low swell, with little of its color.
//                              By the square root, so that a little is still seen beside a lot
//   speedOf(tokens)            how fast it all flows: 1 for some 90 tokens a second, slow for none
import { measured } from '../../lib/density.js'
import { sum } from '../../lib/num.js'

const LOW = 0.05, // what is left of a peak with nothing going on
  CALM = 40, // tokens a second: where none have more, that would be the tallest
  BACK = 6 // ten-minute steps: the most of the last hour, when looking back
export const heightOf = (v, most) => {
  const k = Math.sqrt(Math.min(1, v / most))
  return { tall: LOW + (1 - LOW) * k, warm: 0.22 + 0.78 * Math.min(1, k * 4) }
}
export const speedOf = (tokens) => Math.min(3, 0.2 + 0.45 * Math.log2(1 + tokens / 35))
/** the most any has: what the tallest is as high as */
export const topOf = (all, least = CALM) => Math.max(least, ...[...all.values()].map((x) => x.most))

export function pulse(panel, { heard }) {
  let live = null, // the feed of them, as it is now
    past = null, // the records of them, for looking back
    asked = false,
    from = null, // the runs `old` was made of
    old = []
  const read = async () => {
    past = await panel.data.read('measure', { of: 'tokens' })
    from = null
    heard()
  }
  return {
    want() {
      if (asked) return
      asked = true
      panel.data.watch('tokensNow', (d) => {
        live = d
        heard()
      })
      read()
      panel.data.on('work', read)
    },
    tokens({ at, runs, project, keyOf }) {
      const out = new Map(),
        add = (it, now, most) => {
          const key = keyOf(it),
            had = out.get(key) ?? { now: 0, most: 0 }
          out.set(key, { now: had.now + now, most: had.most + most })
        }
      if (at == null) {
        for (const r of live?.runs ?? [])
          if (project == null || r.project === project) add(r, r.v.at(-1), Math.max(...r.v))
        return out
      }
      if (!past) return out
      if (from !== runs) [from, old] = [runs, measured(runs, past)]
      const step = Math.floor(at / past.step) * past.step
      for (const r of old) {
        if (r.b < step - BACK * past.step || r.spells[0].a > at) continue
        const rate = Array.from({ length: BACK }, () => 0)
        for (const x of r.spells)
          for (const [t, , n] of x.got) {
            const i = (step - Math.floor(t / past.step) * past.step) / past.step
            if (i >= 0 && i < BACK) rate[i] += (n * 1000) / past.step
          }
        if (sum(rate)) add({ project: r.p, work: r.kind, model: r.model }, rate[0], Math.max(...rate))
      }
      return out
    },
  }
}
