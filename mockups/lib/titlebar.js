// The title bar of a grid cell: one component, the same on every cell, whatever the view under it is.
//
// A view is its chart and nothing else (?widget). What it has to say for a title bar it hands to the bar of the cell
// it sits in — set({ controls, stats }) — and the bar draws it: Live, the cell's title, then each choice the view offers as
// a dropdown with only the chosen value on show (ui/primitive/select), then its figures, then the settings button. A view that offers
// nothing gets the cell's tags there instead: the few words that say what state it is in.
//
//   const bar = titlebar({ title, tags, gear })   bar.el goes in the cell; the cell's frame is given bar (frame.titlebar);
//                                            gear: what the settings button does (without it there is no button)
//                                            clock: the shared clock (stores/session/clock.js) — at its left end the bar says whether the
//                                            panel is live (lit) or not — its tooltip how far behind — and a press goes back. 'now': a view
//                                            that shows the latest whatever the clock says, so there is nothing to press
//   bar.scope(name)                          whose records the view shows — a project, or all projects — said after the title
//   bar.set({ controls, actions, stats })    controls: [{ label?, title, options: [name…], on: index or -1, pick(i) }]
//                                            tools: [{ icon, title, on?, run() }…] — icon buttons at the far right, left of settings (on: pressed)
//                                            { text, title, lit?, off?, run() } — one that is words (lit: blue; off: only said, nothing to press)
//                                            actions: [{ icon (svg), title, text?, off?, run() }…] — icon buttons, after the choices
//                                            (text: words before the icon, for one that must say what it does)
//                                            sample: true — what the view shows is made up: the bar says Sample where it would say Live
//                                            stats: [[name, value, colour?, hint?, short?]…], the ones that matter most first —
//                                            hint: said in full in a tooltip on hover or focus, for a name cut short;
//                                            short: [name, value], how it is said where there is little room
//
// A bar too narrow for all it has to say gives it up a step at a time (fitBar): the figures in their short words, then
// Live as its dot, then the last of the figures one by one into a cell that says how many (+3) and lists them on hover
// or focus, then the names beside the choices, and at the end the title is cut short. The choices and buttons stay.
import { select } from '../ui/primitive/select/select.js'
import { esc } from './text.js'

// The bar is a row of cells, as drawn in Figma (Builder · "Title bar"): 32px tall, no gaps — each cell is 8px in from
// its edges with 8px between its parts, and the 1px lines between cells are the cells' own borders. A cell that
// chooses something is one button over its whole area: its name (if it has one), the chosen value and a chevron.
export const BAR = 32 // px: how tall the bar is, on every cell
const LINE = '#333945', DIM = '#8d97a8', TEXT = '#e8ecf2'

/** where a bar can be: in a strip of its own over the view or under it, or not there */
export const BARS = ['top', 'bottom', 'none']
/** a view and its bar in a cell: the bar has its strip, the view the rest */
export function seat(frame, bar, at) { frame.style.top = at === 'bottom' ? '0' : `${BAR}px`; frame.style.bottom = 'auto'; frame.style.height = `calc(100% - ${BAR}px)`; bar.el.classList.toggle('foot', at === 'bottom') }

