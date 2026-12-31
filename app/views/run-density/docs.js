// run-density: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'How long runs usually work and what they come to (tool calls, tokens, spend, lines, files, test runs or failed steps), for all work or one kind of it, and whether one at work now is unlike the rest.',
  use: [
    'Noticing a run that goes on much longer than its kind does',
    'Seeing what is usual before deciding a run is stuck',
    'Comparing kinds of work: a review with a build',
  ],
  avoid: ['When the work happened: Agent activity or Work timeline', 'What a day cost: Spend ridges'],
  examples: [
    { name: 'All work', about: 'hexagons, stronger the more runs are in one', params: {} },
    { name: 'Tokens', about: 'what a run wrote, by how long it worked', params: { measure: 'tokens' } },
    { name: 'Spend', about: 'what a run cost, by how long it worked', params: { measure: 'spend' } },
    { name: 'Lines added', about: 'only the runs that added any', params: { measure: 'lines-added' } },
    { name: 'Contours', about: 'lines that hold 20, 50, 80 and 95% of the runs', params: { drawn: 'contours' } },
    { name: 'Building', about: 'one kind of work', params: { kind: 'building' } },
    { name: 'Reviewing', about: 'as contours', params: { kind: 'reviewing', drawn: 'contours' } },
    { name: '7 days', about: 'the week alone', params: { period: '7' } },
    {
      name: 'Finished runs alone',
      about: 'no dots, no totals',
      params: { running: 'off', totals: 'off', color: 'teal' },
    },
  ],
  data: [
    {
      feed: 'work',
      fields: [
        'bin',
        'projects[]',
        'units[].id',
        'units[].k',
        'units[].role',
        'units[].what',
        'units[].a',
        'units[].b',
        'units[].last',
        'units[].n',
        'units[].bins[]',
      ],
    },
    { feed: 'measure', fields: ['step', 'reading', 'runs{}[]'] },
    { feed: 'agents', fields: ['agents[].id', 'agents[].a'] },
  ],
  notes: [
    'Runs that had none of what is up the side are left out, and counted at the top: most reviews add no lines.',
    'What a run cost is its share of what its session recorded, by the tokens it used. A session at the keyboard says what it cost when it ends, so one at work is not shown for spend.',
    'Both scales are by powers of ten: from 10 to 30 seconds is as far as from 10 to 30 minutes.',
    'A dot turns amber when it is outside the line 95% of the finished runs of its own kind lie in, whichever kind is shown. One that has only begun does not count, and a kind with fewer than 40 finished runs is not judged.',
    'An agent or a headless run is one with its pauses, which are not counted as time; quiet for over two hours, it was over. A session is one for each spell of work, up to its last tool call.',
    'On a dashboard it follows the clock: scrub back, and it shows what was at work then among what was over by then.',
    'Point at a hexagon to see the latest runs in it, and at a dot to see the way it came.',
  ],
}
