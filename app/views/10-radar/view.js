import { defineView } from '../../schema/view.js'

export default defineView({
  n: '10',
  id: '10-radar',
  title: 'Needs-you radar',
  question: 'What is waiting on a human, and for how long?',
  scope: 'fleet',
  fit: [0.7, 1.6],
  options: [],
  addressing: [
    // how long a wait that is over stays
    { key: 'p', type: 'choice', values: ['1d', '7d', '1mo', 'all'], default: '1mo' },
  ],
  load: () => import('./draw.js'),
})