const CSS = `
.tbar { position: absolute; inset: 0 0 auto 0; z-index: 2; box-sizing: border-box; height: ${BAR}px; display: flex; align-items: stretch; gap: 0; padding: 0; font: 12px/16px ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; color: ${TEXT}; background: #06080c; border-bottom: 1px solid ${LINE}; white-space: nowrap; overflow: hidden; user-select: none; -webkit-user-select: none; }
.tbar.foot { inset: auto 0 0 0; border-top: 1px solid ${LINE}; border-bottom: 0; }
.tbar > * { flex: none; }
.tbar .tt, .tbar .tg, .tbar .ts div, .tbar .tc > * { box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-right: 1px solid ${LINE}; }
.tbar .tt { font-weight: 600; }
.tbar > .tt { display: block; line-height: ${BAR - 1}px; flex: 0 1 auto; min-width: 32px; overflow: hidden; text-overflow: ellipsis; }
.tbar .lv { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-right: 1px solid ${LINE}; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; color: rgba(255, 255, 255, .55); }
.tbar .lv i { width: 8px; height: 8px; border-radius: 50%; background: rgba(255, 255, 255, .5); }
.tbar button.lv { cursor: pointer; } .tbar button.lv:hover, .tbar button.lv:focus-visible { color: ${TEXT}; background: rgba(255, 255, 255, .1); }
/* live, as the master timeline's own button has it (scenes/18-timeline.js) */
.tbar .lv.on.on { color: #81c9fa; background: rgba(129, 201, 250, .1); } .tbar .lv.on i { background: #81c9fa; }
.tbar .tc, .tbar .ts, .tbar .ta { display: flex; align-items: stretch; gap: 0; }
.tbar .ts i { display: contents; font-style: normal; } .tbar .ts .sh, .tbar.short .ts .fu { display: none; } .tbar.short .ts .sh { display: contents; }
.tbar .ts div[hidden], .tbar .mo[hidden] { display: none; }
.tbar.bare .nm, .tbar.bare .wh, .tbar .wh:empty { display: none; }
.tbar .wh { box-sizing: border-box; display: flex; align-items: center; padding: 0 8px; border-right: 1px solid ${LINE}; color: ${DIM}; } .tbar.bare > .tc { flex: 0 1 auto; min-width: 0; overflow: hidden; }
.tbar .mo { box-sizing: border-box; display: flex; align-items: center; padding: 0 8px; border-right: 1px solid ${LINE}; color: ${DIM}; font-weight: 600; font-variant-numeric: tabular-nums; cursor: default; outline: none; }
.tbar .mo:hover, .tbar .mo:focus-visible { color: ${TEXT}; background: rgba(255, 255, 255, .1); }
#tbar-tip.rows { display: grid; max-width: none; grid-template-columns: auto auto; gap: 4px 16px; padding: 8px; white-space: nowrap; } #tbar-tip.rows[hidden] { display: none; }
#tbar-tip.rows span { color: ${DIM}; } #tbar-tip.rows b { font-weight: 600; font-variant-numeric: tabular-nums; }
.tbar .tc:empty, .tbar .ts:empty, .tbar .tg:empty, .tbar .ta:empty { display: none; }
/* a choice: the whole cell is the button */
.tbar .tc > * { cursor: pointer; }
.tbar .tc > label:hover, .tbar .tc > .select.select:hover, .tbar .tc > .select.select.select-open, .tbar .tc > label:has(.select.select-open) { background: rgba(255, 255, 255, .1); }
.tbar .tc .select { height: auto; border: 0; border-radius: 0; background: none; overflow: visible; font-size: 12px; line-height: 16px; }
.tbar .tc > .select.select { padding: 0; border-right: 1px solid ${LINE}; }
/* the same open as shut: nothing about a cell moves when it is pressed */
.tbar .tc .select button, .tbar .tc .select button.on, .tbar .tc .select.select-drop.select-open button { padding: 0; gap: 8px; color: ${TEXT}; background: none; }
.tbar .tc > .select.select button, .tbar .tc > .select.select.select-drop.select-open button { align-self: stretch; padding: 0 8px; }
.tbar .select.select-drop button::after { width: 4.5px; height: 4.5px; margin-top: -3px; border-color: ${DIM}; border-width: 0 1.25px 1.25px 0; opacity: 1; }
.tbar label { color: ${DIM}; }
/* icon buttons: a square cell each */
.tbar .ta button, .tbar .gear { all: unset; box-sizing: border-box; width: ${BAR}px; display: grid; place-content: center; color: ${DIM}; cursor: pointer; }
.tbar .ta button { border-right: 1px solid ${LINE}; }
.tbar .ts div[data-hint] { cursor: default; outline: none; }
.tbar .ts div[data-hint]:hover, .tbar .ts div[data-hint]:focus-visible { background: rgba(255, 255, 255, .1); }
#tbar-tip { position: fixed; z-index: 1000; max-width: 320px; padding: 4px 8px; border: 1px solid ${LINE}; border-radius: 4px; font: 12px/16px ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; color: ${TEXT}; background: #11151c; pointer-events: none; white-space: normal; }
#tbar-tip[hidden] { display: none; }
.tbar .ta button.wide { width: auto; display: flex; align-items: center; gap: 6px; padding: 0 8px; color: ${TEXT}; white-space: nowrap; } /* a button that says what it does (text), then its icon */
.tbar .ta button:hover, .tbar .gear:hover { color: ${TEXT}; background: rgba(255, 255, 255, .06); }
.tbar .ta button:disabled { opacity: .3; pointer-events: none; }
.tbar .ta svg { width: 18px; height: 18px; fill: currentColor; display: block; }
.tbar .ts span, .tbar .tg { color: ${DIM}; }
.tbar .ts b { font-weight: 600; font-variant-numeric: tabular-nums; }
.tbar .tg { overflow: hidden; text-overflow: ellipsis; }
.tbar .sp { flex: 1 1 0; min-width: 0; }
/* the settings button is always there, at the far right, however narrow the bar */
.tbar > .tg { flex: 0 1 auto; min-width: 0; overflow: hidden; }
.tbar .ts div { flex: none; }
.tbar .gear, .tbar .lv { flex: none; } /* (all: unset would let them shrink) */
.tbar .gear { border-left: 1px solid ${LINE}; }
.tbar .te { display: flex; align-items: stretch; flex: none; }
.tbar .te button { all: unset; box-sizing: border-box; width: ${BAR}px; display: grid; place-content: center; color: ${DIM}; cursor: pointer; border-left: 1px solid ${LINE}; }
.tbar .te button:hover { color: ${TEXT}; background: rgba(255, 255, 255, .06); }
.tbar .te button.on { color: ${TEXT}; background: rgba(255, 255, 255, .12); }
.tbar .te svg { display: block; }
.tbar .te button.words { width: auto; padding: 0 8px; white-space: nowrap; font-variant-numeric: tabular-nums; } .tbar .te button.lit { color: #81c9fa; }
.tbar .te button:disabled { cursor: default; color: ${DIM}; background: none; }
.tbar .gear[hidden] { display: none; }
`
// an arrow round to where it began: back to how it is set
export const RESET = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.500v5h5"/><path d="M4.600 9.500a8 8 0 1 1-.6 4"/></svg>'
export const GEAR = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/></svg>'

