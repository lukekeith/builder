// A view drawn for show in a box: laid out at the size its panel would be (no bigger than `most` on its long side, the
// shape kept, but for a thin strip's) and scaled down to fit, so it is as it would be in the panel. It takes no press, wheel or key.
//   preview(box, { viz, config, w, h, most, lazy, bar, live, title, memory, pin, panel, sample })
//     panel: the id of the panel it is a preview of. frameElement.preview tells the view it is one: it reads the page's state and changes none
//     bar: 'top' | 'bottom' — its title bar is drawn too, and the view hands it its controls and figures · 'none' — not
import { titlebar, seat } from '../../ui/layout/titlebar/titlebar.js'

export function preview(box, { viz, config = {}, w, h, most = 900, lazy = false, bar = 'none', live = true, title = '', memory = null, pin = null, panel = null, sample = false }) {
  const k0 = Math.min(1, most / Math.max(w, h)), vw = Math.round(Math.max(w * k0, Math.min(w, 180))), vh = Math.round(Math.max(h * k0, Math.min(h, 180))) // a thin strip keeps its thickness: made thinner still, it would draw itself another way
  const bw = box.clientWidth || 236, bh = box.clientHeight || 132, k = Math.min((bw - 2) / vw, (bh - 2) / vh, 1)
  const wrap = document.createElement('i'), frame = document.createElement('iframe'), barred = bar !== 'none'
  wrap.style.cssText = `width:${Math.floor(vw * k)}px;height:${Math.floor(vh * k)}px`
  const set = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== '' && v != null))
  frame.title = `${viz.title}, a preview`; frame.tabIndex = -1; frame.inert = true; frame.setAttribute('aria-hidden', 'true')
  if (lazy) frame.loading = 'lazy'
  frame.preview = true; frame.panel = panel; frame.panelTitle = title; frame.pin = pin; frame.noLive = !live; frame.memory = { data: memory, save() {} }
  frame.src = `/view.html?${new URLSearchParams({ m: viz.id, ...set })}&embed&widget${sample ? '&sample' : ''}`
  if (!barred) { frame.style.cssText = `width:${vw}px;height:${vh}px;transform:scale(${k})`; wrap.append(frame) } else {
    const stage = document.createElement('div'), top = titlebar(null, { title: title || viz.title, clock: live ? 'now' : null })
    stage.inert = true; stage.style.cssText = `position:absolute;left:0;top:0;width:${vw}px;height:${vh}px;transform:scale(${k});transform-origin:0 0;pointer-events:none`
    frame.style.cssText = `width:${vw}px;height:${vh}px`; frame.titlebar = top; seat(frame, top, bar)
    stage.append(frame, top.el); wrap.append(stage)
  }
  box.replaceChildren(wrap)
}
