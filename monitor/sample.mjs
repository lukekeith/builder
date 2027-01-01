// Sample records: a made-up machine, for the catalog. Every view there can be drawn from these instead of this
// machine's own records, so each one has something of every kind to show — a fleet running now, features parked and
// failed and waiting on someone, sessions going, agents out, money spent — whatever this machine happens to hold.
//
//   sampleDb(now)   a database in memory with the same tables, filled the same way every time (only the clock moves:
//                   everything is placed back from `now`), served under /sample/api by serve.mjs
//
// Nothing here is real: the projects, features, titles and file names are invented.
import { Store } from './core/store.mjs'
import { sampleTests } from './sample-tests.mjs'
import { derive, link } from './fleets/fleet.mjs'
import { Projects } from './projects/index.mjs'
import { DAY, HOUR, MINUTE as MIN } from '../app/schema/units.js'

const PROJECTS = ['shop', 'blog', 'docs', 'billing', 'mobile']
const FEATURES = {
  shop: [
    'cart-totals',
    'saved-carts',
    'gift-cards',
    'order-tracking',
    'product-reviews',
    'stock-alerts',
    'wish-lists',
    'price-history',
    'store-locator',
    'guest-checkout',
    'coupon-codes',
    'size-guide',
    'recently-viewed',
    'loyalty-points',
    'back-in-stock',
    'quick-reorder',
    'checkout-address-book',
    'returns-portal',
    'bundle-pricing',
  ],
  billing: ['invoice-pdf', 'tax-rates', 'dunning-emails', 'usage-metering', 'refund-flow', 'plan-upgrades'],
  blog: ['reading-time', 'draft-previews', 'tag-pages', 'rss-feed'],
  mobile: ['offline-queue', 'push-settings', 'biometric-login'],
}
const TITLES = [
  'Fix the flaky checkout test',
  'Tidy the date helpers',
  'Why is the build slow?',
  'Add an empty state to the list',
  'Review the pull request',
  'Rename the config keys',
  'Trace the memory leak',
  'Write the release notes',
  'Upgrade the test runner',
  'Sketch the new settings page',
  'Explain the retry logic',
  'Clean up unused exports',
  'Speed up the search query',
  'Add logging to the importer',
  'Compare two caching approaches',
]
const ASKS = [
  'add a running total under the list',
  'the test is failing on CI, find out why',
  'make the empty state match the others',
  'rename it everywhere and keep the old name working',
  'that looks right, commit it',
  'can you check the edge case with zero items?',
]
const SAYS = [
  'Reading the module first to see how totals are worked out today.',
  'The failure comes from a date that crosses midnight; the fix is in the helper, not the test.',
  'Both callers are updated and the old name still works through an alias.',
  'Tests pass. One thing left: the empty state still uses the old wording.',
  'Done and committed. The list now shows a total, and it is covered by two new tests.',
]
const SHELL = [
  'Read the module and its callers',
  'List the files that import the helper',
  'Check how the other lists handle it',
  'Show the recent commits on this file',
  'Measure the size of the output',
  'Print the config that is in use',
]
const TESTS = ['Run the unit tests', 'Run the tests for this module', 'Run the whole suite', 'Type-check the project']
const FILES = [
  'src/cart/total.ts',
  'src/cart/total.test.ts',
  'src/lib/dates.ts',
  'src/ui/EmptyState.tsx',
  'src/api/orders.ts',
  'src/api/orders.test.ts',
  'src/config/keys.ts',
  'docs/notes.md',
  'src/ui/List.tsx',
  'src/db/schema.sql',
]
const COMMITS = [
  'cart: a running total',
  'dates: midnight is not tomorrow',
  'ui: one empty state',
  'config: new key names, old ones kept',
  'tests: cover zero items',
]
const WHY = [
  'a product decision is open',
  'the plan needs a ruling on scope',
  'tests failed three rounds running',
  'the walk found a broken screen',
  'a migration needs a human to check it',
  'merge conflict it could not settle',
]
const NEXT = [
  'rule on it, then resume',
  'pick an option in the spec',
  'read the failing test and decide',
  'look at the screen and say what is right',
  'check the migration, then resume',
  'settle the conflict by hand',
]
const MODELS = ['opus-5-6', 'sonnet-5-6', 'haiku-5-5']

