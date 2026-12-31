import { defineView } from '../../schema/view.js'

export default defineView({
  id: 'ec247920-a8fd-4977-8a73-9e66882a7e9d',
  name: 'session',
  title: 'Session run',
  question: 'Inside one session: what was it asked, what did it do for each, when, and how long did it all take?',
  scope: 'machine',
  fit: [1.3, 4],
  options: [],
  addressing: [
    { key: 'ids', type: 'list', default: null }, // the runs to show; none: the one that is picked, or the newest
    // the newest of which, where none is picked
    { key: 'kind', type: 'choice', values: ['session', 'run'], default: 'session' },
    { key: 'at', type: 'number', default: null }, // the moment it opens on (ms)
  ],
  load: () => import('./draw.js'),
})
