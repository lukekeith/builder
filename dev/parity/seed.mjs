// Run once, with the pinned code, to make the records both sides open: node --import preload.mjs seed.mjs <tree> <file>
// A base from before the restructure of 2026-12-30 has its dashboards and grids elsewhere, and knows its views by
// their folders.
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const [at, file] = process.argv.slice(2),
  from = (p) => import(pathToFileURL(join(at, p)).href)
const either = (now, old) => (existsSync(join(at, now)) ? now : old)
const { sampleDb } = await from('monitor/sample.mjs'),
  { exportTo } = await from('monitor/cli.mjs')
const { create } = await from(either('monitor/repo/dashboards.mjs', 'monitor/dashboards.mjs')),
  { GRIDS } = await from(either('app/lib/grids.js', 'mockups/lib/grids.js'))
// a base that has ids of their own for the views says which in its migration to them
const moved = join(at, 'monitor/migrations/012-view-ids.sql'),
  ids = Object.fromEntries(
    existsSync(moved)
      ? [...readFileSync(moved, 'utf8').matchAll(/\('(\d\d-[\w-]+)', '([\w-]+)'\)/g)].map((m) => [m[1], m[2]])
      : [],
  )

const db = sampleDb(Date.now())
for (const d of db.all('select id from dashboard')) db.del('dashboard', { id: d.id })
create(db, { title: 'Fleet watch', tree: GRIDS[0].layout })
// ten panels, one of each view that costs the most to draw: what speed is measured on
const cell = (m, params = {}) => ({ m: ids[m] ?? m, params }),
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
