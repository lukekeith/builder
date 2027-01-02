// What the monitor sends: every feed the views draw from, its fields described once. The catalog shows them in a view's
// docs and checks the records on screen against them; monitor/reports/feeds.test.mjs checks the monitor's own answers,
// so a feed that changes without its description fails a test.
//
//   FEEDS[id] = { path, about, code, of?, fields: [{ at, type, about, optional, nullable, values }] }
//     path   where it is asked for; of: it is about one run, whose id goes in the address (?ids=)
//     code   how a view reads it
//     at     where the field is: a.b, a[] for each of a list, a{} for each of a map
//   check(feed, data, only?)   → [{ at, state, … }] — met · missing · wrong · none (the list it sits in is empty, so
//                              there is nothing to check). It never throws.
const f = (at, type, about, o = {}) => ({
  at,
  type,
  about,
  optional: !!o.opt,
  nullable: !!o.nul,
  ...(o.values ? { values: o.values } : null),
})
const opt = { opt: true },
  nul = { nul: true }
const MADE = f('exported', 'text', 'when the answer was made, as a date')

export const FEEDS = {
  work: {
    path: '/api/view/work',
    code: "await panel.data.read('work')",
    about: 'Every stretch of agent work on this machine over the last 35 days, and every fleet run, in all projects.',
    fields: [
      MADE,
      f('days', 'number', 'how many days back it goes'),
      f('bin', 'number', "how long each of a unit's bins is, in ms"),
      f('projects[]', 'text', "the projects' names"),
      f('ids[]', 'text', 'their ids, in the same order'),
      f('units[].id', 'text', 'the run this stretch is part of'),
      f('units[].p', 'number', 'its project: a place in projects'),
      f('units[].k', 'one of', 'a session of yours, a headless run, or an agent one of them sent out', {
        values: ['session', 'run', 'agent'],
      }),
      f('units[].role', 'text', "an agent's job: implement, review, fix…", nul),
      f('units[].what', 'text', 'what it was sent to do', nul),
      f('units[].feature', 'text', 'the feature it was for', nul),
      f('units[].title', 'text', "a session's title", nul),
      f('units[].model', 'text', 'the model it ran on', nul),
      f('units[].a', 'time', 'when it began'),
      f('units[].b', 'time', 'when it ended'),
      f('units[].last', 'time', 'of a session: its last tool call', { opt: true, nul: true }),
      f('units[].n', 'number', 'its tool calls'),
      f('units[].bins[]', 'number', 'its tool calls in each bin'),
      f('fleets[].id', 'text', 'the fleet run'),
      f('fleets[].p', 'number', 'its project: a place in projects'),
      f('fleets[].a', 'time', 'when it began'),
      f('fleets[].b', 'time', 'when it ended; now, while it runs'),
      f('fleets[].feats[]', 'text', 'the features it built'),
      f('fleets[].open', 'flag', 'it is running now', opt),
      f('untimed', 'number', 'records with no time on them, left out'),
    ],
  },
  measure: {
    path: '/api/view/measure',
    code: "await panel.data.read('measure', { of: 'lines-added' })",
    about: 'What each run came to, ten minutes at a time: tokens, spend, lines-added, files-changed or test-runs.',
    fields: [
      MADE,
      f('measure', 'text', 'which of them it is'),
      f('step', 'number', 'how long each of its bins is, in ms'),
      f('reading', 'flag', 'the transcripts are still being read for it for the first time'),
      f('runs{}[]', 'number', 'of a run, by its id: a bin, counted from 1970, and how much there was in it, in turn'),
    ],
  },
  days: {
    path: '/api/view/days',
    code: "await panel.data.read('days', { of: 'commits', days: 30 })",
    about:
      'What each day of a period came to, and whose it was: one figure, by the name of its KPI. 24 hours are by the hour, 90 days by the week. With only: a project, by its id, of that one alone.',
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('measure', 'text', 'which figure it is'),
      { ...f('by', 'one of', 'how long a bar is'), values: ['hour', 'day', 'week'] },
      f('at[]', 'time', 'when each bar starts'),
      f('reading', 'flag', 'it is still being counted for the first time'),
      f('rows.project[].name', 'text', 'a project, the largest first; rows.work and rows.model are alike'),
      f('rows.project[].v[]', 'number', 'how much there was in each bar'),
    ],
  },
  fleet: {
    path: '/api/view/fleet',
    code: "await panel.data.read('fleet')",
    about: "One project's fleet runs: every feature in each, its runs, and the agents each run sent out.",
    fields: [
      f('project', 'text', "the project's name"),
      f('id', 'text', "the project's id"),
      MADE,
      f('default', 'number', 'which fleet run to open on: a place in sessions'),
      f('skipped', 'number', 'features left out for want of times'),
      f('sessions[].a', 'time', 'when the fleet run began'),
      f('sessions[].b', 'time', 'when it ended'),
      f('sessions[].open', 'flag', 'it is running now', opt),
      f('sessions[].features[].id', 'text', 'the feature'),
      f('sessions[].features[].name', 'text', 'its name'),
      f('sessions[].features[].a', 'time', 'when the fleet took it up'),
      f('sessions[].features[].b', 'time', 'when it merged; now, while it is open'),
      f('sessions[].features[].open', 'flag', 'it has not merged yet', opt),
      f('sessions[].features[].status', 'text', 'running, parked, failed…', opt),
      f('sessions[].features[].size', 'map', 'its tasks, phases and apps', nul),
      f('sessions[].features[].cost', 'number', 'dollars spent on it', nul),
      f('sessions[].features[].fix', 'number', 'its fix rounds', nul),
      f('sessions[].features[].parks', 'number', 'how many times it stopped for a person', nul),
      f('sessions[].features[].stages', 'map', 'ms spent in each stage', { nul: true }),
      f('sessions[].features[].readings[]', 'list', 'recorded time and percent complete for an open feature', opt),
      f('sessions[].features[].progress', 'map', 'how far it is, while it runs: a percent and a label', {
        opt: true,
        nul: true,
      }),
      f('sessions[].features[].runs[].id', 'text', 'one headless run'),
      f('sessions[].features[].runs[].n', 'number', 'which run it was: 1, 2…'),
      f('sessions[].features[].runs[].lane', 'text', 'build or walk'),
      f('sessions[].features[].runs[].stage', 'text', 'the stage it began in'),
      f('sessions[].features[].runs[].a', 'time', 'when it began'),
      f('sessions[].features[].runs[].b', 'time', 'when it ended'),
      f('sessions[].features[].runs[].cost', 'number', 'dollars', nul),
      f('sessions[].features[].runs[].turns', 'number', 'its turns', nul),
      f('sessions[].features[].runs[].disp[].k', 'text', 'an agent it sent out, by job'),
      f('sessions[].features[].runs[].disp[].t', 'text or number', 'the task it was for', nul),
      f('sessions[].features[].runs[].disp[].ms', 'number', 'how long it took', nul),
      f('sessions[].features[].runs[].disp[].m', 'text', 'its model', nul),
      f('sessions[].features[].runs[].disp[].d', 'text', 'what it was sent to do', nul),
      f('off[]', 'list', 'stretches the monitor was not running: from and to'),
    ],
  },
  activity: {
    path: '/api/view/activity',
    code: "await panel.data.read('activity')",
    about:
      "What every agent of a project's fleet runs was doing, call by call, and each time a feature stopped for a person.",
    fields: [
      f('project', 'text', "the project's name"),
      MADE,
      f('bands[]', 'text', 'the kinds of work a call can be, in order'),
      f('sessions{}[].id', 'text', 'an agent, in the fleet run of that number'),
      f('sessions{}[].parent', 'text', 'the agent that sent it out', nul),
      f('sessions{}[].role', 'text', 'its job', nul),
      f('sessions{}[].what', 'text', 'what it was sent to do', nul),
      f('sessions{}[].feature', 'text', 'the feature it was for', nul),
      f('sessions{}[].lane', 'text', 'build or walk', nul),
      f('sessions{}[].model', 'text', 'its model', nul),
      f('sessions{}[].a', 'time', 'when it began'),
      f('sessions{}[].b', 'time', 'when it ended'),
      f('sessions{}[].ev[]', 'number', 'its calls, three numbers each: seconds in, kind of work, how long'),
      f('stops[].feature', 'text', 'a feature that stopped'),
      f('stops[].at', 'time', 'when'),
      f('stops[].status', 'text', 'parked or failed'),
      f('stops[].why', 'text', 'why', nul),
      f('stops[].next', 'text', 'what it needs', nul),
    ],
  },
  spend: {
    path: '/api/view/spend',
    code: "await panel.data.read('spend')",
    about: "What a project's fleet agents cost, in ten-minute steps, by job and model.",
    fields: [
      f('project', 'text', "the project's name"),
      MADE,
      f('roles[]', 'text', 'the jobs money went to'),
      f('models[]', 'text', 'the models'),
      f('agents{}', 'number', 'how many agents did each job'),
      f('sessions', 'number', 'how many runs it is from'),
      f('step', 'number', 'how long a step is, in ms'),
      f('cells[]', 'number', 'the money: step, job, model and dollars, four numbers each'),
      f('guess[]', 'number', 'the steps whose split between jobs is a guess'),
      f('runs[]', 'text or number', 'the feature runs it covers: name, from and to'),
      f('unpriced', 'number', 'calls to a model with no price known'),
    ],
  },
  session: {
    path: '/api/view/session',
    of: 'session',
    code: "await panel.data.read('session', { ids: id })",
    about:
      'One session or agent run: what it did, what it was asked, and the agents it sent out. Times inside it are minutes from its start.',
    fields: [
      f('kind', 'one of', 'a session of yours, or a run', { values: ['session', 'run'] }),
      f('project', 'text', 'its project'),
      f('title', 'text', 'its title', nul),
      f('feature', 'text', 'the feature it built', nul),
      f('model', 'text', 'its model', nul),
      f('a', 'time', 'when it began'),
      f('b', 'time', 'when it ended'),
      f('parts[].id', 'text', 'a run it is made of'),
      f('parts[].a', 'number', 'its start, in minutes'),
      f('parts[].b', 'number', 'its end'),
      f('parts[].calls', 'number', 'its tool calls'),
      f('parts[].stretches[].a', 'number', 'a stretch it was at work'),
      f('parts[].stretches[].b', 'number', 'the end of it'),
      f('agents[].role', 'text', 'an agent it sent out, by job', nul),
      f('agents[].what', 'text', 'what it was sent to do', nul),
      f('agents[].a', 'number', 'when it was sent'),
      f('agents[].b', 'number', 'when it came back'),
      f('bands.own', 'map', 'its own calls by kind of work: minute and seconds, in pairs'),
      f('bands.sent', 'map', "its agents' calls, the same way"),
      f('asks[].a', 'number', 'a request made of it'),
      f('asks[].text', 'text', 'the start of what was asked'),
      f('did[]', 'list', 'what it did, a step each: when, how long, what kind, what'),
      f('spend[]', 'number', 'dollars over time'),
    ],
  },
  detail: {
    path: '/api/view/detail',
    of: 'session',
    code: "await panel.data.read('detail', { ids: id })",
    about:
      'What a run did, step by step, read from its transcript: files, commands, agents, commits. What was done, never the text of a file.',
    fields: [
      f('kind', 'text', 'session, run, fleet or feature'),
      f('project', 'text', 'its project'),
      f('title', 'text', 'its title', nul),
      f('a', 'time', 'when it began'),
      f('b', 'time', 'when it ended'),
      f('totals', 'map', 'files, lines, tests, commits and agents, added up'),
      f('parts[].id', 'text', 'a run it is made of'),
      f('parts[].title', 'text', 'its name', nul),
      f('parts[].a', 'time', 'when it began'),
      f('parts[].b', 'time', 'when it ended'),
      f('parts[].going', 'flag', 'it is still running'),
      f('parts[].items[].at', 'time', 'when a step was'),
      f('parts[].items[].ms', 'number', 'how long it took', nul),
      f('parts[].items[].kind', 'text', 'edit, shell, tests, commit, agent, reply…'),
      f('parts[].items[].text', 'text', 'the step in a line', { opt: true, nul: true }),
      f('parts[].items[].failed', 'flag', 'it did not work', opt),
      f('parts[].items[].items', 'list', "an agent's own steps", opt),
    ],
  },
  sessions: {
    path: '/api/sessions',
    code: "panel.data.watch('sessions', fn)",
    about: 'The Claude sessions open on this machine now, and which are at work. There are none in the sample records.',
    fields: [
      f('sessions{}.busy', 'flag', 'it is at work now'),
      f('sessions{}.since', 'time', 'since when'),
      f('sessions{}.asks', 'flag', 'it has stopped to ask you something', opt),
    ],
  },
  projects: {
    path: '/api/projects',
    code: "await panel.data.read('projects')",
    about: 'The projects on this machine.',
    fields: [
      f('[].id', 'text', 'the project'),
      f('[].name', 'text', 'its name'),
      f('[].fleet_runs', 'number', 'how many fleet runs it has had'),
      f('[].running', 'flag', 'a fleet is running in it now'),
      f('[].features', 'number', 'its features'),
      f('[].calls', 'number', 'tool calls made in it'),
      f('[].last_work', 'time', 'when work was last done in it', nul),
    ],
  },
  kpis: {
    path: '/api/kpis',
    code: "panel.data.watch('kpis', (d) => …)",
    live: true,
    about:
      "Every KPI's figure for 24 hours, 7, 30 and 90 days, sent again as it changes. In sample data the figures are made up on the page.",
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('buckets{}.by', 'text', 'what a bar is, for the period: hour, day or week'),
      f('buckets{}.at[]', 'time', 'where each bar starts'),
      f('kpis{}.7.cur', 'number', 'the figure', nul),
      f('kpis{}.7.prev', 'number', 'the one before it, up to the same time', nul),
      f('kpis{}.7.detail[]', 'number', 'its value in each bar', nul),
      f('kpis{}.7.before[]', 'number', "the period before's", nul),
    ],
  },
  focus: {
    path: '/api/kpis/focus',
    code: "panel.data.watch('focus', (d) => …)",
    about:
      'Where the time, spend, tokens and all that can be counted (commits, tool calls, lines, files…) of 24 hours, 7, 30 and 90 days went: a row for each project, feature, kind of work and model that had some, to be put together any way (lib/treemap.js pivot).',
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('reading[]', 'text', 'what is still being counted for the first time', opt),
      f('7.had.time', 'flag', 'is the period before on record?'),
      f('7.rows[].project', 'text', 'the project'),
      f('7.rows[].feature', 'text', 'the feature', nul),
      f('7.rows[].work', 'text', 'the kind of work', nul),
      f('7.rows[].model', 'text', 'the model', nul),
      f('7.rows[].time', 'number', 'hours, shared among those at work at once', opt),
      f('7.rows[].spend', 'number', 'dollars', opt),
      f('7.rows[].tokens', 'number', 'output tokens', opt),
      f('7.rows[].commits', 'number', 'commits', opt),
      f('7.rows[].tool-calls', 'number', 'tool calls; the rest that is counted has the name of its KPI too', opt),
      f('7.rows[].was.time', 'number', 'hours in the period before', opt),
      f('7.rows[].act[]', 'number', 'its hours by what they went on, as ACTS in lib/work.js', opt),
    ],
  },
  hours: {
    path: '/api/kpis/hours',
    code: "panel.data.watch('hours', (d) => …)",
    about:
      'When things happen: 91 days by the hour and the last 24 hours by ten minutes, for active time, spend and all that can be counted, by the names of their KPIs.',
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('reading[]', 'text', 'what is still being counted for the first time', opt),
      f('tens.at', 'time', 'where the last 24 hours start'),
      f('tens.v{}[]', 'number', 'of a figure, by its id: how much there was in each ten minutes of them'),
      f('hours.at[]', 'time', 'a day'),
      f('hours.v{}[]', 'list', 'of a figure, by its id: the 24 hours of each day'),
    ],
  },
  agents: {
    path: '/api/kpis/agents',
    code: "panel.data.watch('agents', (d) => …)",
    about: 'The agents and sessions at work now, sent again every five seconds.',
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('agents[].id', 'text', 'the agent'),
      f('agents[].name', 'text', 'what it is at'),
      f('agents[].project', 'text', 'its project'),
      f('agents[].feature', 'text', 'its feature', nul),
      f('agents[].work', 'text', 'its kind of work'),
      f('agents[].run', 'text', 'the same, as a run as a whole has it (Spread)'),
      f('agents[].model', 'text', 'its model', nul),
      f('agents[].a', 'time', 'since when'),
      f('agents[].out', 'number', 'tokens it wrote in the last ten minutes'),
    ],
  },
  tokens: {
    path: '/api/tokens',
    code: "panel.data.watch('tokens', (d) => …)",
    about:
      'Output tokens over time: the last hour by the minute, 24 hours, 7, 30 and 90 days in bars, each by project, kind of work and model; and every hour of 91 days.',
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('since', 'time', 'the first there is on record', nul),
      f('todo', 'number', 'transcripts not read for their tokens yet'),
      f('periods{}.by', 'text', 'what a bar is: minute, hour, day or week'),
      f('periods{}.at[]', 'time', 'where each bar starts'),
      f('periods{}.rows.project[].name', 'text', 'a project'),
      f('periods{}.rows.project[].v[]', 'number', 'its tokens in each bar'),
      f('periods{}.rows.work[].name', 'text', 'a kind of work'),
      f('periods{}.rows.model[].name', 'text', 'a model'),
      f('tens.at', 'time', 'where the last 24 hours start'),
      f('tens.v[]', 'number', 'tokens in each ten minutes of them'),
      f('hours.at[]', 'time', 'a day'),
      f('hours.v[]', 'list', 'its 24 hours'),
    ],
  },
  tokensNow: {
    path: '/api/tokens/now',
    code: "panel.data.watch('tokensNow', (d) => …)",
    about: 'Tokens a second over the minute before, for the last six minutes, sent again every two seconds.',
    fields: [
      f('now', 'time', 'when it was worked out'),
      f('step', 'number', 'ms between two values'),
      f('end', 'time', 'the moment of the last'),
      f('landed', 'number', 'tokens that landed in the last five minutes'),
      f('rows.project[].name', 'text', 'a project'),
      f('rows.project[].v[]', 'number', 'its tokens a second'),
      f('rows.work[].name', 'text', 'a kind of work'),
      f('rows.model[].name', 'text', 'a model'),
      f('runs[].project', 'text', 'the same by all three at once: the project'),
      f('runs[].work', 'text', 'the type of work, as a run as a whole has it'),
      f('runs[].model', 'text', 'the model', nul),
      f('runs[].v[]', 'number', 'its tokens a second'),
    ],
  },
  tests: {
    path: '/api/tests',
    code: "panel.data.watch('tests', (d) => …)",
    about:
      'The test runs of every project: those waiting, those being tested, and those over in the last two hours. Sent again as they move, at most once a second.',
    fields: [
      f('now', 'time', 'when it was read'),
      f('runs[].id', 'text', 'the run'),
      f('runs[].projectId', 'text', "its project's id"),
      f('runs[].project', 'text', 'its project'),
      f('runs[].feature', 'text', 'the feature it tests, or the branch'),
      f('runs[].kind', 'one of', 'one commit, a phase of the build, or a merge', {
        values: ['commit', 'phase', 'merge'],
      }),
      f('runs[].sha', 'text', 'the commit it tests', nul),
      f('runs[].target', 'text', 'the branch it is for', nul),
      f('runs[].step', 'one of', 'the step it is at; null while it runs and its service does not say', {
        values: ['queued', 'preparing', 'checks', 'suites', 'judging', 'tracing', 'result'],
        nul: true,
      }),
      f('runs[].since', 'time', 'when it came to that step'),
      f('runs[].asked', 'time', 'when it was asked for'),
      f('runs[].path[].step', 'text', 'a step it has been at, in order'),
      f('runs[].path[].at', 'time', 'when it came to it'),
      f('runs[].command', 'map', 'the command running now: name, app, n of how many, at, and its time limit', nul),
      f('runs[].wait', 'one of', 'what it waits for: a slot, a merge into the same branch, or a service that is down', {
        values: ['slot', 'merge', 'service'],
        nul: true,
      }),
      f('runs[].after', 'text', 'the merge it waits for', nul),
      f('runs[].folds', 'number', 'how many waiting runs it took in'),
      f('runs[].stopped', 'flag', 'its service went away in the middle of it'),
      f('runs[].result', 'one of', 'how it ended', {
        values: ['green', 'red', 'env-broken', 'conflict', 'cancelled', 'gone'],
        nul: true,
      }),
      f('runs[].landed', 'flag', 'it was merged'),
      f('runs[].failed', 'number', 'how many things it broke'),
      f('runs[].broke[].name', 'text', 'one of them: five at most'),
      f('runs[].broke[].by', 'text', 'the commit that did', nul),
      f('runs[].why', 'text', 'why it could not be tested, or had not to be', nul),
      f('today.green', 'number', 'green since midnight'),
      f('today.red', 'number', 'red since midnight'),
      f('today.other', 'number', 'any other way they ended'),
      f('last', 'map', 'the last to end: feature, project, result and when', nul),
    ],
  },
  waits: {
    path: '/api/waits',
    code: "await panel.data.read('waits')",
    about: 'What is waiting on a person: open now, put aside, and over.',
    fields: [
      f('now', 'time', 'when it was read'),
      f('open[].id', 'text', 'the wait'),
      f('open[].project', 'text', 'its project'),
      f('open[].feature', 'text', 'the feature that stopped'),
      f('open[].status', 'text', 'parked or failed'),
      f('open[].at', 'time', 'since when'),
      f('open[].why', 'text', 'why', nul),
      f('open[].next', 'text', 'what it needs', nul),
      f('open[].choices[].label', 'text', 'a way to resolve it'),
      f('open[].choices[].command', 'text', 'the command that does'),
      f('past[]', 'list', 'one that is over: from and to'),
    ],
  },
}

