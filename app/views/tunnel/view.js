import { defineView, LENGTH, HOURS } from '../../schema/view.js'

export default defineView({
  id: '7cf90e0d-1678-4b14-85e5-a07631e140bb',
  name: 'tunnel',
  title: 'Time tunnel',
  question: 'When does work happen — watched as it happens, looking down time?',
  scope: 'machine',
  fit: [0.7, 2.2],
  options: [
    {
      key: 'p',
      bar: {
        as: 'range: how far back the view looks, up to now — scroll on the chart to zoom it',
        says: { 'last 6 h': '6h', today: 'day', 'this week': 'week', 'this month': 'month', 'this fleet': 'fleet' },
      },
      title: 'Range',
      type: 'span',
      default: '',
      hint: 'a length, such as 3h, 25h or week',
      pattern: LENGTH,
      units: HOURS,
      words: ['day', 'week', 'month', 'fleet', 'all'],
      fallback: 6,
    },
    {
      key: 'mode',
      bar: {
        as: 'line: every unit of work is an arc of its own · fill: the whole coil is filled with the colours of what was working, each by its share',
      },
      title: 'Drawn as',
      type: 'choice',
      values: ['line', 'fill'],
      default: 'line',
    },
    {
      key: 'c',
      bar: { as: 'what colour says', says: { 'by kind': 'kind', 'by project': 'project' } },
      title: 'Coloured by',
      type: 'choice',
      values: ['kind', 'project'],
      default: 'kind',
    },
    {
      key: 'lap',
      bar: {
        as: 'lap',
        says: { 'auto · 1 h': '', '1 h': '1h', '3 h': '3h', '6 h': '6h', '12 h': '12h', '1 d': '24h', '1 w': '168h' },
      },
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
