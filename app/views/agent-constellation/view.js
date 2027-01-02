import { defineView } from '../../schema/view.js'

export default defineView({
  id: '499ec1e8-d5c2-45ad-987e-b827d71eab92',
  name: 'agent-constellation',
  title: 'Agent constellation',
  question:
    'Which agents are at work now, in every project, what sent them out, and how close is each feature to merging?',
  scope: 'machine',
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
      hint: 'Closing in: everything on one circle, each feature working its way in to main. Bloom: a flower for each feature or session, a petal for each agent, as long as it has worked. Hive: a honeycomb for each, a cell for each agent.',
    },
  ],
  addressing: [{ key: 's', type: 'number', default: null, zero: true }], // one fleet run, by its place in the records; none: all that is running
  load: () => import('./draw.js'),
})
