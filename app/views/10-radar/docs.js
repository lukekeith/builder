// 10-radar: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'What is waiting on a person, and for how long. You are the centre; the longer a thing waits, the further out it is.',
  use: ['Beside a fleet that runs unattended', 'A square panel you can see from across the room'],
  avoid: ['Resolving a wait: Open waits, in KPIs, opens them'],
  examples: [
    { name: 'The last month', about: 'waits that are over stay, faint, for a month', params: {} },
    { name: 'The last day', about: 'little but what is waiting now', params: { p: '1d' } },
    { name: 'Everything', about: 'every wait on record', params: { p: 'all' } },
  ],
  data: [
    { feed: 'activity', fields: ['stops[].feature', 'stops[].at', 'stops[].status', 'stops[].why', 'stops[].next'] },
    {
      feed: 'fleet',
      fields: [
        'sessions[].a',
        'sessions[].b',
        'sessions[].features[].name',
        'sessions[].features[].a',
        'sessions[].features[].b',
        'sessions[].features[].runs[].a',
      ],
    },
  ],
  notes: ['The rings are closer together further out, so a minute and a day both fit.'],
}
