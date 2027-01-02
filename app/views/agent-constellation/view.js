import { defineView } from '../../schema/view.js'

export default defineView({
  id: '499ec1e8-d5c2-45ad-987e-b827d71eab92',
  name: 'agent-constellation',
  title: 'Agent constellation',
  question: 'Which agents has each feature sent out, which are at work together, and how close is it to merging?',
  scope: 'fleet',
  fit: [0.7, 2.4],
  options: [
    {
      key: 'layout',
      title: 'Layout',
      type: 'choice',
      bar: { as: 'agent layout' },
      values: ['closing', 'bloom', 'hive'],
      names: ['Closing in', 'Bloom', 'Hive'],
      default: 'closing',
      hint: 'Closing in: every feature on one circle, working its way in to main. Bloom: a flower for each feature, a petal for each agent, as long as it has worked. Hive: a honeycomb for each feature, a cell for each agent.',
    },
  ],
  addressing: [{ key: 's', type: 'number', default: null, zero: true }], // which fleet run, by its place in the records
  load: () => import('./draw.js'),
})
