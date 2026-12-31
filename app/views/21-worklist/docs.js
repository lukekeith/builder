// 21-worklist: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'Which run built that, and when: every fleet run and agent run, newest first, to search and pick from.',
  use: [
    'Down the side of a dashboard: what is picked in it is what the other panels show',
    'Finding one run among hundreds',
  ],
  avoid: ['Wide, short panels'],
  examples: [
    { name: 'Everything', about: 'the whole record', params: {} },
    { name: 'The last 30 days', about: 'a shorter list', params: { limit: '30d' } },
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
        'units[].title',
        'units[].feature',
        'units[].model',
        'fleets[].id',
        'fleets[].feats[]',
        'fleets[].open',
      ],
    },
  ],
  notes: [
    'It tells the dashboard what was picked: a project, or a run. Run, Run detail and Agent activity follow it.',
    '⌘-click (Ctrl-click) picks several: Agent activity shows them all, the others the last one picked.',
  ],
}
