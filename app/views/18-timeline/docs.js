// 18-timeline: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers: 'What moment every view on a dashboard is showing, and moves them all to another.',
  use: [
    'On any dashboard that is looked back over',
    'Two together: a short one to move the playhead on, and a long one that shows where it is in the month and moves it',
    'A strip across the whole width, 80 to 120 px high',
  ],
  avoid: ['On its own: it is the handle for the other views', 'Anything near square'],
  examples: [
    { name: 'The last 12 hours', about: 'the strip with its controls under it', params: {} },
    { name: 'The last 6 hours, controls above', about: 'finer steps', params: { span: '6h', controls: 'above' } },
    {
      name: 'The last 30 days, to go with a shorter one',
      about: 'no controls, a playhead only to look at, and the windows of the shorter timelines beside it',
      params: { span: '30d', controls: 'none', head: 'show' },
    },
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
        'units[].bins[]',
        'fleets[].a',
        'fleets[].b',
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
    { feed: 'activity', fields: ['sessions{}[].a', 'sessions{}[].b'] },
  ],
  notes: [
    'Every timeline on a dashboard reads one clock, so there is one playhead. What each has of its own is its window: the stretch of time it shows.',
    'A timeline draws the windows of the shorter ones. Drag a window to move that timeline, or its edge to zoom it.',
    'On its own page it is drawn at three heights at once, all on one clock, over a long one.',
  ],
}
