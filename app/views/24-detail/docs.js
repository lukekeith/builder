// 24-detail: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'What a run did, step by step: files changed, commands run, agents sent out, commits made.',
  use: ['Beside Run, to read what is behind the drawing', 'A tall, narrow panel'],
  avoid: ['Seeing how long things took side by side: Session run'],
  examples: [
    { name: 'The latest session', about: 'the newest of yours with enough in it to read', params: {} },
    { name: 'The latest fleet run', about: 'a part for each of its runs', params: { kind: 'fleet' } },
    { name: 'The latest agent run', about: 'one headless run', params: { kind: 'run' } },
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
  ],
  notes: ['It says what was done, never what was written in a file.'],
}
