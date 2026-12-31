import { defineView, LENGTH, HOURS } from '../../schema/view.js'

export default defineView({
  id: 'ea907618-e0f4-426c-b924-9f5fe5c48b2e',
  name: 'trends',
  title: 'Time trends',
  question: 'Which work is growing, which has gone quiet — and since when?',
  scope: 'machine',
  fit: [1, 4],
  options: [
    {
      key: 'p',
      bar: {
        as: 'range: how much time is on show, which fixes what a circle is — scroll on the chart to fly through time at that scale',
        says: { 'last 24 h': '24h', today: 'day', 'this week': 'week', 'this month': 'month' },
      },
      title: 'Range',
      type: 'span',
      default: '',
      hint: 'a length, such as week or 25h',
      pattern: LENGTH,
      units: HOURS,
      words: ['day', 'week', 'month', 'all'],
      fallback: 24,
    },
    {
      key: 'by',
      bar: { as: 'a line per', says: { 'kind of work': 'kind', project: 'project' } },
      title: 'A line is',
      type: 'choice',
      values: ['kind', 'project'],
      names: ['a kind of work', 'a project'],
      default: 'kind',
    },
    {
      key: 'labels',
      bar: { as: 'labels', says: { on: '' } },
      title: 'Names',
      type: 'flag',
      values: ['', 'off'],
      names: ['shown', 'hidden'],
      default: '',
      also: ['0', 'false'],
    },
  ],
  load: () => import('./draw.js'),
})
