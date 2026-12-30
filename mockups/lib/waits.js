// What is waiting on a person, for the Open waits KPI: its figure, read from the monitor's records, and the panel it
// opens — each thing that has stopped, why, and what can be done about it there and then.
//
//   waits.load()           read them (again) → the records, or null where there is no monitor to ask
//   waits.figure(days)     the KPI's figure for a period, in the shape of kpi-sample.js's
//   openWaits(anchor, { changed, closed })   the panel, beside the tile → its close()
//
// The records are GET /api/waits (monitor/waits.mjs). A choice is run by the monitor, in a terminal window: the page
// sends which wait and which choice, never a command.
import { records } from './api.js'
import { open } from './kpiedit.js'

const DAY = 864e5, STEPS = { 1: 24, 7: 12, 30: 4, 90: 2 } // steps to a day, as the other KPIs' lines have them
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** how many waited at once, at most, in each step of a line of n that ends at `end`; the last is `now` */
export function line(past, end, step, n) {
  return Array.from({ length: n }, (_, i) => {
    const b = end - (n - 1 - i) * step, a = b - step, on = past.map(([x, y]) => [x, y ?? Infinity]).filter(([x, y]) => x <= b && y > a)
    return Math.max(0, ...on.map(([x]) => { const t = Math.max(x, a); return on.filter(([p, q]) => p <= t && q > t).length }))
  })
}
export function figureOf(d, days, now = Date.now()) {
  const per = STEPS[days] ?? 4, step = DAY / per, n = days * per, cur = d.open.length
  const detail = line(d.past, now, step, n), before = line(d.past, now - days * DAY, step, n), then = now - days * DAY
  detail[n - 1] = cur
  return { days, cur, prev: d.past.filter(([a, b]) => a <= then && (b ?? Infinity) > then).length, series: detail, detail, step, before }
}

let data = null
export const waits = {
  get data() { return data }, set data(d) { data = d }, // sent by the monitor as it changes (lib/kpi-real.js)
  async load() { data = (await records.fresh('/api/waits')) ?? data; return data },
  figure: (days) => figureOf(data, days),
}
const sample = () => !!records.base
async function send(what) {
  try {
    const r = await fetch('/api/waits', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) }), said = await r.json().catch(() => null)
    return r.ok ? null : said?.error ?? 'the monitor did not take it'
  } catch { return 'the monitor is not answering' }
}

