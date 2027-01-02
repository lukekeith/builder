export default {
  answers:
    'Who had the most of something in each hour, day or week, who overtook whom, and how much there was of it all.',
  use: ['Seeing when the lead went to another', 'Following one as it climbs or falls behind'],
  avoid: ['How much each came to in all: Bar', 'How one figure changed: KPI chart'],
  examples: [
    { name: 'Who spends the most', about: 'projects by spend, day by day for a week', params: {} },
    {
      name: 'Who had today',
      about: 'which project had the most of your time, hour by hour',
      params: { measure: 'active-time', period: '1' },
    },
    {
      name: 'What the tokens go on',
      about: 'types of work against one another, for a week',
      params: { measure: 'tokens', by: 'work', names: 'left' },
    },
    {
      name: 'Which model leads',
      about: 'models by tokens, in thick lines',
      params: { measure: 'tokens', by: 'model', width: 'thick' },
    },
    {
      name: 'A quarter of commits',
      about: 'projects week by week, for 90 days',
      params: { measure: 'commits', period: '90' },
    },
    {
      name: 'Where steps fail',
      about: 'failed steps by type of work, for a week',
      params: { measure: 'failed-steps', by: 'work' },
    },
    {
      name: 'Top three',
      about: 'thin lines, for a small panel',
      params: { measure: 'tokens', most: 3, width: 'thin' },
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
    'Those with the most over the whole period are ranked, up to six. The others have no line: the card says what they came to together.',
    'Point anywhere for all there was that day, in order; an arrow is how many places one moved since the bar before. Click one to keep it in view, and press Escape or click beside it to let go.',
    'The last bar is still being counted, and the names beside it are in the order it has now. With the names on the left, they are in the order the first bar had. Equal amounts share a place. A lead shared by two, or a day with nothing, is not a lead change.',
  ],
}
