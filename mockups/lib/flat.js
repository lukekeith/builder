// The page a view is drawn on: a header, a legend and a scrubber, laid out in normal flow so the chart fills whatever
// space is left.
import { addStyle } from './style.js'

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
.flat .chart.onplay [id$=-playhead] > path:first-child, .flat .chart.onplay [id$=-play] { stroke: #338ced; stroke-opacity: 1; } .flat .chart.onplay [id$=-playhead] rect, .flat .chart.onplay [id$=-playh] rect { fill: #338ced; }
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
@container panel (max-height: 760px) or (max-width: 900px) {
  .flat { gap: 6px; padding: 10px 12px 8px; }
  .flat header p, .flat .src { display: none; }
}
@container panel (max-height: 560px) or (max-width: 620px) {
  .flat h1 { font-size: 16px; }
  .flat header nav, .flat > footer, .flat .stats div:nth-child(n+5) { display: none; }
  .flat .scrub output { min-width: 0; font-size: 11px; }
  .flat .spds button:not(.on) { display: none; }
}
/* the chart's type, and the hover card (lib/fleet.js, card) */
.chart > :where(svg) text { font: 11.5px ui-sans-serif, system-ui, sans-serif; fill: #8d97a8; pointer-events: none; }
.chart > :where(svg) text.b { fill: #e8ecf2; font-weight: 600; font-size: 12.5px; }
& > .tip { max-width: 400px; width: max-content; padding: 12px 14px; line-height: 1.35; background: #0b0f17; }
& > .tip .tt { font-size: 13.5px; font-weight: 600; color: var(--text); }
& > .tip .tt em { font-style: normal; font-weight: 400; color: var(--dim); margin-left: 6px; }
& > .tip .ts { color: var(--dim); font-size: 11.5px; margin-top: 1px; }
& > .tip .feats { display: grid; grid-template-columns: 8px minmax(0, auto) auto auto; gap: 5px 10px; align-items: center; margin-top: 10px; }
& > .tip .feats i { width: 8px; height: 8px; border-radius: 2px; }
& > .tip .fn { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
& > .tip .fs { color: var(--dim); white-space: nowrap; }
& > .tip .fv { color: var(--text); text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
& > .tip .own { margin-top: 11px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, .12); }
& > .tip dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 16px; margin: 8px 0 0; }
& > .tip dt { color: var(--dim); }
& > .tip dd { margin: 0; color: var(--text); font-variant-numeric: tabular-nums; }
& > .tip .tn { color: var(--dim); font-size: 11px; margin-top: 8px; max-width: 300px; }
`

/** the hover tip, drawn where it may pass the panel's edge: { el, place(e) } — beside the pointer of event e, inside the window */
function tipLayer(panel, el) {
  const { layer } = panel
  if (layer.el !== panel.el) layer.el.append(el)
  return { el, place(e) {
    const { x, y } = layer.at(e), { w, h } = layer.size()
    el.style.transform = `translate(${x + 16 + el.offsetWidth > w - 8 ? Math.max(8, x - 16 - el.offsetWidth) : x + 16}px,${Math.max(8, Math.min(y + 16, h - el.offsetHeight - 8))}px)`
  } }
}

/** the views before and after this one, as links. Only a page of its own has them, so only that one reads what views there are */
const neighbours = async (n, nav) => {
  const { SCENES } = await import('./scenes.js'), i = SCENES.findIndex((s) => s.n === n), prev = SCENES.at(i - 1), next = SCENES[(i + 1) % SCENES.length]
  nav.insertAdjacentHTML('beforeend', `<a href="?m=${prev.id}">← ${prev.n}</a><a href="?m=${next.id}">${next.n} →</a>`)
}

/**
 * page(panel, { question?, source, real, encoding, legend, time }) → what a view draws with:
 *   chart · bar · span      the elements: where it draws, its row of controls, the stretch of time on screen
 *   onFrame(fn(t, moving)) · seek(t)          its time
 *   put(...parts)           what goes in the row of controls, first to last: elements, choices and actions
 *   choice({ label?, title, options: [[id, name, title]…], value, pick(id), off? }) → { el, set({ options, value, off }) }   one of a few
 *   legend(items) · key     what the colours mean: [{ c, label, shape }…] · its element
 *   actions([{ icon, title, off?, run() }…]) → { el, off(...each) }   icon buttons; off: which can't be pressed now
 *   tools(list) · stats(rows)                 icon buttons for a title bar's right end · its figures
 *   tips · tip · retip · drag · grab · drop · play   the pointer (below)
 */
export function page(panel, o) {
  const app = panel.el, page = panel.form === 'page', time = panel.clock, { view } = panel
  addStyle('panel', CSS)
  app.innerHTML = `<div class=flat>
    <header><span class=n>${view.n}</span><div><h1>${view.title}</h1><p>${o.question ?? view.question}</p></div>${page ? '<nav><a href="catalog">catalog</a></nav>' : ''}</header>
    <div class=bar><div class=stats></div></div>
    <div class=chart></div>
    <div class=span title="the stretch of time on screen, within the whole session — drag to move it"><i class=win></i><i class=now></i></div>
    <footer><ul class=legend></ul>
    <div class=src>${o.encoding ? `<span>${o.encoding}</span>` : ''}<span>reads <code>${o.source}</code> · ${o.real ?? 'sample data'}</span></div></footer>
    <div class=scrub><button tabindex=-1 title="play or pause (space) · R restarts"></button><button tabindex=-1 class=spd title="playback speed"></button><div class=spds title="playback speed"></div><input tabindex=-1 type=range min=0 max=1000 value=0 aria-label="time"><output></output></div>
  </div><div class=tip></div>`
  const key = app.querySelector('.legend'), legend = (items) => { key.innerHTML = items.map((l) => `<li><i class="${l.shape ?? ''}" style="--c:${l.c}"></i>${l.label}</li>`).join('') }
  legend(o.legend ?? [])
  if (page) neighbours(view.n, app.querySelector('nav'))
  const $ = (q) => app.querySelector(q), chart = $('.chart'), layer = tipLayer(panel, $('.tip')), tipEl = layer.el, btn = $('.scrub button'), spd = $('.spd'), bar = $('.scrub input'), out = $('.scrub output')

  // t is owned by the scrubber
  const tm = { end: 60, rate: 1, loop: false, start: 0, label: String, ...o.time }
  // Under a shared clock (panel.clock — a grid sets one) the page does not keep time itself: every frame it reads
  // the moment off that clock, so all the views on the grid show the same one. time.ms says how a moment (epoch ms)
  // maps onto this page's own clock.
  const led = () => time.shared && !!tm.ms, t0 = led() ? Math.max(0, Math.min(tm.end, tm.ms(time.now()))) : tm.start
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
  panel.on(window, 'pointerup', () => { held = false; bar.blur() })
  panel.keys((e) => {
    if (e.target.tagName === 'SELECT' || e.target.closest?.('.bar')) return
    if (e.key === ' ') { e.preventDefault(); toggle() }
    if (e.key === 'r' || e.key === 'R') { seek(0); playing = true }
  })
  panel.frame((now) => {
    const real = Math.min((now - last) / 1000, 0.05)
    last = now
    if (led()) t = Math.max(0, Math.min(tm.end, tm.ms(time.now())))
    else if (playing && !held) { t += real * tm.rate * mult(); if (t >= tm.end) { t = tm.end; playing = false } }
    for (const f of frames) f(t, playing && !held)
    if (!held) bar.value = (t / tm.end) * 1000
    bar.style.setProperty('--p', (t / tm.end) * 100 + '%'); out.textContent = tm.label(t); btn.textContent = playing ? '❚❚' : '▶'
    if (tm.speeds) spd.textContent = mult() === 1 ? '1× real time' : mult() + '×'
  })

  // Nothing here scrolls. A drag is handed to the chart as a distance in pixels (api.drag), and the chart
  // decides what that means — for a timeline, which stretch of time is on screen.
  const api = {}
  let grab = null
  // The line that marks the moment on show can be taken by hand and moved through time, where a chart says where it
  // is (api.play: { x() its place across the chart, at(px) the moment at a place, ms(t) that moment in epoch ms }).
  // Under a shared clock that moves the clock for every view; alone, this page's own.
  let scrub = false
  const local = (e) => panel.point(e, chart).x, onLine = (e) => !!api.play && Math.abs(local(e) - api.play.x()) <= 8
  const take = (e) => { const to = api.play.at(local(e)); if (led()) time.seek(api.play.ms(to)); else seek(to) }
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

  // As a widget the page is its chart alone: no title, no row of controls of its own. What would be in that row — its
  // choices, its icon buttons, its figures — is told to the title bar of the panel, which draws them (lib/titlebar.js).
  const row = $('.bar'), { present } = panel.bar
  let figures = [], tools = [], parts = [], telling = false
  /** once, however much has just changed */
  const tell = () => {
    if (!present || telling) return
    telling = true
    queueMicrotask(() => {
      telling = false
      panel.bar.set({ controls: parts.filter((x) => x.control).map((x) => x.control()), actions: parts.flatMap((x) => x.list?.() ?? []), stats: figures, tools })
    })
  }
  const choice = (c) => {
    c = { ...c }
    const el = document.createElement('div')
    el.className = 'views'; el.title = c.title ?? ''
    const draw = () => { el.innerHTML = c.options.map(([id, name, title], i) => `<button data-i=${i} data-v="${id}" tabindex=-1${title ? ` title="${title}"` : ''}>${name ?? id}</button>`).join(''); mark() }
    const mark = () => { for (const b of el.children) { const [id] = c.options[b.dataset.i]; b.classList.toggle('on', id === c.value) } el.classList.toggle('off', !!c.off); tell() }
    el.addEventListener('click', (e) => { const i = e.target.dataset?.i; if (i != null) { c.pick(c.options[i][0]); e.target.blur() } })
    draw()
    return {
      el, set(v) { const again = 'options' in v; Object.assign(c, v); if (again) draw(); else mark() },
      control: () => ({ label: c.label, title: c.title, options: c.options.map(([id, name]) => String(name ?? id)), on: c.options.findIndex(([id]) => id === c.value), pick: (n) => c.options[n] && c.pick(c.options[n][0]) }),
    }
  }
  const actions = (list) => {
    const el = document.createElement('div')
    el.className = 'acts'
    el.innerHTML = list.map((a, i) => `<button data-i=${i} tabindex=-1 title="${a.title}">${a.icon}</button>`).join('')
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { list[b.dataset.i].run(); b.blur() } })
    return { el, off(...each) { if (each.every((off, i) => !!list[i].off === off)) return; each.forEach((off, i) => { list[i].off = el.children[i].disabled = off }); tell() }, list: () => list }
  }

  return Object.assign(api, {
    chart, bar: row, span: $('.span'), tips, seek, onFrame: (f) => frames.push(f), choice, actions, key, legend,
    put(...list) { parts = [...list, ...parts]; for (const x of list) if (x.control) x.told = tell; row.prepend(...list.map((x) => (x instanceof Node ? x : x.el))); tell() },
    /** icon buttons for the title bar of the cell this is in, left of its settings button (lib/titlebar.js). false: there is no bar */
    tools: (list) => { tools = list; tell(); return present },
    /** rows: [[label, value, colour?], …] */
    stats: (rows) => { figures = rows; tell(); $('.stats').innerHTML = rows.map(([k, v, c]) => `<div><span>${k}</span><b${c ? ` style="color:${c}"` : ''}>${v}</b></div>`).join('') },
  })
}
