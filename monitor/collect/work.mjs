// Read-only: all the agent work on this machine, from every Claude transcript under ~/.claude/projects —
// the sessions you ran yourself, headless builder runs, and every agent either of them sent out.
// Only times and counts are kept: when a transcript was active, and how many tool calls it made in each
// half minute. Never message text, tool names, inputs or results. The strings taken are the folder a session
// was started in (for the project's name), the title Claude Code gave the session, the model, and a subagent's short
// description from its side file.
//
// A transcript is read as bytes and never parsed as JSON: a month of them is several gigabytes, and all that
// is wanted from a line is its timestamp and how many tool calls it holds.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import { roleOf } from './activity.mjs'

export const BIN = 30000 // tool calls are counted per half minute
const GAP = 10 * 60000 // a transcript quiet for longer than this has stopped; what follows is a new stretch of work
const NL = 10,
  TS = Buffer.from('"timestamp":"'),
  USE = Buffer.from('"type":"tool_use"')

/** the value of the first `"key":"…"` in a buffer, or null */
const field = (buf, key) => {
  const k = Buffer.from(`"${key}":"`),
    i = buf.indexOf(k)
  if (i < 0) return null
  const e = buf.indexOf(34, i + k.length)
  return e < 0 || e - i > 600 ? null : buf.toString('utf8', i + k.length, e)
}

const TITLES = ['aiTitle', 'customTitle', 'summary']
/** the latest title of one kind in a buffer, or null */
function titled(buf, key) {
  const k = Buffer.from(`"${key}":"`),
    i = buf.lastIndexOf(k)
  if (i < 0) return null
  let e = i + k.length
  // to the closing quote, over escapes
  while (e < buf.length && e - i < 400 && buf[e] !== 34) e += buf[e] === 92 ? 2 : 1
  try {
    return (
      JSON.parse(buf.toString('utf8', i + k.length - 1, e + 1))
        .trim()
        .slice(0, 120) || null
    )
  } catch {
    return null /* cut short */
  }
}
/**
 * what the session is about, in a line: the title Claude Code gave it (the latest one), or the summary an older one
 * kept
 */
export const titleOf = (buf) => {
  for (const key of TITLES) {
    const t = titled(buf, key)
    if (t) return t
  }
  return null
}

/**
 * A transcript, given in pieces of whole lines → { title, cwd, entry, model, stretches }. A stretch is a run of lines
 * with
 * no gap over ten minutes: { a, b (ms), n (tool calls), bins: [half minute from a, calls in it, …] }.
 * fresh(): the first stretch that is new or longer since it was last asked.
 */
export function workReader() {
  const stretches = [],
    titles = {},
    head = { cwd: null, entrypoint: null }
  let cur = null,
    model = null,
    had = 0,
    dirty = 0
  return {
    push(buf) {
      for (const k of TITLES) titles[k] = titled(buf, k) ?? titles[k]
      if (had < 1 << 20) for (const k of Object.keys(head)) head[k] ??= field(buf.subarray(0, (1 << 20) - had), k)
      model ??= field(buf, 'model')
      had += buf.length
      for (let s = 0; s < buf.length;) {
        let e = buf.indexOf(NL, s)
        if (e < 0) e = buf.length
        const ti = buf.indexOf(TS, s)
        if (ti >= 0 && ti < e) {
          const ts = Date.parse(buf.toString('latin1', ti + TS.length, ti + TS.length + 24))
          if (Number.isFinite(ts)) {
            if (!cur || ts - cur.b > GAP || ts < cur.a) stretches.push((cur = { a: ts, b: ts, n: 0, at: new Map() }))
            dirty = Math.min(dirty, stretches.length - 1)
            cur.b = Math.max(cur.b, ts)
            let n = 0
            for (let i = buf.indexOf(USE, s); i >= 0 && i < e; i = buf.indexOf(USE, i + USE.length)) n++
            if (n) {
              const k = Math.floor((ts - cur.a) / BIN)
              cur.at.set(k, (cur.at.get(k) ?? 0) + n)
              cur.n += n
            }
          }
        }
        s = e + 1
      }
    },
    result: () => ({
      title: titles.aiTitle ?? titles.customTitle ?? titles.summary ?? null,
      cwd: head.cwd,
      entry: head.entrypoint,
      model: (model ?? '').replace('claude-', '') || null,
      stretches: stretches.map(({ a, b, n, at }) => ({ a, b, n, bins: [...at].sort((p, q) => p[0] - q[0]).flat() })),
    }),
    fresh() {
      const d = dirty
      dirty = stretches.length
      return d
    },
  }
}
/** one whole transcript, the same way */
export function readWork(buf) {
  const r = workReader()
  r.push(buf)
  return r.result()
}

