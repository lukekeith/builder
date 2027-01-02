// The two sides of a comparison: `pin`, the monitor as it was at one commit, and `next`, the files being changed now.
// The commit is the one from before the restructure of 2026-12-30, or a later one given with --against. Each side is
// copied into .builder/parity/, which git ignores, and is only ever run from there: a monitor started from a real
// checkout could read real records, and a test that writes would write to real files.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const REPO = join(import.meta.dirname, '..', '..')
const git = (...args) => execFileSync('git', ['-C', REPO, ...args], { maxBuffer: 1 << 28 })

/** the commit after --against, or null; one from before the restructure is refused */
export function against(argv) {
  const i = argv.indexOf('--against')
  if (i < 0) return null
  const commit = argv[i + 1]
  if (!commit) throw new Error('--against takes a commit')
  if (!git('ls-tree', '--name-only', commit, 'monitor/migrations/012-view-ids.sql').length)
    throw new Error(`${commit} is from before the restructure: leave --against out`)
  return commit
}
export const AGAINST = against(process.argv)
export const PIN = AGAINST ? git('rev-parse', '--short', `${AGAINST}^{commit}`).toString().trim() : '185c05c'
// each tool has a room of its own, with its own copies in it: two can run at once
const ROOM =
  {
    [join(import.meta.dirname, 'index.mjs')]: 'pictures',
    [join(import.meta.dirname, 'behavior', 'index.mjs')]: 'behavior',
    [join(import.meta.dirname, 'together.mjs')]: 'together',
    [join(import.meta.dirname, 'speed.mjs')]: 'speed',
    [join(import.meta.dirname, 'light.mjs')]: 'light',
    [join(import.meta.dirname, 'planted.mjs')]: 'planted',
    [join(import.meta.dirname, 'reading.mjs')]: 'reading',
    [join(import.meta.dirname, 'times.mjs')]: 'times',
    [join(import.meta.dirname, 'marks.mjs')]: 'marks',
  }[process.argv[1]] ?? 'tests'
/**
 * where a repository's rooms are. Invented records that are read (reading, times) are found by their paths, and one
 * inside a worktree says the project the worktree is of: run from a worktree, their rooms are outside it
 */
export const roomsFor = (repo, room) =>
  ['reading', 'times'].includes(room) && /\/[^/]+\.fleet\/|\/\.(claude\/)?worktrees\//.test(repo)
    ? join(homedir(), '.cache', 'builder-parity', createHash('sha1').update(repo).digest('hex').slice(0, 12))
    : join(repo, '.builder', 'parity')
export const WORK = join(roomsFor(REPO, ROOM), AGAINST ? `${ROOM}-${PIN}` : ROOM)
// views taken out on purpose (SPEC D12): the pin's copy is made not to list them, or every picture of the catalog would
// differ by them and hide what else did
const GONE = [
  '01-orbit',
  '04-constellation',
  '05-skyline',
  '08-sphere',
  '09-tree',
  '12-program',
  '13-strata',
  '14-blocks',
  '15-lines',
]
/** what the pinned side is, to name what is kept of it */
export const BASE = AGAINST ? PIN : `${PIN} less ${GONE} and their numbers`
// the monitor imports from scripts/; app/ is what mockups/ becomes
const PARTS = ['monitor', 'mockups', 'app', 'scripts']

export const folder = (side) => join(WORK, side)
export const tree = (side) => join(folder(side), 'tree')

/**
 * the catalog's Components tab is new (SPEC D13): the copy is made not to offer it, or every picture of the catalog
 * would differ by it
 */
function unlisted(at) {
  const list = join(at, 'app', 'pages', 'catalog', 'list.js'),
    text = readFileSync(list, 'utf8'),
    left = text.replace("  ['components', 'Components'],\n", '')
  if (left === text) throw new Error('the catalog does not list its Components tab on a line of its own')
  writeFileSync(list, left)
}

/** what the owner has approved since the pin: the two sides are compared with the same views approved */
const SINCE = ['focus', 'test-runs']
function unapproved(at) {
  const list = join(at, 'app', 'views', 'approved.js'),
    lines = readFileSync(list, 'utf8').split('\n')
  writeFileSync(list, lines.filter((l) => !SINCE.some((name) => l.trim() === `'${name}',`)).join('\n'))
}

function pinned() {
  const at = tree('pin'),
    mark = join(folder('pin'), 'commit')
  // it never changes, so one copy serves every run
  if (existsSync(mark) && readFileSync(mark, 'utf8') === BASE) return at
  rmSync(at, { recursive: true, force: true })
  mkdirSync(at, { recursive: true })
  const held = PARTS.filter((p) => git('ls-tree', '--name-only', PIN, p).length)
  execFileSync('tar', ['-x', '-C', at], { input: git('archive', PIN, ...held), maxBuffer: 1 << 28 })
  if (!AGAINST) asNow(at)
  writeFileSync(mark, BASE)
  return at
}

/** the old base's files, edited for what was changed on purpose since */
function asNow(at) {
  const list = join(at, 'mockups', 'lib', 'scenes.js'),
    lines = readFileSync(list, 'utf8').split('\n'),
    left = lines.filter((l) => !GONE.some((id) => l.includes(`id: '${id}'`)))
  if (lines.length - left.length !== GONE.length)
    throw new Error('the pin does not list each view that is gone on a line of its own')
  writeFileSync(list, left.join('\n'))
  // a view alone on its page said its number, and its neighbours': it has none now, and says their titles
  const flat = join(at, 'mockups', 'lib', 'flat.js'),
    numbered = readFileSync(flat, 'utf8'),
    text = numbered
      .replace('<span class=n>${o.n}</span>', '')
      .replace('← ${prev.n}<', '← ${prev.title}<')
      .replace('>${next.n} →', '>${next.title} →')
      .replace('`${o.n} ${o.title} —', '`${o.title} —')
  if (/\$\{(o|prev|next)\.n\}/.test(text)) throw new Error('the pin still says a number')
  writeFileSync(flat, text)
}

/**
 * a side's files, fresh. `next` takes what git knows and what is new, but nothing git ignores. `change(at)` may edit
 * the copy.
 */
export function make(side, { change = null } = {}) {
  if (side === 'pin') return pinned()
  const at = tree(side)
  rmSync(at, { recursive: true, force: true })
  const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...PARTS)
    .toString()
    .split('\0')
    .filter(Boolean)
  for (const f of new Set(files)) if (existsSync(join(REPO, f))) cpSync(join(REPO, f), join(at, f))
  if (!AGAINST) {
    unlisted(at)
    unapproved(at)
  }
  change?.(at)
  return at
}
