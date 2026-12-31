import { defineView, asNumber } from '../../schema/view.js'

export default defineView({
  n: '06',
  id: '06-ridges',
  title: 'Spend ridges',
  question: 'Which kind of agent is costing money, and when?',
  scope: 'machine',
  fit: [1.2, 4],
  options: [
    {
      key: 'p',
      title: 'Range',
      type: 'span',
      default: '',
      hint: 'a length, such as 3d',
      words: ['24h', '3d', '7d', 'fleet', 'all'],
      fallback: '24h',
    },
  ],
  addressing: [
    // hours of what is to come that are drawn
    { key: 'ahead', type: 'choice', values: ['1', '6', '24'], default: '1', also: asNumber(['1', '6', '24']) },
  ],
  load: () => import('./draw.js'),
})
