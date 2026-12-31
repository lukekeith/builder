// What is waiting on the person: the features that have stopped, why, and what can be done about each.
//
//   data             { open, ignored, past }, as the monitor has it (observed); null until it is read
//   load() → data    read (again) · figure(days)   the Open waits KPI for a period, in the shape of lib/kpi-sample.js's
//   run(id, choice, message)   do one of the things a wait offers: the monitor runs it in a terminal window. The page
//                    says which, never a command · ignore(id) · count(id)   leave one out, until it stops again, or not
//                    — each answers why it was not done, or null
import * as mobx from '../../vendor/mobx.esm.js'
import { bucketsOf } from '../../lib/buckets.js'
import { DAY } from '../../schema/units.js'

/** how many waited at once, at most, in each bucket: at, when each began; the last ends at `end` */
export function line(past, at, end) {
  return at.map((a, i) => {
    const b = at[i + 1] ?? end,
      on = past.map(([x, y]) => [x, y ?? Infinity]).filter(([x, y]) => x <= b && y > a)
    return Math.max(
      0,
      ...on.map(([x]) => {
        const t = Math.max(x, a)
        return on.filter(([p, q]) => p <= t && q > t).length
      }),
    )
  })
}
export function figureOf(d, days, now = Date.now()) {
  const { by, at, before } = bucketsOf(days, now),
    cur = d.open.length,
    detail = line(d.past, at, now),
    then = now - days * DAY
  detail[detail.length - 1] = cur
  return {
    days,
    cur,
    prev: d.past.filter(([a, b]) => a <= then && (b ?? Infinity) > then).length,
    series: detail,
    detail,
    by,
    at,
    before: line(d.past, before, at[0]),
  }
}

export class Waits {
  data = null
  #feeds
  constructor(feeds) {
    this.#feeds = feeds
    mobx.makeAutoObservable(this, { data: mobx.observable.ref, figure: false })
  }
  take(d) {
    this.data = d
  }
  async load() {
    const d = await this.#feeds.fresh('/api/waits')
    if (d) this.take(d)
    return this.data
  }
  figure(days) {
    return figureOf(this.data, days)
  }
  run(id, choice, message) {
    return this.#say({ do: 'run', id, choice, message })
  }
  ignore(id) {
    return this.#say({ do: 'ignore', id })
  }
  count(id) {
    return this.#say({ do: 'count', id })
  }
  async #say(what) {
    const r = await this.#feeds.server.send('POST', '/api/waits', what)
    if (r.ok) {
      if (what.do !== 'run') this.#feeds.stale('/api/waits')
      return null
    }
    return r.status ? (r.body?.error ?? 'the monitor did not take it') : 'the monitor is not answering'
  }
}
