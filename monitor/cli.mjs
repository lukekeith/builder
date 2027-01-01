#!/usr/bin/env node
// The monitor's database from the command line.
//   node monitor/cli.mjs status            where it is, how big, what is in it, when it last read
//   node monitor/cli.mjs scan              read every source once
//   node monitor/cli.mjs export <file> a whole copy, safe to take while the monitor runs — carry it to another machine
//   node monitor/cli.mjs import <file>     put a copy in place (--replace to write over a database that has data)
//   node monitor/cli.mjs rollup [days]     turn tool calls older than that into counts per minute now
import { existsSync, statSync, copyFileSync, rmSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { Store, dbPath, configDir } from './core/store.mjs'
import { pass, readersOf } from './monitor.mjs'
import { ownersOf } from './web/owners.mjs'

const TABLES = [
  'project',
  'feature',
  'fleet_run',
  'run',
  'dispatch',
  'agent',
  'stretch',
  'call',
  'call_minute',
  'step',
  'stop',
  'progress',
  'spend',
  'change',
  'dashboard',
  'panel',
  'preset',
  'ignored',
  'tally',
  'touched',
  'asked',
  'live_agent',
]
const mb = (n) => (n / 1048576).toFixed(1) + ' MB'

export function status(db) {
  const size = db.path !== ':memory:' && existsSync(db.path) ? statSync(db.path).size : 0,
    last = +db.meta('last_pass')
  return {
    path: db.path,
    schema: db.schema,
    size,
    last: last || null,
    rows: Object.fromEntries(TABLES.map((t) => [t, db.get(`select count(*) n from ${t}`).n])),
  }
}
/** a whole, consistent copy of the database in one file */
export function exportTo(db, file) {
  file = resolve(file)
  if (existsSync(file)) throw new Error(`${file} is already there: name a new file`)
  mkdirSync(dirname(file), { recursive: true })
  db.exec(`vacuum into '${file.replace(/'/g, "''")}'`)
  return file
}
/** put a copy in place of this machine's database; refuses to write over one that has data unless told to */
export function importFrom(file, target = dbPath(), { replace = false } = {}) {
  file = resolve(file)
  if (!existsSync(file)) throw new Error(`no file at ${file}`)
  if (existsSync(target)) {
    const had = new Store(target),
      n = had.get(
        'select (select count(*) from agent) + (select count(*) from feature) + (select count(*) from dashboard) n',
      ).n
    had.close()
    if (n && !replace) throw new Error(`${target} already has data (${n} rows): pass --replace to write over it`)
  }
  mkdirSync(dirname(target), { recursive: true })
  for (const tail of ['', '-wal', '-shm']) rmSync(target + tail, { force: true })
  copyFileSync(file, target)
  const db = new Store(target) // brought up to this code's schema, or refused if it is newer
  const out = status(db)
  db.close()
  return out
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  const [cmd, ...rest] = process.argv.slice(2),
    flags = rest.filter((a) => a.startsWith('--')),
    args = rest.filter((a) => !a.startsWith('--'))
  const show = (s) => {
    console.log(
      `${s.path}   schema ${s.schema} · ${mb(s.size)}${s.last ? ` · last read ${new Date(s.last).toISOString()}` : ' · never read'}`,
    )
    console.log(
      Object.entries(s.rows)
        .map(([t, n]) => `  ${t.padEnd(12)} ${n}`)
        .join('\n'),
    )
  }
  try {
    if (cmd === 'status') {
      const db = new Store()
      show(status(db))
    } else if (cmd === 'scan') {
      const db = new Store(),
        owners = ownersOf(db),
        r = pass(owners, readersOf(owners, { configDir: configDir() }))
      console.log(
        `read ${r.read} sessions and ${r.fleets} projects' fleet records: ${r.changes} changes in ${(r.ms / 1000).toFixed(1)} s`,
      )
      show(status(db))
    } else if (cmd === 'export' && args[0]) {
      const db = new Store()
      console.log(`exported → ${exportTo(db, args[0])}`)
    } else if (cmd === 'import' && args[0]) {
      show(importFrom(args[0], dbPath(), { replace: flags.includes('--replace') }))
      console.log('imported. Projects are matched to their folders on this machine the next time the monitor reads.')
    } else if (cmd === 'rollup') {
      const db = new Store()
      const gone = ownersOf(db).agents.rollup(args[0] ? +args[0] : undefined)
      console.log(`${gone} tool calls rolled up into counts per minute`)
    } else {
      console.log(
        'usage: node monitor/cli.mjs status | scan | export <file> | import <file> [--replace] | rollup [days]',
      )
      process.exit(cmd ? 1 : 0)
    }
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
