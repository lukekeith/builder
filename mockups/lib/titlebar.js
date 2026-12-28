// The title bar of a grid cell: one component, the same on every cell, whatever the view under it is.
//
// A view is its chart and nothing else (?widget). What it has to say for a title bar it hands to the bar of the cell
// it sits in — set({ controls, stats }) — and the bar draws it: the cell's title, then each choice the view offers as
// a dropdown with only the chosen value on show (lib/select.js), then its figures, then the settings button. A view that offers
// nothing gets the cell's tags there instead: the few words that say what state it is in.
//
//   const bar = titlebar({ title, tags })    bar.el goes in the cell; the cell's frame is given bar (frame.titlebar)
//   bar.set({ controls, stats })             controls: [{ label?, title, options: [name…], on: index or -1, pick(i) }]
//                                            stats: [[name, value, colour?]…]
import { select } from './select.js'

const CSS = `
.tbar { position: absolute; inset: 0 0 auto 0; z-index: 2; height: 30px; display: flex; align-items: center; gap: 14px; padding: 0 6px 0 10px; font: 11px/1 ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; color: #e8ecf2; background: rgba(6, 8, 12, .8); border-bottom: 1px solid rgba(255, 255, 255, .06); white-space: nowrap; overflow: hidden; user-select: none; -webkit-user-select: none; }
.tbar > * { flex: none; }
.tbar .tt { font-weight: 600; }
.tbar .tc, .tbar .ts { display: flex; align-items: center; gap: 10px; }
.tbar .tc:empty, .tbar .ts:empty, .tbar .tg:empty { display: none; }
.tbar label { display: flex; align-items: center; gap: 5px; color: #8d97a8; }
.tbar .ts { gap: 18px; }
.tbar .ts div { display: flex; align-items: baseline; gap: 5px; }
.tbar .ts span, .tbar .tg { color: #8d97a8; }
.tbar .ts b { font-weight: 600; font-variant-numeric: tabular-nums; }
.tbar .tg { overflow: hidden; text-overflow: ellipsis; }
.tbar .sp { flex: 1 1 0; min-width: 0; }
.tbar .gear { all: unset; width: 22px; height: 22px; display: grid; place-content: center; border-radius: 6px; color: #8d97a8; cursor: pointer; }
.tbar .gear:hover { color: #e8ecf2; background: rgba(255, 255, 255, .07); }
`
const GEAR = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/></svg>'
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

export function titlebar({ title, tags = [] }) {
  if (!document.getElementById('tbar-css')) document.head.insertAdjacentHTML('beforeend', `<style id="tbar-css">${CSS}</style>`)
  const el = document.createElement('div')
  el.className = 'tbar'
  el.innerHTML = `<b class=tt>${esc(title)}</b><div class=tc></div><div class=ts></div><span class=tg></span><i class=sp></i><button class=gear tabindex=-1 title="settings for this view" aria-label="settings for ${esc(title)}">${GEAR}</button>`
  const tc = el.querySelector('.tc'), ts = el.querySelector('.ts'), tg = el.querySelector('.tg')
  let controls = [], sels = [], shown = { c: null, s: null }
  /** what the view under this bar has to show in it; drawn again only where it has changed, so an open dropdown is left alone */
  function set(v = {}) {
    controls = v.controls ?? []
    const c = JSON.stringify(controls.map((x) => [x.label, x.title])), s = JSON.stringify(v.stats ?? [])
    if (c !== shown.c) { // other choices than before: the dropdowns are made again
      shown.c = c
      sels = controls.map((x, i) => select({ mode: 'dropdown', small: true, title: x.title, onPick: (n) => controls[i]?.pick(n) }))
      tc.replaceChildren(...controls.map((x, i) => {
        if (!x.label) return sels[i].el
        const l = document.createElement('label')
        l.append(x.label, sels[i].el)
        return l
      }))
      tg.textContent = controls.length ? '' : tags.join(' · ')
    }
    controls.forEach((x, i) => sels[i].set({ options: x.options.map((name, id) => ({ id, name })), value: x.on }))
    if (s !== shown.s) { shown.s = s; ts.innerHTML = (v.stats ?? []).map(([k, val, col]) => `<div><span>${k}</span><b${col ? ` style="color:${col}"` : ''}>${val}</b></div>`).join('') }
  }
  set()
  return { el, set }
}
