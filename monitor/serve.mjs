#!/usr/bin/env node
// The Builder monitor: one process that reads every source into the database, serves the dashboard and the catalog (the
// pages under app/), the API (web/api.mjs) and the socket that pushes changes (web/live.mjs). This is its command:
// what it does is a Monitor (monitor.mjs).
//   /            the dashboard · /d/<id> one of several · /catalog  the workshop the views are made in
//   /api/…       what the pages read · /api/live  the socket
//   npm run dev:all   (or: node monitor/serve.mjs [port])   start it, or say it is already running
//   --dev             for working on it (dev:all passes it): a page takes a change to a file under app/ as it is
//                     saved, with no reload by hand (app/lib/hot.js) — and dev:all runs this under node --watch, so
//                     a change under monitor/ starts it again and the open pages load again
//   npm run dev:stop  (or: node monitor/serve.mjs --stop)   stop the one that is running
// It listens on this machine only, and writes nowhere but its database (monitor/cli.mjs status says where that is) and,
// with --dev, app/views/approved.js, as a view is approved from the catalog. The one thing it starts is a terminal
// window, for a choice pressed on something that is waiting (fleets/waits.mjs).
import { banner } from './banner.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { Monitor } from './monitor.mjs'

const args = process.argv.slice(2),
  port = +args.find((a) => /^\d+$/.test(a)) || 4517,
  url = `http://localhost:${port}/`
const holder = () => {
  try {
    return execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(Number)
  } catch {
    return []
  }
}
if (args.includes('--stop')) {
  const pids = holder()
  // started under node --watch (dev:all), the one listening has a parent that would only start it again: that goes
  // first
  const over = (pid) => {
    try {
      const up = +execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).trim()
      return up > 1 && /--watch/.test(execFileSync('ps', ['-o', 'command=', '-p', String(up)], { encoding: 'utf8' }))
        ? up
        : 0
    } catch {
      return 0
    }
  }
  for (const pid of pids) {
    const up = over(pid)
    if (up)
      try {
        process.kill(up)
      } catch {
        /* already gone */
      }
  }
  for (const pid of pids)
    try {
      process.kill(pid)
    } catch {
      /* it went with its parent */
    }
  console.log(pids.length ? `stopped the builder monitor on port ${port}` : `nothing is running on port ${port}`)
  process.exit(0)
}
if (holder().length) {
  console.log(
    `the builder dashboard is already running → ${url}   (catalog: ${url}catalog · npm run dev:stop stops it)`,
  )
  process.exit(0)
}

// the dashboard a machine had before the database held them
const had = 'mockups/data/dashboard.json'
let kept = null
try {
  const was = JSON.parse(readFileSync(join(import.meta.dirname, '..', had), 'utf8'))
  kept = was && { ...was, from: had }
} catch {
  /* this machine kept none */
}
let monitor
try {
  monitor = new Monitor({
    port,
    dev: args.includes('--dev'),
    kept,
    say: console.log,
    onUp: (url) => banner({ url, db: monitor.store.path }), // the mark and where to open it (banner.mjs)
  })
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () =>
    monitor
      .stop()
      .catch(() => {})
      .finally(() => process.exit(0)),
  )
await monitor.start()
