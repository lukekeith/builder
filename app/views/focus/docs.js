// focus: its docs, as the catalog shows them. A field of data is named as lib/feeds.js names it.
export default {
  answers:
    'Where the time, money, tokens, commits, tool calls, lines, files, test runs, tasks and the like of a period went, and what took more than before; or, live, which agents are at work now and how much each is writing.',
  use: [
    'Seeing at a glance what takes the most',
    'Working now, on a dashboard that watches agents',
    'A panel near square; a narrow one becomes a list',
  ],
  avoid: ['How something moved over time: KPI chart or Token monitor', 'What is waiting on you: Needs-you radar'],
  examples: [
    { name: 'Where time goes', about: 'projects, and the features in each, by active time', params: {} },
    {
      name: 'Working now',
      about:
        'live: a block for each agent, by the tokens it wrote in the last ten minutes, coloured by its kind of work',
      params: { map: 'now' },
    },
    {
      name: 'Where money goes',
      about: 'kinds of work, and the projects in each, by spend',
      params: { map: 'money', period: '30' },
    },
    { name: 'Rework', about: 'features, and how much of each was fixing', params: { map: 'rework', period: '30' } },
    { name: 'Model mix', about: 'which model does which work, by spend', params: { map: 'models', period: '30' } },
    {
      name: 'What time goes on',
      about: 'thinking, shell, tests, reading, editing, in each project',
      params: { map: 'activity' },
    },
    {
      name: 'Spend against the period before',
      about: 'red where more was spent, green where less',
      params: { map: 'money', color: 'change' },
    },
    { name: 'Tokens by project', about: 'one block a project', params: { by: 'tokens', within: 'none' } },
    { name: 'Lines added', about: 'projects, and the features in each, by lines', params: { by: 'lines-added' } },
    {
      name: 'Test runs by kind of work',
      about: 'who runs the tests',
      params: { by: 'test-runs', group: 'work', within: 'project' },
    },
    { name: 'Labels in the corner', about: 'one small size, for many blocks', params: { labels: 'corner' } },
    { name: 'As a list', about: 'ranked bars, whatever the shape', params: { as: 'list' } },
  ],
  data: [
    {
      feed: 'focus',
      fields: [
        'now',
        '7.had.time',
        '7.rows[].project',
        '7.rows[].feature',
        '7.rows[].work',
        '7.rows[].model',
        '7.rows[].time',
        '7.rows[].spend',
        '7.rows[].tokens',
        '7.rows[].commits',
        '7.rows[].tool-calls',
        '7.rows[].was.time',
        '7.rows[].act[]',
      ],
    },
    {
      feed: 'agents',
      fields: [
        'now',
        'agents[].id',
        'agents[].name',
        'agents[].project',
        'agents[].work',
        'agents[].a',
        'agents[].out',
      ],
    },
  ],
  notes: [
    'A map is a choice of what to group by, size by and colour by. Pick one, then change any of the three.',
    'Time is shared out where several are at work at once, so the blocks add up to the Active time KPI.',
    "Kinds of work are known for fleet runs and the agents sent out. A session of your own is 'at the keyboard', and a run started without a fleet is 'headless runs'.",
    'Commits, sessions and fleet runs are known by their project alone; features landed by project and feature; tasks by those and the model. Grouped by anything else, they are shown by project.',
    'A file that several agents changed is shared out among them, so the blocks add up to how many different files there were.',
    'Failed steps are how many failed; the KPI of that name is their share of all steps.',
    'Spend is that of headless runs; your own sessions are not in it.',
    'A name is as large as its value is beside the largest: --scale (0 to 1) of --most, and no larger than --fit, what its block has room for.',
  ],
}
