// 28-tokens: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'How fast tokens are being written right now, how that compares with the usual, and at which hours of which days they were.',
  use: [
    'Watching agents at work',
    'Finding the hours when most is used',
    'Any shape: the figures and the heatmap share a row, or stack in a tall panel',
  ],
  avoid: ['What it cost: Spend ridges, or the Spend KPI', 'Which agent is writing now: Treemap, Working now'],
  examples: [
    { name: 'Live', about: 'tokens a second over the last five minutes', params: {} },
    { name: 'Live, by project', about: 'who is writing', params: { by: 'project' } },
    {
      name: 'Against a target',
      about: '3M tokens a work day: blue on days over it, amber on days under',
      params: { period: '30', base: 'target', target: '3M' },
    },
    { name: 'The last hour', about: 'minute by minute', params: { period: 'hour' } },
    { name: '7 days, by type of work', about: 'each day by the work it went on', params: { period: '7', by: 'work' } },
    { name: '30 days, by model', about: 'which models wrote them', params: { period: '30', by: 'model' } },
    {
      name: 'Figures at the side',
      about: '7 days, the figures and the heatmap to the right of the chart',
      params: { period: '7', side: 'right' },
    },
    { name: 'The chart alone', about: 'no KPIs, no heatmap', params: { kpis: 'off', heatmap: 'off' } },
    { name: '90 days', about: 'a bar a week', params: { period: '90', chart: 'bars' } },
  ],
  data: [
    {
      feed: 'tokensNow',
      fields: [
        'now',
        'step',
        'end',
        'landed',
        'rows.project[].name',
        'rows.project[].v[]',
        'rows.work[].name',
        'rows.model[].name',
      ],
    },
    {
      feed: 'tokens',
      fields: [
        'now',
        'since',
        'todo',
        'periods{}.by',
        'periods{}.at[]',
        'periods{}.rows.project[].name',
        'periods{}.rows.project[].v[]',
        'tens.at',
        'tens.v[]',
        'hours.at[]',
        'hours.v[]',
      ],
    },
  ],
  notes: [
    'Above and below are not good and bad: pick any two colors. A target is for a work day, and scaled to what a point is — an eighth of it for an hour, five of it for a week.',
    'The scale under a figure runs from its min to its max, its own line in the above or below color: of the last five minutes for Now, of the hours, days or weeks for the average. A figure too low for it leaves it out.',
    'Drag the line between the chart and the KPIs to give either more room; a double click puts it back. A dashboard panel keeps the size. Low KPIs say less: first the scale goes, then the line under the value.',
    'The last stretch of the line is dashed: that hour, day or week is not over.',
    'Output tokens, as the Tokens a second KPI counts them. A reply is counted when it is finished.',
    'The min of an average is of the bars that are over and had any tokens; otherwise it would nearly always be nothing.',
  ],
}