const tipEl = () => {
  let t = document.getElementById('tbar-tip')
  if (!t) { t = document.createElement('div'); t.id = 'tbar-tip'; t.setAttribute('role', 'tooltip'); t.hidden = true; document.body.append(t) }
  return t
}
/** how far behind now, in a few characters: 40 s · 12 min · 3 h 05 min · 2 d 4 h */
export const behind = (ms) => {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60)
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : h < 24 ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${Math.floor(h / 24)} d ${h % 24} h`
}
/**
 * What a bar of a width has room for, from the width of each of its parts. parts: { fixed: what is always there (the title
 * included), live: [full, small], stats: [[full, short]…], more: the +n cell }
 * → { short, small, shown: how many of the figures, bare: not even that is enough — the names beside the choices go }
 */
export function fitBar(room, { fixed, live = [0, 0], stats = [], more = 0 }) {
  const n = stats.length, sum = (i, k) => stats.slice(0, k).reduce((a, w) => a + w[i], 0), said = (o) => ({ short: false, small: false, shown: n, bare: false, ...o })
  if (fixed + live[0] + sum(0, n) <= room) return said()
  if (fixed + live[0] + sum(1, n) <= room) return said({ short: true })
  for (let k = n; k >= 0; k--) if (fixed + live[1] + sum(1, k) + (k < n ? more : 0) <= room) return said({ short: true, small: true, shown: k })
  return said({ short: true, small: true, shown: 0, bare: true })
}
// Every bar's live cell is kept by one timer; a bar that has left the page is let go.
const lives = new Set()
let beat = null
function tellLive(b) {
  if (b.sample) { if (b.text !== 'Sample') { const was = b.text; b.text = 'Sample'; b.el.classList.remove('on'); b.el.lastChild.textContent = 'Sample'; b.el.title = 'made-up figures: this panel is not connected to your records yet'; if (was != null) b.fit?.() } return }
  // the same word either way, lit or not; how far behind it is, is in its tooltip
  const lag = b.clock === 'now' ? 0 : b.clock.live() - b.clock.now(), on = lag < 1500, text = b.small ? '' : 'Live'
  const says = b.clock === 'now' ? 'this panel always shows the latest' : on ? 'live: this panel shows what is happening now' : `Go live · ${behind(lag)} behind`
  if (b.el.title !== says) { b.el.title = says; b.el.setAttribute('aria-label', on ? 'live' : says) }
  b.el.classList.toggle('on', on)
  if (b.text === text) return
  const was = b.text
  b.text = text; b.el.lastChild.textContent = text
  if (was != null && !b.sizing) b.fit?.()
}
function liveCell(clock, goLive) {
  const el = document.createElement(clock === 'now' ? 'span' : 'button'), b = { el, clock, text: null, seen: false }
  el.className = 'lv'; el.append(document.createElement('i'), '')
  if (clock !== 'now') el.addEventListener('click', () => { goLive(); for (const x of lives) tellLive(x); el.blur() }) // now, running at real time — and every timeline's window with it
  lives.add(b); tellLive(b)
  beat ??= setInterval(() => { for (const x of lives) { if (x.el.isConnected) { x.seen = true; tellLive(x) } else if (x.seen) lives.delete(x) } }, 500)
  return b
}
export function titlebar({ title, tags = [], picks = null, picked = null, gear = null, clock = null, goLive = null }) {
  if (!document.getElementById('tbar-css')) document.head.insertAdjacentHTML('beforeend', `<style id="tbar-css">${CSS}</style>`)
  const el = document.createElement('div')
  el.className = 'tbar'
  el.innerHTML = `<b class=tt title="${esc(title)}">${esc(title)}</b><span class=wh></span><div class=tc></div><div class=ta></div><div class=ts></div><span class=mo tabindex=0 hidden></span><span class=tg></span><i class=sp></i><div class=te></div><button class=gear tabindex=-1 title="settings for this view" aria-label="settings for ${esc(title)}">${GEAR}</button>`
  const live = clock && liveCell(clock, goLive), wh = el.querySelector('.wh')
  if (live) el.prepend(live.el) // first of all, the title to its right
  const cog = el.querySelector('.gear')
  if (gear) cog.addEventListener('click', () => { gear(); cog.blur() }); else cog.hidden = true // no settings to open: no button
  const tc = el.querySelector('.tc'), ta = el.querySelector('.ta'), ts = el.querySelector('.ts'), tg = el.querySelector('.tg'), mo = el.querySelector('.mo'), tt = el.querySelector('.tt')
  // A figure with a hint says it in a tooltip under itself. The tooltip is one element on the page's body, above every
  // cell and never clipped by one; it is not interactive, and it goes when the pointer or the focus does.
  const tipOn = (d) => {
    const t = tipEl(), r = d.getBoundingClientRect()
    t.classList.toggle('rows', d === mo)
    if (d === mo) t.innerHTML = rest.map(([k, val, col]) => `<span>${k}</span><b${col ? ` style="color:${col}"` : ''}>${val}</b>`).join(''); else t.textContent = d.dataset.hint
    t.hidden = false
    const w = t.offsetWidth, x = Math.max(4, Math.min(innerWidth - w - 4, r.left + r.width / 2 - w / 2)), below = r.bottom + 6
    t.style.left = `${Math.round(x)}px`; t.style.top = `${Math.round(below + t.offsetHeight > innerHeight - 4 ? r.top - t.offsetHeight - 6 : below)}px`
  }
  const tipOff = () => { const t = document.getElementById('tbar-tip'); if (t) t.hidden = true }
  ts.addEventListener('pointerover', (e) => { const d = e.target.closest('[data-hint]'); if (d) tipOn(d); else tipOff() })
  ts.addEventListener('pointerleave', tipOff)
  ts.addEventListener('focusin', (e) => { const d = e.target.closest('[data-hint]'); if (d) tipOn(d) })
  ts.addEventListener('focusout', tipOff)
  for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { mo.addEventListener(on, () => tipOn(mo)); mo.addEventListener(off, tipOff) }
  // How the bar is said at the width it has: every part is measured as it would be in full and in short, then set.
  let stats = [], rest = [], wide = 0
  function fit() {
    wide = el.clientWidth
    if (!wide || !el.isConnected) return
    const divs = [...ts.children], w = (e) => (e ? e.getBoundingClientRect().width : 0), say = (small) => { if (live && !live.sample) { live.sizing = true; live.small = small; tellLive(live); live.sizing = false } }
    const had = mo.hidden ? '' : mo.textContent
    el.classList.remove('short', 'bare'); tt.style.flex = 'none'; for (const d of divs) d.hidden = false
    mo.hidden = false; mo.textContent = `+${Math.max(1, divs.length)}`; say(false)
    const full = divs.map(w), one = w(live?.el), more = w(mo), fixed = [tt, wh, tc, ta, te, cog].reduce((a, e) => a + w(e), 0)
    el.classList.add('short'); say(true)
    const as = fitBar(w(el), { /* as wide as it is drawn, like its parts: a bar may be drawn scaled */ fixed, live: [one, w(live?.el)], stats: divs.map((d, i) => [full[i], w(d)]), more })
    tt.style.flex = ''
    el.classList.toggle('short', as.short); el.classList.toggle('bare', as.bare); say(as.small)
    divs.forEach((d, i) => { d.hidden = i >= as.shown; const said = stats[i]?.[3] || (as.short && stats[i]?.[4] ? `${stats[i][0]}: ${stats[i][1]}` : ''); if (said) { d.dataset.hint = said; d.tabIndex = 0 } else { delete d.dataset.hint; d.removeAttribute('tabindex') } })
    rest = stats.slice(as.shown); mo.hidden = !rest.length; mo.textContent = `+${rest.length}`
    mo.setAttribute('aria-label', rest.map(([k, v]) => `${k}: ${v}`).join(', '))
    if (had && mo.hidden) tipOff()
  }
  new ResizeObserver(() => { if (el.clientWidth !== wide) fit() }).observe(el)
  if (live) live.fit = fit
  let controls = [], actions = [], sels = []
  const shown = { c: null, s: null, a: null }
  // What was chosen in the dropdowns is kept by each control's name, as the option's name (picks), and put back when
  // the view under the bar comes up showing something else — once for each time the view loads (fresh), and not again
  // if putting it back keeps making the view load: then the view's own choice stands.
  const kept = { ...(picks ?? {}) }, put = new Set(), tries = {}
  const name = (x, i) => x.label || x.title || `#${i}`
  function restore() {
    controls.forEach((x, i) => {
      const k = name(x, i), n = x.options.indexOf(kept[k])
      if (put.has(k) || !(k in kept)) return
      put.add(k)
      if (n >= 0 && n !== x.on && (tries[k] = (tries[k] ?? 0) + 1) <= 3) x.pick(n)
    })
  }
  const te = el.querySelector('.te')
  let tools = []
  te.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tools[+b.dataset.i]?.run(); b.blur() } })
  ta.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { actions[+b.dataset.i]?.run(); b.blur() } })
  /** what the view under this bar has to show in it; drawn again only where it has changed, so an open dropdown is left alone */
  function set(v = {}) {
    controls = v.controls ?? []
    if (live && live.sample !== !!v.sample) { live.sample = !!v.sample; tellLive(live) }
    const c = JSON.stringify(controls.map((x) => [x.label, x.title])), s = JSON.stringify(v.stats ?? [])
    if (c !== shown.c) { // other choices than before: the dropdowns are made again
      shown.c = c
      sels = controls.map((x, i) => select(null, { mode: 'dropdown', look: 'bar', title: x.title, onPick: (n) => { const x = controls[i]; if (!x) return; kept[name(x, i)] = x.options[n]; put.add(name(x, i)); picked?.({ ...kept }); x.pick(n) } }))
      tc.replaceChildren(...controls.map((x, i) => {
        if (!x.label) return sels[i].el
        const l = document.createElement('label')
        const nm = document.createElement('span')
        nm.className = 'nm'; nm.textContent = x.label; l.title = x.title ?? x.label
        l.append(nm, sels[i].el)
        return l
      }))
      tg.textContent = controls.length ? '' : (tags ?? []).join(' · ')
    }
    tools = v.tools ?? []
    const t = JSON.stringify(tools.map((x) => [x.icon, x.title, x.text]))
    if (t !== shown.t) { shown.t = t; te.innerHTML = tools.map((x, i) => (x.text ? `<button class=words tabindex=-1 data-i=${i} title="${esc(x.title)}">${esc(x.text)}</button>` : `<button tabindex=-1 data-i=${i} title="${esc(x.title)}" aria-label="${esc(x.title)}">${x.icon}</button>`)).join('') }
    tools.forEach((x, i) => { const b = te.children[i]; b.classList.toggle('on', !!x.on); b.classList.toggle('lit', !!x.lit); if (b.disabled !== !!x.off) b.disabled = !!x.off })
    actions = v.actions ?? []
    const a = JSON.stringify(actions.map((x) => [x.icon, x.title, x.text]))
    if (a !== shown.a) { shown.a = a; ta.innerHTML = actions.map((x, i) => `<button tabindex=-1 data-i=${i}${x.text ? ' class=wide' : ''} title="${esc(x.title)}">${x.text ? `<span>${esc(x.text)}</span>` : ''}${x.icon}</button>`).join('') }
    actions.forEach((x, i) => { const b = ta.children[i]; if (b.disabled !== !!x.off) b.disabled = !!x.off }) // in place: a button is not swapped for another under the pointer
    controls.forEach((x, i) => sels[i].set({ options: x.options.map((name, id) => ({ id, name })), value: x.on }))
    restore()
    if (s !== shown.s) {
      shown.s = s; stats = v.stats ?? []
      const said = (k, val, col) => `<span>${k}</span><b${col ? ` style="color:${col}"` : ''}>${val}</b>`
      ts.innerHTML = stats.map(([k, val, col, , short]) => `<div>${short ? `<i class=fu>${said(k, val, col)}</i><i class=sh>${said(...short, col)}</i>` : said(k, val, col)}</div>`).join('')
    }
    const all = JSON.stringify([c, controls.map((x) => x.options[x.on]), s, a, t])
    if (all !== shown.all) { shown.all = all; fit() }
  }
  set()
  const scope = (name) => { if (wh.textContent === name) return; wh.textContent = name; wh.title = `what this panel shows: ${name}`; fit() }
  return { el, set, scope, title, live: !!live, fresh: () => put.clear() }
}
