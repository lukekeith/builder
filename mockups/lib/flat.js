// The page a view is drawn on: a header, a legend and a scrubber, laid out in normal flow so the chart fills whatever
// space is left.
import { store } from './store.js'

const CSS = `
.flat { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 10px; padding: 16px 20px 12px; overflow: hidden; }
.flat > header { display: flex; gap: 14px; align-items: flex-start; flex-wrap: wrap; }
.flat > header .n { font-size: 12px; color: var(--dim); border: 1px solid var(--rule); border-radius: 6px; padding: 3px 7px; margin-top: 3px; }
.flat h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -.01em; }
.flat header p { margin: 2px 0 0; color: var(--dim); }
.flat header nav { margin-left: auto; display: flex; gap: 6px; }
.flat header nav a { color: var(--dim); text-decoration: none; font-size: 12px; padding: 4px 10px; border: 1px solid var(--rule); border-radius: 999px; background: var(--panel); }
.flat .bar { display: flex; gap: 10px 22px; align-items: center; flex-wrap: wrap; }
.flat .bar select { background: var(--panel); color: var(--text); border: 1px solid var(--rule); border-radius: 8px; padding: 5px 8px; font: inherit; font-size: 12px; max-width: min(100%, 460px); }
.flat .views { display: flex; border: 1px solid var(--rule); border-radius: 8px; background: var(--panel); overflow: hidden; }
.flat .views button { all: unset; cursor: pointer; padding: 5px 12px; font-size: 12px; color: var(--dim); white-space: nowrap; }
.flat .views button + button { border-left: 1px solid var(--rule); }
.flat .views button.on { color: var(--text); background: rgba(255, 255, 255, .09); }
/* things to do, as icons — the look of the master timeline's transport: a view puts <div class=acts><button title=…><svg>…</button>…</div> in its bar */
.flat .acts { display: flex; align-items: center; gap: 4px; }
.flat .acts button { all: unset; cursor: pointer; width: 32px; height: 32px; border-radius: 6px; display: grid; place-content: center; color: var(--dim); }
.flat .acts button:hover { color: var(--text); background: rgba(255, 255, 255, .07); }
.flat .acts button:disabled { opacity: .3; pointer-events: none; }
.flat .acts svg { width: 20px; height: 20px; fill: currentColor; display: block; }
.flat .stats { display: flex; gap: 6px 22px; flex-wrap: wrap; }
.flat .stats div { display: flex; flex-direction: column; }
.flat .stats span { color: var(--dim); font-size: 11px; }
.flat .stats b { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.flat .chart { flex: 1 1 0; min-height: 0; overflow: hidden; touch-action: none; cursor: grab; border: 1px solid var(--rule); border-radius: 10px; background: rgba(255, 255, 255, .012); }
.flat .chart:active { cursor: grabbing; }
.flat .chart, .flat .chart * { user-select: none; -webkit-user-select: none; }
.flat .chart.onplay #playhead > path:first-child, .flat .chart.onplay #play { stroke: #338ced; stroke-opacity: 1; } .flat .chart.onplay #playhead rect, .flat .chart.onplay #playh rect { fill: #338ced; }
.flat .chart svg { width: 100%; height: 100%; }
.flat .span { position: relative; flex: none; height: 10px; border-radius: 5px; background: rgba(255, 255, 255, .08); cursor: pointer; touch-action: none; }
.flat .span .win { position: absolute; top: 0; bottom: 0; border-radius: 5px; background: rgba(174, 188, 214, .45); cursor: grab; }
.flat .span .now { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: #e8ecf2; pointer-events: none; }
.flat .chart svg { display: block; }
.flat > footer { display: flex; justify-content: space-between; align-items: flex-end; gap: 10px 24px; flex-wrap: wrap; }
.flat .legend { max-width: none; }
.flat .legend i { box-shadow: none; }
.flat .legend i.soft { border-radius: 2px; opacity: .35; }
.flat .src { text-align: left; }
.flat .scrub { position: static; }
.flat .spds { display: flex; flex: none; border: 1px solid var(--rule); border-radius: 999px; overflow: hidden; }
.flat .spds:empty { display: none; }
.flat .spds button { width: auto; padding: 1px 9px; font-size: 11px; color: var(--dim); white-space: nowrap; }
.flat .spds button + button { border-left: 1px solid var(--rule); }
.flat .spds button.on { color: var(--text); background: rgba(255, 255, 255, .1); }
/* small windows: the chart keeps the room, the explanatory text gives it up */
@media (max-height: 760px), (max-width: 900px) {
  .flat { gap: 6px; padding: 10px 12px 8px; }
  .flat header p, .flat .src { display: none; }
}
@media (max-height: 560px), (max-width: 620px) {
  .flat h1 { font-size: 16px; }
  .flat header nav, .flat > footer, .flat .stats div:nth-child(n+5) { display: none; }
  .flat .scrub output { min-width: 0; font-size: 11px; }
  .flat .spds button:not(.on) { display: none; }
}
`

