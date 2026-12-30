// Made-up KPIs for the mockups (scenes/25-kpis.js, scenes/26-focus.js): the catalog as the design has it
// (docs/specs/2026-12-29-kpi-panels-design.md) and a figure for every day of the last half year, the same each time.
// Nothing here is read from this machine: a KPI's real figure, where the monitor has one, takes its place (REAL, lib/kpi-real.js).
//
//   CATALOG            every KPI: { id, group, title, about, unit, good, how, comparable?, alert?, sub?, none? } — none: said in place of sub when there is no figure
//   SETS               ready-made lists for a panel: { overview, usage, quality, focus, compare, states }
//   figure(id, days)   { cur, prev, series } for the last `days` days against the `days` before — series: one value a day
//   focus(days, by)    [{ name, value, prev, parts: [{ name, value, prev }] }] — where the time (or spend, or commits) went
import { bucketsOf, daysSoFar, daysIn } from './buckets.js'
const rng = (seed) => { let s = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296) }
const DAYS = 200

// how: 'sum' — a count added up over the days; 'rate' — a share or a ratio, numerator over denominator, each added up;
// 'mid' — a median of the days' own; 'max' — the most on any day; 'last' — as it is now
// base: a usual day; drift: how much the usual day has changed over the half year (+0.4: 40% more now than then)
// good: the KPI's polarity — 'up' or 'down', whichever way is better, or 'none' for one that has none: more or less of it
// (work done, features landed) is neither good nor bad, so it is never green or red. A tile can be given another (kpiedit.js)
const K = (id, group, title, unit, good, how, base, drift, about, more = {}) => ({ id, group, title, unit, good, how, base, drift, about, ...more })
export const CATALOG = [
  // Motion KPIs (motion: true): made to be watched. Every KPI is live; these are of what is running this minute, so
  // their figure moves by the second and their line is the last three minutes, scrolling.
  K('agents-now', 'motion', 'Agents working', 'count', 'none', 'last', 6, 0, 'Sessions and agents at work this second. One waiting on an agent it sent out is still at work; one waiting on you is not.', { motion: { swing: 0.45, whole: true }, sub: () => 'right now' }),
  K('calls-rate', 'motion', 'Tool calls a minute', 'count', 'none', 'last', 42, 0, 'How fast tools are being called, over the last minute.', { motion: { swing: 0.5, whole: true }, sub: () => 'a minute' }),
  K('tokens-rate', 'motion', 'Tokens a second', 'count', 'none', 'last', 880, 0, 'Model output across every session and agent, over the last minute. A reply counts when it is finished, so this moves as replies land.', { motion: { swing: 0.4, whole: true }, sub: () => 'a second' }),
  K('spend-rate', 'motion', 'Spend rate', 'money', 'down', 'last', 7.4, 0, 'What the work costs an hour at the pace of the last minute: an estimate from its tokens, sessions at the keyboard included.', { motion: { swing: 0.35 }, sub: () => 'an hour, at this pace · estimate' }),
  K('longest-step', 'motion', 'Longest-running step', 'duration', 'down', 'last', 4, 0, 'How long the slowest agent has been on the one step: a stuck agent shows here first. Waiting on you, or on another agent, does not count.', { motion: { climb: 9 }, alert: { over: 8, as: 'warn' }, sub: (f) => (f.cur ? 'on one step' : 'no step under way') }),
  K('active-time', 'usage', 'Active time', 'hours', 'none', 'sum', 5.8, 0.35, 'Hours in which any agent or session was at work: work side by side counts once.', { sub: (f) => `${(f.cur / daysSoFar(f.at)).toFixed(1)} h a day` }),
  K('sessions', 'usage', 'Sessions', 'count', 'none', 'sum', 3.2, 0.1, 'Sessions started by hand.'),
  K('agent-runs', 'usage', 'Agent runs', 'count', 'none', 'sum', 24, 0.6, 'Headless runs, and agents sent out by a session or a run.'),
  K('fleet-runs', 'usage', 'Fleet runs', 'count', 'none', 'sum', 0.7, 0.5, 'Fleet runs started.'),
  K('tool-calls', 'usage', 'Tool calls', 'count', 'none', 'sum', 1450, 0.4, 'Every tool call made.'),
  K('spend', 'usage', 'Spend', 'money', 'down', 'sum', 46, 0.45, 'What headless runs cost: as they recorded it, or an estimate from their tokens while they are still going. Sessions at the keyboard are not in this: they record a cost only when they end.', { sub: (f) => `$${(f.cur / daysSoFar(f.at)).toFixed(0)} a day · headless runs only` }),
  K('active-days', 'usage', 'Active days', 'count', 'none', 'days', 0.86, 0, 'Days with any work on record.', { sub: (f) => `of ${daysIn(f)}` }),
  K('peak-agents', 'usage', 'Peak concurrency', 'count', 'none', 'max', 5, 0.5, 'The most sessions and agents at work at once.'),
  K('commits', 'output', 'Commits', 'count', 'none', 'sum', 14, 0.4, 'Commits under your name, your agents\' included.'),
  K('files-changed', 'output', 'Files changed', 'count', 'none', 'sum', 38, 0.3, 'Different files edited or created. Files changed by shell commands are often not on record, so this runs low.'),
  K('lines-added', 'output', 'Lines added', 'count', 'none', 'sum', 1180, 0.3, 'Lines written. Lines changed by shell commands are often not on record, so this runs low.'),
  K('features-landed', 'output', 'Features landed', 'count', 'none', 'sum', 0.9, 0.7, 'Fleet features merged.'),
  K('tasks-done', 'output', 'Tasks completed', 'count', 'none', 'sum', 9.5, 0.6, 'Plan tasks built, each counted once.'),
  K('test-runs', 'output', 'Test runs', 'count', 'none', 'sum', 41, 0.4, 'Times a test suite was run.'),
  K('first-pass', 'quality', 'First-pass rate', 'percent', 'up', 'rate', 0.78, 0.08, 'Tasks that landed with no fix round, out of all tasks landed.', { comparable: true, alert: { under: 70, as: 'warn' } }),
  K('fix-rounds', 'quality', 'Fix rounds per task', 'ratio', 'down', 'rate', 0.34, -0.2, 'Fixes sent out for a task, for each task landed.', { comparable: true, plain: true }),
  K('failed-steps', 'quality', 'Failed steps', 'percent', 'down', 'rate', 0.046, 0.3, 'Steps that failed, out of all steps.', { comparable: true }),
  K('lasting-code', 'quality', 'Lasting code', 'percent', 'up', 'rate', 0.88, 0.03, 'How much of the code you write is still there 14 days later, whoever changes it. Each of your commits of 20 lines or more counts the same, once its 14 days are up. A change of mind counts like a mistake.', { comparable: true, sub: (f) => (f.n == null ? 'still there after 14 days' : `${f.n.toLocaleString('en-US')} commit${f.n === 1 ? '' : 's'}${f.n < 5 ? ' · provisional' : ''}`), none: (f) => (f.reading ? 'reading git history…' : 'no commits turned 14 days old') }),
  K('waiting', 'flow', 'Waiting on you', 'duration', 'down', 'sum', 38, -0.3, 'Time features sat stopped for a person: parked or failed, until they were taken up again.'),
  K('open-waits', 'flow', 'Open waits', 'count', 'down', 'last', 1, 0, 'Features waiting on a person right now.', { alert: { over: 0, as: 'bad' }, sub: (f) => (f.cur ? 'needs you now' : 'nothing waiting') }),
  K('lead-time', 'flow', 'Lead time', 'duration', 'down', 'mid', 262, -0.25, 'From a feature being picked up to its merge: the median.', { comparable: true }),
  K('forecast', 'flow', 'Forecast accuracy', 'percent', 'up', 'rate', 0.81, 0.1, 'How close an estimate made when its plan was written came to how long a feature really took. Worked out afterwards, from the features that had landed by then.'),
  K('cost-per-feature', 'flow', 'Cost per feature', 'money', 'down', 'rate', 31, -0.15, 'What the fleet cost, for each feature it landed.', { ratioOf: 'money' }),
  K('focus-share', 'focus', 'Focus', 'percent', 'none', 'rate', 0.44, 0.1, 'The share of the active time of all projects that went to the one with the most.'),
  K('projects', 'focus', 'Projects touched', 'count', 'none', 'max', 3, 0.2, 'Projects with any work on record.'),
  K('switches', 'focus', 'Context switches', 'ratio', 'down', 'mid', 4.2, 0.2, 'Times a day you asked for something in another project than the time before: the middle day of the period.', { plain: true, sub: () => 'a day' }),
  K('tasks-per-hour', 'compare', 'Tasks per active hour', 'ratio', 'up', 'rate', 1.64, 0.2, 'Tasks landed, for each hour of active time.', { comparable: true, plain: true }),
  K('cost-per-task', 'compare', 'Cost per task', 'money', 'down', 'rate', 4.8, -0.1, 'What the fleet cost, for each task it landed.', { comparable: true }),
  K('response', 'compare', 'Response time', 'duration', 'down', 'mid', 14, -0.3, 'How long a stopped feature waited before it was taken up again: the median.', { comparable: true }),
  K('leverage', 'compare', 'Leverage', 'ratio', 'up', 'rate', 3.4, 0.5, 'Agent hours, for each hour of your own session time.', { comparable: true }),
  K('autonomy', 'compare', 'Autonomy', 'percent', 'up', 'rate', 0.71, 0.12, 'Fleet tasks landed with no stop for a person on the way to them, out of all fleet tasks.', { comparable: true }),
  K('parallelism', 'compare', 'Parallelism', 'ratio', 'none', 'mid', 2.3, 0.4, 'Sessions and agents at work at once, on average, while anything is.', { comparable: true }),
  K('consistency', 'compare', 'Consistency', 'percent', 'up', 'rate', 0.86, 0.02, 'Active days, out of the days in the period that are on record.', { comparable: true }),
]
export const byId = Object.fromEntries(CATALOG.map((k) => [k.id, k]))
// What a KPI is about, for finding it: a KPI may be about more than one thing
export const TOPICS = {
  Agents: ['agents-now', 'calls-rate', 'tokens-rate', 'longest-step', 'agent-runs', 'fleet-runs', 'tool-calls', 'peak-agents', 'parallelism', 'leverage', 'autonomy'],
  Sessions: ['sessions', 'active-time', 'active-days', 'consistency', 'response', 'leverage'],
  Spend: ['spend', 'spend-rate', 'cost-per-feature', 'cost-per-task'],
  Output: ['commits', 'files-changed', 'lines-added', 'features-landed', 'tasks-done', 'test-runs', 'tasks-per-hour'],
  Quality: ['first-pass', 'fix-rounds', 'failed-steps', 'test-runs', 'lasting-code'],
  Flow: ['waiting', 'open-waits', 'lead-time', 'forecast', 'response', 'longest-step'],
  Focus: ['focus-share', 'projects', 'switches'],
}
export const topicsOf = (id) => Object.keys(TOPICS).filter((t) => TOPICS[t].includes(id))
export const GROUPS = { motion: 'Real-time', usage: 'Usage', output: 'Output', quality: 'Quality', flow: 'Flow', focus: 'Focus', compare: 'Comparable' }

