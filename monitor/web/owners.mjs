// The owners of one store: each group of tables has one, and the writes to it go through that one.
import { Dashboards } from '../dashboards/dashboards.mjs'
import { Presets } from '../dashboards/presets.mjs'
import { Projects } from '../projects/index.mjs'

/** @param {import('../core/store.mjs').Store} store */
export const ownersOf = (store) => ({
  store,
  projects: new Projects(store),
  dashboards: new Dashboards(store),
  presets: new Presets(store),
})
