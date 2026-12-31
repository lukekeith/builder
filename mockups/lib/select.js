// Select: one choice out of a few, drawn one of two ways.
//
//   · buttons  — every option on show, side by side in one group, the chosen one lit. For a page's own bar.
//   · dropdown — only the chosen option on show, as a button of the same kind; pressing it opens the rest in a
//                menu of our own (never the browser's). For a title bar, where there is no room for a row per choice.
//
//   const s = select({ options, value, mode, title, label, small, onPick })
//     options   [{ id, name, icon? }] (icon: drawn in place of the name, which is then its tooltip) — or plain names, which are then their own ids
//     value     the id that is chosen; an id that is not among the options leaves none chosen
//     mode      'buttons' (default) or 'dropdown'
//     title     what the choice is, for the tooltip — and, up to its first colon, what a dropdown with nothing chosen shows
//     label     a word that names the choice where its values alone would not (kept on the element: data-label)
//     small     the size for a title bar
//     look      a class for the menu: 'fig', a form's (lib/panelform.js)
//     onPick    (id) => … — called when the viewer picks; the Select has already lit that option
//   s.el                 the element to place
//   s.set({ options?, value? })   change what it offers or what is chosen, without telling onPick
//   s.value              the chosen id
//
// In buttons mode the element is <div class="views sel"><button data-v=… class=on>…</button>…</div> — the group of
// buttons the pages always had, which is also what a widget hands on to its cell's title bar (lib/flat.js).
import { scrollView } from './scrollview.js'
import { esc } from './text.js'
const CSS = `
.sel { display: inline-flex; flex: none; border: 1px solid var(--rule, rgba(255, 255, 255, .1)); border-radius: 8px; background: var(--panel, rgba(10, 14, 22, .72)); overflow: hidden; font-size: 12px; line-height: 1.2; }
.sel button { all: unset; cursor: pointer; user-select: none; -webkit-user-select: none; padding: 5px 12px; color: var(--dim, #8d97a8); white-space: nowrap; }
.sel button + button { border-left: 1px solid var(--rule, rgba(255, 255, 255, .1)); }
.sel button.on { color: var(--text, #e8ecf2); background: rgba(255, 255, 255, .09); }
.sel button:hover { color: var(--text, #e8ecf2); }
.sel.sm { font-size: 11px; border-radius: 6px; }
.sel.sm button { padding: 3px 8px; }
.sel.drop button { display: flex; align-items: center; gap: 6px; }
.sel.drop button::after { content: ''; width: 5px; height: 5px; margin-top: -3px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); opacity: .7; }
.sel.drop.open button { color: var(--text, #e8ecf2); background: rgba(255, 255, 255, .14); }
.sel-menu { position: fixed; z-index: 1000; display: flex; flex-direction: column; gap: 1px; min-width: 72px; max-height: 70vh; padding: 4px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; background: #0b0f17; font: 12px/1.2 ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; }
.sel-menu .sv-content { display: flex; flex-direction: column; gap: 1px; }
.sel-menu.sm { font-size: 11px; }
/* flat: the menu of a title bar's cell, drawn as the cell is (Figma · Builder · "Options") — square, one line round it, each choice a 32px row 8px in */
.sel-menu.flat { box-sizing: border-box; gap: 0; padding: 0; border: 1px solid #333945; border-radius: 0; background: #06080c; font-size: 12px; line-height: 16px; }
.sel-menu.flat .sv-content { gap: 0; }
.sel-menu.flat button, .sel-menu.flat button.on { padding: 8px; border-radius: 0; color: rgba(255, 255, 255, .7); }
.sel-menu.flat button:hover { color: #fff; background: rgba(255, 255, 255, .1); }
.sel-menu.flat button.on, .sel-menu.flat button.on:hover { color: #06080c; background: #fff; } /* the one chosen: white, dark type — hovered or not */
.sel-menu button { all: unset; cursor: pointer; user-select: none; -webkit-user-select: none; padding: 5px 10px; border-radius: 5px; color: #8d97a8; white-space: nowrap; }
.sel-menu button:hover { color: #e8ecf2; background: rgba(255, 255, 255, .06); }
.sel-menu button.on { color: #e8ecf2; background: rgba(255, 255, 255, .09); }
`
let shut = null // closes the menu that is open, if one is: there is never more than one

export function select({ options = [], value = null, mode = 'buttons', title = '', label = '', small = false, flat = false, look = '', onPick = () => {} } = {}) {
  if (!document.getElementById('sel-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sel-css">${CSS}</style>`)
  const drop = mode === 'dropdown', el = document.createElement('div')
  el.className = (drop ? 'sel drop' : 'views sel') + (small ? ' sm' : '')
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
  const close = () => { if (!menu) return; menu.remove(); menu = null; el.classList.remove('open'); shut = null; inFrames(false); removeEventListener('pointerdown', away, true); removeEventListener('blur', close); removeEventListener('resize', close); removeEventListener('keydown', esc_, true) }
  const away = (e) => { if (!menu.contains(e.target) && !el.contains(e.target)) close() }
  const esc_ = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  const open = () => {
    shut?.()
    menu = document.createElement('div')
    menu.className = 'sel-menu' + (small ? ' sm' : '') + (flat ? ' flat' : '') + (look ? ` ${look}` : ''); const sv = scrollView(); box = sv.content; box.innerHTML = items(); menu.append(sv.el)
    menu.addEventListener('click', (e) => { const v = e.target.dataset?.v; if (v != null) { close(); pick(v) } })
    document.body.append(menu)
    // under the button, kept on the page. A flat menu (a title bar's) is its cell carried on downwards: it hangs from
    // the whole cell — the name beside the value included — flush with it, and is at least as wide
    const r = (flat ? el.closest('label') ?? el : el).getBoundingClientRect(), gap = flat ? 0 : 4
    if (flat) menu.style.minWidth = Math.round(r.width) + 1 + 'px' // the cell and the line on its left
    if (look) menu.style.minWidth = `${Math.round(r.width)}px`
    menu.style.left = Math.max(gap, Math.min(r.left - (flat ? 1 : 0), innerWidth - menu.offsetWidth - gap)) + 'px'
    menu.style.top = (r.bottom + gap + menu.offsetHeight > innerHeight - 4 ? Math.max(4, r.top - gap - menu.offsetHeight) : r.bottom + gap) + 'px'
    el.classList.add('open'); shut = close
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
    /** the choice as a title bar is told of it (lib/titlebar.js); told, when set, hears of each change */
    control: () => ({ label, title, options: opts.map((o) => o.name), on: opts.findIndex((o) => String(o.id) === String(value)), pick: (n) => opts[n] && pick(String(opts[n].id)) }),
    set(v = {}) {
      const next = v.options ? v.options.map((o) => (typeof o === 'object' ? o : { id: o, name: o })) : opts, val = 'value' in v ? v.value : value
      if (JSON.stringify([next, val]) === JSON.stringify([opts, value])) return api
      opts = next; value = val; render(); api.told?.()
      return api
    },
  }
  api.set({ options })
  render()
  return api
}
