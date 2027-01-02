export default {
  answers:
    'Who had the most of something in each hour, day or week, who overtook whom, and how much there was of it all.',
  use: ['Seeing when the lead went to another', 'Following one as it climbs or falls behind'],
  avoid: ['How much each came to in all: Bar', 'How one figure changed: KPI chart'],
  examples: [
    { name: 'Where the money goes', about: 'what each project spent, day by day for a week', params: {} },
    {
      name: 'Who had today',
      about: 'which project had the most of your time, hour by hour',
      params: { measure: 'active-time', period: '1', drawn: 'shares' },
    },
    {
      name: 'Which model does the work',
      about: 'tokens by model, as shares, for 30 days',
      params: { measure: 'tokens', by: 'model', period: '30', drawn: 'shares' },
    },
    {
      name: 'What the money is for',
      about: 'spend by type of work, for a week',
      params: { by: 'work' },
    },
    {
      name: 'A quarter of commits',
      about: 'week by week, for 90 days',
      params: { measure: 'commits', period: '90' },
    },
    {
      name: 'Where steps fail',
      about: 'failed steps by type of work, for a week',
      params: { measure: 'failed-steps', by: 'work', drawn: 'lines' },
    },
    {
      name: 'Top three',
      about: 'places alone, for a small panel',
      params: { measure: 'tokens', most: 3, drawn: 'lines' },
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
    'The one with the most is on top. Amounts are best for which days were large, and who made them so: a bar is as high as what the day came to. Share of each day is best for how the balance shifts, whatever the day came to: every bar is full, and the card gives percentages. A small day can look as weighty as a large one there, so the amount is beside them.',
    'Places are best for who overtook whom. A dot is larger for more and hollow for nothing, and the lines are wider in a larger panel unless you set their width.',
    'Those with the most over the whole period are ranked, up to six. The others are one, in grey at the foot, and have no place.',
    'Point anywhere for all there was that day, in order; an arrow is how many places one moved since the bar before. Click one to keep it in view, and press Escape or click beside it to let go.',
    'The last bar is still being counted, and the names beside it are in the order it has now. With the names on the left, they are in the order the first bar had. Equal amounts share a place. A lead shared by two, or a day with nothing, is not a lead change.',
  ],
}
