import { defineView, someRows } from '../../schema/view.js'

export default defineView({
  id: '2dc573f1-4841-4aa7-a329-d711201eb52e',
  name: 'fleet-run',
  title: 'Fleet run',
  question: 'Inside one real fleet session: what happened, and what could be known about the rest at each moment?',
  scope: 'fleet',
  fit: [1.3, 4],
  options: [
    {
      key: 'rows',
      title: 'Row height',
      type: 'choice',
      values: ['', 'auto'],
      names: ['fixed', 'fills the panel'],
      default: '',
      also: someRows,
    },
  ],
  addressing: [
    { key: 's', type: 'number', default: null, zero: true }, // which fleet run, by its place in the records
  ],
  load: () => import('./draw.js'),
})
