// The KPIs' figures, for a panel that shows them: heard from the monitor for as long as it is there
// (stores/domain/kpis.js has them).
//
//   const real = realOf(panel)
//   await real.on(fn) hear the figures: the monitor sends them over its socket when they change
//   (monitor/feeds/states.mjs), and
//                   fn() is called each time. Wait for it before the first drawing, so a sample figure is never shown
//                   for a real one
//   real.follow(on) the real-time KPIs (monitor/feeds/pace.mjs): sent every two seconds for as long as on() says one is
//   shown and
//                   the page is in view
//   real.figure(id, days) · real.has(id) · real.made(id) a KPI's figure · is there a real one · is what is shown made
//   up?
export function realOf(panel) {
  const { data } = panel,
    { kpis, waits } = data
  /** hear a state for as long as the panel is there; resolves once it has been heard */
  async function hear(feed, fn) {
    const off = data.watch(feed, fn)
    await off.first
    return off
  }
  const pace = (d) => kpis.pace(d)
  return {
    async on(fn) {
      if (data.sample) {
        await waits.load()
        return
      }
      let ready = false
      const then = () => {
        if (ready) fn()
      }
      await Promise.all([
        hear('kpis', (d) => {
          kpis.take(d)
          then()
        }),
        hear('waits', (d) => {
          waits.take(d)
          then()
        }),
        kpis.now ? null : hear('pace', pace).then((off) => off()), // once: followed only while one is shown
      ])
      ready = true
    },
    follow(on) {
      if (data.sample) return
      let off = null
      const look = () => {
        const want = !document.hidden && on()
        if (want && !off) off = data.watch('pace', pace)
        else if (!want && off) {
          off()
          off = null
        }
      }
      panel.every(1000, look)
      look()
      panel.on(document, 'visibilitychange', look)
    },
    figure: (id, days) => kpis.figure(id, days),
    has: (id) => kpis.real(id),
    made: (id) => kpis.made(id),
  }
}
