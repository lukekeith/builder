// Small things the catalog's parts are made of.
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** an element from its tag, its class and what is in it: h('button', { class: 'btn', title: '…' }, 'Docs') */
export function h(tag, props = {}, ...inside) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v) }
  el.append(...inside.filter((x) => x != null))
  return el
}
/** a few choices side by side, one of them on: segment([['list', 'List'], …], { value, label, pick }) → { el, set(value), count({ id: n }) } */
export function segment(items, { value, label, pick, group = null }) {
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label, 'data-group': group })
  for (const [id, name] of items) el.append(h('button', { type: 'button', 'data-id': id, onclick: () => { set(id); pick(id) } }, name, h('small')))
  function set(v) { for (const b of el.children) b.setAttribute('aria-pressed', b.dataset.id === v) }
  set(value)
  return { el, set, count(n) { for (const b of el.children) b.lastChild.textContent = n[b.dataset.id] == null ? '' : ' ' + n[b.dataset.id] } }
}
/** something opened under a button, shut by a press anywhere else, by Escape, or by a press inside a view */
export function shutOutside(box, shut) {
  const away = (e) => { if (!box.contains(e.target) && !e.target.closest?.('.sel-menu, .sw-pop')) done() }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done() } }
  const blur = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') done() })
  function off() { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); removeEventListener('blur', blur) }
  function done() { off(); shut() }
  addEventListener('pointerdown', away, true); addEventListener('keydown', key, true); addEventListener('blur', blur)
  return off
}
