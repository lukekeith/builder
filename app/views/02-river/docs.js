// 02-river: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'Where every feature in the fleet is right now, stage by stage, and whether a stage is taking longer than it usually does.',
  use: ['Watching a fleet run: what is moving, and what is late', 'A wide panel under a larger view'],
  avoid: [
    'Looking back over weeks: it shows what is in hand, and what merged lately',
    'Narrow panels: every stage is a column',
  ],
  examples: [
    { name: 'As many rows as fit', about: 'every feature in hand, and those that merged in the last day', params: {} },
    { name: 'Four rows', about: 'for a short, wide panel', params: { rows: '4' } },
    { name: 'The last week', about: 'features stay for a week after they merge', params: { recent: '168' } },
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
        'sessions[].features[].stages',
        'sessions[].features[].open',
        'sessions[].features[].status',
        'sessions[].features[].runs[].stage',
        'sessions[].features[].runs[].a',
        'sessions[].features[].runs[].b',
      ],
    },
  ],
  notes: [
    "The tick in each cell is what that stage usually takes, from the project's earlier features. With few of them it is a rough guide.",
  ],
}
