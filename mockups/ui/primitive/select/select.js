// Select: one choice out of a few, drawn one of two ways.
//
//   · buttons  — every option on show, side by side in one group, the chosen one lit. For a page's own bar.
//   · dropdown — only the chosen option on show, as a button of the same kind; pressing it opens the rest in a
//                menu of our own (never the browser's). For a title bar, where there is no room for a row per choice.
//
//   const s = select(into, { options, value, mode, title, label, look, onPick })     into: what it is put in, or null
//     options   [{ id, name, icon? }] (icon: drawn in place of the name, which is then its tooltip) — or plain names, which are then their own ids
//     value     the id that is chosen; an id that is not among the options leaves none chosen
//     mode      'buttons' (default) or 'dropdown'
//     title     what the choice is, for the tooltip — and, up to its first colon, what a dropdown with nothing chosen shows
//     label     a word that names the choice where its values alone would not (kept on the element: data-label)
//     look      'page' (default), 'bar' or 'form': one of LOOKS
//     onPick    (id) => … — called when the viewer picks; the Select has already lit that option
//   s.el                 the element to place
//   s.set({ options?, value? })   change what it offers or what is chosen, without telling onPick
//   s.value              the chosen id
//
// In buttons mode the element is <div class="views select"><button data-v=… class=on>…</button>…</div> — the group of
// buttons the pages always had, which is also what a widget hands on to its cell's title bar (lib/flat.js).
import { scrollView } from '../../layout/scrollview/scrollview.js'
import { esc } from '../../../lib/text.js'
import { names } from '../../el.js'

/** where it is drawn: on a page, in a title bar's cell, in a settings form */
export const LOOKS = { page: '', bar: 'select-bar', form: 'select-form' }
let shut = null // closes the menu that is open, if one is: there is never more than one

export function select(into, { options = [], value = null, mode = 'buttons', title = '', label = '', look = 'page', onPick = () => {} } = {}) {
  const drop = mode === 'dropdown', flat = look === 'bar', el = document.createElement('div')
  el.className = (drop ? '' : 'views ') + names('select', LOOKS, look, { drop })
  el.title = title
  if (label) el.dataset.label = label
  let opts = [], menu = null, box = null // the open menu, and where its choices go: a scroll view of our own, for a long list
  const items = (cls = '') => opts.map((o) => `<button data-v="${esc(o.id)}" tabindex=-1 class="${String(o.id) === String(value) ? 'on' : ''} ${cls}"${o.icon ? ` title="${esc(o.name)}" aria-label="${esc(o.name)}"` : ''}>${o.icon ?? esc(o.name)}</button>`).join('')
  const render = () => {
    if (!drop) { el.innerHTML = items(); return }
    const on = opts.find((o) => String(o.id) === String(value))
    el.innerHTML = `<button tabindex=-1 class="${on ? 'on' : ''}"><span>${esc(on ? on.name : title.split(/[:·—]/)[0].trim() || '…')}</span></button>` // nothing chosen: what the choice is
    if (menu) box.innerHTML = items()
  }
  const pick = (id) => { const o = opts.find((o) => String(o.id) === id); if (!o) return; api.set({ value: o.id }); onPick(o.id) }
  // The frames on the page (a dashboard's views) take their own presses, and the page never hears of them — a view
  // that handles its own dragging does not even take the focus — so while the menu is open each of them is listened to.
  let frames = []
  const inFrames = (on) => { if (on) frames = [...document.querySelectorAll('iframe')].map((f) => { try { return f.contentWindow?.document ? f.contentWindow : null } catch { return null } }).filter(Boolean); for (const w of frames) { try { w[on ? 'addEventListener' : 'removeEventListener']('pointerdown', close, true) } catch { /* a frame that has gone */ } } if (!on) frames = [] }
  const close = () => { if (!menu) return; menu.remove(); menu = null; el.classList.remove('select-open'); shut = null; inFrames(false); removeEventListener('pointerdown', away, true); removeEventListener('blur', close); removeEventListener('resize', close); removeEventListener('keydown', esc_, true) }
  const away = (e) => { if (!menu.contains(e.target) && !el.contains(e.target)) close() }
  const esc_ = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  const open = () => {
    shut?.()
    menu = document.createElement('div')
    menu.className = names('select-menu', LOOKS, look); const sv = scrollView(); box = sv.content; box.innerHTML = items(); menu.append(sv.el)
    menu.addEventListener('click', (e) => { const v = e.target.dataset?.v; if (v != null) { close(); pick(v) } })
    document.body.append(menu)
    // under the button, kept on the page. A flat menu (a title bar's) is its cell carried on downwards: it hangs from
    // the whole cell — the name beside the value included — flush with it, and is at least as wide
    const r = (flat ? el.closest('label') ?? el : el).getBoundingClientRect(), gap = flat ? 0 : 4
    if (flat) menu.style.minWidth = Math.round(r.width) + 1 + 'px' // the cell and the line on its left
    if (look === 'form') menu.style.minWidth = `${Math.round(r.width)}px`
    menu.style.left = Math.max(gap, Math.min(r.left - (flat ? 1 : 0), innerWidth - menu.offsetWidth - gap)) + 'px'
    menu.style.top = (r.bottom + gap + menu.offsetHeight > innerHeight - 4 ? Math.max(4, r.top - gap - menu.offsetHeight) : r.bottom + gap) + 'px'
    el.classList.add('select-open'); shut = close
    // a press anywhere else closes it — in a frame beside this page too, which takes the focus away (blur)
    inFrames(true); addEventListener('pointerdown', away, true); addEventListener('blur', close); addEventListener('resize', close); addEventListener('keydown', esc_, true)
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    b.blur()
    if (!drop) pick(b.dataset.v)
    else if (menu) close()
    else open()
  })
  const api = {
    el,
    get value() { return value },
    /** the choice as a title bar is told of it (ui/layout/titlebar); told, when set, hears of each change */
    control: () => ({ label, title, options: opts.map((o) => o.name), on: opts.findIndex((o) => String(o.id) === String(value)), pick: (n) => opts[n] && pick(String(opts[n].id)) }),
    dispose() { close(); el.remove() },
    set(v = {}) {
      const next = v.options ? v.options.map((o) => (typeof o === 'object' ? o : { id: o, name: o })) : opts, val = 'value' in v ? v.value : value
      if (JSON.stringify([next, val]) === JSON.stringify([opts, value])) return api
      opts = next; value = val; render(); api.told?.()
      return api
    },
  }
  api.set({ options })
  render()
  into?.append(el)
  return api
}
