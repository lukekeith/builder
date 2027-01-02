#!/usr/bin/env node
// Both sides read the same invented records (machine.mjs), one after the other in one folder, so that paths and times
// are the same to both, and their tables are compared: read from nothing, again once the records have grown, and once
// more an hour later, when the tidying runs.
//   node dev/parity/reading.mjs --against <commit> [--show]
import { rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { machine } from './machine.mjs'
import { start } from './serve.mjs'
import { AGAINST, REPO, WORK, make } from './trees.mjs'

/** a database file → { table: its rows, in the order it gives them } */
export function tablesOf(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return Object.fromEntries(
      db
        .prepare("select name from sqlite_master where type = 'table' order by name")
        .all()
        .map(({ name }) => [
          name,
          db
            .prepare(`select * from "${name}"`)
            .all()
            .map((r) => ({ ...r })),
        ]),
    )
  } finally {
    db.close()
  }
}
/**
 * what two readings hold differently: [table, { row, was, is }] for the first row of each that differs. When the first
 * reading was (meta's first_read) is not compared: a report may have written it or not.
 */
export function unlike(a, b) {
  const compared = (tables, t) => (t === 'meta' ? tables[t]?.filter((r) => r.key !== 'first_read') : tables[t])
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((t) => {
    const was = compared(a, t),
      is = compared(b, t)
    if (isDeepStrictEqual(was, is)) return []
    let row = 0
    while (row < (was?.length ?? 0) && isDeepStrictEqual(was[row], is?.[row])) row++
    return [[t, { row, was: was?.[row], is: is?.[row] }]]
  })
}

const READINGS = ['from nothing', 'after it grew', 'an hour later']
/** a side's tables at each of the three readings */
async function readings(name) {
  let records
  const side = await start(name, { own: 'reading', fill: (at) => (records = machine(at)) })
  try {
    // what the watching of files set going is left to finish; it finds nothing the pass has not read
    const read = async () => {
      await new Promise((yes) => setTimeout(yes, 2000))
      return tablesOf(join(side.folder, 'config', 'builder', 'monitor.db'))
    }
    const all = [await read()]
    records.grow()
    await side.tick(15000) // at once: the pass reads what grew, and not the watcher
    all.push(await read())
    await side.tick(3600000)
    all.push(await read())
    return all
  } finally {
    await side.stop()
  }
}

async function compare() {
  if (!AGAINST) throw new Error('say which commit to compare with: --against <commit>')
  make('pin')
  make('next')
  const was = await readings('pin'),
    is = await readings('next')
  let bad = 0
  for (const [i, when] of READINGS.entries()) {
    if (process.argv.includes('--show'))
      console.log(
        `${when}: ${Object.entries(is[i])
          .map(([t, rows]) => `${t} ${rows.length}`)
          .join(' · ')}`,
      )
    for (const [table, d] of unlike(was[i], is[i])) {
      bad++
      console.log(
        `DIFFERS  ${table}, ${when}, row ${d.row}\n    was ${JSON.stringify(d.was)}\n    is  ${JSON.stringify(d.is)}`,
      )
    }
  }
  console.log(`${Object.keys(is[0]).length} tables at ${READINGS.length} readings, ${bad} differ`)
  // a room that had to be made outside the repository is not left there
  if (relative(REPO, WORK).startsWith('..')) rmSync(WORK, { recursive: true, force: true })
  process.exit(bad ? 1 : 0)
}
if (process.argv[1] === import.meta.filename) await compare()
