import { defineView, LENGTH, HOURS } from '../../schema/view.js'

export default defineView({
  n: '17',
  id: '17-tunnel',
  title: 'Time tunnel',
  question: 'When does work happen — watched as it happens, looking down time?',
  scope: 'machine',
  fit: [0.7, 2.2],
  options: [
    {
      key: 'p',
      title: 'Range',
      type: 'span',
      default: '',
      hint: 'a length, such as 3h, 25h or week',
      pattern: LENGTH,
      units: HOURS,
      words: ['day', 'week', 'month', 'fleet', 'all'],
      fallback: 6,
    },
    { key: 'mode', title: 'Drawn as', type: 'choice', values: ['line', 'fill'], default: 'line' },
    { key: 'c', title: 'Coloured by', type: 'choice', values: ['kind', 'project'], default: 'kind' },
    {
      key: 'lap',
      title: 'One lap is',
      type: 'span',
      default: '',
      hint: 'follows the range unless set, such as 1h',
      pattern: LENGTH,
      units: HOURS,
      only: [1, 3, 6, 12, 24, 168],
      fallback: 'auto',
    },
  ],
  load: () => import('./draw.js'),
})
