import { defineView } from '../../schema/view.js'

export default defineView({
  id: 'b8d23427-6bb4-4d66-8b37-cdeb2df4b185',
  name: 'running-now',
  title: 'Running now',
  question: 'What is running now, in every project, and which of it needs me?',
  scope: 'machine',
  provides: ['run'],
  fit: [1.3, 4],
  options: [
    {
      key: 'names',
      title: 'Names',
      type: 'choice',
      values: ['above', 'below'],
      default: 'above',
      hint: 'Where the name of each thing is: above what it names, or below it.',
    },
  ],
  load: () => import('./draw.js'),
})
