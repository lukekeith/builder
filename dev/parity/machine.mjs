// An invented machine, for both sides of a comparison to read from nothing: Claude Code's transcripts and open sessions
// under <folder>/config, and one project's fleet records under <folder>/www. Made the same every time, down to each
// file's time of writing, which is set from T0. Names are those of monitor/sample.mjs.
//
//   const m = machine(folder, sessions)   → { names, grow() }
//
// grow(): more is written to a person's transcript and to a fleet's, there is a new transcript, and a feature lands.
import { appendFileSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { PROJECTS, T0 } from './serve.mjs'

const SECOND = 1000,
  MINUTE = 60 * SECOND,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR
const MODELS = ['claude-sonnet-5-6', 'claude-opus-5-6']
const ORDER = ['shop', 'blog', 'docs', 'billing', 'mobile']
const iso = (t) => new Date(t).toISOString()
/** a folder as Claude Code names the folder of its transcripts */
const encoded = (path) => path.replace(/[^a-zA-Z0-9]/g, '-')
const uid = (head, n) => `${head}${String(n).padStart(8 - head.length, '0')}-0000-4000-8000-000000000000`

/** the lines of one transcript, written in a folder: each call answers a line, or two, as text */
function writer(cwd, { model = MODELS[0], entrypoint = 'cli', tag }) {
  let n = 0
  const line = (at, type, rest) => JSON.stringify({ timestamp: iso(at), type, cwd, entrypoint, ...rest }) + '\n'
  const reply = (at, content, more) =>
    line(at, 'assistant', {
      message: {
        id: `msg-${tag}-${++n}`,
        model,
        content,
        usage: {
          input_tokens: 40,
          output_tokens: 300 + 17 * n,
          cache_creation_input_tokens: 500,
          cache_read_input_tokens: 9000,
        },
        ...more,
      },
    })
  const use = (at, name, input) => {
    const id = `use-${tag}-${n + 1}`
    return { id, text: reply(at, [{ type: 'tool_use', id, name, input }]) }
  }
  const result = (at, id, { failed = false, said = null } = {}) =>
    line(at, 'user', {
      message: { content: [{ type: 'tool_result', tool_use_id: id, ...(failed ? { is_error: true } : null) }] },
      ...(said ? { toolUseResult: said } : null),
    })
  /** a tool call and, two seconds on, its result */
  const call = (at, name, input, how) => {
    const c = use(at, name, input)
    return c.text + result(at + 2 * SECOND, c.id, how)
  }
  const ask = (at, text) => line(at, 'user', { message: { content: text } })
  const say = (at, text) => reply(at, [{ type: 'text', text }], { stop_reason: 'end_turn' })
  const edit = (at, file) =>
    call(
      at,
      'Edit',
      { file_path: join(cwd, file), old_string: 'a', new_string: 'b\nc' },
      {
        said: { structuredPatch: [{ lines: ['-a', '+b', '+c'] }] },
      },
    )
  /** what a transcript holds as a rule: asked, read, changed, tested, answered; two minutes of it */
  const work = (at, asked = 'add a running total under the list') =>
    ask(at, asked) +
    call(at + 10 * SECOND, 'Read', { file_path: join(cwd, 'src/cart/total.ts') }) +
    edit(at + 30 * SECOND, 'src/cart/total.ts') +
    call(at + 60 * SECOND, 'Bash', { command: 'npm test', description: 'Run the unit tests' }) +
    say(at + 2 * MINUTE, 'Tests pass.')
  const title = (text) => JSON.stringify({ type: 'ai-title', aiTitle: text }) + '\n'
  const cost = (at, usd) =>
    JSON.stringify({ type: 'cost-state', timestamp: iso(at), modelUsage: { [model]: { costUSD: usd } } }) + '\n'
  return { use, result, call, ask, say, edit, work, title, cost }
}

export function machine(folder, sessions = 6) {
  const config = join(folder, 'config'),
    www = join(folder, 'www'),
    shop = join(www, 'shop'),
    records = join(shop, '.builder', 'fleet')
  rmSync(www, { recursive: true, force: true })
  rmSync(join(config, 'projects'), { recursive: true, force: true })

  const write = (file, text, at, put = writeFileSync) => {
    mkdirSync(dirname(file), { recursive: true })
    put(file, text)
    utimesSync(file, new Date(at), new Date(at))
  }
  const append = (file, text, at) => write(file, text, at, appendFileSync)
  const transcript = (cwd, id) => join(config, 'projects', encoded(cwd), `${id}.jsonl`)
  /** an agent a transcript sent out, beside it */
  const sent = (top, name, cwd, at, description) => {
    const w = writer(cwd, { tag: name, model: MODELS[1] }),
      to = join(top.slice(0, -6), 'subagents', `agent-${name}`)
    write(`${to}.jsonl`, w.work(at, description), at + 2 * MINUTE)
    write(`${to}.meta.json`, JSON.stringify({ agentType: 'builder:implementer', description }), at + 2 * MINUTE)
  }

  // a person's sessions. The first is open now and has agents out; the second was begun more than ninety days ago and
  // taken up today; the rest are days old, and so read at first only for when they were at work
  const open = { id: uid('5e', 0), cwd: shop }
  open.file = transcript(open.cwd, open.id)
  open.w = writer(open.cwd, { tag: 'open' })
  const agentCall = open.w.use(T0 - 8 * MINUTE, 'Agent', {
      description: 'Task 1: the basket',
      subagent_type: 'builder:implementer',
    }),
    pending = open.w.use(T0 - MINUTE, 'Bash', { command: 'npm run build', description: 'Build the pages' })
  write(
    open.file,
    open.w.title('Add a running total') +
      open.w.work(T0 - 20 * MINUTE) +
      open.w.call(T0 - 12 * MINUTE, 'Bash', { command: 'npm run lint' }, { failed: true }) +
      open.w.call(T0 - 10 * MINUTE, 'AskUserQuestion', { questions: [{ question: 'Round the total?' }] }) +
      agentCall.text +
      open.w.result(T0 - 5 * MINUTE, agentCall.id, { said: { agentId: 'a1' } }) +
      pending.text,
    T0 - MINUTE,
  )
  sent(open.file, 'a1', shop, T0 - 8 * MINUTE, 'Task 1: the basket')
  write(
    join(config, 'sessions', `${process.pid}.json`),
    JSON.stringify({ sessionId: open.id, status: 'busy', pid: process.pid, statusUpdatedAt: T0 - MINUTE }),
    T0 - MINUTE,
  )
  for (let i = 1; i < sessions; i++) {
    const project = ORDER[i % ORDER.length],
      cwd = join(www, project),
      w = writer(cwd, { tag: `s${i}`, model: MODELS[i % 2] }),
      at = i === 1 ? T0 - 3 * HOUR : T0 - (2 + (i % 20)) * DAY
    write(
      transcript(cwd, uid('5e', i)),
      (i === 1 ? w.work(T0 - 100 * DAY, 'sketch the new settings page') : '') + w.work(at),
      at + 2 * MINUTE,
    )
  }

  // headless runs: one that recorded what it cost, and a later one of the same model that did not
  for (const [i, usd] of [2, null].entries()) {
    const cwd = join(www, 'billing'),
      w = writer(cwd, { tag: `h${i}`, entrypoint: 'sdk-cli' }),
      at = T0 - (4 - i) * HOUR
    write(
      transcript(cwd, uid('6e', i)),
      w.work(at, 'run the release checks') + (usd ? w.cost(at + 3 * MINUTE, usd) : ''),
      at + 3 * MINUTE,
    )
  }

  // the fleet: one feature landed, one going and one parked, each with the transcript of a run in its worktree
  const worktree = (feature) => join(`${shop}.fleet`, feature)
  const fleet = (feature, n, at, usd) => {
    const cwd = worktree(feature),
      w = writer(cwd, { tag: feature, entrypoint: 'sdk-cli' }),
      file = transcript(cwd, uid('f1', n))
    write(file, w.work(at, `build ${feature}`) + (usd ? w.cost(at + 3 * MINUTE, usd) : ''), at + 3 * MINUTE)
    sent(file, `b${n}`, cwd, at + MINUTE, `Task ${n + 1}: ${feature}`)
    return { file, w }
  }
  fleet('cart-totals', 0, T0 - 5 * HOUR, 3)
  fleet('gift-cards', 1, T0 - 2 * HOUR)
  const going = fleet('saved-carts', 2, T0 - 9 * MINUTE)

  const run = (n, lane, from, to, usd) => ({
    n,
    lane,
    start: iso(from),
    end: iso(to),
    turns: 9,
    tokens: { input: 1000, output: 2000, cacheRead: 30000, costUsd: usd },
    meter: {
      dispatches: [
        {
          kind: 'implement',
          task: 'T1',
          ms: 60000,
          model: 'claude-sonnet-5-6',
          description: 'Task 1',
          toolUses: 4,
          testRuns: 1,
        },
      ],
    },
  })
  const landed = (feature, at, timing) =>
    JSON.stringify({
      feature,
      landedAt: iso(at),
      size: { tasks: 3, phases: 1, apps: 1 },
      costUsd: 3,
      timing,
      parks: 0,
    }) + '\n'
  const planned = run(1, 'build', T0 - 90 * MINUTE, T0 - 70 * MINUTE, 1)
  const parked = {
    status: 'parked',
    timing: [run(1, 'build', T0 - 2 * HOUR, T0 - 100 * MINUTE, 2)],
    lastProgress: { pct: 60, label: 'build · parked' },
    facts: { size: { tasks: 4, phases: 1, apps: 1 } },
  }
  const flying = (features, at) => write(join(records, 'fleet.json'), JSON.stringify({ features }), at)
  write(
    join(records, 'archive.jsonl'),
    landed('cart-totals', T0 - 4 * HOUR, [
      run(1, 'build', T0 - 5 * HOUR, T0 - 270 * MINUTE, 3),
      run(1, 'walk', T0 - 265 * MINUTE, T0 - 250 * MINUTE, 0),
    ]),
    T0 - 4 * HOUR,
  )
  flying(
    {
      'saved-carts': {
        status: 'building',
        runStartedAt: iso(T0 - 10 * MINUTE),
        timing: [planned],
        lastProgress: { pct: 40, label: 'build · 2 of 5' },
        worktree: worktree('saved-carts'),
        facts: { size: { tasks: 5, phases: 1, apps: 1 } },
      },
      'gift-cards': parked,
    },
    T0 - 10 * MINUTE,
  )
  const stopped = iso(T0 - 100 * MINUTE)
  write(
    join(records, 'fleet.out'),
    `[${stopped.slice(0, 10)} ${stopped.slice(11, 16)}Z] ⛔ gift-cards parked\n  why:  a product decision is open\n  next: rule on it, then resume\n`,
    T0 - 100 * MINUTE,
  )

  function grow() {
    const now = T0 + 10 * SECOND
    append(
      open.file,
      open.w.result(T0 + SECOND, pending.id) + open.w.edit(T0 + 2 * SECOND, 'src/cart/total.test.ts'),
      now,
    )
    append(going.file, going.w.work(T0 + SECOND, 'carry on') + going.w.cost(now, 4), now)
    const cwd = join(www, 'blog')
    write(transcript(cwd, uid('7e', 0)), writer(cwd, { tag: 'new' }).work(T0 - MINUTE), now)
    appendFileSync(
      join(records, 'archive.jsonl'),
      landed('saved-carts', now, [planned, run(2, 'build', T0 - 10 * MINUTE, now, 4)]),
    )
    utimesSync(join(records, 'archive.jsonl'), new Date(now), new Date(now))
    flying({ 'gift-cards': parked }, now)
  }
  return { names: PROJECTS, grow }
}