/** a clock-free random number source: the same sample every time */
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleDb(now = Date.now()) {
  const pid = (name) => `sample-${name}`
  const db = new Store(':memory:', {
      // in place of the test service's files (testruns/tests.mjs)
      tests: (at) => sampleTests(Object.fromEntries(PROJECTS.map((name) => [name, pid(name)])), at),
      // in place of asking git (reports/kpis.mjs commitsBy)
      commits: (s) =>
        s
          .all(
            "select s.at, a.project_id p from step s join agent a on a.id = s.agent_id where s.kind = 'commit' order by s.at",
          )
          .map((r) => [r.at, r.p]),
    }),
    R = rng(20261229),
    R2 = rng(7), // the tokens have a run of numbers of their own, so what was made before them stays as it was
    R3 = rng(11) // and so does what the steps come to
  const pick = (list) => list[Math.floor(R() * list.length)],
    between = (a, b) => a + R() * (b - a),
    int = (a, b) => Math.floor(between(a, b + 1)),
    between2 = (a, b) => a + R2() * (b - a)
  let serial = 0
  const uid = () => {
    const h = (n) =>
      Math.floor(R() * 16 ** n)
        .toString(16)
        .padStart(n, '0')
    serial++
    return `${h(8)}-${h(4)}-${h(4)}-${h(4)}-${h(8)}${serial.toString(16).padStart(4, '0')}`
  }

  db.tx(() => {
    for (const name of PROJECTS)
      db.put(
        'project',
        { id: pid(name), identity: `sample:${name}`, name, first_seen: now - 40 * DAY, last_seen: now },
        { log: false },
      )

    /** what an agent did: its stretch of work, its calls, and (told to) each step and what it cost */
    function work(
      id,
      row,
      a,
      b,
      /** @type {any} */ { rate = 1.2, steps = false, usd = 0, role = 'orchestrator', going = false } = {},
    ) {
      a = Math.round(a)
      b = Math.round(b)
      const calls = []
      for (let t = a + between(2000, 20000); t < b; t += (between(0.3, 1.9) * MIN) / rate) {
        const r = R()
        calls.push([
          Math.round(t),
          r < 0.3 ? 'read' : r < 0.52 ? 'edit' : r < 0.78 ? 'shell' : r < 0.9 ? 'tests' : 'think',
          Math.round(between(300, r < 0.9 && r >= 0.78 ? 40000 : 6000)),
        ])
      }
      const bins = new Map()
      for (const [t] of calls) {
        const k = Math.floor((t - a) / 30000)
        bins.set(k, (bins.get(k) ?? 0) + 1)
      }
      db.put(
        'agent',
        { id, ...row, a, b, calls: calls.length, conf: 'recorded', ...(steps ? { steps: 0 } : null) },
        { log: false },
      )
      db.run(
        'insert into stretch (agent_id, idx, a, b, n, bins) values (?, 0, ?, ?, ?, ?)',
        id,
        a,
        b,
        calls.length,
        JSON.stringify([...bins].flat()),
      )
      for (const [t, band, ms] of calls)
        db.run('insert into call (agent_id, at, band, ms) values (?, ?, ?, ?)', id, t, band, ms)
      // what it wrote, a reply for each call; one still going has its last minutes in the live tables, and the next few
      // with them, for what is asked for a little later (the sample is made again every three minutes)
      const model = row.model ?? 'sonnet-5-6',
        wrote = new Map(),
        replies = calls.map(([t]) => [t, Math.round(90 + R2() ** 3 * 2600)])
      for (const [t, n] of replies) wrote.set(Math.floor(t / MIN), (wrote.get(Math.floor(t / MIN)) ?? 0) + n)
      for (const [m, n] of wrote)
        db.run(
          'insert into tokens (agent_id, minute, model, out, input, written, read) values (?, ?, ?, ?, ?, ?, ?)',
          id,
          m,
          model,
          n,
          40,
          n * 4,
          n * 60,
        )
      db.run('update agent set counted = 1 where id = ?', id)
      if (going) {
        db.run('insert into live_agent values (?, ?, ?)', id, id.split('/')[0], now)
        db.run('insert into live_turn values (?, ?, null)', id, a)
        for (let t = Math.max(a, now - 11 * MIN); t < now + 4 * MIN; t += between2(4, 40) * 1000)
          db.run(
            'insert or replace into live_reply values (?, ?, ?, ?, 0)',
            id,
            `${id}:${Math.round(t)}`,
            Math.round(t),
            Math.round(120 + R2() ** 2 * 2400),
          )
      }
      // what its steps come to, by ten minutes: some kinds of work write more than others, and some write nothing
      const much = R3() < (row.role === 'review' || row.role === 'audit' ? 0.25 : 0.9) ? 4 + R3() ** 3 * 90 : 0,
        came = new Map(),
        put3 = (step) => came.get(step) ?? came.set(step, { steps: 0, failed: 0, tests: 0, added: 0 }).get(step)
      for (const [t, band] of calls) {
        const step = Math.floor(t / 600000),
          c = put3(step)
        c.steps++
        if (R3() < 0.04) c.failed++
        if (band === 'tests') c.tests++
        if (band !== 'edit' || !much) continue
        c.added += Math.round(1 + R3() * much)
        db.run(
          'insert or ignore into touched (agent_id, step, file) values (?, ?, ?)',
          id,
          step,
          `src/part-${Math.floor(R3() * 60)}.ts`,
        )
      }
      for (const [step, c] of came)
        db.run(
          'insert into tally (agent_id, step, steps, failed, tests, added) values (?, ?, ?, ?, ?, ?)',
          id,
          step,
          c.steps,
          c.failed,
          c.tests,
          c.added,
        )
      if (usd > 0) {
        const n = Math.max(1, Math.ceil((b - a) / 600000))
        for (let i = 0; i < n; i++)
          db.run(
            'insert or replace into spend (agent_id, step, role, model, usd) values (?, ?, ?, ?, ?)',
            id.split('/')[0],
            Math.floor(a / 600000) + i,
            role,
            row.model ?? 'sonnet-5-6',
            usd / n,
          )
      }
      if (!steps) return calls
      let idx = 0
      const put = (at, kind, text, data = null, ms = 0) =>
        db.run(
          'insert into step (agent_id, idx, at, ms, kind, text, data) values (?, ?, ?, ?, ?, ?, ?)',
          id,
          idx++,
          Math.round(at),
          ms,
          kind,
          text,
          data && JSON.stringify(data),
        )
      if (row.kind !== 'agent') put(a, 'ask', typeof steps === 'string' ? steps : pick(ASKS))
      for (const [t, band, ms] of calls) {
        const last = going && t === calls.at(-1)[0]
        if (band === 'read') put(t, 'read', null, { files: [pick(FILES)] }, ms)
        else if (band === 'edit') {
          const made = R() < 0.15
          put(
            t,
            'edit',
            null,
            {
              file: pick(FILES),
              added: int(1, made ? 120 : 30),
              removed: made ? 0 : int(0, 14),
              ...(made ? { created: true } : null),
            },
            ms,
          )
        } else if (band === 'shell')
          R() < 0.12
            ? put(t, 'commit', pick(COMMITS), null, ms)
            : put(t, 'shell', pick(SHELL), last ? { running: true } : null, ms)
        else if (band === 'tests')
          put(t, 'tests', pick(TESTS), R() < 0.2 ? { failed: true } : last ? { running: true } : null, ms)
        else put(t, 'say', pick(SAYS))
        if (row.kind !== 'agent' && R() < 0.04) put(t + 20000, 'ask', pick(ASKS))
      }
      db.run('update agent set steps = ? where id = ?', idx, id)
      return calls
    }

    // ── fleets: features through audit · plan · build · (a stop, then fixes) · walk · ship ──
    const KIND_ROLE = {
      implement: 'implement',
      'task-review': 'review',
      'final-review': 'review',
      fix: 'fix',
      audit: 'audit',
      walk: 'walk',
      plan: 'other',
    }
    function feature(project, name, t0, { state = 'landed', stopAfter = null } = {}) {
      const p = pid(project),
        fid = `${p}/${name}`,
        tasks = int(4, 12),
        runs = [],
        model = pick(MODELS.slice(0, 2))
      let t = t0,
        nb = 0,
        nw = 0,
        cost = 0,
        parks = 0,
        fix = 0
      // its runs point at it: the rest is filled in below, once they are known
      db.put('feature', { id: fid, project_id: p, name }, { log: false })
      const stops = []
      const run = (lane, stage, mins, open = false) => {
        const n = lane === 'build' ? ++nb : ++nw,
          a = Math.round(t),
          b = open ? null : Math.round(a + mins * MIN),
          usd = +(between(0.04, 0.12) * mins).toFixed(2),
          id = `${fid}#${lane}#${n}`
        runs.push({ id, lane, stage, n, a, b, open, usd })
        cost += usd
        db.put(
          'run',
          {
            id,
            feature_id: fid,
            project_id: p,
            n,
            lane,
            stage,
            a,
            b,
            open,
            turns: int(8, 60),
            cost_usd: usd,
            tokens: { in: int(50, 400), out: int(20000, 260000), cache: int(400000, 7000000) },
          },
          { log: false },
        )
        // what the run sent out, and the transcript it left: the orchestrator and an agent for each dispatch
        const end = b ?? now,
          top = uid(),
          kinds =
            stage === 'build'
              ? Array.from({ length: Math.min(tasks, Math.max(2, Math.floor((end - a) / (9 * MIN)))) }, (_, i) => [
                  ['implement', `T${i + 1}`],
                  ['task-review', `T${i + 1}`],
                ])
                  .flat()
                  .concat(R() < 0.6 ? [['fix', `T${int(1, tasks)}`]] : [], open ? [] : [['final-review', null]])
              : stage === 'fixes'
                ? [
                    ['fix', `T${int(1, tasks)}`],
                    ['task-review', null],
                  ]
                : stage === 'audit'
                  ? [
                      ['audit', null],
                      ['audit', null],
                    ]
                  : stage === 'walk'
                    ? [['walk', null]]
                    : stage === 'plan'
                      ? [['plan', null]]
                      : []
        work(
          top,
          {
            project_id: p,
            feature: name,
            kind: 'run',
            role: 'orchestrator',
            model,
            fleet: true,
            named: name,
            priced: 1,
          },
          a,
          end,
          { rate: 0.5, steps: `/builder:resume --path docs/features/${name}`, usd: usd * 0.35, going: open },
        )
        const slot = (end - a - 2 * MIN) / Math.max(1, kinds.length)
        kinds.forEach(([kind, task], i) => {
          const ka = a + MIN + i * slot,
            kb = open && i === kinds.length - 1 ? end : Math.min(end, ka + slot * between(0.7, 0.98)),
            what = `${kind === 'implement' ? 'Implement' : kind === 'fix' ? 'Fix' : kind === 'audit' ? 'Audit sweep' : kind === 'walk' ? 'Walk the feature' : kind === 'plan' ? 'Draft the plan' : 'Review'}${task ? ` ${task}` : ''}`
          const c = work(
            `${top}/agent-${i.toString(16).padStart(6, '0')}`,
            {
              project_id: p,
              feature: name,
              parent_id: top,
              kind: 'agent',
              role: KIND_ROLE[kind] ?? 'other',
              task,
              what,
              model: kind === 'implement' || kind === 'fix' ? 'sonnet-5-6' : pick(MODELS),
              fleet: true,
              named: name,
            },
            ka,
            kb,
            {
              rate: 1.6,
              steps: true,
              usd: (usd * 0.65) / kinds.length,
              role: KIND_ROLE[kind] ?? 'other',
              going: open && i === kinds.length - 1,
            },
          )
          db.run(
            'insert into dispatch (run_id, idx, kind, task, ms, model, description, tool_uses, test_runs) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            id,
            i,
            kind,
            task,
            Math.round(kb - ka),
            'sonnet-5-6',
            what,
            c.length,
            c.filter((x) => x[1] === 'tests').length,
          )
          db.run(
            'insert into step (agent_id, idx, at, ms, kind, text, data) values (?, (select coalesce(max(idx), -1) + 1 from step where agent_id = ?), ?, ?, ?, ?, ?)',
            top,
            top,
            Math.round(ka),
            Math.round(kb - ka),
            'agent',
            what,
            JSON.stringify({
              sub: 'general-purpose',
              agent: `${top}/agent-${i.toString(16).padStart(6, '0')}`,
              ...(open && i === kinds.length - 1 ? { running: true } : null),
            }),
          )
        })
        db.run('update agent set steps = (select count(*) from step where agent_id = ?) where id = ?', top, top)
        if (!open) t = b + between(0.3, 2) * MIN
        return { a, b }
      }
      const stop = (status, wait) => {
        const i = int(0, WHY.length - 1)
        stops.push({ at: t, status, why: WHY[i], next: NEXT[i] })
        parks++
        t += wait
      }
      run('build', 'audit', between(8, 18))
      run('build', 'plan', between(20, 40))
      const stages = {}
      if (state === 'building') run('build', 'build', 0, true)
      else {
        run('build', 'build', between(50, 170))
        if (stopAfter === 'build' || R() < 0.7) {
          stop(
            R() < 0.3 ? 'failed' : 'parked',
            state === 'waiting' && stopAfter === 'build' ? 0 : between(6, 300) * MIN,
          )
        }
        if (!(state === 'waiting' && stopAfter === 'build')) {
          if (parks) {
            run('build', 'fixes', between(15, 40))
            fix = int(1, 4)
          }
          run('walk', 'walk', between(12, 35))
          if (state === 'waiting') stop(R() < 0.5 ? 'failed' : 'parked', 0)
          else {
            if (R() < 0.4) {
              stop('parked', between(10, 900) * MIN)
              run('walk', 'walk', between(8, 20))
            }
            run('build', 'ship', between(3, 7))
          }
        }
      }
      for (const r of runs) if (!r.open) stages[r.stage] = (stages[r.stage] ?? 0) + (r.b - r.a)
      const open = state !== 'landed',
        last = runs.at(-1),
        pct = state === 'building' ? Math.round(between(30, 70)) : null
      db.put(
        'feature',
        {
          id: fid,
          project_id: p,
          name,
          open,
          status: state === 'landed' ? 'landed' : state === 'building' ? 'building' : stops.at(-1).status,
          picked_up: Math.round(t0),
          landed_at: open ? null : last.b + MIN,
          size: { tasks, phases: int(2, 6), apps: int(1, 2) },
          cost_usd: +cost.toFixed(2),
          fix_rounds: fix,
          parks,
          walk: open ? [] : ['pass'],
          extra: open
            ? { tests: null, verify: null, stages: null }
            : { tests: `${int(40, 400)} passing`, verify: 'READY', stages },
          pct,
          label: pct == null ? null : `${Math.round((pct / 100) * tasks)}/${tasks} tasks · build`,
        },
        { log: false },
      )
      if (pct != null)
        for (let at = last.a + 3 * MIN, v = 2; at < now; at += 4 * MIN, v = Math.min(pct, v + between(1, 6)))
          db.run(
            'insert into progress (feature_id, at, pct, label) values (?, ?, ?, ?)',
            fid,
            Math.round(at),
            Math.round(v),
            'build',
          )
      stops.forEach((s, i) =>
        db.put('stop', { id: `${fid}!${i}`, project_id: p, feature: name, ...s, at: Math.round(s.at) }, { log: false }),
      )
      return last.b ?? now
    }
    /** one fleet run: its features started a few minutes apart */
    const fleetRun = (project, names, t0, states = {}) =>
      names.forEach((name, i) =>
        feature(project, name, states[name]?.at ?? t0 + i * between(2, 9) * MIN, states[name] ?? {}),
      )

    const S = FEATURES.shop,
      B = FEATURES.billing
    ;[
      [0, 3, 30],
      [3, 5, 24],
      [5, 7, 20],
      [7, 10, 15],
      [10, 12, 11],
      [12, 14, 6.5],
      [14, 15, 2.4],
    ].forEach(([i, j, days]) => fleetRun('shop', S.slice(i, j), now - days * DAY))
    fleetRun('shop', S.slice(15, 19), now - 6 * HOUR, {
      [S[15]]: { at: now - 6 * HOUR },
      [S[16]]: { state: 'building', at: now - 3.4 * HOUR },
      [S[17]]: { state: 'building', at: now - 1.2 * HOUR },
      [S[18]]: { state: 'waiting', stopAfter: 'build', at: now - 4.6 * HOUR },
    }) // running now, one of its features waiting on someone
    fleetRun('billing', B.slice(0, 3), now - 9 * DAY)
    fleetRun('billing', B.slice(3, 6), now - 30 * HOUR, {
      [B[4]]: { state: 'waiting' },
      [B[5]]: { state: 'waiting', stopAfter: 'build' },
    }) // ended with two left waiting
    fleetRun('blog', FEATURES.blog.slice(0, 2), now - 16 * DAY)
    fleetRun('blog', FEATURES.blog.slice(2, 4), now - 5 * DAY)
    fleetRun('mobile', FEATURES.mobile, now - 7 * DAY)
    for (const name of ['shop', 'billing', 'blog', 'mobile']) {
      derive(db, new Projects(db), pid(name), now)
      link(db, pid(name), now)
    }

    // ── everyday work: sessions somebody ran, and headless agent runs, over the last weeks ──
    for (let d = 34; d >= 0; d--) {
      const day = now - d * DAY,
        busy = [0, 6].includes(new Date(day).getDay()) ? 0.35 : 1
      for (let k = 0, n = Math.round(between(2, 7) * busy); k < n; k++) {
        const project = pick(PROJECTS),
          a = day - between(0, 10) * HOUR,
          b = Math.min(now - 12 * MIN, a + between(6, 150) * MIN),
          recent = d < 3
        if (b <= a) continue
        const run = R() < 0.25,
          sid = uid()
        work(
          sid,
          {
            project_id: pid(project),
            kind: run ? 'run' : 'session',
            title: pick(TITLES),
            model: pick(MODELS),
            priced: recent ? 1 : null,
          },
          a,
          b,
          { rate: between(0.5, 1.6), steps: recent, usd: recent ? between(0.4, 9) : 0 },
        )
        if (recent && R() < 0.6)
          for (let i = 0, m = int(1, 4); i < m; i++) {
            const ka = between(a, b - 4 * MIN),
              kb = Math.min(b, ka + between(2, 14) * MIN),
              id = `${sid}/agent-${i.toString(16).padStart(6, '0')}`,
              what = pick(['Search the codebase', 'Review the change', 'Check the docs', 'Find where it is used'])
            work(
              id,
              { project_id: pid(project), parent_id: sid, kind: 'agent', role: 'other', what, model: 'haiku-5-5' },
              ka,
              kb,
              { rate: 2, steps: true },
            )
            db.run(
              'insert into step (agent_id, idx, at, ms, kind, text, data) values (?, (select max(idx) + 1 from step where agent_id = ?), ?, ?, ?, ?, ?)',
              sid,
              sid,
              Math.round(ka),
              Math.round(kb - ka),
              'agent',
              what,
              JSON.stringify({ sub: 'Explore', agent: id }),
            )
          }
        db.run(
          'update agent set steps = (select count(*) from step where agent_id = ?) where id = ? and steps is not null',
          sid,
          sid,
        )
      }
    }
    // going right now: two sessions and an agent run
    for (const [project, kind, mins, title] of /** @type {[string, string, number, string][]} */ ([
      ['shop', 'session', 95, 'Add a running total to the cart'],
      ['docs', 'session', 22, 'Rewrite the getting-started page'],
      ['mobile', 'run', 9, 'Nightly dependency check'],
    ]))
      work(
        uid(),
        { project_id: pid(project), kind, title, model: pick(MODELS), priced: 1 },
        now - mins * MIN,
        now - 20000,
        { rate: 1.3, steps: true, usd: mins * 0.05, going: true },
      )
  })
  return db
}
