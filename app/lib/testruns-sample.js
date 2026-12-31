// Made-up test runs, as many as are asked for: what the catalog puts in place of the sample records to see how a view
// of them bears a few, or a lot. Each goes round by itself for ever — asked for, tested step by step, over, and asked
// for again — so there are always so many, always some on the move, and at the same moment always the same ones.
//   testRuns(n, now) → a state of the feed `tests` (lib/feeds.js)
const PROJECTS = ['shop', 'billing', 'blog', 'mobile', 'docs'],
  FEATURES = ['price-history', 'tax-rates', 'tag-pages', 'offline-queue', 'search-box', 'saved-carts', 'rss-feed', 'gift-cards', 'store-locator', 'dark-mode', 'order-notes'], // prettier-ignore
  KINDS = ['commit', 'phase', 'commit', 'merge']
// [step, seconds]: what there is in a round, and how it ends
const ROUTES = [
  ['green', 'queued 9', 'preparing 6', 'checks 12', 'suites 21', 'result 16'],
  ['green', 'queued 14', 'preparing 5', 'checks 9', 'judging 7', 'checks 8', 'suites 17', 'result 12'],
  ['red', 'queued 6', 'preparing 7', 'checks 10', 'suites 13', 'judging 9', 'tracing 15', 'result 18'],
  ['green', 'queued 12', 'preparing 6', 'checks 7', 'queued 10', 'preparing 5', 'checks 12', 'suites 15', 'result 11'],
  ['conflict', 'queued 17', 'preparing 8', 'result 14'],
  ['green', 'queued 8', 'preparing 6', 'suites 24', 'judging 6', 'suites 14', 'result 13'],
  ['green', 'queued 11', 'result 9'],
].map(([end, ...steps]) => ({
  end,
  steps: steps.map((s) => ({ step: s.split(' ')[0], secs: +s.split(' ')[1] })),
  long: steps.reduce((n, s) => n + +s.split(' ')[1], 0),
}))

function one(i, now) {
  const { end, steps, long } = ROUTES[(i * 5) % ROUTES.length],
    t = now / 1000 + i * 17.3,
    turn = Math.floor(t / long),
    asked = now - (t - turn * long) * 1000,
    path = []
  let at = asked
  for (const s of steps) {
    if (at > now) break
    path.push({ step: s.step, at: Math.round(at) })
    at += s.secs * 1000
  }
  const { step, at: since } = path.at(-1),
    over = step === 'result',
    runs = !over && step !== 'queued'
  return {
    id: `made-${i}-${turn}`,
    projectId: `sample-${PROJECTS[i % 5]}`,
    project: PROJECTS[i % 5],
    feature: FEATURES[i % FEATURES.length] + (i < FEATURES.length ? '' : `-${Math.floor(i / FEATURES.length) + 1}`),
    kind: KINDS[i % 4],
    sha: (0x1000000 + ((i * 7919 + turn * 104729) % 0xffffff)).toString(16),
    target: 'main',
    step,
    since,
    asked: path[0].at,
    path,
    command: runs ? { name: step === 'checks' ? 'lint' : 'unit', app: null, n: 1, of: 2, at: since, limit: 900000 } : null, // prettier-ignore
    wait: step === 'queued' ? 'slot' : null,
    after: null,
    folds: 0,
    stopped: false,
    result: over ? end : null,
    landed: false,
    failed: over && end === 'red' ? 1 : 0,
    broke: over && end === 'red' ? [{ name: 'it adds up', by: 'a41c09e' }] : [],
    why: over && end === 'conflict' ? 'conflict in src/total.ts' : null,
  }
}
export function testRuns(n, now) {
  const runs = Array.from({ length: n }, (_, i) => one(i, now)).sort((a, b) => a.asked - b.asked)
  return {
    now,
    runs,
    today: { green: 41, red: 6, other: 2 },
    last: { feature: 'price-history', project: 'shop', result: 'green', at: now - 540000 },
  }
}
