// Run once, with the pinned code, to make the records both sides open: node --import preload.mjs seed.mjs <tree> <file>
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const [at, file] = process.argv.slice(2),
  from = (p) => import(pathToFileURL(join(at, p)).href)
const { sampleDb } = await from('monitor/sample.mjs'),
  { exportTo } = await from('monitor/cli.mjs')
const { create } = await from('monitor/dashboards.mjs'),
  { GRIDS } = await from('mockups/lib/grids.js')

const db = sampleDb(Date.now())
for (const d of db.all('select id from dashboard')) db.del('dashboard', { id: d.id })
create(db, { title: 'Fleet watch', tree: GRIDS[0].layout })
// ten panels, one of each view that costs the most to draw: what speed is measured on
const cell = (m, params = {}) => ({ m, params }),
  col = (...parts) => ({ split: 'col', parts }),
  row = (...parts) => ({ split: 'row', parts })
create(db, {
  title: 'Ten panels',
  tree: col(
    row(cell('21-worklist'), cell('16-run'), cell('22-session'), cell('25-kpis')),
    row(cell('02-river'), cell('20-trends'), cell('06-ridges')),
    row(cell('28-tokens'), cell('19-agent-timeline')),
    { ...cell('18-timeline'), fixed: 120 },
  ),
})
create(db, { title: 'Two panels', tree: row(cell('21-worklist'), cell('27-chart')) })
exportTo(db, file)
