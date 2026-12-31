// 20-trends: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'Which kinds of work, or which projects, are growing, and which have gone quiet.',
  use: ['Looking back over weeks', 'A panel near square'],
  avoid: ['Exact amounts: use KPI chart'],
  examples: [
    { name: 'The last day', about: 'a line for each kind of work', params: {} },
    { name: 'This month, by project', about: 'a line for each project', params: { p: 'month', by: 'project' } },
    { name: 'This week, no names', about: 'for a small panel', params: { p: 'week', labels: 'off' } },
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
        'units[].role',
        'units[].n',
        'units[].bins[]',
      ],
    },
  ],
  notes: ['The centre is now, and every circle is a round time before it.'],
}
