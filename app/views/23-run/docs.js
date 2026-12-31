// 23-run: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'What happened in the run that is picked, drawn as its kind is: a fleet run as Fleet run, the rest as Session run.',
  use: ['The large panel beside a Work list'],
  avoid: ['A dashboard with nothing to pick a run in: choose Fleet run or Session run'],
  examples: [
    { name: 'A fleet run', about: 'as if one had been picked', params: {} },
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
  notes: ['It loads Fleet run or Session run inside itself, so it needs what they need.'],
}
