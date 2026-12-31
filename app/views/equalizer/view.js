import { defineView } from '../../schema/view.js'

export default defineView({
  id: '27d850d0-b74a-4190-a303-5cb690fa2e1e',
  name: 'equalizer',
  title: 'Agent activity',
  question: 'Which agents are running right now, and how busy is each one?',
  scope: 'fleet',
  fit: [0.8, 8],
  options: [
    {
      key: 'v',
      title: 'Shows',
      type: 'choice',
      values: ['grid', 'fleet'],
      names: ['every agent', 'the whole fleet as one'],
      default: 'grid',
    },
    { key: 'look', title: 'Drawn as', type: 'choice', values: ['heatmap', 'equalizer'], default: 'heatmap' },
    {
      key: 'size',
      title: 'Meter size',
      type: 'choice',
      values: ['', 'sm'],
      names: ['regular', 'small (4px)'],
      default: '',
    },
  ],
  addressing: [
    { key: 's', type: 'number', default: null, zero: true }, // which fleet run, by its place in the records
  ],
  load: () => import('./draw.js'),
})
