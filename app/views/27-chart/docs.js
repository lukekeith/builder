// 27-chart: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'How one figure moved over a period: where it was, where it is, and against what.',
  use: ['One KPI that matters enough for a panel of its own', 'Two figures set against each other'],
  avoid: ['Several figures at a glance: KPIs'],
  examples: [
    { name: 'Spend, 30 days', about: 'the plain chart', params: {} },
    {
      name: 'Full axes and trends',
      about: 'ticks, values, an average, a straight fit and the period before',
      params: { axes: 'full', trends: 'all' },
    },
    {
      name: 'Above and below the usual',
      about: 'the line coloured by whether it beat the period before',
      params: { kpi: 'tasks-done', sections: 'usual' },
    },
    {
      name: 'Spend against tasks',
      about: 'a second figure on a scale of its own',
      params: { vs: 'tasks-done', axes: 'full' },
    },
    { name: 'Running total', about: 'added up through the period', params: { kpi: 'commits', as: 'total' } },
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
  ],
  notes: [],
}
