// Select: one choice out of a few, drawn one of two ways.
//
//   · buttons  — every option on show, side by side in one group, the chosen one lit. For a page's own bar.
//   · dropdown — only the chosen option on show, as a button of the same kind; pressing it opens the rest in a
//                menu of our own (never the browser's). For a title bar, where there is no room for a row per choice.
//
//   const s = select({ options, value, mode, title, label, small, onPick })
//     options   [{ id, name }] — or plain names, which are then their own ids
//     value     the id that is chosen; an id that is not among the options leaves none chosen
//     mode      'buttons' (default) or 'dropdown'
//     title     what the choice is, for the tooltip — and, up to its first colon, what a dropdown with nothing chosen shows
//     label     a word that names the choice where its values alone would not (kept on the element: data-label)
//     small     the size for a title bar
//     onPick    (id) => … — called when the viewer picks; the Select has already lit that option
//   s.el                 the element to place
//   s.set({ options?, value? })   change what it offers or what is chosen, without telling onPick
//   s.value              the chosen id
//
// In buttons mode the element is <div class="views sel"><button data-v=… class=on>…</button>…</div> — the group of
// buttons the pages always had, which is also what a widget hands on to its cell's title bar (lib/flat.js).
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
.sel-menu { position: fixed; z-index: 1000; display: flex; flex-direction: column; gap: 1px; min-width: 72px; max-height: 70vh; overflow-y: auto; padding: 4px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 8px; background: #0b0f17; font: 12px/1.2 ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; }
.sel-menu.sm { font-size: 11px; }
.sel-menu button { all: unset; cursor: pointer; user-select: none; -webkit-user-select: none; padding: 5px 10px; border-radius: 5px; color: #8d97a8; white-space: nowrap; }
.sel-menu button:hover { color: #e8ecf2; background: rgba(255, 255, 255, .06); }
.sel-menu button.on { color: #e8ecf2; background: rgba(255, 255, 255, .09); }
`
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
let shut = null // closes the menu that is open, if one is: there is never more than one

export function select({ options = [], value = null, mode = 'buttons', title = '', label = '', small = false, onPick = () => {} } = {}) {
  if (!document.getElementById('sel-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sel-css">${CSS}</style>`)
  const drop = mode === 'dropdown', el = document.createElement('div')
  el.className = (drop ? 'sel drop' : 'views sel') + (small ? ' sm' : '')
  el.title = title
  if (label) el.dataset.label = label
  let opts = [], menu = null
  const items = (cls = '') => opts.map((o) => `<button data-v="${esc(o.id)}" tabindex=-1 class="${String(o.id) === String(value) ? 'on' : ''} ${cls}">${esc(o.name)}</button>`).join('')
  const render = () => {
    if (!drop) { el.innerHTML = items(); return }
    const on = opts.find((o) => String(o.id) === String(value))
    el.innerHTML = `<button tabindex=-1 class="${on ? 'on' : ''}">${esc(on ? on.name : title.split(/[:·—]/)[0].trim() || '…')}</button>` // nothing chosen: what the choice is
    if (menu) menu.innerHTML = items()
  }
  const pick = (id) => { const o = opts.find((o) => String(o.id) === id); if (!o) return; api.set({ value: o.id }); onPick(o.id) }
  const close = () => { if (!menu) return; menu.remove(); menu = null; el.classList.remove('open'); shut = null; removeEventListener('pointerdown', away, true); removeEventListener('blur', close); removeEventListener('resize', close); removeEventListener('keydown', esc_, true) }
  const away = (e) => { if (!menu.contains(e.target) && !el.contains(e.target)) close() }
  const esc_ = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  const open = () => {
    shut?.()
    menu = document.createElement('div')
    menu.className = 'sel-menu' + (small ? ' sm' : ''); menu.innerHTML = items()
    menu.addEventListener('click', (e) => { const v = e.target.dataset?.v; if (v != null) { close(); pick(v) } })
    document.body.append(menu)
    const r = el.getBoundingClientRect() // under the button, kept on the page
    menu.style.left = Math.max(4, Math.min(r.left, innerWidth - menu.offsetWidth - 4)) + 'px'
    menu.style.top = (r.bottom + 4 + menu.offsetHeight > innerHeight - 4 ? Math.max(4, r.top - 4 - menu.offsetHeight) : r.bottom + 4) + 'px'
    el.classList.add('open'); shut = close
    // a press anywhere else closes it — in a frame beside this page too, which takes the focus away (blur)
    addEventListener('pointerdown', away, true); addEventListener('blur', close); addEventListener('resize', close); addEventListener('keydown', esc_, true)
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
    set(v = {}) {
      const next = v.options ? v.options.map((o) => (typeof o === 'object' ? o : { id: o, name: o })) : opts, val = 'value' in v ? v.value : value
      if (JSON.stringify([next, val]) === JSON.stringify([opts, value])) return api
      opts = next; value = val; render()
      return api
    },
  }
  api.set({ options })
  render()
  return api
}
