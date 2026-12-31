// 19-agent-timeline: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'When fleets and agents ran, over a day, a month or years.',
  use: ['A low, wide panel: it still reads at a few dozen px high', 'Finding when something ran, and going to it'],
  avoid: ['What an agent did: pick it, and look at Run detail'],
  examples: [
    { name: 'Everything', about: 'all there is on record', params: {} },
    { name: 'The last day', about: 'each run wide enough to read', params: { p: '1d' } },
    { name: 'Fleets only', about: 'over the last month', params: { p: '1mo', show: 'fleets' } },
    {
      name: 'Agents, from the top',
      about: 'the last week, rows filled from the top down',
      params: { p: '7d', show: 'agents', align: 'top' },
    },
  ],
  data: [
    {
      feed: 'work',
      fields: [
        'projects[]',
        'units[].p',
        'units[].k',
        'units[].a',
        'units[].b',
        'units[].id',
        'units[].role',
        'units[].feature',
        'fleets[].id',
        'fleets[].a',
        'fleets[].b',
        'fleets[].feats[]',
      ],
    },
  ],
  notes: ['On a dashboard, a press on a fleet run takes every view to it.'],
}
