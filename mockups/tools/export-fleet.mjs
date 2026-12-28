// Read-only export of a project's fleet records into the shape the Fleet run view reads.
//   node mockups/tools/export-fleet.mjs <project folder>
// Reads <project>/.builder/fleet/archive.jsonl (one row per landed feature) and writes
// mockups/data/real/fleet.json, which is git-ignored: it holds a real project's feature names.
// Beside it, activity.json: when each agent of those sessions made each tool call, read from the
// Claude transcripts of the fleet worktrees (tools/activity.mjs) — times and kinds, no text. And spend.json:
// what each kind of agent cost, hour by hour, from the same transcripts (tools/spend.mjs).
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import { BANDS, collect, readStops } from './activity.mjs'
import { collectSpend } from './spend.mjs'

const project = resolve(process.argv[2] ?? '.'), GAP = 20 * 60000
const rows = readFileSync(join(project, '.builder/fleet/archive.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const feats = rows.map((r) => {
  const runs = (r.timing ?? []).filter((x) => x.start && x.end).map((x) => ({
    n: x.n, lane: x.lane, a: Date.parse(x.start), b: Date.parse(x.end), turns: x.turns ?? null, cost: x.tokens?.costUsd ?? 0,
    disp: (x.meter?.dispatches ?? []).map((d) => ({ k: d.kind, t: d.task ?? null, ms: d.ms ?? 0, m: (d.model ?? '').replace('claude-', ''), d: d.description ?? '', u: d.toolUses ?? 0, x: d.testRuns ?? 0 })),
  })).sort((p, q) => p.a - q.a)
  if (!runs.length) return null
  return {
    name: r.feature, a: runs[0].a, b: Math.max(Date.parse(r.landedAt), ...runs.map((x) => x.b)), runs, size: r.size ?? null, cost: r.costUsd ?? 0,
    fix: r.quality?.fixRounds ?? 0, parks: r.parks ?? 0, tests: r.tests ?? null, verify: r.verify ?? null, walk: (r.walk?.rounds ?? []).map((w) => w.verdict), stages: r.stages ?? null,
  }
}).filter(Boolean).sort((p, q) => p.a - q.a)
// a session is a stretch where the fleet always had something in flight (gaps under 20 minutes)
const sessions = []
for (const f of feats) {
  const s = sessions.at(-1)
  if (s && f.a <= s.b + GAP) { s.b = Math.max(s.b, f.b); s.features.push(f) } else sessions.push({ a: f.a, b: f.b, features: [f] })
}
const pick = [...sessions].reverse().find((s) => s.features.length >= 3 && s.b - s.a >= 8 * 3600000) ?? sessions.at(-1)
const out = join(dirname(fileURLToPath(import.meta.url)), '../data/real/fleet.json')
writeFileSync(out, JSON.stringify({ project: basename(project), exported: new Date().toISOString(), skipped: rows.length - feats.length, default: sessions.indexOf(pick), sessions }))
console.log(`${basename(project)}: ${feats.length} features in ${sessions.length} sessions (${rows.length - feats.length} older rows have no run times) → ${out}`)
const agents = collect(project, sessions, process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'))
// when and why a feature parked or failed: only the fleet's output log says
let stops = []
try { stops = readStops(readFileSync(join(project, '.builder', 'fleet', 'fleet.out'), 'utf8')) } catch {}
writeFileSync(join(dirname(out), 'activity.json'), JSON.stringify({ project: basename(project), exported: new Date().toISOString(), bands: BANDS, sessions: agents, stops }))
console.log(`${stops.length} parks and failures with a time and a reason`)
console.log(`${Object.values(agents).flat().length} agents with transcripts in ${Object.keys(agents).length} sessions → ${join(dirname(out), 'activity.json')}`)
const spend = collectSpend(project, process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), sessions)
writeFileSync(join(dirname(out), 'spend.json'), JSON.stringify({ project: basename(project), exported: new Date().toISOString(), ...spend }))
console.log(`$${spend.cells.reduce((n, v, i) => n + (i % 4 === 3 ? v : 0), 0).toFixed(0)} across ${spend.sessions} fleet sessions with a recorded cost (${spend.unpriced} without) → ${join(dirname(out), 'spend.json')}`)
