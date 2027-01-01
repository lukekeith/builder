// The KPIs' figures: the monitor's (monitor/reports/kpis.mjs, agents/pace.mjs, fleets/waits.mjs), and a sample one for
// a KPI it has none for.
//
//   figure(id, days)   what it is for a period (observed: it is drawn again when the monitor sends another)
//   real(id) · made(id) has it a figure of its own? · is what is shown made up? (never said of the sample records,
//   where all is)
//   take(d) · pace(d)   the monitor has sent them (lib/kpi-real.js)
import { byId } from '../../schema/kpi.js'
import * as mobx from '../../vendor/mobx.esm.js'
import { MOTION, figure as sampled } from '../../lib/kpi-sample.js'

const NONE = { cur: null, prev: null, detail: [], before: [] }
// What is read is up to a few seconds old, so a moving chart is drawn that far behind: its next point is always known
// by the time it slides in. The figure itself is the latest there is.
const BEHIND = 3 * MOTION.step
function moving(now, id) {
  const { step, n } = MOTION,
    xs = now.values[id],
    end = Math.floor(Date.now() / step) * step
  const v = (t) => xs[Math.max(0, Math.min(xs.length - 1, xs.length - 1 - Math.round((now.end - t) / step)))]
  const line = (to, m) => Array.from({ length: m }, (_, i) => v(to - BEHIND - (m - 1 - i) * step)),
    series = line(end + step, n + 1)
  return {
    days: 1,
    motion: true,
    end,
    cur: xs.at(-1),
    prev: v(now.end - n * step),
    series,
    detail: series,
    step,
    before: line(end - n * step, n),
  }
}

export class Kpis {
  sent = null // the figures, for every period
  now = null // the ones that move by the second
  #waits
  #sample
  constructor({ waits, sample }) {
    this.#waits = waits
    this.#sample = sample
    mobx.makeAutoObservable(this, {
      sent: mobx.observable.ref,
      now: mobx.observable.ref,
      figure: false,
      real: false,
      made: false,
    })
  }
  take(d) {
    this.sent = d
  }
  pace(d) {
    this.now = d
  }
  real(id) {
    return byId[id].source === 'waits'
      ? !!this.#waits.data
      : !!(this.now && id in this.now.values) || !!(this.sent && id in this.sent.kpis)
  }
  made(id) {
    return !this.#sample && !this.real(id)
  }
  figure(id, days) {
    if (byId[id].source === 'waits' && this.#waits.data) return this.#waits.figure(days)
    if (this.now && id in this.now.values) return moving(this.now, id)
    if (!this.sent || !(id in this.sent.kpis)) return sampled(id, days)
    const d = this.sent,
      k = d.kpis[id],
      f = k?.[days] ?? NONE
    return { days, ...f, ...d.buckets[days], series: f.detail, since: k?.since > d.now - days * 864e5 ? k.since : null }
  }
}
