// What a fleet could know about the rest of a feature at a given moment — shared by the views that draw
// a future (16 · Fleet run, 06 · Spend ridges), so they agree on it.
//   · the stages still to come are certain: audit → plan → build → walk → ship
//   · how many tasks the build has is known once the plan is written
//   · every length is an estimate: the median of features that landed earlier
//   · fix rounds, repeat walks and parks cannot be known ahead; only how long the stretch after the first
//     walk usually takes in all
// Times are in whatever unit the caller works in (Fleet run: minutes, Spend ridges: hours): `per` is that unit in ms.
export const ORDER = ['audit', 'plan', 'build', 'walk', 'ship']

/** what each run was for is not recorded; it follows from what the run dispatched and where it sits */
export const label = (f) => {
  const first = f.runs.findIndex((r) => r.disp.some((d) => d.k === 'implement')),
    lastWalk = f.runs.findLastIndex((r) => r.lane === 'walk')
  f.runs.forEach((r, i) => {
    r.label =
      r.lane === 'walk'
        ? 'walk'
        : r.disp.some((d) => d.k === 'implement')
          ? 'build'
          : r.disp.some((d) => d.k === 'audit')
            ? 'audit'
            : first < 0 || i < first
              ? 'plan'
              : i === f.runs.length - 1 && lastWalk >= 0
                ? 'ship'
                : 'fixes'
  })
  // the run going now has no dispatches on record yet (they are written when it ends): what stage it is in is what the
  // fleet's own progress reading says, where there is one ('build 2/9' → build)
  const now = f.runs.find((r) => r.open),
    said = /^(audit|plan|build|walk)\b/.exec(f.progress?.label ?? '')?.[1]
  if (now && said) now.label = said
}

import { median } from './num.js'
const spread = (a) => {
  const s = a.filter((x) => x > 0).sort((p, n) => p - n)
  return s.length > 3 ? (s[Math.floor(s.length * 0.75)] - s[Math.floor(s.length * 0.25)]) / 2 : median(a) * 0.5
}
export const walk1 = (f) => f.runs.find((r) => r.lane === 'walk')

/** how long each stage usually takes, from labelled features still in milliseconds (before place) */
export function estimates(HIST, per) {
  const M = 60000 / per,
    len = (f, l) => f.runs.filter((r) => r.label === l).reduce((n, r) => n + (r.b - r.a) / per, 0),
    lastBuild = (f) => f.runs.findLast((r) => r.label === 'build')
  const perTask = HIST.filter((f) => f.size?.tasks).map((f) => len(f, 'build') / f.size.tasks),
    after = HIST.map((f) => (walk1(f) ? (f.b - walk1(f).b) / per : 0))
  return {
    audit: median(HIST.map((f) => len(f, 'audit'))) || 5 * M,
    plan: median(HIST.map((f) => len(f, 'plan'))) || 10 * M,
    build: median(HIST.map((f) => len(f, 'build'))) || 120 * M,
    ship: M,
    perTask: median(perTask) || 10 * M,
    walk: median(HIST.map((f) => (walk1(f) ? (walk1(f).b - walk1(f).a) / per : 0))) || 15 * M,
    toWalk: median(HIST.map((f) => (walk1(f) && lastBuild(f) ? (walk1(f).a - lastBuild(f).b) / per : 0))) || M,
    afterWalk: median(after) || 10 * M,
    sdTask: spread(perTask),
    sdBuild: spread(HIST.map((f) => len(f, 'build'))),
    sdAfter: spread(after),
    least: 0.5 * M,
    wait: 3 * M, // the shortest a stage is drawn, and the least the stretch after a walk is given
  }
}

/**
 * move a labelled feature onto the caller's clock (units from A); dispatch starts are not recorded, so each is placed
 * in order inside its run
 */
export function place(f, A, per) {
  const U = (ms) => (ms - A) / per
  for (const r of f.runs) {
    r.a = U(r.a)
    r.b = U(r.b)
    const sum = r.disp.reduce((n, d) => n + d.ms, 0) / per,
      len = r.b - r.a,
      side = r.disp.length && r.disp.every((d) => d.k === 'audit')
    const gap = Math.max(0, len - sum) / (r.disp.length + 1),
      squeeze = sum > len ? len / sum : 1
    let t = r.a
    r.disp.forEach((d, j) => {
      // audits run side by side; everything else one after another
      const known = !side && d.at != null // a run still going: its agents are placed where they really started
      d.len = Math.min((d.ms / per) * (side || known ? 1 : squeeze), len)
      d.a = side ? r.a : known ? Math.max(r.a, U(d.at)) : (t += gap)
      d.b = d.a + d.len
      d.row = side ? j : 0
      if (!side) t = d.b
    })
  }
  f.a = U(f.a)
  f.b = U(f.b)
  // from here on the task count is known
  f.planned = f.runs.find((r) => r.label === 'plan')?.b ?? f.runs.find((r) => r.label === 'build')?.a ?? Infinity
}

