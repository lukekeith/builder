// Read-only: what each kind of fleet agent cost, ten minutes at a time, from the Claude transcripts of a project's
// fleet worktrees. Only times, models, token counts and the cost Claude Code recorded are read — never
// message text, tool inputs or results.
//
// What is recorded and what is worked out: a session's transcript ends with the session's cost per model,
// its subagents included (the `cost-state` line). Which agent that money went to is not recorded, so each
// model's cost is split across the session's own messages and its subagents' messages by the tokens each
// one used, weighted the way tokens are priced against each other (output 5× input, a cache write 1.25× or 2×, a
// cache read what the recorded costs say it comes to on that model — a tenth where they do not say). The total is the
// recorded one; only the split is arithmetic.
//
// A session still going has recorded no cost yet. What it has cost so far is estimated from the same tokens, at
// what each model has come to in the sessions that did record theirs (rates) — no price list to keep up to date.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { roleOf, linesOf } from './activity.mjs'

export const ROLES = ['orchestrator', 'audit', 'implement', 'review', 'fix', 'walk', 'other']
const STEP = 600000 // ten minutes: fine enough to watch a day, coarse enough that no single message stands out
const READ = 0.1 // a cache read against an input token, until the records say otherwise (rates)
export const weigh = (u) =>
  (u.input_tokens ?? 0) +
  5 * (u.output_tokens ?? 0) +
  READ * (u.cache_read_input_tokens ?? 0) +
  (u.cache_creation
    ? 1.25 * (u.cache_creation.ephemeral_5m_input_tokens ?? 0) + 2 * (u.cache_creation.ephemeral_1h_input_tokens ?? 0)
    : 1.25 * (u.cache_creation_input_tokens ?? 0))

/**
 * a transcript, given a line at a time → its messages as [time, model, weighted tokens, cache reads among them], and
 * the cost per model it recorded (null if none)
 */
export function usageReader() {
  const msgs = new Map()
  let cost = null
  return {
    take(o) {
      if (o.type === 'cost-state' && o.modelUsage)
        // cumulative: the last one stands
        cost = Object.fromEntries(Object.entries(o.modelUsage).map(([m, u]) => [m, u.costUSD ?? 0]))
      const m = o.message,
        ts = Date.parse(o.timestamp)
      if (o.type !== 'assistant' || !m?.usage || !m.model || !Number.isFinite(ts)) return
      // a message is written once per block of its content, each line carrying the same id: count it once
      const w = weigh(m.usage),
        had = msgs.get(m.id ?? ts)
      if (!had) msgs.set(m.id ?? ts, [ts, m.model, w, m.usage.cache_read_input_tokens ?? 0])
      else if (w > had[2]) {
        had[2] = w
        had[3] = m.usage.cache_read_input_tokens ?? 0
      }
    },
    result: () => ({ rows: [...msgs.values()], cost }),
  }
}
export function readUsage(text) {
  const r = usageReader()
  for (const o of linesOf(text)) r.take(o)
  return r.result()
}

// What a message comes to at a rate { full, read }: dollars per weighted token, cache reads apart. A model's price is
// the same for all of them but the cache reads — those cost a different share of it on each model.
const FULL = ([, , w, cached = 0]) => w - READ * cached
export const priceOf = (row, rate) => FULL(row) * rate.full + (row[3] ?? 0) * rate.read

/**
 * Sessions that recorded their cost ([{ rows, cost }], rows: every message of theirs, subagents' included) → model →
 * { full, read }: the two prices that fit what they recorded best (least squares). Too few to tell the two apart: a
 * cache read is taken at a tenth.
 */
export function rates(sessions) {
  const sums = {}
  for (const s of sessions) {
    const mine = {}
    for (const r of s.rows) {
      const t = (mine[r[1]] ??= [0, 0])
      t[0] += FULL(r)
      t[1] += r[3] ?? 0
    }
    for (const [m, [f, c]] of Object.entries(mine))
      if (f + c > 0 && s.cost[m] > 0) (sums[m] ??= []).push([f, c, s.cost[m]])
  }
  return Object.fromEntries(
    Object.entries(sums).map(([m, l]) => {
      const sum = (f) => l.reduce((n, x) => n + f(x), 0),
        ff = sum((x) => x[0] ** 2),
        cc = sum((x) => x[1] ** 2),
        fc = sum((x) => x[0] * x[1]),
        fu = sum((x) => x[0] * x[2]),
        cu = sum((x) => x[1] * x[2]),
        det = ff * cc - fc * fc
      const full = (fu * cc - cu * fc) / det,
        read = (cu * ff - fu * fc) / det
      if (det > 1e-6 * ff * cc && full > 0 && read >= 0 && read <= full) return [m, { full, read }]
      const each = sum((x) => x[2]) / sum((x) => x[0] + READ * x[1])
      return [m, { full: each, read: each * READ }]
    }),
  )
}
/**
 * what messages come to at those rates: a cost per model, as a session records it. A model with no rate is left out.
 */
