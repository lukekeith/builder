// Settings that do not fit the view they are saved for (mockups/schema/options.js, check). They are saved all the same — a view reads
// what it does not take as its default — and written down here, so that what writes them can be found.
import { check } from '../mockups/schema/options.js'

/** the panels of a layout: [{ m, params, … }] */
const leaves = (tree) => (tree?.parts ? tree.parts.flatMap(leaves) : tree?.m ? [tree] : [])
/** misfits(views, say) → { panel(viz, config, where), tree(tree, where) }. views(): the views there are, as they are now */
export function misfits(views, say = console.warn) {
  const panel = (viz, config, where) => { const v = views().find((x) => x.id === viz); for (const { key, why } of v ? check(v, config) : []) say(`monitor: ${where}: ${viz} ${key}: ${why}`) }
  return { panel, tree: (tree, where) => { for (const c of leaves(tree)) panel(c.m, c.params, where) } }
}
