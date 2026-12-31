// 11-equalizer: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'Which agents are running now, and how busy each one is.',
  use: ['Watching a fleet at work', 'A thin strip of six meters for the whole fleet'],
  avoid: ['Time spent: a bar is calls made, not hours'],
  examples: [
    { name: 'Heatmap', about: 'a cell for each agent, brighter as it does more', params: {} },
    { name: 'Equalizers', about: 'six bars for each agent, one for each kind of work', params: { look: 'equalizer' } },
    { name: 'The whole fleet', about: 'six meters, all agents together', params: { v: 'fleet', look: 'equalizer' } },
    {
      name: 'The whole fleet, small',
      about: 'for a strip about 80 px high',
      params: { v: 'fleet', look: 'equalizer', size: 'sm' },
    },
  ],
  data: [
    {
      feed: 'activity',
      fields: [
        'bands[]',
        'sessions{}[].id',
        'sessions{}[].parent',
        'sessions{}[].role',
        'sessions{}[].feature',
        'sessions{}[].a',
        'sessions{}[].b',
        'sessions{}[].ev[]',
      ],
    },
    {
      feed: 'fleet',
      fields: [
        'sessions[].a',
        'sessions[].b',
        'sessions[].features[].name',
        'sessions[].features[].a',
        'sessions[].features[].b',
      ],
    },
  ],
  notes: [
    'On a dashboard it shows what is picked: a fleet run, a session or an agent run, or several of them. With nothing picked, the fleet run that started last.',
    'A bar jumps when an agent makes that kind of call and falls away after. Flat bars are an agent that is waiting.',
  ],
}