/**
 * Where the hover tip is drawn. On a page of its own: in the page. In a grid cell the page is a frame, and a frame cuts
 * off whatever reaches its edge — so there the tip is put in the page that holds the grid, over every cell, and placed
 * by where the frame sits in it. It takes the view's styles with it (in a shadow root, so they touch nothing else there).
 * Returns { el, place(e) }: the tip's element, and a call that puts it beside the pointer of event e, inside the window.
 */
function tipLayer(own) {
  const beside = (el, x, y, W, H) => { el.style.transform = `translate(${x + 16 + el.offsetWidth > W - 8 ? Math.max(8, x - 16 - el.offsetWidth) : x + 16}px,${Math.max(8, Math.min(y + 16, H - el.offsetHeight - 8))}px)` }
  let frame = null
  try { frame = new URLSearchParams(location.search).has('widget') && window.frameElement?.ownerDocument?.body ? window.frameElement : null } catch { /* a frame from elsewhere: no reaching out */ }
  if (!frame) return { el: own, place: (e) => beside(own, e.clientX, e.clientY, innerWidth, innerHeight) }
  const doc = frame.ownerDocument, host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' }), body = getComputedStyle(document.body)
  host.className = 'tip-layer'; host.style.cssText = `position:fixed;inset:0;z-index:900;pointer-events:none;font:${body.font};color:${body.color}`
  root.innerHTML = '<style></style><div id=app><div class=tip></div></div>'
  doc.body.append(host); own.remove()
  addEventListener('pagehide', () => host.remove())
  const css = root.querySelector('style'), el = root.querySelector('.tip')
  let seen = -1
  const styles = () => { // the view's own styles, taken again when it has added to them
    const n = [...document.styleSheets].reduce((k, s) => k + s.cssRules.length, 0)
    if (n === seen) return
    seen = n
    css.textContent = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n').replaceAll(':root', ':host') + '\n#app { position: fixed; inset: 0; background: none; pointer-events: none; }'
  }
  return { el, place: (e) => { styles(); const r = frame.getBoundingClientRect(), w = doc.defaultView; beside(el, r.left + e.clientX, r.top + e.clientY, w.innerWidth, w.innerHeight) } }
}

/** the views before and after this one, as links. Only a page of its own has them, so only that one reads what views there are */
const neighbours = async (n, nav) => {
  const { SCENES } = await import('./scenes.js'), i = SCENES.findIndex((s) => s.n === n), prev = SCENES.at(i - 1), next = SCENES[(i + 1) % SCENES.length]
  nav.insertAdjacentHTML('beforeend', `<a href="?m=${prev.id}">← ${prev.n}</a><a href="?m=${next.id}">${next.n} →</a>`)
}

