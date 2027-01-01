import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { lastingOf, lastingNow, LASTS } from './lasting.mjs'
import { commitsBy } from './commits.mjs'

const DAY = 864e5,
  NOW = Date.parse('2026-12-29T12:00:00.000Z')
const lines = (tag, n) => Array.from({ length: n }, (_, i) => `const ${tag}${i} = make('${tag}', ${i})`)

/** a store whose one project is a repository of its own, with commits made on the days asked for */
function made() {
  const root = mkdtempSync(join(homedir(), '.builder-lasting-')),
    db = new Store(':memory:')
  const git = (args, env = {}) =>
    execFileSync('git', ['-C', root, ...args], {
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', ...env },
      stdio: 'ignore',
    })
  const commit = (ago, files, who = 'me@example.com') => {
    for (const [f, body] of Object.entries(files)) {
      mkdirSync(join(root, f, '..'), { recursive: true })
      if (body == null) rmSync(join(root, f))
      else writeFileSync(join(root, f), body.join('\n') + '\n')
    }
    const at = new Date(NOW - ago * DAY).toISOString()
    git(['add', '-A'])
    git(['commit', '-q', '-m', `${ago} days ago`, `--author=x <${who}>`], {
      GIT_AUTHOR_DATE: at,
      GIT_COMMITTER_DATE: at,
    })
  }
  const drop = () => {
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
  try {
    git(['init', '-q', '-b', 'main'])
    git(['config', 'user.email', 'me@example.com'])
    git(['config', 'user.name', 'me'])
    git(['config', 'commit.gpgsign', 'false'])
    db.put('project', { id: 'p', identity: 'n:p', name: 'p' })
    db.run("insert into project_path values ('m', ?, 'p')", root)
  } catch (e) {
    drop()
    throw e
  }
  return { db, git, commit, drop }
}

async function repo(fn) {
  const { db, git, commit, drop } = made()
  try {
    await fn({
      commit,
      git,
      read: async () => (await lastingOf(db, NOW)).map(([t, v]) => [Math.round((NOW - t) / DAY), +v.toFixed(3)]),
    })
  } finally {
    drop()
  }
}

/** a store with one commit in its repository, dropped when the tests are over */
function one() {
  const { db, commit, drop } = made()
  after(drop)
  commit(1, { 'a.js': lines('a', 40) })
  return db
}

test('the share of a commit still there 14 days on, dated when those are up', () =>
  repo(async ({ commit, read }) => {
    const a = lines('a', 40)
    commit(60, { 'src/a.js': a })
    commit(50, { 'src/a.js': [...a.slice(10), ...lines('b', 20)] }) // ten of the forty gone after ten days
    // ten more, after thirty: they had lasted, as b's twenty have
    commit(30, { 'src/a.js': [...a.slice(20), ...lines('b', 20)] })
    commit(5, { 'src/a.js': [...a.slice(20), ...lines('b', 20), ...lines('c', 30)] }) // too soon to say
    assert.deepEqual(await read(), [
      [60 - LASTS, 0.75],
      [50 - LASTS, 1],
    ])
  }))

test('code that is moved, renamed or indented has not been rewritten', () =>
  repo(async ({ commit, read }) => {
    const a = lines('a', 40)
    commit(60, { 'a.js': a })
    commit(58, { 'a.js': null, 'lib/b.js': a }) // renamed
    commit(57, { 'lib/b.js': a.slice(0, 20), 'lib/c.js': a.slice(20) }) // split in two
    commit(56, { 'lib/c.js': a.slice(20).map((l) => `  ${l}`) }) // indented
    assert.deepEqual(await read(), [[46, 1]]) // and none of those three wrote anything
    commit(55, { 'lib/c.js': ['// nothing left of it'] })
  }))

test('what was moved and then rewritten counts against the commit that wrote it', () =>
  repo(async ({ commit, read }) => {
    const a = lines('a', 40)
    commit(60, { 'a.js': a })
    commit(58, { 'a.js': null, 'lib/b.js': a })
    commit(55, { 'lib/b.js': a.slice(20) })
    assert.deepEqual(await read(), [[46, 0.5]])
  }))

test("only the person's own commits, of twenty lines or more, of code", () =>
  repo(async ({ commit, read }) => {
    const a = lines('a', 40)
    commit(60, { 'a.js': a })
    commit(59, { 'theirs.js': lines('t', 40) }, 'x@example.com')
    commit(58, { 'small.js': lines('s', 19) })
    commit(57, {
      'README.md': lines('r', 40),
      'package-lock.json': lines('l', 40),
      'vendor/lib.js': lines('v', 40),
      'web/dist/app.js': lines('d', 40),
      'app.min.js': lines('m', 40),
    })
    commit(56, { 'a.js': a.slice(20) }, 'x@example.com') // rewritten by someone else: it still did not last
    assert.deepEqual(await read(), [[46, 0.5]])
  }))

test('no repository to read: no figure', async () => {
  const db = new Store(':memory:')
  try {
    assert.equal(lastingNow(db, NOW), 'reading')
    assert.equal(await lastingOf(db, NOW), null)
    assert.equal(lastingNow(db, NOW), null)
  } finally {
    db.close()
  }
})

test('git ends with the store, without a word', async () => {
  const s = await one() // a store whose one project is a repository, made as `repo` does
  const all = [lastingOf(s), commitsBy(s)]
  s.close()
  assert.deepEqual(await Promise.all(all), [null, null])
  assert.deepEqual(await Promise.all([lastingOf(s), commitsBy(s)]), [null, null])
})

test('a closed store that was never asked is asked nothing', async () => {
  const s = one()
  s.close()
  assert.deepEqual(await Promise.all([lastingOf(s), commitsBy(s)]), [null, null])
  assert.equal(lastingNow(s), null)
})
