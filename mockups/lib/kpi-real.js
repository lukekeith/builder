// The KPIs' real figures: the monitor's (monitor/kpis.mjs; Open waits: lib/waits.js) and put in
// place of the sample ones (kpi-sample.js REAL). One that has no real figure keeps its sample one and says so.
//
//   await real.on(fn)    hear the figures: the monitor sends them over its socket when they change (monitor/states.mjs), and
//                   fn() is called each time. Wait for it before the first drawing, so a sample figure is never shown for a real one
//   real.follow(on)  the real-time KPIs (monitor/pace.mjs): sent every two seconds for as long as on() says one is shown and
//                   the page is in view
//   await real.focus(fn)   where the time, spend or commits went, the same way; focus(days, by) then gives it
//   made(id)        is this KPI's figure made up? (false in the catalog's sample records, where everything is)
import { records } from './api.js'
import { REAL, MOTION } from './kpi-sample.js'
import { waits } from './waits.js'

const NONE = { cur: null, prev: null, detail: [], before: [] }
let kpis = null, now = null, went = null
// What is read is up to a few seconds old, so a moving chart is drawn that far behind: its next point is always known
// by the time it slides in. The figure itself is the latest there is.
const BEHIND = 3 * MOTION.step
function moving(id) {
  const { step, n } = MOTION, xs = now.values[id], end = Math.floor(Date.now() / step) * step
  const v = (t) => xs[Math.max(0, Math.min(xs.length - 1, xs.length - 1 - Math.round((now.end - t) / step)))]
  const line = (to, m) => Array.from({ length: m }, (_, i) => v(to - BEHIND - (m - 1 - i) * step)), series = line(end + step, n + 1)
  return { days: 1, motion: true, end, cur: xs.at(-1), prev: v(now.end - n * step), series, detail: series, step, before: line(end - n * step, n) }
}
const take = {
  now(d) { now = d; for (const id of Object.keys(d.values)) REAL.set(id, () => moving(id)) },
  kpis(d) {
    kpis = d.kpis
    for (const id of Object.keys(kpis)) REAL.set(id, (days) => { const f = kpis[id]?.[days] ?? NONE, from = kpis[id]?.since; return { days, ...f, ...d.buckets[days], series: f.detail, since: from > d.now - days * 864e5 ? from : null } })
  },
}
/** hear a state until this frame goes away; resolves once it has been heard */
async function hear(topic, path, fn) { const off = records.watch(topic, path, fn); addEventListener('pagehide', off); await off.first; return off }
export const real = {
  async on(fn) {
    if (records.base) { await waits.load(); if (waits.data) REAL.set('open-waits', waits.figure); return }
    let ready = false
    const then = () => { if (ready) fn() }
    await Promise.all([
      hear('kpis', '/api/kpis', (d) => { take.kpis(d); then() }),
      hear('waits', '/api/waits', (d) => { waits.data = d; REAL.set('open-waits', waits.figure); then() }),
      now ? null : hear('kpis:now', '/api/kpis/now', take.now).then((off) => off()), // once: followed only while one is shown
    ])
    ready = true
  },
  follow(on) {
    if (records.base) return
    let off = null
    const look = () => { const want = !document.hidden && on(); if (want && !off) off = records.watch('kpis:now', '/api/kpis/now', take.now); else if (!want && off) { off(); off = null } }
    setInterval(look, 1000); look()
    document.addEventListener('visibilitychange', look)
    addEventListener('pagehide', () => off?.())
  },
  get went() { return went },
  async focus(fn) { if (records.base) return; let ready = false; await hear('kpis:focus', '/api/kpis/focus', (d) => { went = d; if (ready) fn() }); ready = true },
}
export const made = (id) => !records.base && !REAL.has(id)
export const focus = (days, by) => went?.[days]?.[by] ?? null
