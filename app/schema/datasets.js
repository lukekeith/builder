// The index of what there is to show and which charts can show it. The monitor, the charts and the pages all read it,
// so a dataset or a chart is added here once, and every place that offers a choice of data has it.
//
// A dataset comes in one or more forms. A chart draws one form. So a chart can show every dataset that has its form:
// nobody writes down which goes with which.
//
//   DATASETS  { id: { title, about, best, tags, group, forms } }
//             every KPI (kpi.js), and the tokens. An id is never changed: panels are saved with it.
//             best: what it is best for · tags: its subjects, to find it by
//   describe(id, view)  → { title, about, best, tags } of a dataset, as that chart has it
//   FORMS     { name: { about, feed, other } }   feed: the one that has it, as lib/feeds.js names them · other: the
//             datasets another feed has in the same form
//   CHARTS    { view: … }   in the order they are offered. One that can be told what to show:
//               form   the form it draws · key   the option of the view that says which dataset
//               usual  what it shows until it is told · but   datasets of its form it cannot show
//               as     { dataset: how the option has it } where that is not its id
//               sets   other options that go with it
//               extra  { dataset: options } one it can show that lacks the form, and how it is set up to
//             shows  the datasets it shows with nothing set
//
//   having(form, feed)  → the ids of the datasets with a form; feed: only those which that one has
//   feedOf(form, id)    → the feed that has a dataset in a form
//   choiceOf(view, { named, first })  → { values, names }, for the option of a view that says what it shows
//             named: { id: words } that are not its title · first: [value, words] before all of them
//   chartsOf(id)  → [{ view, config }] every chart that can show a dataset, and how it is set up to
//   datasetsOf(view)  → [{ id, config }] every dataset a chart can show
//   indexOf()     → all of it as a list, as the monitor says it: GET /api/datasets
//
// To add a dataset: a KPI (kpi.js) has the form `figure` at once. Give it another form in MORE, and have that form's
// feed say it; a test holds the two to each other. To add a chart: a line of CHARTS, and choiceOf in its view.js.
import { KPIS } from './kpi.js'

export const FORMS = {
  figure: { about: 'one figure for a period, and its line by the day', feed: 'kpis' },
  shares: {
    about: 'an amount that adds up, and whose it was: by project, feature, type of work and model',
    feed: 'focus',
    other: {},
  },
  hours: { about: 'an amount that adds up over the hours of each day', feed: 'hours', other: { tokens: 'tokens' } },
  runs: {
    about: 'how much of it each run came to',
    feed: 'measure',
    other: { 'active-time': 'work', 'tool-calls': 'work' },
  },
}
const ALL = ['shares', 'hours', 'runs']
/** the forms a dataset has beside its figure, in the order charts offer them */
const MORE = {
  tokens: ALL,
  'active-time': ALL,
  spend: ALL,
  commits: ['shares', 'hours'],
  'tool-calls': ALL,
  'agent-runs': ['shares', 'hours'],
  sessions: ['shares', 'hours'],
  'fleet-runs': ['shares'],
  'lines-added': ALL,
  // one file changed in two hours would count twice: the hours would not add up to a day
  'files-changed': ['shares', 'runs'],
  'test-runs': ALL,
  'failed-steps': ['shares', 'hours'],
  'tasks-done': ['shares', 'hours'],
  'features-landed': ['shares', 'hours'],
}
/** what each is best for, said after those words */
const BEST = {
  'agents-now': 'seeing at a glance whether anything is running.',
  'calls-rate': 'telling busy from stuck while you watch.',
  'tokens-rate': 'watching work being written as it happens.',
  'spend-rate': 'noticing an expensive stretch while it is going on.',
  'longest-step': 'catching a stuck agent early.',
  'active-time': 'how much work went on, and when.',
  sessions: 'how often you sit down to work.',
  'agent-runs': 'how much is handed to agents.',
  'fleet-runs': 'how often you send out a fleet.',
  'tool-calls': 'how much was done, whatever the model.',
  tokens: 'how hard agents worked, and which work is the largest.',
  spend: 'where the money goes, and which work costs the most.',
  'active-days': 'how regular the work is.',
  'peak-agents': 'how much runs side by side at the busiest.',
  commits: 'steady progress, and which projects it is in.',
  'files-changed': 'how far the work reaches.',
  'lines-added': 'how much was written. It says nothing of how good it is.',
  'features-landed': 'what was finished, rather than worked on.',
  'tasks-done': 'the pace through planned work.',
  'test-runs': 'whether work is tested as it goes.',
  'first-pass': 'how good work is the first time.',
  'fix-rounds': 'how much is done over before a task lands.',
  'failed-steps': 'finding the work that struggles.',
  'lasting-code': 'whether what is written holds up.',
  waiting: 'how long work stood still for you.',
  'open-waits': 'what needs you now.',
  'lead-time': 'how long a feature takes from start to merge.',
  forecast: 'how far to trust an estimate.',
  'cost-per-feature': 'whether features are getting cheaper.',
  'focus-share': 'whether one project had most of your time.',
  projects: 'how widely your time is spread.',
  switches: 'how often you are pulled from one project to another.',
  'tasks-per-hour': 'speed, whatever the hours worked.',
  'cost-per-task': 'comparing what work costs, project to project.',
  response: 'how quickly you unblock work.',
  leverage: 'how much your own time sets going.',
  autonomy: 'how far agents get without you.',
  parallelism: 'whether work runs side by side or one at a time.',
  consistency: 'comparing how steady periods were.',
}
/** the tags a dataset has beside its KPI's topics */
const TAGS = { tokens: ['Tokens'], 'tokens-rate': ['Tokens'] }
/** a KPI that is a share, and is counted in every other form */
const COUNTED = { 'failed-steps': 'Steps that failed.' }
const TOKENS = {
  id: 'tokens',
  title: 'Tokens written',
  about: 'What agents and sessions wrote, in output tokens.',
  group: 'usage',
  topics: [],
}
const listed = [...KPIS]
listed.splice(KPIS.findIndex((k) => k.id === 'tool-calls') + 1, 0, /** @type {any} */ (TOKENS))
export const DATASETS = Object.fromEntries(
  listed.map((k) => [
    k.id,
    {
      title: k.title,
      about: k.about,
      best: BEST[k.id],
      tags: [...(k.motion ? ['Live'] : []), ...(TAGS[k.id] ?? []), ...k.topics],
      group: k.group,
      forms: [...(k.id === TOKENS.id ? [] : ['figure']), ...(MORE[k.id] ?? [])],
    },
  ]),
)

