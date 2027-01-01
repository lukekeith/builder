// What a project is known by. A project is what it is wherever it sits: its git remote, or its folder's name when it
// has none — never its path, which is different on another machine.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'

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
