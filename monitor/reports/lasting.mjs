// Lasting code: how much of the code a person writes is still there 14 days later. From git alone, so it is the same
// measure for anyone, whatever they work with.
//
//   lastingOf(db) [[t, share], …] oldest first: a commit of the person's own, t when its 14 days were up, and the share
//                     (0 to 1) of the lines it wrote that were still there; null if no project's git could be read.
//                     Worked out again only for a repository that has moved on. Its git ends as the database closes,
//                     and the answer from then on is null.
//   lastingNow(db) the same without waiting: what was last worked out, or 'reading' while it is read for the first time
//                     (seconds, on a machine with much history), with a new reading begun when that is a minute old
//
// What counts: the commits on a repository's main branch under its git user.email, of at least LEAST new lines of code.
// A line that is moved, renamed with its file or indented has not been rewritten; who rewrote one does not matter.
// Lines of a few characters (a bracket, an else) are left out: they are alike everywhere.
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { THROWAWAY } from './work.mjs'
import { DAY } from '../../app/schema/units.js'

const LEAST = 20,
  SHORT = 8,
  BACK = 200 // days read: two periods of 90, and the 14 before a commit counts
export const LASTS = 14
const CODE =
  'js mjs cjs jsx ts mts cts tsx vue svelte astro css scss sass less html py rb php go rs java kt kts scala swift m mm c h cc cpp cxx hpp cs fs ex exs erl clj dart lua pl r jl sh bash zsh sql graphql gql proto prisma tf zig nim hs ml elm'.split(
    ' ',
  )
const MADE = [
  'node_modules',
  'vendor',
  'third_party',
  'dist',
  'build',
  'out',
  'coverage',
  '__generated__',
  'generated',
  '__snapshots__',
  'Pods',
] // folders of what a tool made, or someone else
const PATHS = [
  ...CODE.map((x) => `*.${x}`),
  ...MADE.map((d) => `:(exclude,glob)**/${d}/**`),
  ...['*.min.*', '*.generated.*', '*.gen.*', '*.pb.*'].map((x) => `:(exclude)${x}`),
]

const git = (signal, dir, ...args) =>
  new Promise((done) =>
    execFile('git', ['--git-dir', dir, ...args], { timeout: 8000, signal }, (e, out) => done(e ? null : out.trim())),
  )

/**
 * the lines of `git log --reverse -p -U0 -M` → every commit in it: { t, mail, key, wrote, gone: how many of those lines
 * went within 14 days }
 */
async function reading(input) {
  const commits = [],
    files = new Map() // file → line → the commits that wrote it and have it still, the latest last
  let c = null,
    from = null,
    to = null,
    body = false,
    out = [],
    put = []
  const flush = () => {
    if (!c) return
    const moved = new Map() // what this commit took out in one place and put in at another
    for (const [f, l] of out) {
      const by = files.get(f)?.get(l)?.pop()
      if (moved.has(l)) moved.get(l).push(by)
      else moved.set(l, [by])
    }
    for (const [f, l] of put) {
      const was = moved.get(l),
        again = !!was?.length,
        by = again ? was.pop() : c
      if (!again) c.wrote++
      if (!by) continue // from before the reading starts
      let here = files.get(f)
      if (!here) files.set(f, (here = new Map()))
      const had = here.get(l)
      if (had) had.push(by)
      else here.set(l, [by])
    }
    for (const left of moved.values()) for (const by of left) if (by && c.t - by.t < LASTS * DAY) by.gone++
    out = []
    put = []
  }
  for await (const l of input) {
    if (l.startsWith('\u0001')) {
      flush()
      const [t, mail, key] = l.slice(1).split('\u0002')
      c = { t: +t * 1000, mail, key: `${t} ${key}`, wrote: 0, gone: 0 }
      commits.push(c)
      body = false
    } else if (l.startsWith('diff --git ')) {
      body = false
      from = to = null
    } else if (l.startsWith('@@')) body = true
    else if (!body) {
      if (l.startsWith('rename from ')) from = l.slice(12)
      else if (l.startsWith('rename to ')) {
        const f = files.get(from)
        if (f) {
          files.delete(from)
          files.set(l.slice(10), f)
        }
      } else if (l.startsWith('--- ')) from = l.slice(4).replace(/\t$/, '')
      else if (l.startsWith('+++ ')) {
        to = l.slice(4).replace(/\t$/, '')
        if (to === '/dev/null') to = from
        if (from !== to) from = to
      } // a renamed file's lines are kept under its new name by now
    } else {
      const s = l.slice(1).trim()
      if (s.length > SHORT) {
        if (l[0] === '+') put.push([to, s])
        else if (l[0] === '-') out.push([from, s])
      }
    }
  }
  flush()
  return commits
}

