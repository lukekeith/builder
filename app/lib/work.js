// The kinds of work an agent does, named once: the monitor sorts its records by them (monitor/reports/tokens.mjs,
// reports/focus.mjs) and the views colour them by them. What an agent sent out was sent to do is recorded; what a fleet
// run itself does is the stage it began in; a session of the person's own has no kind but that, and neither has a
// headless run started outside a fleet.
//
//   workOf({ kind, role, stage }) its name · runKind({ kind, role, feature }) the same of a run as a whole, where one
//   of a feature is the fleet's · WORK: name → colour · BANDS: what the time goes on inside a run, in words
import { INK } from './palette.js'

export const WORK = {
  building: INK.teal,
  planning: INK.blue,
  auditing: INK.orange,
  reviewing: INK.pink,
  fixing: INK.purple,
  walking: INK.amber,
  shipping: INK.sky,
  'at the keyboard': INK.silver,
  'headless runs': INK.grey52,
  other: INK.grey34,
}
const ROLE = { implement: 'building', audit: 'auditing', review: 'reviewing', fix: 'fixing', walk: 'walking' }
const STAGE = {
  audit: 'auditing',
  plan: 'planning',
  build: 'building',
  fixes: 'fixing',
  walk: 'walking',
  ship: 'shipping',
}
export const workOf = ({ kind, role, stage }) =>
  ROLE[role] ??
  STAGE[stage] ??
  (kind === 'session' ? 'at the keyboard' : kind === 'run' && !role ? 'headless runs' : 'other')

export const runKind = ({ kind, role, feature }) => {
  const work = workOf({ kind, role, stage: null })
  return work === 'headless runs' && feature ? 'fleet runs' : work
}

export const ACTS = ['thinking and writing', 'shell', 'tests', 'reading', 'editing', 'waiting on agents']
// a tool call's band → its place there; what no call took is the first
export const ACT = { shell: 1, tests: 2, read: 3, edit: 4, agents: 5 }
export const ACT_COLOR = {
  'thinking and writing': INK.purple,
  shell: INK.blue,
  tests: INK.amber,
  reading: INK.sky,
  editing: INK.teal,
  'waiting on agents': INK.queued,
}

export const HUES = [INK.blue, INK.teal, INK.purple, INK.amber, INK.pink, INK.sky, INK.dim]
/**
 * the colour of a thing: a kind of work and what time went on have their own; a project, a feature or a model takes the
 * one of its place, the largest first
 */
export const colorOf = (dim, name, i = 0) =>
  (dim === 'work' ? WORK[name] : dim === 'act' ? ACT_COLOR[name] : null) ?? HUES[i % HUES.length]
