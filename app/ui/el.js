// What components are made with.
/**
 * an element from its tag, its attributes and what is in it: h('button', { class: 'button', title: '…', onclick },
 * 'Docs')
 */
/** a handler that was not given: one can be passed anything
 * @type {(...args: any[]) => any} */
export const nothing = () => {}
export function h(tag, props = {}, ...inside) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k === 'html') el.innerHTML = v
    else el.setAttribute(k, v === true ? '' : v)
  }
  el.append(...inside.filter((x) => x != null))
  return el
}
/** the classes of a component in one of its looks: names('button', LOOKS, look, { on, go }) */
export const names = (name, looks, look, states = {}) => {
  if (!(look in looks)) throw new Error(`${name}: no look called ${look}`)
  return [
    name,
    looks[look],
    ...Object.entries(states)
      .filter(([, on]) => on)
      .map(([s]) => `${name}-${s}`),
  ]
    .filter(Boolean)
    .join(' ')
}
/** how big an element is in its own pixels, parts of one and all, however big it is drawn: { w, h } */
export const sizeOf = (el) => {
  const s = getComputedStyle(el)
  return { w: parseFloat(s.width), h: parseFloat(s.height) }
}
/** how big it is drawn, of its own size: 1, or less in a panel that is shown smaller than it is */
export const scaleOf = (el) => {
  const k = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1
  return Math.abs(k - 1) < 0.01 ? 1 : k
}
