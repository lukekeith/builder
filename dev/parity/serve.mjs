// One side of a comparison, running: its own copy of the code, its own settings folder and database, invented records.
//
//   const side = await start('next')   → { url, at, tick(ms), get(path), stop(), log() }
//
// It cannot read a real record. Its environment is built from nothing, node itself refuses any file outside
// its room (trees.mjs), and before it is handed over it must answer with the invented projects and no others.
import { spawn, execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { address, kept as asPinned } from './ids.mjs'
import { AGAINST, WORK, PIN, folder, make, tree } from './trees.mjs'

export const T0 = Date.UTC(2026, 11, 16, 17, 30) // a Wednesday, half past twelve where the monitor is run
export const ZONE = 'America/New_York'
export const PROJECTS = ['billing', 'blog', 'docs', 'mobile', 'shop']
const PRELOAD = join(WORK, 'preload.mjs'),
  SEEDER = join(WORK, 'seed.mjs')

/** what a side is told about the machine: nothing of the real one but where programs are */
export const env = (side, more = {}) => ({
  PATH: '/usr/bin:/bin',
  HOME: join(folder(side), 'home'),
  CLAUDE_CONFIG_DIR: join(folder(side), 'config'),
  TMPDIR: join(folder(side), 'tmp'),
  TZ: ZONE,
  LANG: 'en_US.UTF-8',
  PARITY_AT: String(T0),
  NO_COLOR: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CEILING_DIRECTORIES: WORK,
  ...more,
})
export const flags = (git = false) => [
  '--permission',
  `--allow-fs-read=${WORK}`,
  `--allow-fs-write=${WORK}`,
  ...(git ? ['--allow-child-process'] : []),
  '--import',
  PRELOAD,
]
const tools = () => {
  mkdirSync(WORK, { recursive: true })
  for (const f of ['preload.mjs', 'hold.mjs', 'seed.mjs']) cpSync(join(import.meta.dirname, f), join(WORK, f))
}

/** the records both sides open, made once by the pinned code */
export function seed({ again = false, file = join(WORK, `seed-${PIN}.db`) } = {}) {
  if (existsSync(file) && !again) return file
  rmSync(file, { force: true })
  tools()
  const at = make('pin')
  mkdirSync(join(folder('pin'), 'home'), { recursive: true })
  execFileSync(process.execPath, [...flags(), SEEDER, at, file], {
    env: env('pin'),
    cwd: at,
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  return file
}

/** a port nothing is using, and never the one the real monitor has */
export async function freePort() {
  for (;;) {
    const port = await new Promise((yes, no) => {
      const s = createServer()
      s.on('error', no)
      s.listen(0, '127.0.0.1', () => {
        const p = s.address().port
        s.close(() => yes(p))
      })
    })
    if (port !== 4517) return port
  }
}
const taken = (port) =>
  new Promise((yes) => {
    const s = createServer()
    s.on('error', () => yes(true))
    s.listen(port, '127.0.0.1', () => s.close(() => yes(false)))
  })

// fill(folder) is called in place of copying the seed, to write records the side then reads
// names: the projects to wait for
export async function start(side, o = {}) {
  for (let i = 0; ; i++) {
    try {
      return await begin(side, o)
    } catch (e) {
      if (e.code === 'TAKEN' && !o.port && i < 6) continue // somebody took the port between its being found and used
      if (o.port || i) throw e
      // a busy machine; what is really broken breaks again
      console.error(`started again: ${e.message.split('\n').slice(0, 9).join(' ')}`)
    }
  }
}
async function begin(
  side,
  {
    change = null,
    port = null,
    dev = false,
    git = false,
    fresh = true,
    own = side,
    fill = null,
    names = PROJECTS,
  } = {},
) {
  if (port === 4517) throw new Error('4517 is the real monitor')
  if (port && (await taken(port))) throw new Error(`port ${port} is in use`)
  port ??= await freePort()
  tools()
  const kept = fill ? null : seed()
  let at = own === side ? make(side, { change }) : tree(side) // many of one side at once: the tree was made before them
  if (dev && own !== side) {
    cpSync(at, tree(own), { recursive: true })
    at = tree(own)
  } // approving a view writes to its files
  if (fresh) {
    for (const d of ['config', 'home', 'tmp']) {
      rmSync(join(folder(own), d), { recursive: true, force: true })
      mkdirSync(join(folder(own), d), { recursive: true })
    }
    if (fill) fill(folder(own))
    else {
      const db = join(folder(own), 'config', 'builder', 'monitor.db')
      mkdirSync(dirname(db), { recursive: true })
      cpSync(kept, db)
    }
  }
  const child = spawn(
    process.execPath,
    [...flags(git), join(at, 'monitor', 'serve.mjs'), String(port), ...(dev ? ['--dev'] : [])],
    {
      env: env(own, { PARITY_IDS: '1048576', ...(git ? { PARITY_GIT: '1' } : null) }),
      cwd: at,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    },
  )
  let log = '',
    now = T0,
    gone = null,
    listening = false
  child.on('message', (m) => {
    if (m?.listening) listening = true
  })
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  const ended = new Promise((yes) =>
    child.once('exit', (code) => {
      gone = code ?? 'stopped'
      yes()
    }),
  )
  const url = `http://127.0.0.1:${port}`
  const get = async (path) => {
    const inTodaysIds = side === 'next' || AGAINST
    const r = await fetch(url + (inTodaysIds ? address(path) : path))
    if (!r.ok) throw new Error(`${r.status} ${path}`)
    return inTodaysIds ? JSON.parse(asPinned(await r.text())) : r.json()
  }
  const stop = async () => {
    child.kill()
    await ended
    if (own !== side) rmSync(folder(own), { recursive: true, force: true })
  }
  try {
    for (let i = 0; ; i++) {
      if (gone !== null)
        throw Object.assign(
          new Error(`${side} did not start (${gone}):\n${log}`),
          gone === 98 ? { code: 'TAKEN' } : null,
        )
      try {
        if (!listening) throw new Error('not listening yet')
        const found = (await get('/api/projects')).map((p) => p.name)
        // a side that reads its records itself answers before it has: wait, unless what it names was never invented
        if (names.every((n) => found.includes(n)) || found.some((n) => !names.includes(n))) break
        throw new Error('the records are not read yet')
      } catch (e) {
        if (i > 200) throw new Error(`${side} is not answering: ${e.message}\n${log}`)
      }
      await new Promise((yes) => setTimeout(yes, 50))
    }
    const answered = (await get('/api/projects')).map((p) => p.name).sort()
    if (answered.join() !== [...names].sort().join())
      throw new Error(`${side} answered with projects that were not invented here: stopped before any page was opened`)
  } catch (e) {
    await stop()
    throw e
  }
  /** move its time on; answers when it has */
  const tick = (ms) =>
    new Promise((yes) => {
      now += ms
      child.once('message', yes)
      child.send({ at: now })
    })
  /** write records as its collectors would: [[table, row], …] */
  const put = (...rows) =>
    new Promise((yes) => {
      child.once('message', yes)
      child.send({ put: rows })
    })
  return { side, url, at, folder: folder(own), get, tick, put, now: () => now, stop, log: () => log }
}