const CSS = `
.ke.waits { width: min(520px, calc(100vw - 24px)); max-height: min(680px, calc(100vh - 24px)); padding: 0; gap: 0; overflow: hidden; }
.waits > header { flex: none; padding: 14px 16px 12px; border-bottom: 1px solid rgba(255, 255, 255, .1); } .waits > header h4 { font-size: 14px; }
.waits .list { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.waits article { padding: 16px; border-bottom: 1px solid rgba(255, 255, 255, .08); } .waits article:last-child { border-bottom: 0; }
.waits .top { display: flex; align-items: baseline; gap: 8px; } .waits .top b { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; } .waits .top span { color: #8d97a8; } .waits .top em { margin-left: auto; font-style: normal; color: #8d97a8; white-space: nowrap; }
.waits .top i { flex: none; align-self: center; width: 8px; height: 8px; border-radius: 2px; background: #d28e05; } .waits .failed .top i { background: #e5484d; }
.waits article p { margin: 8px 0 0; color: #e8ecf2; overflow-wrap: anywhere; } .waits article p.dim { color: #8d97a8; } .waits article p u { text-decoration: none; color: #6d778a; }
.waits details { margin-top: 8px; } .waits summary { color: #8d97a8; cursor: pointer; } .waits summary:hover { color: #fff; } .waits details p { white-space: pre-line; }
.waits .do { display: grid; gap: 6px; margin-top: 12px; }
.waits .do > div { display: flex; gap: 6px; } .waits .do .go { flex: 1; min-width: 0; padding: 7px 10px; text-align: left; white-space: normal; }
.waits .do .first .go { background: #338ced; border-color: #338ced; color: #fff; font-weight: 600; } .waits .do .first .go:hover { background: #4b9cf2; }
.waits .do .copy, .waits .do .ig { flex: none; } .waits .do .ig { justify-self: start; border-color: transparent; padding-left: 0; color: #8d97a8; background: none; } .waits .do .ig:hover { color: #fff; }
.waits input { flex: 1; min-width: 0; height: 32px; box-sizing: border-box; padding: 0 9px; border: 1px solid #454d5c; border-radius: 6px; background: #0b0e14; color: #e8ecf2; font: inherit; outline: none; } .waits input:focus { border-color: #338ced; }
.waits .said { margin-top: 8px; color: #7fd18b; } .waits .said.no { color: #f2767a; }
.waits .none { padding: 28px 16px; text-align: center; color: #8d97a8; }
.waits .off { padding: 10px 16px; border-top: 1px solid rgba(255, 255, 255, .1); } .waits .off h5 { margin-bottom: 6px; } .waits .off div { display: flex; align-items: center; gap: 8px; padding: 3px 0; color: #8d97a8; } .waits .off div button { margin-left: auto; }
`
const ago = (ms) => { const m = Math.max(0, Math.round(ms / 6e4)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.round((m % 1440) / 60)} h` }

export function openWaits(anchor, { changed, closed } = {}) {
  const frame = (() => { try { return window.frameElement } catch { return null } })(), doc = frame?.ownerDocument ?? document
  if (!doc.getElementById('waits-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="waits-css">${CSS}</style>`)
  const el = Object.assign(doc.createElement('div'), { className: 'ke waits' }), said = new Map() // what became of a choice, by wait
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'What is waiting on you')
  let asking = null // the choice whose words are being written: `<wait>:<n>`
  const choice = (w, c, n) => {
    if (asking === `${w.id}:${n}`) return `<div class=first><input data-words placeholder="Commit message for your changes" aria-label="commit message"><button class=go style="flex:none" data-run=${n}>Commit and land</button></div>`
    return `<div${n ? '' : ' class=first'}><button class=go data-run=${n} title="${esc(c.command)}"${w.here && !sample() ? '' : ' disabled'}>${esc(c.label)}</button><button class=copy data-copy=${n} title="copy ${esc(c.command)}">Copy</button></div>`
  }
  const item = (w) => {
    const told = said.get(w.id), more = [w.stuck, w.step && `Recommended: ${w.step}`].filter(Boolean).join('\n\n')
    return `<article class="${esc(w.status)}" data-id="${esc(w.id)}"><div class=top><i></i><b>${esc(w.feature)}</b><span>${esc(w.project)}</span><em>${w.status === 'failed' ? 'failed' : 'parked'}${w.at ? ` · ${ago(Date.now() - w.at)} ago` : ''}</em></div>`
      + `<p>${esc(w.why ?? 'No reason is on record.')}</p>${w.next ? `<p class=dim><u>${/^\/builder:/.test(w.next) ? 'Next step:' : 'Yours to do first:'}</u> ${esc(w.next)}</p>` : ''}${more ? `<details><summary>What was found</summary><p>${esc(more)}</p></details>` : ''}`
      + `<div class=do>${w.choices.map((c, n) => choice(w, c, n)).join('')}<button class=ig data-ignore title="leave it out of the count until it stops again"${sample() ? ' disabled' : ''}>Ignore until it stops again</button></div>`
      + `${told ? `<div class="said${told.bad ? ' no' : ''}" role=status>${esc(told.text)}</div>` : ''}</article>`
  }
  const draw = () => {
    const d = waits.data ?? { open: [], ignored: [] }, top = el.querySelector('.list')?.scrollTop ?? 0, opened = new Set([...el.querySelectorAll('details[open]')].map((x) => x.closest('article').dataset.id))
    el.innerHTML = `<header><h4>${d.open.length ? `${d.open.length} waiting on you` : 'Nothing is waiting on you'}</h4><p>${sample() ? 'Sample records: the choices are shown, not run.' : d.open.length ? 'A choice opens a terminal window in the project and runs there.' : 'A feature that stops and needs you will be listed here.'}</p></header>`
      + `<div class=list>${d.open.map(item).join('')}</div>`
      + (d.ignored.length ? `<div class=off><h5>Ignored</h5>${d.ignored.map((w) => `<div data-id="${esc(w.id)}"><span>${esc(w.feature)} · ${esc(w.project)}</span><button data-count>Count it again</button></div>`).join('')}</div>` : '')
    el.querySelector('.list').scrollTop = top
    for (const x of el.querySelectorAll('article')) if (opened.has(x.dataset.id) && x.querySelector('details')) x.querySelector('details').open = true
    el.querySelector('[data-words]')?.focus()
  }
  const again = async () => { await waits.load(); draw(); shown.place(); changed?.() }
  const run = async (id, n) => {
    const w = waits.data.open.find((x) => x.id === id), c = w?.choices[n]
    if (!c) return
    const words = el.querySelector('[data-words]')?.value.trim() ?? ''
    if (c.asks && asking !== `${id}:${n}`) { asking = `${id}:${n}`; return draw() }
    if (c.asks && !words) return el.querySelector('[data-words]').focus()
    asking = null
    const bad = await send({ do: 'run', id, choice: n, message: words || undefined })
    said.set(id, bad ? { bad: true, text: `Not started: ${bad}.` } : { text: 'Started in a terminal window. It leaves this list when the feature moves on.' })
    draw()
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'), id = b?.closest('[data-id]')?.dataset.id
    if (!b || !id) return
    if (b.dataset.run != null) return run(id, +b.dataset.run)
    if (b.dataset.copy != null) {
      const c = waits.data.open.find((x) => x.id === id)?.choices[+b.dataset.copy]
      try { await doc.defaultView.navigator.clipboard.writeText(c.command); b.textContent = 'Copied' } catch { b.textContent = 'Could not copy' }
      return
    }
    const on = b.dataset.ignore != null, bad = await send({ do: on ? 'ignore' : 'count', id })
    if (bad) { said.set(id, { bad: true, text: `Not done: ${bad}.` }); return draw() }
    said.delete(id); records.stale?.('/api/waits'); await again()
  })
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.words != null) { const [id, n] = [asking.slice(0, asking.lastIndexOf(':')), +asking.slice(asking.lastIndexOf(':') + 1)]; run(id, n) } })
  draw()
  const shown = open(anchor, el, closed, true)
  return Object.assign(() => shown.close(), { redraw: () => { if (!asking) { draw(); shown.place() } } })
}
