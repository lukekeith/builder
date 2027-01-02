import { defineView, someRows } from '../../schema/view.js'
import { approved } from '../approved.js'

export default defineView({
  id: '78cbd083-276e-4137-9c9c-58e91f5d9ce5',
  name: 'run',
  title: 'Run',
  question:
    'The run that is picked — a fleet run, a session or an agent run — drawn as its kind is; or everything that is running.',
  scope: 'machine',
  provides: approved.includes('running-now') ? ['run'] : [], // a run is picked in Running now, which it draws then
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
    {
      key: 'names',
      title: 'Names',
      type: 'choice',
      values: ['above', 'below'],
      default: 'above',
      hint: 'Where the name of each thing is: above what it names, or below it.',
    },
  ],
  addressing: [
    // which kind of run, on a page of its own; all: everything that is running
    { key: 'kind', type: 'choice', values: ['all', 'fleet', 'session', 'run'], default: 'all' },
    { key: 's', type: 'number', default: null, zero: true }, // as Fleet run has it
    { key: 'ids', type: 'list', default: null }, // as Session run has them
    { key: 'at', type: 'number', default: null },
  ],
  load: () => import('./draw.js'),
})
