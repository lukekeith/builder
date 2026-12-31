// What components are made with.
/** an element from its tag, its attributes and what is in it: h('button', { class: 'button', title: '…', onclick }, 'Docs') */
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
  return [name, looks[look], ...Object.entries(states).filter(([, on]) => on).map(([s]) => `${name}-${s}`)].filter(Boolean).join(' ')
}
