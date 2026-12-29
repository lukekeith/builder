// Read-only: what each kind of fleet agent cost, ten minutes at a time, from the Claude transcripts of a project's
// fleet worktrees. Only times, models, token counts and the cost Claude Code recorded are read — never
// message text, tool inputs or results.
//
// What is recorded and what is worked out: a session's transcript ends with the session's cost per model,
// its subagents included (the `cost-state` line). Which agent that money went to is not recorded, so each
// model's cost is split across the session's own messages and its subagents' messages by the tokens each
// one used, weighted the way tokens are priced against each other (output 5× input, a cache read 0.1×,
// a cache write 1.25× or 2×). The total is the recorded one; only the split is arithmetic.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { roleOf } from './activity.mjs'

export const ROLES = ['orchestrator', 'audit', 'implement', 'review', 'fix', 'walk', 'other']
const STEP = 600000 // ten minutes: fine enough to watch a day, coarse enough that no single message stands out
const weigh = (u) => (u.input_tokens ?? 0) + 5 * (u.output_tokens ?? 0) + 0.1 * (u.cache_read_input_tokens ?? 0)
  + (u.cache_creation ? 1.25 * (u.cache_creation.ephemeral_5m_input_tokens ?? 0) + 2 * (u.cache_creation.ephemeral_1h_input_tokens ?? 0) : 1.25 * (u.cache_creation_input_tokens ?? 0))

/** one transcript → its messages as [time, model, weighted tokens], and the cost per model it recorded (null if none) */
export function readUsage(text) {
  const msgs = new Map()
  let cost = null
  for (const l of text.split('\n')) {
    if (!l) continue
    let o
    try { o = JSON.parse(l) } catch { continue }
    if (o.type === 'cost-state' && o.modelUsage) cost = Object.fromEntries(Object.entries(o.modelUsage).map(([m, u]) => [m, u.costUSD ?? 0])) // cumulative: the last one stands
    const m = o.message, ts = Date.parse(o.timestamp)
    if (o.type !== 'assistant' || !m?.usage || !m.model || !Number.isFinite(ts)) continue
    // a message is written once per block of its content, each line carrying the same id: count it once
    const w = weigh(m.usage), had = msgs.get(m.id ?? ts)
    if (!had) msgs.set(m.id ?? ts, [ts, m.model, w]); else had[2] = Math.max(had[2], w)
  }
  return { rows: [...msgs.values()], cost }
}

/** a session's agents ({ role, rows }) and its recorded cost per model → [time, role, model, dollars] per message */
export function split(agents, cost) {
  const sum = {}
  for (const a of agents) for (const [, m, w] of a.rows) sum[m] = (sum[m] ?? 0) + w
  return agents.flatMap((a) => a.rows.filter(([, m, w]) => cost[m] > 0 && w > 0).map(([ts, m, w]) => [ts, a.role, m, (cost[m] * w) / sum[m]]))
}

/**
 * Every fleet transcript of a project → dollars per ten minutes, per kind of agent, per model. Given the fleet's
 * sessions (as views.mjs groups them), also dollars per fleet run per kind of agent — what a view needs to say what
 * an audit, a build or a walk usually costs an hour.
 */
export function collectSpend(projectPath, configDir, sessions = []) {
  const root = join(configDir, 'projects'), prefix = projectPath.replace(/[/.]/g, '-') + '-fleet-'
  const models = [], cell = new Map(), agents = Object.fromEntries(ROLES.map((r) => [r, 0]))
  const fleetRuns = sessions.flatMap((s) => s.features.flatMap((f) => f.runs.map((r) => ({ f, r })))), perRun = new Map()
  let priced = 0, unpriced = 0
  const read = (file) => { try { return readUsage(readFileSync(file, 'utf8')) } catch { return null } }
  const json = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return undefined } }
  for (const dir of existsSync(root) ? readdirSync(root).filter((d) => d.startsWith(prefix)) : []) {
    for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith('.jsonl'))) {
      const t = read(join(root, dir, file))
      if (!t?.rows.length) continue
      if (!t.cost) { unpriced++; continue } // a session that recorded no cost is left out rather than priced by guess
      const list = [{ role: 'orchestrator', rows: t.rows }], sub = join(root, dir, file.slice(0, -6), 'subagents')
      if (existsSync(sub)) for (const f of readdirSync(sub).filter((f) => f.endsWith('.jsonl'))) {
        const s = read(join(sub, f))
        if (s?.rows.length) list.push({ role: roleOf(json(join(sub, f.slice(0, -6) + '.meta.json'))).role, rows: s.rows })
      }
      priced++
      for (const a of list) agents[a.role]++
      // the run it overlaps most; a folder named for a feature only ever holds that feature's runs (as in activity.mjs)
      const a = Math.min(...t.rows.map((r) => r[0])), b = Math.max(...t.rows.map((r) => r[0])), over = (x) => Math.min(b, x.r.b) - Math.max(a, x.r.a)
      const own = fleetRuns.filter((x) => x.f.name === dir.slice(prefix.length)), hit = (own.length ? own : fleetRuns).filter((x) => over(x) > 0).sort((p, q) => over(q) - over(p))[0]
      for (const [ts, role, model, usd] of split(list, t.cost)) {
        if (hit) { const key = JSON.stringify([hit.f.name, hit.r.lane, hit.r.n, ROLES.indexOf(role)]); perRun.set(key, (perRun.get(key) ?? 0) + usd) }
        const name = model.replace('claude-', '')
        if (!models.includes(name)) models.push(name)
        const key = `${Math.floor(ts / STEP)},${ROLES.indexOf(role)},${models.indexOf(name)}`
        cell.set(key, (cell.get(key) ?? 0) + usd)
      }
    }
  }
  // flat [ten-minute steps since 1970, role, model, dollars, …], oldest first
  const cells = [...cell].map(([k, usd]) => [...k.split(',').map(Number), Math.round(usd * 1e4) / 1e4]).sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]).flat()
  // flat [feature, lane, run number, role, dollars, …]
  const runs = [...perRun].flatMap(([k, usd]) => [...JSON.parse(k), Math.round(usd * 1e4) / 1e4])
  return { roles: ROLES, models, agents, sessions: priced, unpriced, step: STEP, cells, runs }
}
