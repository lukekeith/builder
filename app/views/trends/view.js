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
      title: 'A line is',
      type: 'choice',
      values: ['kind', 'project'],
      names: ['a kind of work', 'a project'],
      default: 'kind',
    },
    {
      key: 'labels',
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
