import { defineView } from '../../schema/view.js'
import { DAY } from '../../schema/units.js'

export default defineView({
  n: '21',
  id: '21-worklist',
  title: 'Work list',
  question: 'Which fleet run or agent built that — and where is it in time?',
  scope: 'machine',
  provides: ['project', 'run'],
  latest: true,
  fit: [0.1, 1.1],
  options: [
    {
      key: 'limit',
      title: 'No further back than',
      type: 'span',
      default: '',
      hint: 'such as 30d',
      pattern: /^(\d+)(d)$/,
      units: { d: DAY },
      fallback: 0,
    },
  ],
  load: () => import('./draw.js'),
})
