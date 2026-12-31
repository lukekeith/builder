// day-clock, the Clock: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'At which hours of the day most of something happens: tokens written, spend, commits, tool calls, test runs…',
  use: [
    'Seeing the shape of a day at a glance',
    'Finding the hours most is done in, or most is spent in',
    'A square panel',
  ],
  avoid: ['Which days it happened on: Heatmap', 'Comparing two hours closely: the bars down the side of the Heatmap'],
  examples: [
    { name: 'Clock', about: '30 days of tokens written', params: {} },
    { name: 'Rings', about: 'a ring for each day', params: { drawn: 'rings' } },
    { name: 'Lines added', about: 'when code is written', params: { measure: 'lines-added' } },
    {
      name: 'A week of commits',
      about: 'in another color',
      params: { measure: 'commits', period: '7', color: 'teal' },
    },
    { name: 'Military time', about: '000 to 2100', params: { hours: 'military' } },
  ],
  data: [
    { feed: 'tokens', fields: ['now', 'todo', 'hours.at[]', 'hours.v[]'] },
    { feed: 'hours', fields: ['now', 'reading[]', 'hours.at[]', 'hours.v{}[]'] },
  ],
  notes: [
    'The area of a wedge is how much there was, so an hour with twice as much has a wedge twice as large, not twice as long.',
    'The dashed circle is an average hour. The short line in the middle is the hour it is now.',
    'A panel too small for a ring for each day has the newest ones, and says from when.',
    'On a dashboard it follows the clock: scrub back, and what came later leaves the totals.',
    'Different files are not offered: one changed in two hours would count twice.',
  ],
}
