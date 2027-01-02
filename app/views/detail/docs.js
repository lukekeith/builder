// detail: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'What a run did, step by step: files changed, commands run, agents sent out, commits made. With nothing picked: everything that is running, each in a few lines.',
  use: ['Beside Run, to read what is behind the drawing', 'A tall, narrow panel'],
  avoid: ['Seeing how long things took side by side: Session run'],
  examples: [
    { name: 'The latest session', about: 'the newest of yours with enough in it to read', params: {} },
    { name: 'The latest fleet run', about: 'a part for each of its runs', params: { kind: 'fleet' } },
    { name: 'The latest agent run', about: 'one headless run', params: { kind: 'run' } },
    {
      name: 'Everything running',
      about: 'each thing at work, and what it did lately in short',
      params: { kind: 'all' },
    },
    { name: 'Oldest first', about: 'the run read from its start', params: { order: 'oldest' } },
  ],
  data: [
    {
      feed: 'detail',
      fields: [
        'kind',
        'title',
        'a',
        'b',
        'totals',
        'parts[].id',
        'parts[].items[].at',
        'parts[].items[].ms',
        'parts[].items[].kind',
        'parts[].items[].text',
        'parts[].items[].failed',
        'parts[].items[].items',
      ],
    },
    { feed: 'work', fields: ['units[].a', 'units[].b', 'fleets[].open'] },
    {
      feed: 'fleet',
      fields: ['sessions[].features[].id', 'sessions[].features[].open', 'sessions[].features[].progress'],
    },
    { feed: 'waits', fields: ['open[].id', 'open[].at', 'open[].why'] },
  ],
  notes: [
    'It says what was done, never what was written in a file.',
    'Of everything running, steps in a row are one line; a commit, something you asked, a pause of ten minutes or half an hour of work begins another. It is of the present, wherever the clock is.',
  ],
}
