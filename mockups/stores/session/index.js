// What the views of one page share while it is open: the clock they read, the timelines, and what is picked. One for each
// thing that holds views — a dashboard, a grid, a view on its own, a picture of one — so none plays or pauses another.
// Everything a view reads here is observed: panel.react(() => clock.pace, …) hears of it.
//   mobx   the copy it was made with: another (a page in a frame has one) would never hear of its changes
import * as mobx from '../../vendor/mobx.esm.js'
import { Clock } from './clock.js'
import { Selection } from './selection.js'
import { Timelines } from './timelines.js'

export class Session {
  mobx = mobx
  clock = new Clock()
  timelines = new Timelines(this.clock)
  selection = new Selection()
  get shared() { return this.clock.shared }
}
