// The KPIs' real figures: read from the monitor (GET /api/kpis, monitor/kpis.mjs; Open waits: lib/waits.js) and put in
// place of the sample ones (kpi-sample.js REAL). One that has no real figure keeps its sample one and says so.
//
//   real.load()     read them (again); wait for it before the first drawing, so a sample figure is never shown for a real one
//   real.reading     a figure is still being worked out: load again in a few seconds
//   made(id)        is this KPI's figure made up? (false in the catalog's sample records, where everything is)
import { records } from './api.js'
import { REAL } from './kpi-sample.js'
import { waits } from './waits.js'

const NONE = { cur: null, prev: null, detail: [], before: [], step: 36e5 }
let kpis = null
export const real = {
  reading: false,
  async load() {
    const [d] = await Promise.all([records.base ? null : records.fresh('/api/kpis'), waits.load()])
    if (waits.data) REAL.set('open-waits', waits.figure)
    if (!d) return
    kpis = d.kpis
    this.reading = Object.values(kpis).some((k) => k[1]?.reading)
    for (const id of Object.keys(kpis)) REAL.set(id, (days) => { const f = kpis[id]?.[days] ?? NONE, from = kpis[id]?.since; return { days, ...f, series: f.detail, since: from > d.now - days * 864e5 ? from : null } })
  },
}
export const made = (id) => !records.base && !REAL.has(id)
