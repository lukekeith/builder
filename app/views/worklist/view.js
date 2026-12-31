import { defineView } from '../../schema/view.js'
import { DAY } from '../../schema/units.js'

export default defineView({
  id: '3033e6a6-26b8-407d-8609-afa073e08d72',
  name: 'worklist',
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
