// What a panel can be about, and what can be asked of each: the way into choosing a view. A person picks what they want
// to know; which view draws it comes with the question.
//
//   SUBJECTS   [{ id, title, about, group, asks: [{ ask, view, config }] }]
//              view: its name · config: the options that have it show this subject, {} where it shows nothing else
//   subjectOf(view, config)  → the subject a view set up so is about: the figure it was told to show, else the first
//              that asks for it; null for a view no subject has
//   asked(subject, view, config)  → which of its questions that is, or null
//
// The figures are the KPIs' (kpi.js): one added there is here at once, as a tile and as a chart. Another view that can
// be told which figure to show is added to SPLIT or MORE. Every view is under one subject at least (the test asks).
import { GROUPS as FIGURES, KPIS } from './kpi.js'

export const GROUPS = { things: 'What is happening', ...FIGURES, motion: 'Right now' }

const ask = (text, view, config = {}) => ({ ask: text, view, config })
const WHERE = 'Where did it go: project, feature, kind of work?',
  USUAL = 'What is usual for one run?',
  BUSY = 'Which are at work, and how busy is each?',
  MINE = 'What is waiting on me, and for how long?',
  WHEN = 'When did each run?',
  TESTED = 'What is being tested, and which one is stuck?'

/** what the treemap calls a figure it can be sized by */
const SPLIT = { 'active-time': 'time', spend: 'spend', commits: 'commits' }
/** what else can be asked of a figure */
const MORE = {
  'tokens-rate': [ask('How fast are they written right now, and by what?', 'tokens')],
  'agents-now': [ask(BUSY, 'equalizer')],
  'active-time': [
    ask(USUAL, 'run-density'),
    ask('Which work is growing, and which has gone quiet?', 'trends'),
    ask('When does the work happen?', 'tunnel'),
  ],
  'fleet-runs': [ask(WHEN, 'agent-timeline'), ask('What happened inside one?', 'fleet-run')],
  'agent-runs': [ask(WHEN, 'agent-timeline')],
  'tool-calls': [ask(USUAL, 'run-density')],
  spend: [ask('Which kind of agent costs it, and when?', 'ridges')],
  'test-runs': [ask(TESTED, 'test-runs')],
  waiting: [ask(MINE, 'radar')],
  'open-waits': [ask(MINE, 'radar')],
}
const THINGS = [
  {
    id: 'features',
    title: 'Features in progress',
    about: 'Every feature the fleets are building, and the step each is at.',
    asks: [ask('Where is each, and is anything slow?', 'river')],
  },
  {
    id: 'needs-me',
    title: 'What needs me',
    about: 'Everything that has stopped until you answer.',
    asks: [ask(MINE, 'radar')],
  },
  {
    id: 'agents',
    title: 'Agents and sessions',
    about: 'Who is at work, and what each did.',
    asks: [
      ask(BUSY, 'equalizer'),
      ask('Is one of them unlike the rest?', 'run-density'),
      ask(WHEN, 'agent-timeline'),
      ask('Which one built that?', 'worklist'),
    ],
  },
  {
    id: 'one-run',
    title: 'One run, up close',
    about: 'The run picked in another panel, or the latest.',
    asks: [
      ask('What happened in it, whichever kind it is?', 'run'),
      ask('What did it do, step by step?', 'detail'),
      ask('Inside a fleet run: what happened, and when?', 'fleet-run'),
      ask('Inside a session: what was it asked, and what did it do?', 'session'),
    ],
  },
  {
    id: 'tests',
    title: 'Tests being run',
    about: 'The test service of each project.',
    asks: [ask(TESTED, 'test-runs')],
  },
  {
    id: 'clock',
    title: 'The time shown',
    about: 'The moment every panel of the dashboard is at.',
    asks: [ask('What moment is it, and can I go back?', 'timeline')],
  },
].map((s) => ({ ...s, group: 'things' }))
const TOKENS = {
  id: 'tokens',
  title: 'Tokens written',
  about: 'What agents and sessions wrote, in output tokens.',
  group: 'usage',
  asks: [
    ask('How fast are they written right now?', 'tokens'),
    ask('At which hours of which days?', 'token-heatmap'),
    ask(WHERE, 'focus', { by: 'tokens' }),
  ],
}
const figure = ({ id, title, about, group }) => ({
  id,
  title,
  about,
  group,
  asks: [
    ask('How much, and is it up or down?', 'kpis', { kpis: id }),
    ask('How has it moved over time?', 'chart', { kpi: id }),
    ...(SPLIT[id] ? [ask(WHERE, 'focus', { by: SPLIT[id] })] : []),
    ...(MORE[id] ?? []),
  ],
})

export const SUBJECTS = [...THINGS, ...KPIS.map(figure)]
SUBJECTS.splice(SUBJECTS.findIndex((s) => s.id === 'tool-calls') + 1, 0, TOKENS)

const set = (a) => Object.keys(a.config).length > 0
const told = (a, view, config) =>
  a.view === view && Object.entries(a.config).every(([k, v]) => String(config?.[k] ?? '') === v)
export const asked = (subject, view, config) => subject?.asks.find((a) => told(a, view, config)) ?? null
export const subjectOf = (view, config) =>
  SUBJECTS.find((s) => s.asks.some((a) => set(a) && told(a, view, config))) ??
  SUBJECTS.find((s) => s.asks.some((a) => !set(a) && a.view === view)) ??
  null
