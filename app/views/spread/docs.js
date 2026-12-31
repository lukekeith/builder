// spread: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'How long each kind of run usually takes, or what it comes to, how much that varies, and whether one at work now is slow for its kind.',
  use: [
    'Knowing how long a review, a build or a walk should take',
    'Comparing models or projects by how long their runs go on',
    'Seeing that one kind of run goes two ways: two bumps in one hump',
  ],
  avoid: ['Which came to the most in all: Bar', 'Two figures of a run at once: Run density'],
  examples: [
    { name: 'By type of work', about: 'how long each kind takes', params: {} },
    { name: 'Models', about: 'a hump for each', params: { by: 'model' } },
    { name: 'Projects', about: 'what their runs cost', params: { by: 'project', measure: 'spend' } },
    { name: 'All the same size', about: 'to compare their shapes', params: { size: 'alike' } },
    { name: 'Tokens, left to right', about: 'one color to another', params: { measure: 'tokens', colors: 'blend' } },
    {
      name: 'One color, solid',
      about: 'lighter, the fewer runs',
      params: { colors: 'one', color: 'teal', drawn: 'solid' },
    },
    { name: 'Lines', about: 'their edges alone', params: { drawn: 'lines', depth: 'deep' } },
    { name: 'Straight on', about: 'no depth: heights can be compared exactly', params: { depth: 'none' } },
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
    { feed: 'focus', fields: ['7.rows[].project', '7.rows[].model', '7.rows[].tokens'] },
  ],
  notes: [
    'Where a hump is says what is usual, how wide it is how much that varies, and how large it is how many runs there were. The figure under it is the middle run.',
    'The scale is by powers of ten: from 10 to 30 seconds is as far as from 10 to 30 minutes.',
    'Drag to turn it; a double click turns it back.',
    'The slow tail is the end of a hump that 19 in 20 of its runs never reach. A hump of fewer than 40 runs has none.',
    'The kinds with the fewest runs are one grey hump, and so is what has fewer than 12.',
    'With depth, a hump further back looks a little smaller. Set Depth to none to compare heights exactly.',
    'It needs WebGL, which every current browser has. Three.js is loaded only when a page has this view.',
  ],
}
