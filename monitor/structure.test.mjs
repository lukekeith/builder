// Which folder writes what, and who imports whom, read from the text of the files: nothing is run.
//
//   breaches({ path from monitor/: text })   what breaks the order, as 'file imports x' and 'file writes x', sorted
//
// KNOWN is what breaks it today. It only gets shorter: a breach that is mended has its line taken out.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'

// where a file that has not moved yet is going
const PLACE = Object.fromEntries(
  Object.entries({
    core: ['store.mjs', 'feeds/problems.mjs'],
    projects: ['collect/projects.mjs'],
    agents: [
      'collect/transcripts.mjs',
      'collect/work.mjs',
      'collect/activity.mjs',
      'collect/spend.mjs',
      'collect/tally.mjs',
      'collect/tokens.mjs',
      'feeds/sessions.mjs',
      'feeds/pace.mjs',
      'feeds/calls.mjs',
      'feeds/detail.mjs',
    ],
    fleets: ['collect/fleet.mjs', 'collect/fleets.mjs', 'feeds/waits.mjs'],
    testruns: ['feeds/tests.mjs'],
    dashboards: ['repo/dashboards.mjs', 'repo/presets.mjs', 'misfits.mjs', 'approval.mjs'],
    reports: [
      'feeds/kpis.mjs',
      'feeds/counts.mjs',
      'feeds/hours.mjs',
      'feeds/lasting.mjs',
      'feeds/measures.mjs',
      'feeds/shares.mjs',
      'feeds/tokens.mjs',
      'feeds/views.mjs',
      'repo/work.mjs',
    ],
    web: ['api.mjs', 'routes.mjs', 'live.mjs', 'feeds/states.mjs'],
  }).flatMap(([folder, files]) => files.map((f) => [f, folder])),
)

// each folder may import itself and those before it; the top files, any
const FOLDERS = ['core', 'projects', 'agents', 'fleets', 'testruns', 'dashboards', 'reports', 'web']
const TOP = ['monitor.mjs', 'serve.mjs', 'cli.mjs', 'banner.mjs', 'collect/index.mjs']
const rankOf = (f) => {
  if (TOP.includes(f)) return FOLDERS.length
  const first = f.split('/')[0]
  return FOLDERS.indexOf(FOLDERS.includes(first) ? first : PLACE[f])
}

const OWNS = {
  core: /^(meta|change|source_pos)$/,
  projects: /^(project|project_path)$/,
  agents: /^(agent|stretch|call|call_minute|step|asked|tally|touched|spend|tokens|live_\w+)$/,
  fleets: /^(feature|fleet_run|run|dispatch|progress|stop|ignored)$/,
  dashboards: /^(dashboard|panel|preset)$/,
}

// only where a comment can start: a pathspec such as `${dir}/**` in a string is not one
const bare = (text) => text.replace(/(^|[\s;{(,])(?:\/\*[\s\S]*?\*\/|\/\/.*$)/gm, '$1')
const IMPORT = /(?:^\s*(?:import|export)\b(?:[^'"`=;()]*?\bfrom)?|\bimport\()\s*['"`]([^'"`$]+)/gm
// SQL: a name, or one put together with `${}` or `+`
const SQL = [
  /\b(?:(?:insert(?:\s+or\s+\w+)?|replace)\s+into|delete\s+from)\s+(\w*\$\{|\w*['"`]\s*\+|\w+)/gi,
  /\bupdate(?:\s+or\s+\w+)?\s+(\w*['"`]\s*\+|(?:\w*\$\{[^}]*\}\w*|\w+)(?=\s+set\b))/gi,
]
const ROW = /\.(?:put|del)\(\s*(?:(['"`])(\w+)\1(?=\s*[,)]))?/g
const META_WRITE = /\.meta\((?:[^(),]|\([^()]*\))*,/

function breaches(files) {
  const out = new Set()
  for (const [f, text] of Object.entries(files)) {
    const code = bare(text)
    const rank = rankOf(f),
      folder = FOLDERS[rank]
    const breach = (what) => out.add(`${f} ${what}`)
    const writes = (table) => {
      if (!/^\w+$/.test(table ?? '')) {
        if (!(folder === 'core' && posix.basename(f) === 'store.mjs'))
          breach('writes a table whose name is put together')
      } else if (!OWNS[folder]?.test(table)) breach(`writes ${table}`)
    }
    for (const sql of SQL) for (const m of code.matchAll(sql)) writes(m[1])
    for (const m of code.matchAll(ROW)) writes(m[2])
    if (folder === 'reports' && META_WRITE.test(code)) breach('writes meta')

    for (const [, spec] of code.matchAll(IMPORT)) {
      if (/^(node:)?(http|net)$/.test(spec) && folder !== 'web') breach(`imports ${spec}`)
      if (!spec.startsWith('.')) continue
      const to = posix.join(posix.dirname(f), spec)
      if (to.startsWith('../')) {
        const views = folder === 'dashboards' && posix.basename(f) === 'approval.mjs'
        const allowed = /^\.\.\/(app\/(lib|schema)|scripts)\//.test(to) || (views && to.startsWith('../app/views/'))
        if (!allowed) breach(`imports ${to.slice(3)}`)
      } else if (/^(sample|sample-tests|testing)\.mjs$/.test(to)) {
        if (folder !== 'web') breach(`imports ${to}`)
      } else if (rankOf(to) > rank) breach(`imports ${to}`)
    }
  }
  return [...out].sort()
}

const MONITOR = import.meta.dirname
const FILES = Object.fromEntries(
  readdirSync(MONITOR, { recursive: true })
    .filter((f) => f.endsWith('.mjs') && !/\.test\.mjs$|(^|\/)(testing|sample|sample-tests)\.mjs$/.test(f))
    .map((f) => [f, readFileSync(join(MONITOR, f), 'utf8')]),
)

test('each check catches a planted break', () => {
  const broken = {
    'core/a.mjs': "import { x } from '../web/b.mjs'",
    'agents/a.mjs': "db.run('update feature set open = 0')\ndb.put(\n  'project', { id })",
    'agents/b.mjs': 'db.run(`delete from ${t} where id = ?`, id)',
    'reports/a.mjs': "db.meta('first_read', now)",
    'reports/b.mjs': "import { VIEWS } from '../../app/views/index.js'",
    'fleets/a.mjs': "import 'node:http'\nimport { sampleDb } from '../sample.mjs'",
  }
  assert.deepEqual(breaches(broken), [
    'agents/a.mjs writes feature',
    'agents/a.mjs writes project',
    'agents/b.mjs writes a table whose name is put together',
    'core/a.mjs imports web/b.mjs',
    'fleets/a.mjs imports node:http',
    'fleets/a.mjs imports sample.mjs',
    'reports/a.mjs writes meta',
    'reports/b.mjs imports app/views/index.js',
  ])
})

const KNOWN = Object.entries({
  'collect/fleet.mjs': [
    'writes a table whose name is put together',
    'writes agent',
    'writes project',
    'writes source_pos',
  ],
  'collect/index.mjs': ['writes call', 'writes call_minute', 'writes change'],
  'collect/tally.mjs': ['writes a table whose name is put together'],
  'collect/transcripts.mjs': ['writes source_pos'],
  'feeds/kpis.mjs': ['writes meta'],
  'feeds/pace.mjs': ['writes a table whose name is put together'],
  'serve.mjs': ['imports node:http', 'imports sample.mjs'],
}).flatMap(([f, all]) => all.map((x) => `${f} ${x}`))

test('the monitor keeps to its order, but for what is listed', () => assert.deepEqual(breaches(FILES), KNOWN))
