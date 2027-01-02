// What is picked on a page, and what that makes every panel show.
//
//   now              what was picked last: { project, fleetRun, run, more, seen, picked, took } — run: in the work
//                    list, by kind: { kind: 'fleet', id } or { kind: 'session' | 'run', ids, at } · more: the others
//                    picked with it · picked: a view set the run, not the dashboard by itself · took: the clock was
//                    moved to it
//   pick(what) a view that `provides` it says so here; what it does not name stays. A run is the only
//                    one unless more come with it, and one a view picked, the clock left alone, unless told otherwise
//   provided · provide(list) what the page's views can select between them: ['project', …], [] for nothing; null: not a
//   dashboard
//   context what every panel is to show: { scope, project, fleetRun, run, runs } (lib/context.js). The one thing a
//                    view reads: what was picked is not for it, for it may mean nothing here
import * as mobx from '../../vendor/mobx.esm.js'
import { contextOf } from '../../lib/context.js'

export class Selection {
  now = { project: null, fleetRun: null, run: null }
  provided = null
  constructor() {
    mobx.makeAutoObservable(this)
  }
  get context() {
    return contextOf(this.now, this.provided)
  }
  pick(what) {
    const run = 'run' in what ? { more: [], picked: !!what.run, took: false } : null
    this.now = { ...this.now, ...run, ...what }
  }
  provide(list) {
    if (this.provided?.join() !== list?.join()) this.provided = list
  }
}