export function costAt(rows, rate) {
  const cost = {}
  for (const r of rows) if (rate[r[1]]) cost[r[1]] = (cost[r[1]] ?? 0) + priceOf(r, rate[r[1]])
  return cost
}

/**
 * a session's agents ({ role, rows }) and its cost per model → [time, role, model, dollars] per message, shared out by
 * the rates where they are known
 */
export function split(agents, cost, rate = {}) {
  const sum = {},
    share = (r) => (rate[r[1]] ? priceOf(r, rate[r[1]]) : r[2])
  for (const a of agents) for (const r of a.rows) sum[r[1]] = (sum[r[1]] ?? 0) + share(r)
  return agents.flatMap((a) =>
    a.rows
      .filter((r) => cost[r[1]] > 0 && share(r) > 0)
      .map((r) => [r[0], a.role, r[1], (cost[r[1]] * share(r)) / sum[r[1]]]),
  )
}

/**
 * Every fleet transcript of a project → dollars per ten minutes, per kind of agent, per model. Given the fleet's
 * sessions (as reports/views.mjs groups them), also dollars per fleet run per kind of agent — what a view needs to say
 * what an audit, a build or a walk usually costs an hour.
 */
export function collectSpend(projectPath, configDir, sessions = []) {
  const root = join(configDir, 'projects'),
    prefix = projectPath.replace(/[/.]/g, '-') + '-fleet-'
  const models = [],
    cell = new Map(),
    agents = Object.fromEntries(ROLES.map((r) => [r, 0]))
  const fleetRuns = sessions.flatMap((s) => s.features.flatMap((f) => f.runs.map((r) => ({ f, r })))),
    perRun = new Map()
  let priced = 0,
    unpriced = 0
  const read = (file) => {
    try {
      return readUsage(readFileSync(file, 'utf8'))
    } catch {
      return null
    }
  }
  const json = (file) => {
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return undefined
    }
  }
  for (const dir of existsSync(root) ? readdirSync(root).filter((d) => d.startsWith(prefix)) : []) {
    for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith('.jsonl'))) {
      const t = read(join(root, dir, file))
      if (!t?.rows.length) continue
      if (!t.cost) {
        unpriced++
        continue
      } // a session that recorded no cost is left out rather than priced by guess
      const list = [{ role: 'orchestrator', rows: t.rows }],
        sub = join(root, dir, file.slice(0, -6), 'subagents')
      if (existsSync(sub))
        for (const f of readdirSync(sub).filter((f) => f.endsWith('.jsonl'))) {
          const s = read(join(sub, f))
          if (s?.rows.length)
            list.push({ role: roleOf(json(join(sub, f.slice(0, -6) + '.meta.json'))).role, rows: s.rows })
        }
      priced++
      for (const a of list) agents[a.role]++
      // the run it overlaps most; a folder named for a feature only ever holds that feature's runs (as in activity.mjs)
      const a = Math.min(...t.rows.map((r) => r[0])),
        b = Math.max(...t.rows.map((r) => r[0])),
        over = (x) => Math.min(b, x.r.b) - Math.max(a, x.r.a)
      const own = fleetRuns.filter((x) => x.f.name === dir.slice(prefix.length)),
        hit = (own.length ? own : fleetRuns).filter((x) => over(x) > 0).sort((p, q) => over(q) - over(p))[0]
      for (const [ts, role, model, usd] of split(list, t.cost)) {
        if (hit) {
          const key = JSON.stringify([hit.f.name, hit.r.lane, hit.r.n, ROLES.indexOf(role)])
          perRun.set(key, (perRun.get(key) ?? 0) + usd)
        }
        const name = model.replace('claude-', '')
        if (!models.includes(name)) models.push(name)
        const key = `${Math.floor(ts / STEP)},${ROLES.indexOf(role)},${models.indexOf(name)}`
        cell.set(key, (cell.get(key) ?? 0) + usd)
      }
    }
  }
  // flat [ten-minute steps since 1970, role, model, dollars, …], oldest first
  const cells = [...cell]
    .map(([k, usd]) => [...k.split(',').map(Number), Math.round(usd * 1e4) / 1e4])
    .sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2])
    .flat()
  // flat [feature, lane, run number, role, dollars, …]
  const runs = [...perRun].flatMap(([k, usd]) => [...JSON.parse(k), Math.round(usd * 1e4) / 1e4])
  return { roles: ROLES, models, agents, sessions: priced, unpriced, step: STEP, cells, runs }
}
