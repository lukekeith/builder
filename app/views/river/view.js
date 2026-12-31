import { defineView, someNumber } from '../../schema/view.js'

export default defineView({
  id: '21a1eca6-ca9a-4525-be50-ded6896bfd7f',
  name: 'river',
  title: 'Pipeline',
  question: 'Where is every feature right now, and is anything taking longer than usual?',
  scope: 'fleet',
  fit: [1.6, 8],
  options: [
    {
      key: 'rows',
      title: 'Features shown',
      type: 'choice',
      values: ['', '4', '6', '8', '12'],
      names: ['as many as fit', 'up to 4', 'up to 6', 'up to 8', 'up to 12'],
      default: '',
      also: someNumber,
    },
    { key: 'recent', title: 'Hours a landed feature stays listed', type: 'number', default: 24 },
  ],
  load: () => import('./draw.js'),
})
