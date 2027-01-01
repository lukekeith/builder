// Which project a folder is. A project is what it is wherever it sits: its git remote, or its folder's name when it
// has none — never its path, which is different on another machine. Where it is on this machine is kept beside it.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { hostname } from 'node:os'

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12)
/**
 * a remote as an identity: no sign-in, no scheme, no .git — so the same repository reads the same however it was cloned
 */
export const normalRemote = (url) =>
  url
    .trim()
    .replace(/^[a-z+]+:\/\//i, '')
    .replace(/^[^@/]+@/, '')
    .replace(/:(?!\d+\/)/, '/')
    .replace(/\.git\/?$/, '')
    .replace(/\/+$/, '')
    .toLowerCase()
export function identityOf(root, name = root ? basename(root) : 'unknown') {
  if (root && existsSync(root)) {
    try {
      const url = execFileSync('git', ['-C', root, 'remote', 'get-url', 'origin'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 4000,
      })
      if (url.trim()) return normalRemote(url)
    } catch {
      /* not a repository, or no remote: its name */
    }
  }
  return `name:${name}`
}
/** this machine, as the database knows it: made once and kept, so a copied database can tell where it is */
export function machineId(db) {
  const here = `${hostname()}`,
    kept = db.meta('machine:' + here)
  return kept ?? db.meta('machine:' + here, randomUUID().slice(0, 8))
}
/** the project a folder belongs to, made if it is new. Asked for often: what a folder was found to be is remembered. */
export function projectFor(db, root, name = root ? basename(root) : 'unknown', now = Date.now()) {
  const machine = (db.machine ??= machineId(db)),
    seen = (db.roots ??= new Map()),
    key = root ?? `?${name}`
  if (seen.has(key)) return seen.get(key)
  let id = root
    ? db.get('select project_id id from project_path where machine = ? and root = ?', machine, root)?.id
    : null
  if (!id) {
    const identity = identityOf(root, name)
    id = db.get('select id from project where identity = ?', identity)?.id
    if (!id) {
      id = hash(identity)
      db.put('project', { id, identity, name, first_seen: now, last_seen: now })
    }
    if (root)
      db.run('insert or replace into project_path (machine, root, project_id) values (?, ?, ?)', machine, root, id)
  }
  seen.set(key, id)
  return id
}
