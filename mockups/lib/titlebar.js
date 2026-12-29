// The title bar of a grid cell: one component, the same on every cell, whatever the view under it is.
//
// A view is its chart and nothing else (?widget). What it has to say for a title bar it hands to the bar of the cell
// it sits in — set({ controls, stats }) — and the bar draws it: the cell's title, then each choice the view offers as
// a dropdown with only the chosen value on show (lib/select.js), then its figures, then the settings button. A view that offers
// nothing gets the cell's tags there instead: the few words that say what state it is in.
//
//   const bar = titlebar({ title, tags, gear })   bar.el goes in the cell; the cell's frame is given bar (frame.titlebar);
//                                            gear: what the settings button does (without it there is no button)
//   bar.set({ controls, actions, stats })    controls: [{ label?, title, options: [name…], on: index or -1, pick(i) }]
//                                            actions: [{ icon (svg), title, off?, run() }…] — icon buttons, after the choices
//                                            stats: [[name, value, colour?]…]
import { select } from './select.js'

// The bar is sized as the master timeline's row of controls is (scenes/18-timeline.js, .ctl): 40px tall, 12px type,
// 12px in from the sides, pills 24px tall, icon buttons 28 to 32px.
export const BAR = 40 // px: how tall the bar is, on every cell — and so how much room a view that starts below it is given (grid.html)

const CSS = `
.tbar { position: absolute; inset: 0 0 auto 0; z-index: 2; height: ${BAR}px; display: flex; align-items: center; gap: 12px; padding: 0 8px 0 12px; font: 12px/1 ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; color: #e8ecf2; background: rgba(6, 8, 12, .8); border-bottom: 1px solid rgba(255, 255, 255, .06); white-space: nowrap; overflow: hidden; user-select: none; -webkit-user-select: none; }
.tbar > * { flex: none; }
.tbar .tt { font-weight: 600; }
.tbar .tc, .tbar .ts { display: flex; align-items: center; gap: 10px; }
.tbar .sel { box-sizing: border-box; height: 24px; border-radius: 8px; font-size: 12px; line-height: 1; } /* the pill of the timeline's live button */
.tbar .sel button { padding: 0 10px; height: 100%; }
.tbar .tc:empty, .tbar .ts:empty, .tbar .tg:empty, .tbar .ta:empty { display: none; }
.tbar .ta { display: flex; align-items: center; gap: 0; }
.tbar .ta button { all: unset; width: 32px; height: 32px; /* the size of the master timeline's skip buttons */ display: grid; place-content: center; border-radius: 6px; color: #8d97a8; cursor: pointer; }
.tbar .ta button:hover { color: #e8ecf2; background: rgba(255, 255, 255, .07); }
.tbar .ta button:disabled { opacity: .3; pointer-events: none; }
.tbar .ta svg { width: 20px; height: 20px; fill: currentColor; display: block; }
.tbar label { display: flex; align-items: center; gap: 5px; color: #8d97a8; }
.tbar .ts { gap: 18px; }
.tbar .ts div { display: flex; align-items: baseline; gap: 5px; }
.tbar .ts span, .tbar .tg { color: #8d97a8; }
.tbar .ts b { font-weight: 500; font-variant-numeric: tabular-nums; }
.tbar .tg { overflow: hidden; text-overflow: ellipsis; }
.tbar .sp { flex: 1 1 0; min-width: 0; }
.tbar .gear { all: unset; width: 28px; height: 28px; display: grid; place-content: center; border-radius: 6px; color: #8d97a8; cursor: pointer; }
.tbar .gear[hidden] { display: none; }
.tbar .gear:hover { color: #e8ecf2; background: rgba(255, 255, 255, .07); }
`
const GEAR = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/></svg>'
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

export function titlebar({ title, tags = [], picks = null, picked = null, gear = null }) {
  if (!document.getElementById('tbar-css')) document.head.insertAdjacentHTML('beforeend', `<style id="tbar-css">${CSS}</style>`)
  const el = document.createElement('div')
  el.className = 'tbar'
  el.innerHTML = `<b class=tt>${esc(title)}</b><div class=tc></div><div class=ta></div><div class=ts></div><span class=tg></span><i class=sp></i><button class=gear tabindex=-1 title="settings for this view" aria-label="settings for ${esc(title)}">${GEAR}</button>`
  const cog = el.querySelector('.gear')
  if (gear) cog.addEventListener('click', () => { gear(); cog.blur() }); else cog.hidden = true // no settings to open: no button
  const tc = el.querySelector('.tc'), ta = el.querySelector('.ta'), ts = el.querySelector('.ts'), tg = el.querySelector('.tg')
  let controls = [], actions = [], sels = [], shown = { c: null, s: null, a: null }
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
  ta.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { actions[+b.dataset.i]?.run(); b.blur() } })
  /** what the view under this bar has to show in it; drawn again only where it has changed, so an open dropdown is left alone */
  function set(v = {}) {
    controls = v.controls ?? []
    const c = JSON.stringify(controls.map((x) => [x.label, x.title])), s = JSON.stringify(v.stats ?? [])
    if (c !== shown.c) { // other choices than before: the dropdowns are made again
      shown.c = c
      sels = controls.map((x, i) => select({ mode: 'dropdown', small: true, title: x.title, onPick: (n) => { const x = controls[i]; if (!x) return; kept[name(x, i)] = x.options[n]; put.add(name(x, i)); picked?.({ ...kept }); x.pick(n) } }))
      tc.replaceChildren(...controls.map((x, i) => {
        if (!x.label) return sels[i].el
        const l = document.createElement('label')
        l.append(x.label, sels[i].el)
        return l
      }))
      tg.textContent = controls.length ? '' : (tags ?? []).join(' · ')
    }
    actions = v.actions ?? []
    const a = JSON.stringify(actions.map((x) => [x.icon, x.title]))
    if (a !== shown.a) { shown.a = a; ta.innerHTML = actions.map((x, i) => `<button tabindex=-1 data-i=${i} title="${esc(x.title)}">${x.icon}</button>`).join('') }
    actions.forEach((x, i) => { const b = ta.children[i]; if (b.disabled !== !!x.off) b.disabled = !!x.off }) // in place: a button is not swapped for another under the pointer
    controls.forEach((x, i) => sels[i].set({ options: x.options.map((name, id) => ({ id, name })), value: x.on }))
    restore()
    if (s !== shown.s) { shown.s = s; ts.innerHTML = (v.stats ?? []).map(([k, val, col]) => `<div><span>${k}</span><b${col ? ` style="color:${col}"` : ''}>${val}</b></div>`).join('') }
  }
  set()
  return { el, set, fresh: () => put.clear() }
}
