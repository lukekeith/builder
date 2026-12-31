import { defineView, asNumber } from '../../schema/view.js'

export default defineView({
  id: 'a0ec8890-5e59-4bc6-aa77-025b54d6542f',
  name: 'ridges',
  title: 'Spend ridges',
  question: 'Which kind of agent is costing money, and when?',
  scope: 'machine',
  fit: [1.2, 4],
  options: [
    {
      key: 'p',
      bar: {
        as: 'how much time to watch',
        says: { 'last 24 h': '24h', '3 d': '3d', '7 d': '7d', 'this fleet': 'fleet' },
      },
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
