// What the monitor has, for a page: this machine's records, or the made-up ones. One of these per page and set of
// records —
// what one keeps is never seen in the other.
//   feeds · kpis · waits what is on record, kept as it changes · dashboards · presets · approvals what the person has
//   made
import { Feeds } from './feeds.js'
import { Dashboards } from './dashboards.js'
import { Presets } from './presets.js'
import { Waits } from './waits.js'
import { Kpis } from './kpis.js'
import { Approvals } from './approvals.js'

export class Domain {
  constructor({ sample = false, socket = '' } = {}) {
    this.sample = sample
    this.feeds = new Feeds({ sample, socket })
    this.server = this.feeds.server
    this.waits = new Waits(this.feeds)
    this.kpis = new Kpis({ waits: this.waits, sample })
    this.dashboards = new Dashboards(this.server)
    this.presets = new Presets(this.server)
    this.approvals = new Approvals(this.server)
  }
}
