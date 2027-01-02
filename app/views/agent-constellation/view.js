import { choiceOf } from '../../schema/datasets.js'
import { defineView } from '../../schema/view.js'

export default defineView({
  id: '499ec1e8-d5c2-45ad-987e-b827d71eab92',
  name: 'agent-constellation',
  title: 'Agent constellation',
  question:
    'Which agents are at work now, in every project, what sent them out, and how close is each feature to merging?',
  scope: 'machine',
  provides: ['run'],
  fit: [0.7, 2.4],
  options: [
    {
      key: 'measure',
      section: 'Data',
      title: 'Sized by',
      type: 'choice',
      ...choiceOf('agent-constellation'),
      default: 'active-time',
      hint: 'What makes an agent large: its dot, the length of its petal, or how full its cell is. Its card says how much, and how much is usual.',
    },
    {
      key: 'kinds',
      section: 'Data',
      title: 'Shows',
      type: 'choice',
      values: ['all', 'features', 'sessions'],
      names: ['everything', 'features', 'sessions and agent runs'],
      default: 'all',
      hint: 'Features are on their way to main. Sessions and agent runs work beside them.',
    },
    {
      key: 'layout',
      section: 'Look',
      title: 'Layout',
      type: 'choice',
      bar: { as: 'agent layout' },
      values: ['closing', 'bloom', 'hive'],
      names: ['Closing in', 'Bloom', 'Hive'],
      default: 'closing',
      hint: 'Closing in: everything on one circle, each feature working its way in to main. Bloom: a flower for each feature or session, a petal for each agent, as long as it has worked. Hive: a honeycomb for each, a cell for each agent.',
    },
    {
      key: 'names',
      section: 'Look',
      title: 'Agent names',
      type: 'flag',
      values: ['on', 'off'],
      names: ['shown', 'hidden'],
      default: 'on',
      hint: 'Beside each agent at work, where there is room.',
    },
    {
      key: 'ahead',
      section: 'Look',
      title: 'Still to come',
      type: 'flag',
      values: ['on', 'off'],
      names: ['shown', 'hidden'],
      default: 'on',
      hint: 'The tasks the plan still has, the final review and the walk, hollow. Where they are is a guess.',
    },
  ],
  addressing: [{ key: 's', type: 'number', default: null, zero: true }], // one fleet run, by its place in the records; none: all that is running
  load: () => import('./draw.js'),
})
