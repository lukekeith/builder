// Made-up test runs for the sample records (sample.mjs): six minutes of testing that go round for ever, as the test
// service would have written them, so that a view of them always has something moving. There is one of each kind of
// thing in it: a clean run, one that is judged and carries on, a failure that is traced to its commit, a merge that
// waits for another, a conflict, one folded into another, one sent back to the queue, one cancelled, and one from a
// service that does not say its step.
//
//   sampleTests(ids, now)   ids: { shop, billing, … } → what testruns/tests.mjs viewOf takes
const ROUND = 360

/** seconds into the round, and what it began then; more: about the command · end: how it ended */
const RUNS = [
  { p: 'shop', f: 'price-history', tier: 'merge', asked: 0, go: [[8, 'preparing'], [22, 'checks', 'types', 'web', 1, 3], [40, 'checks', 'lint', 'web', 2, 3], [52, 'judging', 'lint', 'web'], [70, 'checks', 'build', 'web', 3, 3], [92, 'suites', 'unit', 'api', 1, 2], [128, 'judging', 'unit', 'api'], [150, 'suites', 'web', 'web', 2, 2]], end: [205, 'green', { landed: 'x' }] }, // prettier-ignore
  { p: 'shop', f: 'order-tracking', tier: 'merge', asked: 30, go: [[210, 'preparing']], end: [228, 'conflict', { files: ['src/cart/total.ts'] }] }, // prettier-ignore
  { p: 'billing', f: 'tax-rates', tier: 'phase', asked: 12, go: [[16, 'preparing'], [30, 'checks', 'types', 'api', 1, 2], [48, 'checks', 'lint', 'api', 2, 2], [60, 'suites', 'unit', 'api', 1, 1]], end: [124, 'green'] }, // prettier-ignore
  { p: 'blog', f: 'tag-pages', tier: 'commit', asked: 40, commits: 4, go: [[44, 'preparing'], [54, 'checks', 'types', null, 1, 1], [70, 'suites', 'unit', null, 1, 1], [104, 'judging', 'unit'], [132, 'tracing', 'a41c09e', null, 1, 4], [158, 'tracing', '7be2d10', null, 2, 4]], end: [186, 'red', { regressions: [{ name: 'a tag with no posts has a page', introducedBy: '7be2d10c55' }] }] }, // prettier-ignore
  { p: 'billing', f: 'dunning-emails', tier: 'commit', asked: 90, into: [118, 5], end: [214, 'green'] },
  { p: 'billing', f: 'dunning-emails', tier: 'commit', asked: 112, folds: 118, go: [[130, 'preparing'], [142, 'checks', 'types', 'api', 1, 2], [160, 'checks', 'lint', 'api', 2, 2], [172, 'suites', 'unit', 'api', 1, 1]], end: [214, 'green'] }, // prettier-ignore
  { p: 'mobile', f: 'offline-queue', tier: 'phase', asked: 140, go: [[146, 'preparing'], [160, 'checks', 'types', null, 1, 1], [178, 'queued'], [226, 'preparing'], [240, 'checks', 'types', null, 1, 1], [258, 'suites', 'unit', null, 1, 1]], end: [316, 'green'] }, // prettier-ignore
  { p: 'shop', f: 'store-locator', tier: 'commit', asked: 176, go: [[182, 'preparing'], [196, 'checks', 'types', 'web', 1, 3]], end: [232, 'cancelled'] }, // prettier-ignore
  { p: 'docs', f: 'search-box', tier: 'commit', asked: 60, blind: true, go: [[66, 'preparing']], end: [190, 'env-broken', { broken: [{ reason: 'unit timed out after 15m' }] }] }, // prettier-ignore
  { p: 'shop', f: 'guest-checkout', tier: 'phase', asked: 236, go: [[242, 'preparing'], [256, 'checks', 'types', 'web', 1, 3], [272, 'checks', 'lint', 'web', 2, 3], [282, 'checks', 'build', 'web', 3, 3], [300, 'suites', 'unit', 'api', 1, 2]], end: [348, 'green'] }, // prettier-ignore
  { p: 'blog', f: 'rss-feed', tier: 'commit', asked: 268, go: [], end: [276, 'green', { why: 'only documents changed' }] }, // prettier-ignore
]

export function sampleTests(ids, now) {
  const turn = Math.floor(now / 1000 / ROUND),
    out = new Map()
  for (const k of [turn - 1, turn]) {
    const start = k * ROUND * 1000,
      at = (s) => start + s * 1000,
      name = (i) => `${k.toString(36)}-${i}`
    for (const [i, r] of RUNS.entries()) {
      if (!ids[r.p] || at(r.asked) > now) continue
      const p = out.get(r.p) ?? { id: ids[r.p], name: r.p, up: true, requests: [], running: new Map() }
      out.set(r.p, p)
      const done = at(r.end[0]) <= now,
        folded = r.into && at(r.into[0]) <= now
      let steps = (r.go ?? [])
        .filter(([s]) => at(s) <= now)
        .map(([s, step, title, app, n, of]) => ({ step, at: at(s), name: title, app, n, of }))
      const again = steps.findLastIndex((s) => s.step === 'queued')
      steps = steps.slice(again + 1) // sent back to wait, it starts from nothing
      const status = r.end[1],
        more = /** @type {any} */ (r.end[2])
      p.requests.push({
        id: name(i),
        state: done ? 'done' : folded ? 'folded' : steps.length ? 'running' : 'queued',
        tier: r.tier,
        branch: `builder/${r.f}`,
        sha: `${(i * 7919 + 40503).toString(16)}c0de${k.toString(16)}`,
        target: 'main',
        createdAt: at(r.asked),
        startedAt: steps[0]?.at,
        doneAt: done ? at(r.end[0]) : undefined,
        foldedInto: folded ? name(r.into[1]) : undefined,
        folds: r.folds && at(r.folds) <= now ? 1 : 0,
        steps: done && !r.blind ? steps : undefined,
        verdict: done
          ? {
              status,
              landed: !!more?.landed,
              failed: more?.regressions?.length ?? 0,
              broke: (more?.regressions ?? []).map((g) => ({ name: g.name, by: g.introducedBy })),
              why: more?.broken?.[0].reason ?? (more?.files ? `conflict in ${more.files[0]}` : (more?.why ?? null)),
            }
          : undefined,
      })
      if (steps.length && !done && !r.blind) p.running.set(name(i), { limitMs: 60000, steps })
    }
  }
  return [...out.values()]
}