/** a repository's main branch: the remote's own, else main or master, else what is checked out */
async function mainOf(signal, dir) {
  for (const ref of [
    'refs/remotes/origin/HEAD',
    'refs/remotes/origin/main',
    'refs/remotes/origin/master',
    'refs/heads/main',
    'refs/heads/master',
    'HEAD',
  ]) {
    const sha = await git(signal, dir, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`)
    if (sha) return sha
  }
  return null
}
async function commitsIn(signal, dir, sha, now) {
  const p = spawn(
    'git',
    [
      '--git-dir',
      dir,
      '-c',
      'core.quotePath=false',
      '-c',
      'diff.noprefix=true',
      'log',
      '--no-merges',
      '--reverse',
      '-p',
      '-U0',
      '-M',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      '--ignore-submodules',
      `--since=${Math.floor((now - BACK * DAY) / 1000)}`,
      '--format=%x01%at%x02%ae%x02%s',
      sha,
      '--',
      ...PATHS,
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], signal },
  )
  p.stdout.setEncoding('utf8')
  const ended = new Promise((done) => p.on('error', () => done(1)).on('close', done)),
    kill = setTimeout(() => p.kill(), 6e4)
  try {
    const commits = await reading(createInterface({ input: p.stdout, crlfDelay: Infinity }))
    return (await ended) === 0 ? commits : null
  } finally {
    clearTimeout(kill)
  }
}

const kept = new Map(),
  // repository → { sha, day, commits }: read once for as long as its main branch stands where it does
  busy = new WeakMap()
async function read(db, now) {
  const roots = db
      .all('select distinct root from project_path')
      .map((r) => r.root)
      .filter((r) => !THROWAWAY.test(r) && existsSync(r)),
    dirs = new Set()
  for (const d of await Promise.all(
    roots.map(
      (r) =>
        new Promise((done) =>
          execFile(
            'git',
            ['-C', r, 'rev-parse', '--path-format=absolute', '--git-common-dir'],
            { timeout: 8000, signal: db.signal },
            (e, out) => done(e ? null : out.trim()),
          ),
        ),
    ),
  ))
    if (d) dirs.add(d)
  const mine = new Map(),
    day = Math.floor(now / DAY),
    left = [...dirs]
  let any = false
  const work = async () => {
    for (let dir; !db.signal.aborted && (dir = left.pop());) {
      const [sha, mail] = await Promise.all([mainOf(db.signal, dir), git(db.signal, dir, 'config', 'user.email')])
      if (!sha || !mail) continue
      let had = kept.get(dir)
      if (had?.sha !== sha || had.day !== day) {
        const commits = await commitsIn(db.signal, dir, sha, now)
        if (!commits) continue
        kept.set(dir, (had = { sha, day, commits }))
      }
      any = true
      for (const c of had.commits)
        if (c.mail.toLowerCase() === mail.toLowerCase() && c.wrote >= LEAST && now - c.t >= LASTS * DAY)
          // two clones of one repository hold the same commits
          mine.set(c.key, [c.t + LASTS * DAY, 1 - c.gone / c.wrote])
    }
  }
  await Promise.all([work(), work(), work()])
  return any ? [...mine.values()].sort((a, b) => a[0] - b[0]) : null
}
export function lastingOf(db, now = Date.now()) {
  if (db.signal.aborted) return Promise.resolve(null)
  const had = busy.get(db)
  if (had && (had.reading || now - had.at < 6e4)) return had.list
  const mark = { at: now, reading: true, last: had?.last }
  mark.list = read(db, now)
    .then(
      (list) => (db.signal.aborted ? null : (mark.last = list)),
      () => (db.signal.aborted ? null : (mark.last ?? null)),
    )
    .finally(() => {
      mark.reading = false
    })
  busy.set(db, mark)
  return mark.list
}
export function lastingNow(db, now = Date.now()) {
  if (db.signal.aborted) return null
  lastingOf(db, now)
  return busy.get(db).last === undefined ? 'reading' : busy.get(db).last
}
