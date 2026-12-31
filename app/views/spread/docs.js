// spread: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'How long each kind of run usually takes, or what it comes to, how much that varies, and whether one at work now is slow for its kind.',
  use: [
    'Knowing how long a review, a build or a walk should take',
    'Comparing models or projects by how long their runs go on',
    'Seeing that a run at work is slow for its kind',
  ],
  avoid: ['Which came to the most in all: Bar', 'Two figures of a run at once: Run density'],
  examples: [
    { name: 'By type of work', about: 'how long each kind takes', params: {} },
    { name: 'Values on the peaks', about: 'and no KPIs at the side', params: { legend: 'peaks' } },
    { name: 'Flowing', about: 'streams of particles running over the peaks', params: { drawn: 'flow' } },
    { name: 'Flowing sheet', about: 'the particles evenly spaced', params: { drawn: 'flow', tails: 'off' } },
    { name: 'A surface', about: 'smooth, in place of particles', params: { drawn: 'surface' } },
    { name: 'Models', about: 'a peak for each, the KPIs beside them', params: { by: 'model', side: 'right' } },
    { name: 'Projects', about: 'what their runs cost', params: { by: 'project', measure: 'spend' } },
    { name: 'Fewer, larger particles', about: 'for a large panel', params: { density: '2', grain: '4' } },
    { name: 'All the same height', about: 'to compare how broad they are', params: { size: 'alike' } },
    { name: 'Tokens, left to right', about: 'one color to another', params: { measure: 'tokens', colors: 'blend' } },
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
    'Where a peak stands along the scale says what is usual, how broad it is how much that varies, and how high it is how many runs there were. Its figure is the middle run.',
    'The scale is by powers of ten: from 10 to 30 seconds is as far as from 10 to 30 minutes.',
    'A peak is a smooth shape around the figures it is told by, not a count of runs at each place. Point at it for those.',
    'It turns slowly, and stands still while something is pointed at. The button in its title bar stops it. Drag to turn it yourself; a double click turns it back.',
    'The line between the KPIs and the chart is dragged to give either more room; a double click puts it back.',
    'A slow run is past where 19 in 20 of its kind end. A kind of fewer than 40 runs has no such place.',
    'What has fewer than 12 runs, and those past the most shown, are left out.',
    'It needs WebGL, which every current browser has. Three.js is loaded only when a page has this view. Without a graphics card it draws fewer particles, and stands still.',
  ],
}
