import { defineView, asNumber } from '../../schema/view.js'
import { SETS } from '../../schema/kpi.js'

const DAYS = ['1', '7', '30', '90']

export default defineView({
  id: 'be4cfb05-144a-4a22-b2ed-fe9c675cac80',
  name: 'kpis',
  title: 'KPIs',
  question: 'How did the period go, in figures — how much was done, what it cost, how well — and how did each change?',
  scope: 'machine',
  latest: true,
  fit: [0.5, 4],
  options: [
    {
      key: 'kpis',
      title: 'KPIs',
      type: 'note',
      says: 'Chosen on the panel itself: the grid button left of settings in its title bar — click a KPI to change or remove it, drag to reorder, add from the catalog.',
    },
    {
      key: 'layout',
      bar: { as: 'how the tiles are laid out' },
      title: 'Laid out as',
      type: 'choice',
      values: ['grid', 'row', 'stack'],
      icons: ['grid', 'row', 'stack'],
      default: 'grid',
    },
    {
      key: 'period',
      bar: { as: 'the period the figures are of', says: { '24 hours': '1' } },
      title: 'Period',
      type: 'choice',
      values: DAYS,
      names: ['today', '7 days', '30 days', '90 days'],
      default: '7',
      also: asNumber(DAYS),
    },
  ],
  addressing: [
    // a ready-made list of tiles
    { key: 'set', type: 'choice', values: [...Object.keys(SETS), 'states'], default: 'overview' },
    { key: 'kpis', type: 'tiles', default: null }, // the tiles, where the panel's memory has none
  ],
  sheets: ['over', 'pick', 'waits'],
  load: () => import('./draw.js'),
})
