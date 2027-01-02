import { defineView } from '../../schema/view.js'

export default defineView({
  id: '30fdb164-c798-4071-aa43-d11545f25318',
  name: 'detail',
  title: 'Run detail',
  question:
    'What did the run that is picked do, step by step — or, with none picked, what is everything that is running at?',
  scope: 'machine',
  latest: true,
  fit: [0.3, 1.6],
  options: [
    {
      key: 'order',
      title: 'Order',
      type: 'choice',
      values: ['', 'oldest'],
      names: ['newest first', 'oldest first'],
      default: '',
    },
  ],
  addressing: [
    { key: 'ids', type: 'list', default: null }, // the runs to show; none: what is picked
    { key: 'fleet', type: 'text', default: '' }, // or a fleet run
    { key: 'kind', type: 'text', default: '' }, // or the newest of a kind; all: everything that is running
    { key: 'repeat', type: 'number', default: 1 }, // the same steps so many times over, to try the view at size
  ],
  load: () => import('./draw.js'),
})
