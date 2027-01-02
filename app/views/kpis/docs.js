// kpis: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'How a period went, in figures: how much was done, what it cost, how well it went, and how each changed.',
  use: ['The top of a dashboard', 'Any size: tiles are laid out again to fit'],
  avoid: ['One figure studied closely: KPI chart'],
  examples: [
    { name: 'Overview', about: 'the ten that say the most', params: {} },
    { name: 'Usage', about: 'time, spend and activity', params: { set: 'usage' } },
    { name: 'Quality and flow', about: 'how well it went, and how fast', params: { set: 'quality' } },
    { name: 'Comparable', about: 'figures that do not depend on how much was done', params: { set: 'compare' } },
    { name: 'Compact', about: 'six small tiles', params: { set: 'compact' } },
    { name: 'Every state', about: 'good, bad, no data, a wait: each a tile can be in', params: { set: 'states' } },
    { name: 'A row, by the hour', about: 'for a strip across the top', params: { layout: 'row', period: '1' } },
  ],
  data: [
    {
      feed: 'kpis',
      fields: [
        'now',
        'buckets{}.by',
        'buckets{}.at[]',
        'kpis{}.7.cur',
        'kpis{}.7.prev',
        'kpis{}.7.detail[]',
        'kpis{}.7.before[]',
      ],
    },
    { feed: 'waits', fields: ['open[].id', 'open[].status', 'open[].at', 'past[]'] },
  ],
  notes: [
    "Which KPIs are shown, and how each is drawn, is chosen on the view itself: Edit KPIs here, the grid button in a panel's title bar. Which are shown can be ticked in the Data tab of a panel's settings too.",
  ],
}
