#!/usr/bin/env node
// How long the monitor's readings and feeds take, old against new, on invented sessions (machine.mjs).
// A reading is `cli.mjs scan`, measured by the processor time, user and system, that its process says it used as it
// ends: the clock moves too much on a loaded machine. What git uses is not in it. The first reading is of 300 sessions,
// from nothing, less what `cli.mjs status` takes: starting node and opening the database. The pass with nothing new is
// of 3000 sessions, and its whole time: of 300 it is under a third of that, and less a status it came out up to four
// tenths apart on the same code. Of 3000 it is most of the scan, so one over an eighth slower still shows.
// A feed is asked by its path, of 300 sessions, its time moved on before each ask so it is worked out anew, and timed
// by the clock. Both sides may run git, as the monitor does, and git finds nothing above the room. They take turns,
// over five rounds, and medians are compared. What is over a tenth slower is timed once more, and fails only if it is
// slower both times.
//   node dev/parity/times.mjs --against <commit>
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { machine } from './machine.mjs'
import { env, flags, start, tools } from './serve.mjs'
import { AGAINST, REPO, WORK, folder, make, tree } from './trees.mjs'

const SESSIONS = 300,
  MANY = 3000, // sessions: what the pass with nothing new reads
  ROUNDS = 5,
  ASKS = 10,
  MOST = 1.1,
  HEAVY = 50 // ms: a feed over this is marked
const SIDES = ['pin', 'next'],
  READINGS = ['first reading', 'nothing new'],
  FEEDS = [
    '/api/kpis',
    '/api/kpis/focus',
    '/api/kpis/hours',
    '/api/kpis/now',
    '/api/kpis/agents',
    '/api/tokens',
    '/api/tokens/now',
    '/api/tests',
    '/api/sessions',
    '/api/waits',
    '/api/problems',
  ]

const median = (list) => {
  const s = list.toSorted((a, b) => a - b),
    m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
/** times of the old and of the new, in ms → their medians, and whether the new is over a tenth slower */
export function verdict(was, is) {
  const [w, i] = [median(was), median(is)]
  return { was: w, is: i, ratio: i / w, slower: i / w > MOST }
}

/** who goes first changes each round */
const turns = (round) => (round % 2 ? SIDES.toReversed() : SIDES)
/** name → [the old side's times, the new's] */
const empty = (names) => new Map(names.map((n) => [n, [[], []]]))
const add = (times, name, side, ms) => times.get(name)[SIDES.indexOf(side)].push(ms)

/** node run with these arguments: what it said, and the processor time it used, in ms, as preload.mjs writes it */
export function used(args, { env, cwd, file }) {
  rmSync(file, { force: true })
  const said = execFileSync(process.execPath, args, {
    env: { ...env, PARITY_USED: file },
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return { said, ms: +readFileSync(file, 'utf8') }
}

/** where a side keeps its machine of many sessions */
const many = (side) => join(folder(side), 'many')

/** one command of a side's own cli.mjs, on the machine at `at` */
const cli = (side, command, at = folder(side)) =>
  used([...flags(true), join(tree(side), 'monitor', 'cli.mjs'), command], {
    env: env(side, { PARITY_GIT: '1', CLAUDE_CONFIG_DIR: join(at, 'config') }),
    cwd: tree(side),
    file: join(folder(side), 'tmp', 'used'),
  })

function readings() {
  tools()
  for (const side of SIDES) {
    make(side)
    for (const d of ['home', 'tmp']) mkdirSync(join(folder(side), d), { recursive: true })
    machine(folder(side), SESSIONS)
    rmSync(many(side), { recursive: true, force: true })
    machine(many(side), MANY)
    cli(side, 'scan', many(side)) // read once: every later pass over it finds nothing new
  }
  const times = empty(READINGS)
  for (let round = 0; round < ROUNDS; round++)
    for (const side of turns(round)) {
      rmSync(join(folder(side), 'config', 'builder'), { recursive: true, force: true })
      const first = cli(side, 'scan'),
        bare = cli(side, 'status'),
        again = cli(side, 'scan', many(side))
      if (!/: 0 changes /.test(again.said)) throw new Error(`${side} found something new: ${again.said}`)
      add(times, 'first reading', side, first.ms - bare.ms)
      add(times, 'nothing new', side, again.ms)
    }
  return times
}

async function feeds(paths) {
  const sides = {}
  try {
    for (const side of SIDES) sides[side] = await start(side, { git: true, fill: (at) => machine(at, SESSIONS) })
    // where time went is counted from the present until the KPIs have been asked for
    for (const side of SIDES) await sides[side].get('/api/kpis')
    const times = empty(paths)
    for (let round = 0; round < ROUNDS; round++)
      for (const path of paths)
        for (const side of turns(round))
          for (let i = 0; i < ASKS; i++) {
            await sides[side].tick(60000)
            const from = performance.now()
            const r = await fetch(sides[side].url + path)
            await r.text()
            add(times, path, side, performance.now() - from)
            if (!r.ok) throw new Error(`${side}: ${r.status} ${path}`)
          }
    return times
  } finally {
    await Promise.all(Object.values(sides).map((s) => s.stop()))
  }
}

/** time what is named and print a line for each; answers the names of what is slower */
async function take(names) {
  const paths = names.filter((n) => FEEDS.includes(n)),
    times = new Map([
      ...(names.some((n) => READINGS.includes(n)) ? readings() : []),
      ...(paths.length ? await feeds(paths) : []),
    ])
  return names.filter((name) => {
    const v = verdict(...times.get(name))
    const marks = [v.slower && 'SLOWER', FEEDS.includes(name) && v.is > HEAVY && `over ${HEAVY} ms`]
    console.log(
      `${name.padEnd(18)} ${v.was.toFixed(1).padStart(8)} ms → ${v.is.toFixed(1).padStart(8)} ms  ×${v.ratio.toFixed(2)}  ${marks.filter(Boolean).join(', ')}`.trimEnd(),
    )
    return v.slower
  })
}

async function compare() {
  if (!AGAINST) throw new Error('say which commit to compare with: --against <commit>')
  const slow = await take([...READINGS, ...FEEDS])
  let bad = []
  if (slow.length) {
    console.log('timed again, what was slower:')
    bad = await take(slow)
  }
  console.log(`${READINGS.length + FEEDS.length} timed, ${bad.length} slower twice`)
  // a room that had to be made outside the repository is not left there
  if (relative(REPO, WORK).startsWith('..')) rmSync(WORK, { recursive: true, force: true })
  process.exit(bad.length ? 1 : 0)
}
if (process.argv[1] === import.meta.filename) await compare()