const TYPE = {
  text: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  flag: (v) => typeof v === 'boolean',
  time: (v) => typeof v === 'number' && v > 1e12 && v < 1e13,
  list: Array.isArray,
  map: (v) => !!v && typeof v === 'object' && !Array.isArray(v),
  'text or number': (v) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)),
  'one of': (v, x) => x.values.includes(v),
}
const word = (v) =>
  v === null
    ? 'null'
    : Array.isArray(v)
      ? 'list'
      : typeof v === 'object'
        ? 'map'
        : typeof v === 'string'
          ? 'text'
          : typeof v === 'boolean'
            ? 'flag'
            : typeof v
const MOST = 3000 // values looked at for one field: enough to find a wrong one, few enough to do on a page

/** every value at a path → { values, gone: how many places lack it, seen: how many places it could be in } */
function reach(data, at) {
  let here = [data],
    gone = 0,
    seen = 1
  for (const [, key, each] of at.matchAll(/([^.[\]{}]+)|(\[\]|\{\})/g)) {
    const next = []
    if (each)
      for (const v of here) {
        if (each === '[]' ? Array.isArray(v) : v && typeof v === 'object')
          for (const x of Object.values(v)) {
            next.push(x)
            if (next.length >= MOST) break
          }
        else if (v != null) gone++
      }
    else {
      seen = here.length
      gone = 0
      for (const v of here) {
        if (v && typeof v === 'object' && key in v) next.push(v[key])
        else if (v != null) gone++
      }
    }
    here = next
  }
  return { values: here, gone, seen }
}
export function check(feed, data, only = null) {
  return (feed?.fields ?? [])
    .filter((x) => !only || only.includes(x.at))
    .map((x) => {
      if (data == null) return { ...x, state: 'none' }
      const { values, gone } = reach(data, x.at),
        ok = TYPE[x.type] ?? (() => false)
      const bad = values.find((v) => (v === null ? !x.nullable : !ok(v, x)))
      if (bad !== undefined) return { ...x, state: 'wrong', got: word(bad) }
      if (gone && !x.optional) return { ...x, state: 'missing', gone }
      return { ...x, state: values.length ? 'met' : 'none' }
    })
}
