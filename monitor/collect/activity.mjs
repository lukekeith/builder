// Read-only: what each fleet agent was doing, moment by moment, from the Claude transcripts of a
// project's fleet worktrees. Only times, tool names and classifications are kept — never message text,
// tool inputs or results. (readStops, at the end, reads something else: the fleet's own log of parks.) The one string
// taken from a transcript's side file is the agent's short
// description, which the fleet archive already records.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

export const BANDS = ['read', 'edit', 'shell', 'tests', 'dispatch', 'think']
const TOOL = { Read: 0, Grep: 0, Glob: 0, Edit: 1, Write: 1, NotebookEdit: 1, Agent: 4, Task: 4 }
const TESTS =
  /\b(vitest|jest|playwright|pytest|xcodebuild\s+test|(npm|pnpm|yarn)\s+(run\s+)?test|node\s+--test|go\s+test|cargo\s+test)\b/

/** the bar a tool call lands on, or null for a tool that is not drawn */
export function band(name, input) {
  if (name === 'Bash') return TESTS.test(input?.command ?? '') ? 3 : 2
  return TOOL[name] ?? null
}

/** what kind of agent this is, from the side file Claude Code writes next to a subagent's transcript */
export function roleOf(meta) {
  const d = meta?.description ?? '',
    t = meta?.agentType ?? ''
  const role = /^audit/i.test(d)
    ? 'audit'
    : /\bfix/i.test(d)
      ? 'fix'
      : /\bwalk/i.test(d)
        ? 'walk'
        : t.startsWith('builder:implementer')
          ? 'implement'
          : t === 'builder:reviewer' || /review/i.test(d)
            ? 'review'
            : 'other'
  const n = d.match(/Task (\d+)/i)
  return { role, task: n ? 'T' + n[1] : null }
}

/** each line of a transcript as an object, those that are not JSON left out */
export function* linesOf(text) {
  for (const l of text.split('\n'))
    if (l) {
      let o
      try {
        o = JSON.parse(l)
      } catch {
        continue
      }
      yield o
    }
}

/**
 * A transcript, given a line at a time → when it ran and its calls, as a flat [seconds from start, band, seconds it
 * ran, …]
 * list. fresh(): the calls that are new or have ended since it was last asked, with every later one: { from, calls:
 * [[at, band, ms]] }
 */
export function callReader() {
  let a = null,
    b = null,
    model = null,
    prev = null,
    moved = Infinity
  const calls = [],
    open = new Map(),
    tenth = (ms) => Math.round(ms / 100) * 100,
    start = (c) => a + tenth(c[0] - a)
  return {
    take(o) {
      const ts = Date.parse(o.timestamp)
      if (!Number.isFinite(ts)) return
      a ??= ts
      b = ts
      const since = prev ?? ts
      prev = ts
      const m = o.message
      if (!Array.isArray(m?.content)) return
      for (const c of m.content)
        if (c.type === 'tool_result' && open.has(c.tool_use_id)) {
          const call = open.get(c.tool_use_id)
          call[2] = ts
          moved = Math.min(moved, start(call))
          open.delete(c.tool_use_id)
        } // a call ends when its result comes back
      if (o.type !== 'assistant') return
      model ??= m.model?.replace('claude-', '') ?? null
      for (const c of m.content) {
        const k = c.type === 'thinking' ? 5 : c.type === 'tool_use' ? band(c.name, c.input) : null
        if (k == null) continue
        // Thinking has no start of its own in the transcript: it ran from the line before it (at most ten minutes).
        const call = k === 5 ? [Math.max(since, ts - 600000), k, ts] : [ts, k, ts]
        calls.push(call)
        moved = Math.min(moved, start(call))
        if (c.type === 'tool_use' && c.id) open.set(c.id, call)
      }
    },
    get a() {
      return a
    },
    get b() {
      return b
    },
    get model() {
      return model
    },
    result: () =>
      a == null
        ? null
        : {
            a,
            b,
            model,
            ev: [...calls]
              .sort((p, n) => p[0] - n[0])
              .flatMap(([ts, k, end]) => [Math.round((ts - a) / 100) / 10, k, Math.round((end - ts) / 100) / 10]),
          },
    fresh() {
      const from = moved
      moved = Infinity
      return from === Infinity
        ? null
        : { from, calls: calls.filter((c) => start(c) >= from).map((c) => [start(c), c[1], tenth(c[2] - c[0])]) }
    },
  }
}
export function readTranscript(text) {
  const r = callReader()
  for (const o of linesOf(text)) r.take(o)
  return r.result()
}

