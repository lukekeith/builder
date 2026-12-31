// The two sides of a comparison: `pin`, the monitor as it was at one commit, and `next`, the files being changed now.
// Each is copied into .builder/parity/, which git ignores, and is only ever run from there: a monitor started from a
// real checkout could read real records, and a test that writes would write to real files.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const REPO = join(import.meta.dirname, '..', '..')
// each tool has a room of its own, with its own copies in it: two can run at once
const ROOM = { [join(import.meta.dirname, 'index.mjs')]: 'pictures', [join(import.meta.dirname, 'behavior', 'index.mjs')]: 'behavior', [join(import.meta.dirname, 'speed.mjs')]: 'speed', [join(import.meta.dirname, 'planted.mjs')]: 'planted' }[process.argv[1]] ?? 'tests'
export const WORK = join(REPO, '.builder', 'parity', ROOM)
export const PIN = '185c05c'
const PARTS = ['monitor', 'mockups', 'app', 'scripts'] // the monitor imports from scripts/; app/ is what mockups/ becomes
const git = (...args) => execFileSync('git', ['-C', REPO, ...args], { maxBuffer: 1 << 28 })

export const folder = (side) => join(WORK, side)
export const tree = (side) => join(folder(side), 'tree')

function pinned() {
  const at = tree('pin'), mark = join(folder('pin'), 'commit')
  if (existsSync(mark) && readFileSync(mark, 'utf8') === PIN) return at // it never changes, so one copy serves every run
  rmSync(at, { recursive: true, force: true })
  mkdirSync(at, { recursive: true })
  const held = PARTS.filter((p) => git('ls-tree', '--name-only', PIN, p).length)
  execFileSync('tar', ['-x', '-C', at], { input: git('archive', PIN, ...held), maxBuffer: 1 << 28 })
  writeFileSync(mark, PIN)
  return at
}

/** a side's files, fresh. `next` takes what git knows and what is new, but nothing git ignores. `change(at)` may edit the copy. */
export function make(side, { change = null } = {}) {
  if (side === 'pin') return pinned()
  const at = tree(side)
  rmSync(at, { recursive: true, force: true })
  const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...PARTS).toString().split('\0').filter(Boolean)
  for (const f of new Set(files)) if (existsSync(join(REPO, f))) cpSync(join(REPO, f), join(at, f))
  change?.(at)
  return at
}