/**
 * What could be said at T about the rest of placed feature f: the stages left, their estimated lengths, the merge.
 * t0: when a feature still in the queue is expected to be picked up. `after` is the stretch between the first
 * walk and the merge — sign-off, fixes and repeat walks, which cannot be told apart ahead of time.
 */
export function predict(f, T, EST, t0 = T) {
  const started = f.runs.filter((r) => r.a <= T),
    cur = started.find((r) => T < r.b),
    known = T >= f.planned && f.size?.tasks
  const reached = Math.max(-1, ...started.map((r) => (r.label === 'fixes' ? 3 : ORDER.indexOf(r.label))))
  const built = new Set(started.flatMap((r) => r.disp.filter((d) => d.k === 'implement' && d.b <= T).map((d) => d.t)))
      .size,
    left = known ? Math.max(f.size.tasks - built, 0) : null
  const segs = []
  let t = t0,
    sd = 0,
    after = null
  const add = (l, len, extra) => {
    segs.push({ label: l, lane: l === 'walk' ? 'walk' : 'build', a: t, b: (t += Math.max(len, EST.least)), ...extra })
  }
  if (cur) {
    const est =
      cur.label === 'build'
        ? known
          ? Math.max(left, 0.5) * EST.perTask
          : Math.max(EST.build - (T - cur.a), EST.build * 0.15)
        : Math.max((EST[cur.label] ?? EST.walk) - (T - cur.a), (EST[cur.label] ?? EST.walk) * 0.15)
    add(cur.label, est, { tasks: cur.label === 'build' ? left : undefined, cur: true })
    if (cur.label === 'build') sd = known ? EST.sdTask * Math.sqrt(Math.max(left, 1)) : EST.sdBuild
  }
  for (let s = reached + 1; s < ORDER.length; s++) {
    const l = ORDER[s]
    if (l === 'ship') continue
    if (l === 'walk') t += EST.toWalk
    if (l === 'build') {
      add(l, known ? f.size.tasks * EST.perTask : EST.build, { tasks: known ? f.size.tasks : null })
      sd = known ? EST.sdTask * Math.sqrt(f.size.tasks) : EST.sdBuild
    } else add(l, EST[l])
  }
  const w = started.find((r) => r.lane === 'walk'),
    walked = w && w.b <= T
  if (reached < 4) {
    after = [t, (t += walked ? Math.max(EST.afterWalk - (T - w.b), EST.wait) : EST.afterWalk)]
    sd = Math.hypot(sd, EST.sdAfter)
  }
  add('ship', EST.ship)
  return { segs, end: t, sd, after }
}

/**
 * a placed feature's run that is going now has no end yet: it goes on until the records say it ended. (Its b, as read,
 * is only when it was read.)
 */
export function goOn(f) {
  for (const r of f.runs) if (r.open) r.b = Math.max(r.b, f.b)
}

/**
 * the fleet's own word for where an in-flight feature stands: held, walking, awaiting walk … null where there is none
 */
export const standing = (f) => (f.open && f.status ? f.status.replaceAll('-', ' ') : null)

/** what a page drew of some features, as a string: when it is another, there is something to draw again */
export const stamp = (feats) =>
  feats
    .map(
      (f) =>
        `${f.name}:${f.open ? 1 : 0}:${f.status ?? ''}:${f.runs.filter((r) => r.open).length}:${f.progress?.pct ?? ''}:${f.size?.tasks ?? ''}:${f.runs.length}:${f.runs.reduce((n, r) => n + r.disp.length, 0)}`,
    )
    .join(',')

/**
 * What was going on in placed feature f at minute T: { run, d, word }. now: the live edge, and near how close to it
 * still counts as now (in the caller's unit: two minutes, in minutes). The fleet's status is
 * how things stand now and is not kept over time, so it is only said there; before that a gap between runs is
 * 'waiting'.
 */
export function doing(f, T, now, near = 2) {
  const run = f.runs.find((r) => T >= r.a && T < r.b),
    d = run?.disp.find((p) => T >= p.a && T < p.b),
    st = T >= now - near ? standing(f) : null
  return {
    run,
    d,
    word: run && st === 'walking' ? st : d ? `${d.k}${d.t ? ' · T' + d.t : ''}` : run ? run.label : (st ?? 'waiting'),
  }
}
