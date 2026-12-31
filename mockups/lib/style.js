// The styles of a view or a component, put on the page once however many of it there are, and held to it: every rule
// applies only inside an element of the class given. It weighs nothing in the cascade (:where), so a rule is as strong as
// it is written.

/** the class of a view's element, by its id */
export const classOf = (id) => `v-${id}`

/** css → { rules, frames }: its @keyframes apart, which a rule can't hold */
export function apart(css) {
  let rules = '', frames = '', i = 0
  for (const m of css.matchAll(/@keyframes\s+[\w-]+\s*\{/g)) {
    if (m.index < i) continue
    let depth = 1, j = m.index + m[0].length
    while (depth && j < css.length) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++ }
    rules += css.slice(i, m.index); frames += `${css.slice(m.index, j)}\n`; i = j
  }
  return { rules: rules + css.slice(i), frames }
}
export const scoped = (name, css) => { const { rules, frames } = apart(css); return `${frames}:where(.${name}) {${rules}}` }

/** each piece of css is put on a page once: asked for again, it is there */
export function addStyle(name, css, doc = document) {
  const there = (doc.builderStyles ??= new Set()), key = `${name}\n${css}`
  if (there.has(key)) return
  there.add(key)
  const el = doc.createElement('style')
  el.dataset.of = name; el.textContent = scoped(name, css)
  doc.head.append(el)
}
