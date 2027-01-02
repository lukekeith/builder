// agent-constellation: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'For one fleet run: the agents each feature has sent out, which of them are at work at the same time, how far each feature is from merging, and which has stopped for you.',
  use: [
    'Watching a fleet as its features close in on main',
    'Seeing which agents worked at the same time',
    'Spotting an agent that is taking longer than its kind usually does: Bloom',
  ],
  avoid: [
    'Everything that runs, in every project: Running now',
    'When each step happened, and when the rest may: Fleet run',
    'What one agent did, step by step: Run detail',
  ],
  examples: [
    {
      name: 'Closing in',
      about: 'every feature on one circle, working its way in to main',
      params: {},
    },
    {
      name: 'Bloom',
      about: 'a petal for each agent, as long as it has worked',
      params: { layout: 'bloom' },
    },
    {
      name: 'Hive',
      about: 'a cell for each agent, filling as it works',
      params: { layout: 'hive' },
    },
  ],
  data: [
    {
      feed: 'activity',
      fields: [
        'sessions{}[].id',
        'sessions{}[].parent',
        'sessions{}[].role',
        'sessions{}[].what',
        'sessions{}[].feature',
        'sessions{}[].model',
        'sessions{}[].a',
        'sessions{}[].b',
        'sessions{}[].ev[]',
        'stops[].feature',
        'stops[].at',
        'stops[].why',
        'stops[].next',
      ],
    },
    {
      feed: 'fleet',
      fields: [
        'default',
        'sessions[].a',
        'sessions[].b',
        'sessions[].features[].name',
        'sessions[].features[].a',
        'sessions[].features[].b',
        'sessions[].features[].open',
        'sessions[].features[].size',
        'sessions[].features[].progress',
        'sessions[].features[].readings[]',
        'sessions[].features[].runs[].lane',
        'sessions[].features[].runs[].a',
        'sessions[].features[].runs[].b',
        'sessions[].features[].runs[].disp[].k',
        'sessions[].features[].runs[].disp[].ms',
        'off[]',
      ],
    },
    { feed: 'work', fields: ['projects[]', 'ids[]', 'units[].p', 'units[].n'] },
  ],
  notes: [
    'Point at an agent or a feature for its card. A click keeps it and dims what had nothing to do with it: for an agent, all that did not work at the same time. Escape or a click beside it lets go.',
    'Closing in: a feature starts at the rim and has merged when it is on the green ring of main. An agent at work is bright and joined to its feature. One that has ended stays where it was sent out, larger the more calls it made. What builds is on one side of the line, what checks on the other.',
    'The bright stretch that runs along a line is a tool call. With reduced motion there is none, and nothing glides.',
    'Small hollow dots ahead are the tasks the plan still has, the final review and the walk. Where they are is a guess. Fix rounds cannot be known ahead, so none are drawn.',
    'Bloom: the dashed ring is how long that kind of agent usually takes, from the ones of this project that had ended by then. A petal past it is running long. A notch is a tool call.',
    'Hive: a cell at work fills up to the time its kind usually takes. Cells go round the middle in the order the agents were sent out.',
    'How far a feature is comes from the fleet, as in Fleet run. Red is a feature that has stopped for you: its card says why.',
    'On a dashboard it shows the fleet runs that are picked, or the one of the moment on the clock.',
  ],
}
