// fleet-run: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'What happened inside one fleet run, and what could be known of the rest at each moment.',
  use: ['The large panel of a dashboard that watches a fleet', 'Going back over a run to see where the time went'],
  avoid: ['More than one fleet run at once: Agent timeline', 'Small panels: under about 500 px wide the titles go'],
  examples: [
    { name: 'As it opens', about: 'the latest fleet run', params: {} },
    {
      name: 'Rows that fill the panel',
      about: 'every feature in sight, whatever the height',
      params: { rows: 'auto' },
    },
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
        'sessions[].features[].cost',
        'sessions[].features[].runs[].lane',
        'sessions[].features[].runs[].stage',
        'sessions[].features[].runs[].cost',
        'sessions[].features[].runs[].disp[].k',
        'sessions[].features[].runs[].disp[].t',
        'sessions[].features[].runs[].disp[].ms',
      ],
    },
  ],
  notes: [
    'Right of the line is a forecast, made only of what was known at that moment.',
    'On a dashboard it shows the fleet run picked in Work list, or the latest.',
  ],
}
