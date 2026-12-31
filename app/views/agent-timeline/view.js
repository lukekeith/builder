import { defineView } from '../../schema/view.js'
import { DAY } from '../../schema/units.js'

export default defineView({
  id: 'f9fc4d21-d523-4402-8695-9674883ff1df',
  name: 'agent-timeline',
  title: 'Agent timeline',
  question: 'When did fleets and agents run — over a day, a month, years?',
  scope: 'machine',
  fit: [1.5, 8],
  options: [
    {
      key: 'p',
      bar: { as: 'how much time is on show', says: { '1 d': '1d', '7 d': '7d', '1 mo': '1mo' } },
      title: 'Range',
      type: 'choice',
      values: ['1d', '7d', '1mo', '3mo', '1y', 'all'],
      default: 'all',
    },
    {
      key: 'show',
      bar: { as: 'what is drawn' },
      title: 'Shows',
      type: 'choice',
      values: ['both', 'fleets', 'agents'],
      default: 'both',
    },
    {
      key: 'limit',
      title: 'No further back than',
      type: 'span',
      default: '',
      hint: 'such as 30d',
      pattern: /^(\d+)(d)$/,
      units: { d: DAY },
      fallback: 0,
    },
    {
      key: 'align',
      title: 'Rows sit at the',
      type: 'choice',
      values: ['bottom', 'top'],
      icons: ['bottom', 'top'],
      default: 'bottom',
    },
  ],
  load: () => import('./draw.js'),
})
