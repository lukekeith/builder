// What a session, an agent run or a fleet run did, step by step — for the detail view (app/views/24-detail/draw.js).
// The transcript reader reads it out of a transcript (readDetail) and keeps it in the database (writeSteps: the step
// table); the view is drawn from the database alone (detailView). A step says what was done, never what was written: a
// file changed is its path and how many lines went in and out, a shell command is the line that describes it, a reply
// is its first few sentences with any code left out.
//
//   detailView(db, { ids }) or ({ fleetRun })  →  { kind, title, project, a, b, totals, parts: [Part] }
//   Part   { id, title, sub, a, b, totals, items: [Item] }      a session, one headless run, one run of a fleet
//   Item   { at, ms, kind, text, … }   kind: ask · say · edit · read · search · shell · tests · commit · agent · plan ·
//          skill · web · tool · question
//     edit    file, added, removed, created      (a shell step that changed files carries them as files: [edit…])
//     read    files: [path…]                     (reads in a row are one item)
//     agent   sub (its type), items, totals      (what the agent it sent out did, the same way)
//     failed: true when the step came back as an error · running: true while it waits on its result in a run still
//     going
import { relative, isAbsolute } from 'node:path'
import { band, linesOf } from '../collect/activity.mjs'

const SAY = 700,
  ASK = 1200,
  MOST = 60000 // characters of a reply and of a request that are kept; steps kept per part (the latest)
const QUIET = 300000 // ms without a line written: the run is no longer going
const cut = (t, n) => {
  t = String(t ?? '').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}
