// 06-ridges: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'Which kind of agent is costing money, and when.',
  use: ['Finding what a costly day was spent on', 'Comparing jobs: every ridge is on one scale'],
  avoid: ['Exact dollars for one feature: use Fleet run', 'Short panels: every job needs a ridge of its own'],
  examples: [{ name: 'As it opens', about: 'the first range that has something in it', params: {} }],
  data: [
    { feed: 'spend', fields: ['roles[]', 'models[]', 'step', 'cells[]', 'guess[]', 'runs[]'] },
    {
      feed: 'fleet',
      fields: [
        'sessions[].a',
        'sessions[].b',
        'sessions[].features[].name',
        'sessions[].features[].a',
        'sessions[].features[].b',
        'sessions[].features[].open',
      ],
    },
  ],
  notes: [
    'What each session cost is recorded. How it splits between the agents in it is worked out from the tokens each one used.',
    'It covers fleet work only.',
  ],
}
