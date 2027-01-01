// Settings that do not fit the view they are saved for (app/schema/options.js). One that a change to a panel or a
// preset brings is refused, with its reason. One already kept is not, nor any in a whole dashboard: a view reads what
// it does not take as its default, and it is written down here, so that what writes them can be found.
import { check, refused } from '../../app/schema/options.js'

/** the panels of a layout: [{ m, params, … }] */
const leaves = (tree) => (tree?.parts ? tree.parts.flatMap(leaves) : tree?.m ? [tree] : [])
/**
 * misfits(views, say) → { panel(viz, config, where), tree(tree, where), refused(viz, was, config) → [{ key, why }] }.
 * views(): the views there are, as they are now
 */
export function misfits(views, say = console.warn) {
  const panel = (viz, config, where) => {
    const v = views().find((x) => x.id === viz)
    for (const { key, why } of v ? check(v, config) : []) say(`monitor: ${where}: ${v.name} ${key}: ${why}`)
  }
  return {
    panel,
    refused: (viz, was, config) => {
      const v = views().find((x) => x.id === viz)
      return v ? refused(v, was, config) : []
    },
    tree: (tree, where) => {
      for (const c of leaves(tree)) panel(c.m, c.params, where)
    },
  }
}
