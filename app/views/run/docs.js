// run: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'What is running now, in every project; and once a run is picked, what happened in it: a fleet run as Fleet run draws it, the rest as Session run.',
  use: ['The large panel of a dashboard, by itself or beside a Work list'],
  avoid: ['A panel that is to stay on the fleet or on everything at work: Fleet run or Running now'],
  examples: [
    { name: 'Everything running', about: 'as it is while nothing is picked', params: {} },
    { name: 'A fleet run', about: 'as if one had been picked', params: { kind: 'fleet' } },
    { name: 'A session', about: 'one of your own', params: { kind: 'session' } },
    { name: 'An agent run', about: 'a feature built by a headless run', params: { kind: 'run' } },
  ],
  data: [
    {
      feed: 'fleet',
      fields: [
        'sessions[].a',
        'sessions[].b',
        'sessions[].features[].name',
        'sessions[].features[].a',
        'sessions[].features[].b',
        'sessions[].features[].size',
        'sessions[].features[].runs[].lane',
        'sessions[].features[].runs[].stage',
      ],
    },
    { feed: 'session', fields: ['kind', 'a', 'b', 'parts[].a', 'bands.own', 'asks[].a'] },
  ],
  notes: [
    'While nothing is picked it is Running now: on a dashboard a click on a row there opens that run here in full, and every other panel follows.',
    '“All running”, in the title bar or in the top right corner of a panel without one, goes back to everything that is running, in all projects, as the same row in the work list does. The clock goes back to now only where picking the run had moved it.',
    'Until Running now is approved in the catalog it shows the newest fleet run while nothing is picked, and has no such button.',
    'It loads Running now, Fleet run or Session run inside itself, so it needs what they need.',
  ],
}
