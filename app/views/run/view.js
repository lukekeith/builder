import { defineView, someRows } from '../../schema/view.js'

export default defineView({
  id: '78cbd083-276e-4137-9c9c-58e91f5d9ce5',
  name: 'run',
  title: 'Run',
  question: 'The run picked in the work list — a fleet run, a session or an agent run — drawn as its kind is.',
  scope: 'machine',
  fit: [1.3, 4],
  options: [
    {
      key: 'rows',
      title: 'Row height (fleet runs)',
      type: 'choice',
      values: ['', 'auto'],
      names: ['fixed', 'fills the panel'],
      default: '',
      also: someRows,
    },
  ],
  addressing: [
    // which kind of run, on a page of its own
    { key: 'kind', type: 'choice', values: ['fleet', 'session', 'run'], default: 'fleet' },
    { key: 's', type: 'number', default: null, zero: true }, // as Fleet run has it
    { key: 'ids', type: 'list', default: null }, // as Session run has them
    { key: 'at', type: 'number', default: null },
  ],
  load: () => import('./draw.js'),
})
