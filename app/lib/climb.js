// How full a feature is over time, 0 to 1, and which landed features its estimates are from — shared by the views that
// show how far a feature is (Fleet run, Running now), so they agree on it.
import { INK } from './palette.js'
import { KIND, LANE } from './fleet.js'
import { place, goOn } from './forecast.js'

// How full a feature is, 0 to 1, over time. It only ever climbs or holds: an implement step climbs, a review
// or a fix round holds level, waiting holds level. The share each stage gets is a drawing choice, not a record.
export const WT = { audit: 0.06, plan: 0.1, build: 0.62, walk: 0.14, fixes: 0.03, ship: 0.05 }
const implMin = (r) => r.disp.filter((d) => d.k === 'implement').reduce((n, d) => n + (d.b - d.a), 0)

/**
 * Gives a labelled feature its climb, changing it in place. As given, its times are in ms; after, they are minutes from
 * A (ms), and segs says how full it is over each stretch of them. A run still open goes three minutes past where it was
 * read, and an open feature's b is `end`, a minute later than any on show. off: the stretches the monitor was not
 * running, in ms.
 */
export function climb(f, { A, end, off = [] }) {
  for (const r of f.runs) if (r.open) r.b += 3 * 60000
  place(f, A, 60000)
  if (f.open) f.b = end // not merged: no moment on show is after its merge
  const size = (r) => (r.label === 'build' ? implMin(r) : r.b - r.a) || 1e-6,
    sum = {}
  f.runs.forEach((r) => (sum[r.label] = (sum[r.label] ?? 0) + size(r)))
  const total = f.open
    ? WT.audit + WT.plan + WT.build + WT.walk + WT.ship
    : Object.keys(sum).reduce((n, l) => n + WT[l], 0) // in flight: the stages still to come keep their share
  let lv = 0,
    t = f.a
  f.segs = []
  const seg = (a, b, rise, o) => {
    if (b > a) f.segs.push({ a, b, p0: lv, p1: (lv += rise), ...o })
  }
  f.runs.forEach((r, j) => {
    const share = (WT[r.label] / total) * (size(r) / sum[r.label]),
      side = r.disp.some((d) => d.row > 0)
    seg(t, r.a, 0, { c: null })
    const cuts = [
      ...new Set(
        [r.a, ...(side ? [] : r.disp.flatMap((d) => [d.a, d.b])), r.b].map((v) => Math.min(Math.max(v, r.a), r.b)),
      ),
    ].sort((p, n) => p - n)
    for (let k = 0; k < cuts.length - 1; k++) {
      const u = cuts[k],
        v = cuts[k + 1],
        n = side ? -1 : r.disp.findIndex((d) => (u + v) / 2 >= d.a && (u + v) / 2 < d.b),
        d = r.disp[n]
      const rise =
        r.label === 'build'
          ? d?.k === 'implement'
            ? (share * (v - u)) / implMin(r)
            : 0
          : (share * (v - u)) / (r.b - r.a)
      seg(u, v, rise, {
        c: d ? (KIND[d.k] ?? INK.dim) : side ? KIND.audit : (LANE[r.lane] ?? LANE.build),
        soft: !d && !side,
        j,
        n,
        d,
      })
    }
    t = Math.max(t, r.b)
  })
  seg(t, f.b, 0, { c: null })
  // in flight: how full it is now is what the fleet itself says (its own percentage, read with the records), and the
  // climb to there keeps the shape the runs gave it; with no such reading, the stages' shares stand
  const full = f.open ? (f.progress && lv > 0 ? lv / (f.progress.pct / 100 || 0.01) : 1) : lv || 1
  f.segs.forEach((g) => {
    g.p0 /= full
    g.p1 /= full
  })
  goOn(f)
  const going = f.runs.findIndex((r) => r.open),
    rest = f.segs.at(-1)
  if (going >= 0 && rest?.b === f.b)
    Object.assign(rest, { c: LANE[f.runs[going].lane] ?? LANE.build, soft: true, j: going, n: -1 })
  // And where the monitor has kept the fleet's own readings of it (each time the percentage moved while the monitor
  // was running), the climb from the first reading on is the recorded one: level until a reading, then up to it.
  // Before the first reading the shape the runs gave stands, brought to meet it. A stretch the monitor was not
  // running for is not known, and is drawn without a colour.
  const R = f.open
    ? (f.readings ?? [])
        .map(([ms, pct]) => [(ms - A) / 60000, Math.min(1, pct / 100)])
        .filter(([t]) => t > f.a && t < f.b)
    : []
  if (R.length) {
    const [t1, p1] = R[0],
      cut = f.segs.findIndex((g) => g.b > t1),
      was = (() => {
        const g = f.segs[cut]
        return g ? g.p0 + ((g.p1 - g.p0) * (t1 - g.a)) / (g.b - g.a) : (f.segs.at(-1)?.p1 ?? 0)
      })()
    const kept = (cut < 0 ? f.segs : f.segs.slice(0, cut + 1)).map((g) => ({ ...g }))
    if (cut >= 0) {
      kept[cut].b = t1
      kept[cut].p1 = was
      if (kept[cut].b <= kept[cut].a) kept.pop()
    }
    const k = was > 0 ? p1 / was : 0
    kept.forEach((g) => {
      g.p0 *= k
      g.p1 *= k
    })
    // From the first reading on, the level is the recorded one; who was working — and so the colour, and each task's
    // title — still comes from the runs, so the line is cut wherever an agent started or stopped.
    const RISE = 0.25,
      // a reading is a step: drawn as a rise over its last quarter minute
      unwatched = (a, b) => off.some(([x, y]) => (x - A) / 60000 < b && (y - A) / 60000 > a)
    const ups = R.map(([t], i) => (R[i + 1] ? Math.max(t, R[i + 1][0] - RISE) : Infinity))
    const levR = (t) => {
      let i = R.findLastIndex(([a]) => a <= t)
      if (i < 0) i = 0
      const nx = R[i + 1]
      return !nx || t <= ups[i] ? R[i][1] : R[i][1] + ((nx[1] - R[i][1]) * (t - ups[i])) / (nx[0] - ups[i] || 1)
    }
    const inside = (v) => v > t1 && v < f.b
    const cuts = [
      ...new Set(
        [
          t1,
          ...R.map(([t]) => t),
          ...ups,
          ...off.flat().map((ms) => (ms - A) / 60000),
          ...f.runs.flatMap((r) => [
            r.a,
            r.b,
            ...(r.disp.some((d) => d.row > 0) ? [] : r.disp.flatMap((d) => [d.a, d.b])),
          ]),
          f.b,
        ].filter((v) => v === t1 || v === f.b || inside(v)),
      ),
    ].sort((p, n) => p - n)
    for (let i = 0; i < cuts.length - 1; i++) {
      const u = cuts[i],
        v = cuts[i + 1],
        mid = Math.min((u + v) / 2, u + 1e6),
        j = f.runs.findIndex((r) => mid >= r.a && mid < r.b),
        r = f.runs[j],
        side = r?.disp.some((d) => d.row > 0)
      const n = !r || side ? -1 : r.disp.findIndex((d) => mid >= d.a && mid < d.b),
        d = r?.disp[n]
      kept.push({
        a: u,
        b: v,
        p0: levR(u),
        p1: levR(v),
        c: unwatched(u, v) || !r ? null : d ? (KIND[d.k] ?? INK.dim) : side ? KIND.audit : (LANE[r.lane] ?? LANE.build),
        soft: !d && !side,
        j,
        n,
        d,
        recorded: true,
      })
    }
    f.segs = kept
  }
}

/** how full a climbed feature is at minute T */
export const levelAt = (f, T) => {
  if (T >= f.b) return 1
  const g = f.segs.find((g) => T >= g.a && T < g.b)
  return g ? g.p0 + ((g.p1 - g.p0) * (T - g.a)) / (g.b - g.a) : 0
}

const GAP = 20 * 60000
/**
 * The landed features one feature's estimates are from, out of its project's (times in ms, as the feed has them): those
 * that had landed when the fleet run it is in began or, with fewer than five of those, all the landed ones outside that
 * run. A fleet run is a stretch of features, each beginning within twenty minutes of the latest end before it.
 */
export function pastOf(feats, f) {
  let run = [],
    end = -Infinity
  for (const x of [...feats].sort((p, q) => p.a - q.a)) {
    if (x.a > end + GAP) {
      if (run.includes(f)) break
      run = []
    }
    run.push(x)
    end = Math.max(end, x.b)
  }
  const start = run[0].a,
    landed = feats.filter((x) => !x.open),
    before = landed.filter((x) => x.b <= start)
  return before.length >= 5 ? before : landed.filter((x) => !run.includes(x))
}