const read = (file) => {
  try {
    return readTranscript(readFileSync(file, 'utf8'))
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

/** every agent of every session: { [session index]: Agent[] }, each session's agents in start order */
export function collect(projectPath, sessions, configDir) {
  const root = join(configDir, 'projects'),
    prefix = projectPath.replace(/[/.]/g, '-') + '-fleet-',
    out = {}
  if (!existsSync(root)) return out
  const runs = sessions.flatMap((s, si) => s.features.flatMap((f) => f.runs.map((r) => ({ si, f, r }))))
  for (const dir of readdirSync(root).filter((d) => d.startsWith(prefix))) {
    const named = dir.slice(prefix.length)
    for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith('.jsonl'))) {
      const t = read(join(root, dir, file))
      if (!t) continue
      // the run it overlaps most; a folder named for a feature only ever holds that feature's runs
      const over = (x) => Math.min(t.b, x.r.b) - Math.max(t.a, x.r.a)
      const own = runs.filter((x) => x.f.name === named),
        hit = (own.length ? own : runs).filter((x) => over(x) > 0).sort((p, q) => over(q) - over(p))[0]
      if (!hit) continue
      const id = file.slice(0, 8),
        list = (out[hit.si] ??= []),
        base = { feature: hit.f.name, lane: hit.r.lane }
      list.push({
        id,
        parent: null,
        ...base,
        role: 'orchestrator',
        what: `${hit.r.lane} run #${hit.r.n}`,
        model: t.model,
        a: t.a,
        b: t.b,
        ev: t.ev,
      })
      const sub = join(root, dir, file.slice(0, -6), 'subagents')
      if (!existsSync(sub)) continue
      for (const f of readdirSync(sub).filter((f) => f.endsWith('.jsonl'))) {
        const s = read(join(sub, f))
        if (!s) continue
        const meta = json(join(sub, f.slice(0, -6) + '.meta.json')),
          { role, task } = roleOf(meta)
        const what = task ? `${role} · ${task}` : (meta?.description ?? role).slice(0, 60)
        list.push({
          id: f.slice(6, -6),
          parent: id,
          ...base,
          role,
          what,
          model: (meta?.pickedEffortModel ?? '').replace('claude-', '') || s.model,
          a: s.a,
          b: s.b,
          ev: s.ev,
        })
      }
    }
  }
  for (const list of Object.values(out)) list.sort((p, q) => p.a - q.a)
  return out
}

/**
 * Every park and failure in a fleet's output log (fleet.out), oldest first. The fleet writes one block
 * each time a feature stops — `[2026-10-27 17:23Z] ⛔ <feature> parked`, then `why:` and `next:` lines.
 * This is the one place a park's time and reason are kept: the archive has only a count per feature.
 */
export function readStops(text) {
  const out = [],
    lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\[(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})Z\] ⛔ (\S+) (parked|failed)\s*$/)
    if (!m) continue
    const stop = { feature: m[3], at: Date.parse(`${m[1]}T${m[2]}:00Z`), status: m[4], why: null, next: null }
    for (let j = i + 1; j < lines.length && /^  \S/.test(lines[j]); j++) {
      const f = lines[j].match(/^  (why|next):\s+(.*)$/)
      if (f) stop[f[1]] = f[2].trim()
    }
    out.push(stop)
  }
  return out
}
