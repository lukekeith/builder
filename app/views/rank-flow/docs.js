export default {
  answers:
    'Who had the most of something in each hour, day or week, who overtook whom, and how much there was of it all.',
  use: ['Seeing when the lead went to another', 'Following one as it climbs or falls behind'],
  avoid: ['How much each came to in all: Bar', 'How one figure changed: KPI chart'],
  examples: [
    { name: 'Who leads this week', about: 'projects by tokens written, day by day', params: {} },
    {
      name: 'Today, hour by hour',
      about: 'which project had the most work going on',
      params: { measure: 'active-time', period: '1', idle: 'gap' },
    },
    {
      name: 'Which model leads',
      about: 'models by tokens, with names at both ends',
      params: { by: 'model', names: 'both' },
    },
    {
      name: 'What the money goes on',
      about: 'types of work by spend, for a week',
      params: { measure: 'spend', by: 'work' },
    },
    {
      name: 'A quarter of commits',
      about: 'projects week by week, for 90 days',
      params: { measure: 'commits', period: '90' },
    },
    {
      name: 'Where steps fail',
      about: 'types of work by failed steps, for a week',
      params: { measure: 'failed-steps', by: 'work' },
    },
    {
      name: 'For a large screen',
      about: 'thick lines, with every amount on them',
      params: { width: 'thick', amounts: 'always', names: 'both' },
    },
    {
      name: 'For a small panel',
      about: 'the top three in thin lines',
      params: { most: 3, width: 'thin', dots: 'even' },
    },
  ],
  data: [
    {
      feed: 'days',
      fields: ['now', 'by', 'at[]', 'reading', 'rows.project[].name', 'rows.project[].v[]'],
    },
    { feed: 'focus', fields: ['7.rows[].project', '7.rows[].tokens'] },
  ],
  notes: [
    'The one with the most is on top. A dot is larger for more and hollow for nothing, and a line is faint to and from a day with nothing. Lines are wider in a larger panel unless you set their width.',
    'Projects are ranked against one another whatever is looked at. Types of work and models are those of the project the panel looks at, or of all of them together.',
    'Those with the most over the whole period are ranked, up to six. The others have no line: the card says what they came to together.',
    'Point anywhere for all there was that day, in order; an arrow is how many places one moved since the bar before. Click one to keep it in view, and press Escape or click beside it to let go.',
    'The last bar is still being counted, and the names beside it are in the order it has now. With the names on the left, they are in the order the first bar had. Equal amounts share a place. A lead shared by two, or a day with nothing, is not a lead change.',
  ],
}
