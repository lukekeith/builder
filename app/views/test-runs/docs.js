// test-runs: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'What the test service of each project is doing: which runs wait, which are being tested and at which step, for how long, and how the last ones ended.',
  use: [
    'Watching a fleet land its work',
    'Seeing which run is stuck, and what it waits for',
    'A wide panel; in a narrow one the steps of testing become one column',
  ],
  avoid: [
    'How a run’s agents are doing: Agent activity or Fleet run',
    'What was tested days ago: it shows the present',
  ],
  // in the catalog, as many as are wanted (pages/catalog/amount.js)
  amount: {
    title: 'Runs',
    feed: 'tests',
    most: 120,
    load: () => import('../../lib/testruns-sample.js').then((m) => m.testRuns),
  },
  examples: [
    { name: 'Every run', about: 'commits, phases and merges, of every project, packed as big as they fit', params: {} },
    { name: 'With labels', about: 'the name and the time beside each run', params: { labels: 'on' } },
    { name: 'Stacked', about: 'one on top of another, in the middle of each column', params: { arrange: 'stack', side: 'center', from: 'middle' } }, // prettier-ignore
    { name: 'Phases and merges', about: 'without the runs of single commits', params: { kinds: 'big' } },
    { name: 'Panels', about: 'the columns apart, and green runs kept for half an hour', params: { columns: 'panels', stay: '30' } }, // prettier-ignore
  ],
  data: [
    {
      feed: 'tests',
      fields: [
        'runs[].feature',
        'runs[].project',
        'runs[].kind',
        'runs[].step',
        'runs[].since',
        'runs[].path[].step',
        'runs[].command',
        'runs[].wait',
        'runs[].result',
        'runs[].broke[].name',
        'today.green',
        'last',
      ],
    },
    { feed: 'work', fields: ['projects[]', 'units[].p', 'fleets[].feats[]'] },
  ],
  notes: [
    'A run goes straight across, and comes in on the left of the next column: what is there makes way. New ones appear at the end of Queued, and gaps are closed.',
    'A hollow dot in Preparing is being tested by a service that does not say its step yet: it is never guessed.',
    'Point at a run to see the way it came, and how long it was at each step.',
    'Click a run to have the dashboard show the fleet run it belongs to, where there is one.',
    'How far a command is, and which agent asked for a run, are not on record, so neither is shown.',
  ],
}
