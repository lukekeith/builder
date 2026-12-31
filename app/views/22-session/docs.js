// 22-session: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'What one session was asked, what it did for each request, and how long it took.',
  use: ['Going back over a session of your own', 'Seeing when agents were sent out, and what waited on them'],
  avoid: ['The words of a step: Run detail'],
  examples: [
    { name: 'The latest session', about: 'the newest one of yours', params: {} },
    {
      name: 'The latest agent run',
      about: 'the headless runs that built a feature, end to end',
      params: { kind: 'run' },
    },
  ],
  data: [
    {
      feed: 'session',
      fields: [
        'kind',
        'title',
        'a',
        'b',
        'parts[].a',
        'parts[].b',
        'parts[].stretches[].a',
        'agents[].role',
        'agents[].a',
        'agents[].b',
        'bands.own',
        'asks[].a',
        'asks[].text',
        'did[]',
      ],
    },
    { feed: 'sessions', fields: ['sessions{}.busy'] },
  ],
  notes: [],
}
