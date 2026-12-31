// Changes as they are saved, with no reload by hand. The monitor started for development (npm run dev:all) adds this to
// every page and tells it of each file saved under mockups/ (monitor/serve.mjs, --dev):
//   · a view (scenes/<id>.js, and the files beside its definition): only the panels showing that view are drawn again — the
//     rest of the page stays as it is. Its definition (view.js) is the whole page's to know
//   · anything else (what a view is, lib/, a page, a stylesheet): the page loads again
// When the monitor itself starts again with newer code (a change under monitor/), the page loads again once it is back;
// a monitor that only started again — the same code — is met with no reload.
// Only the outermost page listens; the views in its panels are its to reload.
if (window.top === window) {
  let boot = null
  const es = new EventSource('/dev/changes')
  es.addEventListener('boot', (e) => { if (boot != null && e.data !== boot) location.reload(); boot = e.data }) // it went away and came back with other code
  es.onmessage = (e) => {
    let path = ''
    try { path = JSON.parse(e.data).path } catch { return }
    const view = /^scenes\/(\d[\w-]*)(?:\.js|\/(?!view\.js).+\.js)$/.exec(path)?.[1]
    if (!view) return location.reload()
    const inside = { '16-run': '23-run', '22-session': '23-run' } // a view another view loads: the panels showing that one load again too
    const shows = (w) => { try { const m = new URLSearchParams(w.location.search).get('m'); return m === view || m === inside[view] } catch { return false } }
    if (shows(window) && /view\.html$/.test(location.pathname)) return location.reload() // the view on its own page
    const again = (doc) => { for (const f of doc.querySelectorAll('iframe')) { try { if (shows(f.contentWindow)) f.contentWindow.location.reload(); else again(f.contentDocument) } catch { /* a frame from elsewhere */ } } }
    again(document)
    dispatchEvent(new CustomEvent('builder:saved', { detail: { ids: [view, ...Object.keys(inside).filter((m) => inside[m] === view)], at: Date.now() } })) // those drawn in the page (lib/gridview.js)
  }
}
