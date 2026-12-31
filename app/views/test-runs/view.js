import { defineView, asNumber } from '../../schema/view.js'

const STAY = ['5', '10', '30', '120']

export default defineView({
  id: '8dcf2d1c-785e-492a-8fac-37836693984c',
  name: 'test-runs',
  title: 'Test runs',
  question: 'What is being tested right now, how far along is each run, and which one is stuck?',
  scope: 'machine',
  latest: true,
  fit: [1.2, 5],
  options: [
    {
      key: 'labels',
      title: 'Labels',
      type: 'flag',
      values: ['on', 'off'],
      names: ['shown', 'hidden'],
      default: 'off',
      hint: 'The name and the time beside each run. Without them they are told under the pointer.',
    },
    {
      key: 'stay',
      title: 'Green runs stay',
      type: 'choice',
      values: STAY,
      names: ['5 minutes', '10 minutes', '30 minutes', '2 hours'],
      default: '10',
      also: asNumber(STAY),
      hint: 'Any other result stays until the next run of its branch is over, or for two hours.',
    },
    {
      key: 'kinds',
      title: 'Shows',
      type: 'choice',
      values: ['all', 'big'],
      names: ['every run', 'phases and merges only'],
      default: 'all',
    },
    {
      key: 'columns',
      title: 'Columns',
      type: 'choice',
      values: ['lines', 'panels'],
      names: ['divided by lines', 'separate panels'],
      default: 'lines',
    },
  ],
  load: () => import('./draw.js'),
})
