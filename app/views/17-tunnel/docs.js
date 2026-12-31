// 17-tunnel: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'When work happens: time wound into a coil, a turn an hour, with now at the centre.',
  use: ['Seeing the rhythm of a day or a week', 'A square panel that moves with the work'],
  avoid: ['Reading one run closely: Session run or Fleet run'],
  examples: [
    { name: 'The last 6 hours', about: 'a line for each run', params: {} },
    {
      name: 'The last 3 hours, filled',
      about: 'the coil filled with the colours of what was working',
      params: { p: '3h', mode: 'fill' },
    },
    {
      name: 'This week, by project',
      about: 'coloured by project, not by kind of work',
      params: { p: 'week', c: 'project' },
    },
    { name: 'This month', about: 'a turn is longer, to fit', params: { p: 'month', mode: 'fill' } },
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
        'units[].role',
        'units[].n',
        'units[].bins[]',
        'fleets[].a',
        'fleets[].b',
      ],
    },
  ],
  notes: [
    'On a dashboard it shows the moment the dashboard is at: scrub, and it flies there.',
    'The wheel zooms through time. A replay plays the stretch on screen from its start.',
  ],
}