export const CHARTS = {
  kpis: { form: 'figure', key: 'kpis' },
  chart: { form: 'figure', key: 'kpi', usual: 'spend' },
  tokens: { shows: ['tokens', 'tokens-rate'] },
  'token-heatmap': { form: 'hours', key: 'measure', usual: 'tokens' },
  // too few a day to rank by: most days nobody has any, or two have as many
  'rank-flow': {
    form: 'shares',
    key: 'measure',
    usual: 'tokens',
    but: ['sessions', 'fleet-runs', 'tasks-done', 'features-landed'],
  },
  bars: { form: 'shares', key: 'measure', usual: 'tokens' },
  focus: {
    form: 'shares',
    key: 'by',
    usual: 'active-time',
    as: { 'active-time': 'time' },
    sets: { map: 'time' },
    extra: { 'agents-now': { map: 'now' } },
  },
  'day-clock': { form: 'hours', key: 'measure', usual: 'tokens' },
  // how long a run worked is along the bottom already
  'run-density': { form: 'runs', key: 'measure', usual: 'tool-calls', but: ['active-time'], shows: ['active-time'] },
  spread: { form: 'runs', key: 'measure', usual: 'active-time' },
  trends: { shows: ['active-time'] },
  tunnel: { shows: ['active-time'] },
  'agent-constellation': { form: 'runs', key: 'measure', usual: 'active-time', shows: ['agents-now'] },
  equalizer: { shows: ['agents-now'] },
  'running-now': { shows: ['agents-now'] },
  'agent-timeline': { shows: ['fleet-runs', 'agent-runs'] },
  'fleet-run': { shows: ['fleet-runs'] },
  ridges: { shows: ['spend'] },
  'test-runs': { shows: ['test-runs'] },
  radar: { shows: ['waiting', 'open-waits'] },
}

export const feedOf = (form, id) => FORMS[form].other?.[id] ?? FORMS[form].feed
export const having = (form, feed = null) =>
  Object.keys(form === 'figure' ? DATASETS : MORE).filter(
    (id) => DATASETS[id].forms.includes(form) && (!feed || feedOf(form, id) === feed),
  )

const told = ({ form, but = [] }) => (form ? having(form).filter((id) => !but.includes(id)) : [])
/** how a chart is set up to show a dataset it can be told to */
const setTo = ({ key, as, sets }, id) => ({ ...sets, [key]: as?.[id] ?? id })
/** the usual one as the options have it: what a view shows until it is told */
export const usualOf = (view) => {
  const c = CHARTS[view]
  return c?.usual ? setTo(c, c.usual) : {}
}
export function datasetsOf(view) {
  const c = CHARTS[view]
  if (!c) return []
  return [
    ...told(c).map((id) => ({ id, config: setTo(c, id) })),
    ...Object.entries(c.extra ?? {}).map(([id, config]) => ({ id, config })),
    ...(c.shows ?? []).map((id) => ({ id, config: {} })),
  ]
}
export const chartsOf = (id) =>
  Object.keys(CHARTS).flatMap((view) =>
    datasetsOf(view)
      .filter((d) => d.id === id)
      .map(({ config }) => ({ view, config })),
  )
export function choiceOf(view, { named = {}, first = null } = {}) {
  const c = CHARTS[view],
    ids = told(c)
  return {
    values: [...(first ? [first[0]] : []), ...ids.map((id) => c.as?.[id] ?? id)],
    names: [
      ...(first ? [first[1]] : []),
      ...ids.map((id) => named[id] ?? (id === 'tokens' ? 'tokens' : DATASETS[id].title.toLowerCase())),
    ],
  }
}
export const describe = (id, view) => {
  const { title, about, best, tags } = DATASETS[id],
    form = CHARTS[view]?.form
  return { title, about: (form !== 'figure' && COUNTED[id]) || about, best, tags }
}
export const indexOf = () =>
  Object.entries(DATASETS).map(([id, d]) => ({
    id,
    ...d,
    forms: d.forms.map((form) => ({ form, feed: feedOf(form, id) })),
    charts: chartsOf(id),
  }))
