// The agents: transcripts and open sessions as they are kept. Others ask here for what is to be written of them.
export class Agents {
  /**
   * @param {import('../core/store.mjs').Store} store
   * @param {import('../projects/index.mjs').Projects} projects
   */
  constructor(store, projects) {
    this.store = store
    this.projects = projects
  }

  /** which run a fleet transcript belongs to: its id, and the run's or null. Worked out, not recorded */
  ranIn(id, run) {
    const { store } = this
    // the agents it sent out go with it — those it has sent since the last look too
    store.run('update agent set run_id = ? where parent_id = ? and run_id is not ?', run, id, run)
    // one that has this run is left as it is: how that came to be known stays
    const had = store.get('select run_id from agent where id = ?', id)
    if (had && had.run_id !== run) store.put('agent', { id, run_id: run, conf: 'inferred' })
  }
}