export function page(o) {
  const app = document.getElementById('app'), embed = new URLSearchParams(location.search).has('embed')
  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`)
  document.title = `${o.n} ${o.title} — Builder viz`
  app.innerHTML = `<div class=flat>
    <header><span class=n>${o.n}</span><div><h1>${o.title}</h1><p>${o.question}</p></div>${embed ? '' : '<nav><a href="catalog">catalog</a></nav>'}</header>
    <div class=bar><div class=stats></div></div>
    <div class=chart></div>
    <div class=span title="the stretch of time on screen, within the whole session — drag to move it"><i class=win></i><i class=now></i></div>
    <footer><ul class=legend>${(o.legend ?? []).map((l) => `<li><i class="${l.shape ?? ''}" style="--c:${l.c}"></i>${l.label}</li>`).join('')}</ul>
    <div class=src>${o.encoding ? `<span>${o.encoding}</span>` : ''}<span>reads <code>${o.source}</code> · ${o.real ?? 'sample data'}</span></div></footer>
    <div class=scrub><button tabindex=-1 title="play or pause (space) · R restarts"></button><button tabindex=-1 class=spd title="playback speed"></button><div class=spds title="playback speed"></div><input tabindex=-1 type=range min=0 max=1000 value=0 aria-label="time"><output></output></div>
  </div><div class=tip></div>`
  if (!embed) neighbours(o.n, app.querySelector('nav'))
  const $ = (q) => app.querySelector(q), chart = $('.chart'), layer = tipLayer($('.tip')), tipEl = layer.el, btn = $('.scrub button'), spd = $('.spd'), bar = $('.scrub input'), out = $('.scrub output')

  // time: the same contract as the 3D stage — t is owned by the scrubber
  const tm = { end: 60, rate: 1, loop: false, start: 0, label: String, ...o.time }
  // Under a shared clock (lib/store.js — a grid sets one) the page does not keep time itself: every frame it reads
  // the moment off that clock, so all the views on the grid show the same one. time.ms says how a moment (epoch ms)
  // maps onto this page's own clock.
  const led = () => store.shared && !!tm.ms, t0 = led() ? Math.max(0, Math.min(tm.end, tm.ms(store.now()))) : tm.start
  let t = t0, playing = true, held = false, gear = tm.speed ?? 0, last = performance.now()
  const frames = [], mult = () => (tm.speeds ? tm.speeds[gear] : 1)
  const seek = (x) => { t = Math.max(0, Math.min(tm.end, x)) }
  const toggle = () => { if (!playing && t >= tm.end) seek(0); playing = !playing }
  spd.hidden = !tm.speeds || !!tm.speedMenu
  if (tm.speeds && tm.speedMenu) { // every speed on show, named by the page (speedNames), instead of one button that cycles
    const spds = $('.spds'), mark = () => { for (const b of spds.children) b.classList.toggle('on', +b.dataset.g === gear) }
    spds.innerHTML = tm.speeds.map((v, i) => `<button tabindex=-1 data-g=${i}>${tm.speedNames?.[i] ?? v + '×'}</button>`).join('')
    spds.addEventListener('click', (e) => { if (e.target.dataset?.g == null) return; gear = +e.target.dataset.g; mark(); e.target.blur() })
    mark()
  }
  spd.addEventListener('click', () => { gear = (gear + 1) % tm.speeds.length; spd.blur() })
  btn.addEventListener('click', () => { toggle(); btn.blur() })
  bar.addEventListener('input', () => seek((bar.value / 1000) * tm.end))
  bar.addEventListener('pointerdown', () => (held = true))
  addEventListener('pointerup', () => { held = false; bar.blur() })
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || e.target.closest?.('.bar')) return
    if (e.key === ' ') { e.preventDefault(); toggle() }
    if (e.key === 'r' || e.key === 'R') { seek(0); playing = true }
  })
  const tick = (now) => {
    const real = Math.min((now - last) / 1000, 0.05)
    last = now
    if (led()) t = Math.max(0, Math.min(tm.end, tm.ms(store.now())))
    else if (playing && !held) { t += real * tm.rate * mult(); if (t >= tm.end) { t = tm.end; playing = false } }
    for (const f of frames) f(t, playing && !held)
    if (!held) bar.value = (t / tm.end) * 1000
    bar.style.setProperty('--p', (t / tm.end) * 100 + '%'); out.textContent = tm.label(t); btn.textContent = playing ? '❚❚' : '▶'
    if (tm.speeds) spd.textContent = mult() === 1 ? '1× real time' : mult() + '×'
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  // Nothing here scrolls. A drag is handed to the chart as a distance in pixels (api.drag), and the chart
  // decides what that means — for a timeline, which stretch of time is on screen.
  const api = {}
  let grab = null
  // The line that marks the moment on show can be taken by hand and moved through time, where a chart says where it
  // is (api.play: { x() its place across the chart, at(px) the moment at a place, ms(t) that moment in epoch ms }).
  // Under a shared clock that moves the clock for every view; alone, this page's own.
  let scrub = false
  const local = (e) => e.clientX - chart.getBoundingClientRect().left, onLine = (e) => !!api.play && Math.abs(local(e) - api.play.x()) <= 8
  const take = (e) => { const to = api.play.at(local(e)); if (led()) store.seek(api.play.ms(to)); else seek(to) }
  chart.addEventListener('pointerdown', (e) => {
    chart.setPointerCapture(e.pointerId)
    if (onLine(e)) { scrub = held = true; chart.style.cursor = 'ew-resize'; chart.classList.add('onplay'); return }
    grab = { x: e.clientX, y: e.clientY }; api.grab?.()
  })
  chart.addEventListener('pointermove', (e) => {
    if (scrub) return take(e)
    if (grab) return api.drag?.(e.clientX - grab.x, e.clientY - grab.y)
    const on = onLine(e)
    chart.style.cursor = on ? 'ew-resize' : ''; chart.classList.toggle('onplay', on) // the line turns blue under the pointer: it can be taken
  })
  for (const ev of ['pointerup', 'pointercancel']) chart.addEventListener(ev, () => { if (scrub) { scrub = held = false; chart.style.cursor = ''; chart.classList.remove('onplay') } if (grab) api.drop?.(); grab = null })

  // hover tips: any element with data-tip="<key>" shows tips[key]()
  const tips = new Map()
  let tipAt = null
  const showTip = (e) => {
    tipAt = e
    if (scrub) { tipEl.style.opacity = 0; return }
    const el = grab ? null : e.target.closest?.('[data-tip]'), own = el && tips.get(el.dataset.tip)?.(), html = grab ? null : api.tip ? api.tip(e, own) : own // a chart may build the whole tip itself (api.tip)
    tipEl.style.opacity = html ? 1 : 0
    if (html) { tipEl.innerHTML = html; layer.place(e) }
  }
  chart.addEventListener('pointermove', showTip)
  api.retip = () => tipAt && showTip(tipAt) // the tip can change under a still pointer, as time plays
  chart.addEventListener('pointerleave', () => { if (!scrub) chart.classList.remove('onplay'); tipAt = null; tipEl.style.opacity = 0; api.tip?.(null) })

  // As a widget (?widget) the page is its chart alone: no title, no bar of its own. Its controls and figures are still
  // made, in the bar that is not shown, and from there they are handed to the title bar of the grid cell the page sits
  // in (lib/titlebar.js), which draws them — each group of buttons (.views) as one choice; picking there clicks the button here.
  // Its icon buttons (.acts) go the same way, and are drawn there as icon buttons.
  const host = (() => { try { return new URLSearchParams(location.search).has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()
  let figures = [], tools = [], tell = null
  if (host) {
    tell = () => host.set({
      controls: [...$('.bar').querySelectorAll('.views')].map((g) => { const btns = [...g.querySelectorAll('button')]; return { label: g.dataset.label, title: g.title, options: btns.map((x) => x.textContent), on: btns.findIndex((x) => x.classList.contains('on')), pick: (n) => btns[n]?.click() } }),
      actions: [...$('.bar').querySelectorAll('.acts button')].map((b) => ({ icon: b.innerHTML, title: b.title, off: b.disabled, run: () => b.click() })),
      stats: figures, tools,
    })
    new MutationObserver(tell).observe($('.bar'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] })
  }

  return Object.assign(api, {
    chart, bar: $('.bar'), span: $('.span'), tips, seek, onFrame: (f) => frames.push(f),
    /** icon buttons for the title bar of the cell this is in, left of its settings button (lib/titlebar.js). false: there is no bar */
    tools: (list) => { tools = list; tell?.(); return !!host },
    /** rows: [[label, value, colour?], …] */
    stats: (rows) => { figures = rows; $('.stats').innerHTML = rows.map(([k, v, c]) => `<div><span>${k}</span><b${c ? ` style="color:${c}"` : ''}>${v}</b></div>`).join('') },
  })
}