/** the project a session belongs to, and the feature when it ran in a fleet worktree or a worktree of its own */
export function projectOf(cwd) {
  if (!cwd) return { project: 'unknown', feature: null }
  const m = cwd.match(/^(.*?)(?:\.fleet\/([^/]+)|\/\.claude\/worktrees\/([^/]+)|\/\.worktrees\/([^/]+))/)
  return m ? { project: basename(m[1]), feature: m[2] ?? m[3] ?? m[4] } : { project: basename(cwd), feature: null }
}

/** the project's own folder: where a session was started, less any worktree it was started in */
export const rootOf = (cwd) =>
  cwd?.match(/^(.*?)(?:\.fleet\/[^/]+|\/\.claude\/worktrees\/[^/]+|\/\.worktrees\/[^/]+)/)?.[1] ?? cwd ?? null

const json = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

/**
 * Every unit of work since `since` (ms): one per stretch of every transcript. cache maps a file to what was read
 * from it, keyed by its size and time of change, so a second call only reads the transcripts that grew.
 * Returns { projects, units, roots }: roots maps a project's name to its folder, and a unit is { p (index into
 * projects), k ('session' you ran, 'run' headless, 'agent'
 * sent out by either), role, what, feature, model, a, b, n, bins }.
 */
export function collectWork(configDir, since, cache = new Map()) {
  const root = join(configDir, 'projects'),
    units = [],
    projects = [],
    live = new Set(),
    roots = new Map()
  if (!existsSync(root)) return { projects, units, roots }
  const read = (file) => {
    let st
    try {
      st = statSync(file)
    } catch {
      return null
    }
    if (st.mtimeMs < since) return null
    live.add(file)
    const hit = cache.get(file)
    if (hit && hit.m === st.mtimeMs && hit.z === st.size) return hit.r
    let r = null
    try {
      r = readWork(readFileSync(file))
    } catch {
      /* unreadable, or too big to hold: skipped */
    }
    cache.set(file, { m: st.mtimeMs, z: st.size, r })
    return r
  }
  const pi = (name, cwd) => {
    let i = projects.indexOf(name)
    if (i < 0) i = projects.push(name) - 1
    if (cwd && !roots.has(name)) roots.set(name, rootOf(cwd))
    return i
  }
  const add = (t, base) => {
    for (const s of t.stretches)
      if (s.b >= since) units.push({ ...base, model: base.model ?? t.model, a: s.a, b: s.b, n: s.n, bins: s.bins })
  }
  for (const dir of readdirSync(root)) {
    let files
    try {
      files = readdirSync(join(root, dir))
    } catch {
      continue
    }
    for (const file of files.filter((f) => f.endsWith('.jsonl'))) {
      const t = read(join(root, dir, file)),
        sub = join(root, dir, file.slice(0, -6), 'subagents')
      const { project, feature } = projectOf(t?.cwd ?? null),
        headless = t?.entry === 'sdk-cli' || /-fleet-/.test(dir)
      if (t) add(t, { p: pi(project, t.cwd), k: headless ? 'run' : 'session', role: null, what: null, feature })
      if (!existsSync(sub)) continue
      for (const f of readdirSync(sub).filter((f) => f.endsWith('.jsonl'))) {
        const s = read(join(sub, f))
        if (!s) continue
        const meta = json(join(sub, f.slice(0, -6) + '.meta.json')),
          own = projectOf(s.cwd ?? t?.cwd ?? null)
        add(s, {
          p: pi(own.project, s.cwd ?? t?.cwd),
          k: 'agent',
          role: roleOf(meta).role,
          what: (meta?.description ?? '').slice(0, 60) || null,
          feature: own.feature,
          model: (meta?.pickedEffortModel ?? '').replace('claude-', '') || null,
        })
      }
    }
  }
  for (const file of cache.keys()) if (!live.has(file)) cache.delete(file) // transcripts that aged out or were removed
  units.sort((p, q) => p.a - q.a)
  return { projects, units, roots }
}
