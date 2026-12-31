// The kinds of work an agent does, named once: the monitor sorts its records by them (monitor/feeds/tokens.mjs,
// kpis.mjs)
// and the views colour them by them. What an agent sent out was sent to do is recorded; what a fleet run itself does
// is the stage it began in; a session of the person's own has no kind but that, and
// neither has a headless run started outside a fleet.
//
//   workOf({ kind, role, stage }) its name · WORK: name → colour · BANDS: what the time goes on inside a run, in words
export const WORK = {
  building: '#00a888',
  planning: '#338ced',
  auditing: '#e76624',
  reviewing: '#e24d8b',
  fixing: '#9887ef',
  walking: '#d28e05',
  shipping: '#81c9fa',
  'at the keyboard': '#aab3c2',
  'headless runs': '#6b7f9e',
  other: '#4a5364',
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

export const ACTS = ['thinking and writing', 'shell', 'tests', 'reading', 'editing', 'waiting on agents']
// a tool call's band → its place there; what no call took is the first
export const ACT = { shell: 1, tests: 2, read: 3, edit: 4, agents: 5 }
export const ACT_COLOR = {
  'thinking and writing': '#9887ef',
  shell: '#338ced',
  tests: '#d28e05',
  reading: '#81c9fa',
  editing: '#00a888',
  'waiting on agents': '#566176',
}

export const HUES = ['#338ced', '#00a888', '#9887ef', '#d28e05', '#e24d8b', '#81c9fa', '#8d97a8']
/**
 * the colour of a thing: a kind of work and what time went on have their own; a project, a feature or a model takes the
 * one of its place, the largest first
 */
export const colorOf = (dim, name, i = 0) =>
  (dim === 'work' ? WORK[name] : dim === 'act' ? ACT_COLOR[name] : null) ?? HUES[i % HUES.length]