/** prose with the code taken out: fenced blocks go, and what is left is one run of text */
const prose = (t) =>
  String(t ?? '')
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
const where = (file, cwd) => {
  if (!file) return ''
  if (cwd && isAbsolute(file)) {
    const r = relative(cwd, file)
    if (r && !r.startsWith('..')) return r
  }
  return file.replace(/^\/(Users|home)\/[^/]+\//, '~/')
}
/** lines in and out of a patch as Claude Code records one: hunks whose lines begin + or - */
const patched = (hunks) => {
  let added = 0,
    removed = 0
  for (const h of hunks ?? [])
    for (const l of h.lines ?? []) {
      if (l[0] === '+') added++
      else if (l[0] === '-') removed++
    }
  return { added, removed }
}
const lines = (t) => (t ? String(t).split('\n').length : 0)
/** the subject of a commit made in a shell command, if it can be read out of it */
function commitOf(cmd) {
  // only where git is what runs: not in a script or a file written out by the command (blanked, so that places stay the
  // same)
  const run = cmd.replace(
    /(<<-?\s*['"]?(\w+)['"]?[^\n]*\n)([\s\S]*?)(\n\s*\2(?=\s|\)|$))/g,
    (_, head, tag, body, foot) => head + ' '.repeat(body.length) + foot,
  )
  const from =
    /(?:^|[\n;&|(])\s*(?:(?:then|do|else|if|!)\s+)?(?:\w+=\S*\s+)*git(?:\s+-\S+(?:\s+(?!commit\b)[^-\s]\S*)?)*\s+commit(?![-\w])/.exec(
      run,
    )
  if (!from) return null
  const own = cmd.slice(from.index) // what came before it in the command — a script, say — is not its message
  const said = /\s-[a-zA-Z]*m\s+(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/.exec(own),
    t = said?.[1] ?? said?.[2]
  const here = t == null || t.startsWith('$(') ? /<<-?\s*['"]?(\w+)['"]?\s*\n([\s\S]*?)\n\s*\1/.exec(own)?.[2] : null
  return cut((here ?? t ?? '').trim().split('\n')[0], 160) || 'a commit'
}

/**
 * a shell command with no description, as the programs it ran ("git diff · grep · sed") — their names, never their
 * arguments
 */
function programs(cmd) {
  const out = []
  for (const part of cmd.replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\s*\1\b/g, ' ').split(/\|\||&&|[|;\n]/)) {
    const w = part
      .trim()
      .replace(/^(\w+=\S+\s+)+/, '')
      .split(/\s+/)
    if (!/^[\w./-]+$/.test(w[0] ?? '') || /^(cd|then|do|done|fi|else|if|for|while|echo)$/.test(w[0])) continue
    const name =
      w[0].split('/').pop() +
      (/^(git|npm|npx|pnpm|yarn|gh|docker|cargo|go|swift|xcodebuild)$/.test(w[0]) && /^[a-z][\w:-]*$/.test(w[1] ?? '')
        ? ' ' + w[1]
        : '')
    if (!out.includes(name)) out.push(name)
  }
  return out.slice(0, 6).join(' · ')
}

/**
 * A transcript, given a line at a time → { a, b, title, cwd, items, agents: Map(tool call id → the id of the agent it
 * started) }.
 * fresh(): the first item that is new or has changed since it was last asked.
 */
export function detailReader() {
  const items = [],
    open = new Map(),
    agents = new Map(),
    place = new Map() // place: an item still open → where it is
  let a = null,
    b = null,
    title = null,
    cwd = null,
    dirty = 0
  const touch = (i) => {
    dirty = Math.min(dirty, i)
  }
  function take(o) {
    if (o.type === 'ai-title' && o.aiTitle) {
      title = o.aiTitle
      return
    }
    const at = Date.parse(o.timestamp),
      m = o.message
    if (!Number.isFinite(at) || !m) return
    a ??= at
    b = at
    cwd ??= o.cwd ?? null
    if (o.isCompactSummary) return // Claude Code's own summary of an earlier part, not something that was asked
    if (o.type === 'user') {
      if (typeof m.content === 'string') {
        if (!o.isMeta) asked(m.content, at)
        return
      }
      if (!Array.isArray(m.content)) return
      for (const c of m.content) {
        if (c.type === 'text' && !o.isMeta) asked(c.text, at)
        if (c.type !== 'tool_result' || !open.has(c.tool_use_id)) continue
        const it = open.get(c.tool_use_id),
          r = o.toolUseResult
        open.delete(c.tool_use_id)
        delete it.running
        touch(place.get(it))
        it.ms = Math.max(0, at - it.at)
        if (c.is_error) it.failed = true
        if (r && typeof r === 'object') {
          if (it.kind === 'edit' && r.structuredPatch) {
            if (r.type === 'create') it.created = true
            else Object.assign(it, patched(r.structuredPatch))
          } // a new file has no patch: its lines are the ones it was given
          if (r.bashEditDiff?.files?.length)
            it.files = r.bashEditDiff.files.map((f) => ({
              file: where(f.filePath, cwd),
              ...patched(f.hunks),
              ...(f.created ? { created: true } : null),
            }))
          if (it.kind === 'agent' && r.agentId) agents.set(c.tool_use_id, r.agentId)
        }
      }
      return
    }
    if (o.type !== 'assistant' || !Array.isArray(m.content)) return
    for (const c of m.content) {
      if (c.type === 'text') {
        const t = prose(c.text)
        if (t) add({ at, kind: 'say', text: cut(t, SAY) })
      }
      if (c.type !== 'tool_use') continue
      /** @type {any} */
      const it = step(c.name, c.input ?? {}, at, cwd)
      if (!it) continue
      const last = items.at(-1)
      if (it.kind === 'read' && last?.kind === 'read' && at - last.at < 120000) {
        for (const f of it.files) if (!last.files.includes(f)) last.files.push(f)
        open.set(c.id, last)
        touch(items.length - 1)
        continue
      }
      it.use = c.id
      place.set(it, items.length)
      touch(items.length)
      items.push(it)
      open.set(c.id, it)
    }
  }
  function add(it) {
    touch(items.length)
    items.push(it)
  }
  function asked(t, at) {
    t = String(t ?? '')
    const cmd = /<command-name>\s*(\/[^<\s]+)/.exec(t),
      args = /<command-args>([\s\S]*?)<\/command-args>/.exec(t)?.[1]?.trim()
    if (cmd) return add({ at, kind: 'ask', text: cut(`${cmd[1]}${args ? ' ' + args : ''}`, ASK) })
    const paste = /<pasted_content[^>]*>([\s\S]*?)<\/pasted_content[^>]*>/
      .exec(t)?.[1]
      .split('\n')
      .map((l) => l.replace(/^[#\s]+/, '').trim())
      .find(Boolean)
    t = t
      .replace(
        /<(system-reminder|local-command-stdout|local-command-stderr|local-command-caveat|task-notification|pasted_content)[^>]*>[\s\S]*?<\/\1[^>]*>/g,
        ' ',
      )
      .trim()
    if (!t && paste) t = `Pasted: ${cut(paste, 120)}` // nothing but a paste: its first line stands for it
    if (!t || t[0] === '<' || /^(\[Request interrupted|Caveat:)/.test(t)) return
    add({ at, kind: 'ask', text: cut(prose(t), ASK) })
  }
  return {
    take,
    result() {
      for (const it of open.values()) it.running = true
      return a == null ? null : { a, b, title, cwd, items, agents }
    }, // running: asked for, and no result yet
    fresh() {
      const d = dirty
      dirty = items.length
      return d
    },
  }
}
export function readDetail(text) {
  const r = detailReader()
  for (const o of linesOf(text)) r.take(o)
  return r.result()
}

/** a tool call as a step — or null for one that says nothing about the work */
function step(name, i, at, cwd) {
  const base = { at, ms: 0 }
  if (name === 'Edit' || name === 'MultiEdit' || name === 'Write' || name === 'NotebookEdit') {
    const edits = i.edits ?? [i]
    return {
      ...base,
      kind: 'edit',
      file: where(i.file_path ?? i.notebook_path, cwd),
      added: name === 'Write' ? lines(i.content) : edits.reduce((n, e) => n + lines(e.new_string), 0),
      removed: name === 'Write' ? 0 : edits.reduce((n, e) => n + lines(e.old_string), 0),
    }
  }
  if (name === 'Read') return { ...base, kind: 'read', files: [where(i.file_path, cwd)] }
  if (name === 'Grep' || name === 'Glob')
    return {
      ...base,
      kind: 'search',
      text: cut(`${i.pattern ?? ''}${i.path ? ` in ${where(i.path, cwd)}` : i.glob ? ` in ${i.glob}` : ''}`, 160),
    }
  if (name === 'Bash') {
    const cmd = String(i.command ?? ''),
      commit = commitOf(cmd)
    if (commit) return { ...base, kind: 'commit', text: commit }
    return {
      ...base,
      kind: band(name, i) === 3 ? 'tests' : 'shell',
      text: cut(i.description || programs(cmd) || 'a shell command', 200),
      ...(i.run_in_background ? { background: true } : null),
    }
  }
  if (name === 'Agent' || name === 'Task')
    return { ...base, kind: 'agent', text: cut(i.description || 'An agent', 160), sub: i.subagent_type ?? null }
  if (name === 'TodoWrite') {
    const now = (i.todos ?? []).find((t) => t.status === 'in_progress')
    return {
      ...base,
      kind: 'plan',
      text: cut(now ? (now.activeForm ?? now.content) : `${(i.todos ?? []).length} steps listed`, 200),
      list: (i.todos ?? []).slice(0, 30).map((t) => ({ text: cut(t.content, 140), done: t.status === 'completed' })),
    }
  }
  if (name === 'TaskCreate') return { ...base, kind: 'plan', text: cut(i.subject ?? i.description ?? 'A task', 200) }
  if (name === 'Skill')
    return { ...base, kind: 'skill', text: `${i.skill ?? ''}${i.args ? ' ' + cut(i.args, 120) : ''}` }
  if (name === 'WebSearch') return { ...base, kind: 'web', text: cut(i.query, 160) }
  if (name === 'WebFetch') {
    let host = ''
    try {
      host = new URL(i.url).host
    } catch {
      /* not an address */
    }
    return { ...base, kind: 'web', text: host || 'a page' }
  }
  if (name === 'AskUserQuestion')
    return { ...base, kind: 'question', text: cut(i.questions?.[0]?.question ?? 'A question', 240) }
  if (name === 'ExitPlanMode' || name === 'EnterPlanMode')
    return { ...base, kind: 'plan', text: name === 'ExitPlanMode' ? 'Showed its plan' : 'Started planning' }
  if (name.startsWith('mcp__')) {
    const [, server, ...tool] = name.split('__')
    return {
      ...base,
      kind: 'tool',
      text: `${
        server
          .replace(/^claude[-_]?(ai_)?/, '')
          .replace(/[-_]/g, ' ')
          .trim() || server
      } · ${tool.join(' ').replace(/_/g, ' ')}`,
    }
  }
  return null // ToolSearch, TaskUpdate, timers and the like: plumbing
}

/**
 * keep what a transcript did in the database (the transcript reader does, for those it reads in detail): its steps —
 * from: only those from that one on have changed —, their number, its title
 */
export function writeSteps(db, id, d, from = 0) {
  db.run('delete from step where agent_id = ? and idx >= ?', id, from)
  const root = id.split('/')[0]
  for (let idx = from; idx < d.items.length; idx++) {
    const it = d.items[idx]
    const { at, ms, kind, text, use, ...rest } = it,
      sent = kind === 'agent' ? d.agents.get(use) : null
    if (sent) rest.agent = `${root}/agent-${sent}`
    db.run(
      'insert into step (agent_id, idx, at, ms, kind, text, data) values (?, ?, ?, ?, ?, ?, ?)',
      id,
      idx,
      at,
      Math.round(ms ?? 0),
      kind,
      text ?? null,
      Object.keys(rest).length ? JSON.stringify(rest) : null,
    )
  }
  db.put('agent', { id, steps: d.items.length, ...(d.title ? { title: d.title } : null) }, { log: false })
}
/** an agent's steps out of the database, the latest MOST of them; running only while the agent is still going */
function steps(db, id, going) {
  return db
    .all(
      'select * from (select idx, at, ms, kind, text, data from step where agent_id = ? order by idx desc limit ?) order by idx',
      id,
      MOST,
    )
    .map((r) => {
      const { running, ...rest } = r.data ? JSON.parse(r.data) : {}
      return {
        at: r.at,
        ms: r.ms,
        kind: r.kind,
        ...(r.text == null ? null : { text: r.text }),
        ...rest,
        ...(running && going ? { running: true } : null),
      }
    })
}
/**
 * what a list of steps comes to: the files changed and the lines in and out of them, and how much of each kind was done
 */
function total(items) {
  const files = new Set(),
    t = { files: 0, added: 0, removed: 0, steps: 0, tests: 0, commits: 0, agents: 0, failed: 0 }
  const walk = (list) => {
    for (const it of list) {
      if (it.kind !== 'ask' && it.kind !== 'say') t.steps++
      if (it.failed) t.failed++
      if (it.kind === 'tests') t.tests++
      else if (it.kind === 'commit') t.commits++
      else if (it.kind === 'agent') t.agents++
      for (const e of it.kind === 'edit' ? [it] : it.files && it.kind !== 'read' ? it.files : []) {
        files.add(e.file)
        t.added += e.added ?? 0
        t.removed += e.removed ?? 0
      }
      if (it.items) walk(it.items)
    }
  }
  walk(items)
  t.files = files.size
  return t
}
/** one agent and the agents it sent out, as a part — or null when its steps were never read */
function part(db, agent, extra, now) {
  if (agent.steps == null) return null
  const going = now - (agent.b ?? 0) < QUIET
  const items = steps(db, agent.id, going).map((it) => {
    if (it.kind !== 'agent' || !it.agent) return it
    const { agent: sent, ...out } = it,
      sub = db.get('select b, steps from agent where id = ?', sent)
    if (sub?.steps != null) {
      out.items = steps(db, sent, out.running && now - (sub.b ?? 0) < QUIET).filter((x) => x.kind !== 'ask')
      out.totals = total(out.items)
    }
    return out
  })
  if (going && items.length && !items.some((it) => it.running))
    // between steps (thinking, writing): the latest one is where it is
    items[items.length - 1] = { ...items.at(-1), running: true }
  return {
    id: agent.id,
    title: agent.title ?? null,
    a: items[0]?.at ?? agent.a,
    b: Math.max(items.at(-1)?.at ?? 0, agent.b ?? 0),
    going,
    cut: Math.max(0, agent.steps - items.length),
    totals: total(items),
    items,
    ...extra,
  }
}
const sum = (parts) =>
  parts.reduce((t, p) => {
    for (const k in p.totals) t[k] = (t[k] ?? 0) + p.totals[k]
    return t
  }, {})

/** the agents a run is made of: a fleet run's runs, or the ones asked for by id */
function agentsOf(db, { ids = null, fleetRun = null } = {}, now) {
  if (fleetRun) {
    const run = db.get('select * from fleet_run where id = ?', fleetRun)
    if (!run) return null
    return {
      kind: 'fleet',
      project: run.project_id,
      agents: db.all(
        "select a.*, r.lane, r.n from agent a left join run r on r.id = a.run_id where a.project_id = ? and a.fleet = 1 and a.kind = 'run' and a.a <= ? and coalesce(a.b, a.a) >= ? order by a.a",
        run.project_id,
        run.b ?? now,
        run.a,
      ),
    }
  }
  const agents = (ids ?? [])
    .map((id) => db.get('select * from agent where id = ?', id))
    .filter((a) => a?.a != null)
    .sort((x, y) => x.a - y.a)
  return agents.length ? { kind: agents[0].kind, project: agents[0].project_id, agents } : null
}
/** those of a run's agents whose steps have never been read into the database */
export const detailIds = (db, which, now = Date.now()) =>
  (agentsOf(db, which, now)?.agents ?? []).filter((a) => a.steps == null).map((a) => a.id)

export function detailView(db, which = {}, now = Date.now()) {
  const of = agentsOf(db, which, now)
  if (!of) return null
  const { kind, project, agents } = of
  const parts = agents
    .map((a) =>
      part(
        db,
        a,
        {
          sub: [a.feature ?? a.named, a.lane ? `${a.lane} run${a.n ? ` #${a.n}` : ''}` : null, a.model]
            .filter(Boolean)
            .join(' · '),
        },
        now,
      ),
    )
    .filter(Boolean)
  const title = kind === 'fleet' ? null : (parts.find((p) => p.title)?.title ?? null)
  return {
    exported: new Date(now).toISOString(),
    kind,
    title,
    project: db.get('select name from project where id = ?', project)?.name ?? '',
    projectId: project,
    a: Math.min(...parts.map((p) => p.a), now),
    b: Math.max(...parts.map((p) => p.b), 0),
    totals: sum(parts),
    parts,
  }
}