// a list for a panel: each { id, as?: 'hero' | 'standard' | 'compact' } — a bare id is a standard tile
export const SETS = {
  overview: [{ id: 'lasting-code', as: 'hero' }, { id: 'active-time', as: 'hero' }, { id: 'spend', as: 'hero' }, 'commits', 'features-landed', 'tasks-done', 'first-pass', 'open-waits', 'lead-time', 'leverage'],
  usage: [{ id: 'active-time', as: 'hero' }, { id: 'spend', as: 'hero' }, 'sessions', 'agent-runs', 'fleet-runs', 'tool-calls', 'active-days', 'peak-agents'],
  quality: [{ id: 'first-pass', as: 'hero' }, { id: 'lead-time', as: 'hero' }, 'fix-rounds', 'failed-steps', 'waiting', 'open-waits', 'forecast', 'cost-per-feature'],
  compare: [{ id: 'tasks-per-hour', as: 'hero' }, { id: 'leverage', as: 'hero' }, 'cost-per-task', 'first-pass', 'autonomy', 'parallelism', 'response', 'consistency'],
  compact: ['active-time', 'spend', 'commits', 'tasks-done', 'first-pass', 'open-waits'].map((id) => ({ id, as: 'compact' })),
}

// one usual day after another: quieter at the weekend, a little noise, drifting to where it is now
const daily = (k) => {
  const r = rng(k.id), out = []
  for (let d = 0; d < DAYS; d++) {
    const age = (DAYS - 1 - d) / (DAYS - 1), level = k.base * (1 + k.drift * (0.5 - age)), dow = (d + 3) % 7, off = dow >= 5
    const wave = 1 + 0.18 * Math.sin(d / 9 + k.base), noise = 0.65 + r() * 0.7
    const quiet = k.how === 'sum' || k.how === 'days' ? (off ? 0.25 + r() * 0.3 : 1) : 1
    out.push(k.how === 'days' ? (r() < (off ? 0.55 : 0.97) ? 1 : 0) : k.how === 'rate' || k.how === 'mid' ? level * (0.9 + r() * 0.2) * (1 + 0.05 * Math.sin(d / 7)) : level * wave * noise * quiet)
  }
  return out
}
const SERIES = Object.fromEntries(CATALOG.map((k) => [k.id, daily(k)]))
const mid = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null }
const over = (k, xs) => {
  const sum = xs.reduce((a, b) => a + b, 0)
  const v = k.how === 'sum' || k.how === 'days' ? sum : k.how === 'max' ? Math.max(...xs) : k.how === 'mid' ? mid(xs) : k.how === 'last' ? xs.at(-1) : sum / xs.length
  return k.unit === 'percent' ? v * 100 : k.unit === 'count' ? Math.round(v) : v
}
// The line of a tile has a value for each bucket of the period (buckets.js), as the real ones do: a day's hours, days, or weeks.
/** a day cut into its hours: what is counted is shared out over the hours people work; a rate wanders about its day's value */
function hourly(k, v) {
  const r = rng(`fine:${k.id}`), counted = k.how === 'sum' || k.how === 'max' || k.how === 'days'
  let drift = 0
  const w = Array.from({ length: 24 }, (_, hour) => Math.max(0.02, Math.exp(-((hour - 11) ** 2) / 14) + 0.8 * Math.exp(-((hour - 16) ** 2) / 10) + (r() < 0.12 ? 0.5 : 0)) * (0.45 + r() * 1.1)), sum = w.reduce((a, b) => a + b, 0), top = Math.max(...w)
  return w.map((x) => (k.how === 'days' ? (x > 0.3 ? 1 : 0) : k.how === 'max' ? Math.round((v * x) / top) : counted ? (v * x) / sum : v * (1 + (drift = drift * 0.7 + (r() - 0.5) * 0.09))))
}
const weekly = (k, xs) => Array.from({ length: Math.floor(xs.length / 7) }, (_, w) => { const l = xs.slice(w * 7, w * 7 + 7), sum = l.reduce((a, b) => a + b, 0); return k.how === 'sum' || k.how === 'days' ? sum : k.how === 'max' ? Math.max(...l) : sum / 7 })
const cut = (k, all, days, back) => { const n = days === 90 ? 91 : days, xs = all.slice(all.length - n * (back + 1), all.length - n * back); return (days === 1 ? hourly(k, xs[0]) : days === 90 ? weekly(k, xs) : xs).map((v) => (k.unit === 'percent' ? v * 100 : v)) }
// a motion KPI's figure at a moment: made of slow and quick waves, the same for the same second — or, for one that
// climbs (a step running long), a count up that starts over when the step ends
export const MOTION = { step: 2000, n: 90 } // a point every two seconds, three minutes of them
const at = (k, ms) => {
  const t = ms / 1000, m = k.motion, ph = k.base
  if (m.climb) return ((t / 60 + ph) % m.climb) + 0.2 * Math.sin(t / 5)
  const v = k.base * Math.max(0.05, 1 + m.swing * (0.55 * Math.sin(t / 47 + ph) + 0.3 * Math.sin(t / 13 + 2 * ph) + 0.15 * Math.sin(t / 2.9 + 3 * ph)))
  return m.whole ? Math.round(v) : v
}
function moving(k, now = Date.now()) {
  const end = Math.floor(now / MOTION.step) * MOTION.step, line = (to, n = MOTION.n) => Array.from({ length: n }, (_, i) => at(k, to - (n - 1 - i) * MOTION.step))
  // the line runs one point past the step that has begun: the chart slides it in over that step, so it is drawn without a jump
  const series = line(end + MOTION.step, MOTION.n + 1), span = MOTION.n * MOTION.step
  return { days: 1, motion: true, end, cur: at(k, now), prev: at(k, now - span), series, detail: series, step: MOTION.step, before: line(end - span) }
}
// the KPIs whose figures are real: id → (days) => figure, set by the view once it has the records (lib/waits.js)
export const REAL = new Map()
export function figure(id, days) {
  if (REAL.has(id)) return REAL.get(id)(days)
  if (byId[id].motion) return moving(byId[id])
  const k = byId[id], all = SERIES[id], n = days === 90 ? 91 : days, cur = all.slice(-n), prev = all.slice(-2 * n, -n)
  const series = cur.map((v) => (k.unit === 'percent' ? v * 100 : v))
  const { by, at: starts } = bucketsOf(days), f = { days, by, at: starts, cur: over(k, cur), prev: over(k, prev), series, detail: cut(k, all, days, 0), before: cut(k, all, days, 1) }
  if (id === 'open-waits') { f.cur = 1; f.prev = 0; f.detail = f.detail.map((_, i, l) => (i > l.length - 3 || (i * 7) % 11 === 3 ? 1 : 0)); f.series = f.detail; f.before = f.detail.map(() => 0) }
  return f
}

// where the attention went: five made-up projects, each with a few features
const WHERE = [['shop', 0.36, ['checkout', 'catalog search', 'returns', 'gift cards']], ['billing', 0.24, ['invoices', 'tax rules', 'refunds']], ['mobile', 0.18, ['offline mode', 'push notices', 'sign-in']], ['docs', 0.13, ['api reference', 'guides']], ['blog', 0.09, ['editor', 'comments']]]
export function focus(days, by = 'time') {
  const total = figure(by === 'spend' ? 'spend' : by === 'commits' ? 'commits' : 'active-time', days), r = rng(`focus:${days}:${by}`)
  return WHERE.map(([name, share, feats]) => {
    const now = share * (0.85 + r() * 0.3), was = share * (0.7 + r() * 0.6), w = feats.map(() => 0.4 + r())
    const ws = w.reduce((a, b) => a + b, 0)
    return { name, value: total.cur * now, prev: total.prev * was, parts: feats.map((f, i) => ({ name: f, value: (total.cur * now * w[i]) / ws, prev: (total.prev * was * (0.4 + r())) / feats.length / 0.9 })) }
  }).sort((a, b) => b.value - a.value)
}
