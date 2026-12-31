// bars, the Bar: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'Which projects, features, kinds of work or models come to the most of anything that can be counted, and how much of it there was each day.',
  use: [
    'Comparing projects or features side by side: lengths are easier to compare than the blocks of a treemap',
    'Seeing whether each one is up or down on the period before',
    'By day: how much there was, day by day, and whose it was',
  ],
  avoid: ['One figure over time, against a target: KPI chart', 'At which hours it happens: Heatmap or Clock'],
  examples: [
    { name: 'Ranked', about: 'tokens written, by project', params: {} },
    { name: 'Features', about: 'in the color of their project', params: { by: 'feature' } },
    { name: 'Models by spend', about: 'where the money goes', params: { measure: 'spend', by: 'model' } },
    { name: 'By day', about: 'a bar for each day, in parts', params: { drawn: 'days' } },
    {
      name: 'Lines by type of work',
      about: 'a week',
      params: { measure: 'lines-added', drawn: 'days', by: 'work', period: '7' },
    },
    { name: '24 hours', about: 'a bar for each hour', params: { drawn: 'days', period: '1' } },
    { name: '90 days', about: 'a bar for each week', params: { drawn: 'days', period: '90' } },
    { name: 'No mark', about: 'the bars alone', params: { mark: 'off' } },
  ],
  data: [
    {
      feed: 'focus',
      fields: [
        'reading[]',
        '7.had.time',
        '7.rows[].project',
        '7.rows[].feature',
        '7.rows[].work',
        '7.rows[].model',
        '7.rows[].tokens',
        '7.rows[].was.time',
      ],
    },
    { feed: 'days', fields: ['now', 'by', 'at[]', 'reading', 'rows.project[].name', 'rows.project[].v[]'] },
  ],
  notes: [
    'As many bars as there is room for, and the rest as a number: together they can be more than any one of them. A taller panel shows more of them.',
    'A project keeps its color from one period and figure to another, and in both kinds of bar. Past the sixth they are grey: more colors could not be told apart.',
    'By feature, work that was for no feature is left out, and is in no share.',
    'Active time is shared among those at work at once, so the bars add up to the time anything was at work.',
    'Files changed are different files: one changed on two days counts on both, so by day no total is said.',
    'It shows the latest there is, whatever moment the dashboard looks back at.',
  ],
}
