// token-heatmap, the Heatmap: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'At which hours of which days something happened (tokens written, spend, commits, tool calls, test runs…), and which days and hours come to the most.',
  use: [
    'Seeing the rhythm of the weeks',
    'Finding the hours when most is used',
    'A wide panel: time runs across it, the hours of the day down its side',
  ],
  avoid: ['How fast it is right now, or who is writing: Token monitor', 'What it cost: Spend ridges'],
  examples: [
    { name: '30 days', about: 'a column for each day, a cell for each hour', params: {} },
    { name: 'Active time', about: 'when anything was at work', params: { measure: 'active-time' } },
    { name: 'Commits', about: 'when your work lands', params: { measure: 'commits' } },
    { name: 'Spend', about: 'when the money goes', params: { measure: 'spend' } },
    { name: '7 days', about: 'the week, larger', params: { period: '7' } },
    { name: '90 days', about: 'for a wide panel', params: { period: '90' } },
    { name: '24 hours', about: 'a cell for each ten minutes', params: { period: '1' } },
    { name: 'Against a target', about: 'one color above it, another below', params: { base: 'target', target: '1M' } },
    { name: 'Military time', about: '000 to 2300, and 12/07', params: { hours: 'military', days: 'slash' } },
    { name: 'No gap', about: 'the cells against each other', params: { gap: 'off' } },
    { name: 'Cells alone', about: 'no totals, in another color', params: { totals: 'off', color: 'teal' } },
  ],
  data: [
    { feed: 'tokens', fields: ['now', 'todo', 'tens.at', 'tens.v[]', 'hours.at[]', 'hours.v[]'] },
    { feed: 'hours', fields: ['now', 'reading[]', 'tens.at', 'tens.v{}[]', 'hours.at[]', 'hours.v{}[]'] },
  ],
  notes: [
    'The bars along the edges are what each day, and each hour of the day over the whole period, comes to. A panel with little room leaves them out.',
    'Five shades, by the square root of how much there was: an ordinary hour still shows beside the busiest one.',
    'Measured against a target, a day is held to all of it and an hour to an eighth; an hour of the day, to that for every day with any. Against the average, each is held to the average of its own kind.',
    'On a dashboard it follows the clock: scrub back, and what came later turns faint and leaves the totals.',
    'Active time is hours in which anything was at work, so an hour is an hour at most. Spend is that of headless runs.',
    'Different files are not offered: one changed in two hours would count twice.',
    'Tokens are output tokens. A reply is counted when it is finished.',
  ],
}
