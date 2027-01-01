// The person's own commits, from git: those of the address git's user.email gives, in the projects on record, over the
// last half year; the same commit on two branches once. Read again at most once a minute. Its git ends as the database
// closes, and the answer from then on is null.
//
//   commitsOf(db, now)   when each was made, oldest first: [ms, …]
//   commitsBy(db, now)   the same, each with the project it is in: [[ms, project id], …]
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { THROWAWAY } from './work.mjs'
import { DAY } from '../../app/schema/units.js'

const git = (signal, root, ...args) =>
  new Promise((done) =>
    execFile('git', ['-C', root, ...args], { timeout: 8000, maxBuffer: 32e6, signal }, (e, out) =>
      done(e ? null : out),
    ),
  )
const read = new WeakMap()
/**
 * when each of the person's commits was made, over the last half year, oldest first; null if no project's git could be
 * read
 */
export const commitsOf = async (db, now) => (await commitsBy(db, now))?.map(([t]) => t) ?? null
/** the same, each with the project it is in: [[ms, project id], …] */
export function commitsBy(db, now = Date.now()) {
  if (db.signal.aborted) return Promise.resolve(null)
  if (db.commits) return Promise.resolve(db.commits) // the sample records'
  const had = read.get(db)
  if (had && now - had.at < 6e4) return had.list
  const list = (async () => {
    const roots = db
        .all('select root, project_id p from project_path')
        .filter((r) => !THROWAWAY.test(r.root) && existsSync(r.root)),
      repos = new Map()
    for (const [dir, p] of await Promise.all(
      roots.map(async (r) => [
        await git(db.signal, r.root, 'rev-parse', '--path-format=absolute', '--git-common-dir'),
        r.p,
      ]),
    ))
      if (dir && !repos.has(dir.trim())) repos.set(dir.trim(), p)
    const seen = new Map()
    await Promise.all(
      [...repos].map(async ([dir, p]) => {
        const mail = (await git(db.signal, dir, 'config', 'user.email'))?.trim()
        const log =
          mail &&
          (await git(
            db.signal,
            dir,
            'log',
            '--branches',
            '--remotes',
            '--fixed-strings',
            `--author=<${mail}>`,
            `--since=${Math.floor((now - 185 * DAY) / 1000)}`,
            '--format=%at %s',
          ))
        // rebased or picked onto another branch it has the same author time and subject
        for (const l of (log || '').split('\n')) if (l) seen.set(l, [+l.split(' ', 1)[0] * 1000, p])
      }),
    )
    return repos.size && !db.signal.aborted ? [...seen.values()].sort((a, b) => a[0] - b[0]) : null
  })()
  read.set(db, { at: now, list })
  return list
}
