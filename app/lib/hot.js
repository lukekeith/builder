// Changes as they are saved, with no reload by hand. The monitor started for development (npm run dev:all) adds this to
// every page and tells it of each file saved under app/ (monitor/serve.mjs, --dev):
//   · a view (views/<name>/, its definition and its docs apart): only the panels showing that view are drawn again —
//     the rest of the page stays as it is. Its definition (view.js) is the whole page's to know
//   · anything else (what a view is, lib/, a page, a stylesheet): the page loads again
// When the monitor itself starts again with newer code (a change under monitor/), the page loads again once it is back;
// a monitor that only started again — the same code — is met with no reload.
if (top === window) {
  let boot = null
  const es = new EventSource('/dev/changes')
  es.addEventListener('boot', (e) => {
    if (boot != null && e.data !== boot) location.reload()
    boot = e.data
  }) // it went away and came back with other code
  es.onmessage = (e) => {
    let path = ''
    try {
      path = JSON.parse(e.data).path
    } catch {
      return
    }
    const view = /^views\/([\w-]+)\/(?!view\.js|docs\.js).+\.(?:js|css)$/.exec(path)?.[1]
    if (!view) return location.reload()
    // a view another view loads: the panels showing that one load again too
    const inside = { 'fleet-run': 'run', 'running-now': 'run', session: 'run' }
    const m = new URLSearchParams(location.search).get('m')
    // the view on its own page
    if ((m === view || m === inside[view]) && /view\.html$/.test(location.pathname)) return location.reload()
    dispatchEvent(
      new CustomEvent('builder:saved', {
        detail: { names: [view, ...Object.keys(inside).filter((m) => inside[m] === view)], at: Date.now() },
      }),
    ) // lib/seat.js
  }
}
