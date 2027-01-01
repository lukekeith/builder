// The owners of one store: each group of tables has one, and the writes to it go through that one.
import { Dashboards } from '../dashboards/dashboards.mjs'
import { Presets } from '../dashboards/presets.mjs'
import { Projects } from '../projects/index.mjs'
import { Agents } from '../agents/index.mjs'
import { Fleets } from '../fleets/index.mjs'

/** @param {import('../core/store.mjs').Store} store */
export const ownersOf = (store) => {
  const projects = new Projects(store),
    agents = new Agents(store, projects)
  return {
    store,
    projects,
    agents,
    fleets: new Fleets(store, projects, agents),
    dashboards: new Dashboards(store),
    presets: new Presets(store),
  }
}
