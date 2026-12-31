import { defineView } from '../../schema/view.js'

export default defineView({
  n: '28', id: '28-tokens', title: 'Token monitor',
  question: 'How fast are tokens being written right now, and when over the last days were they?',
  scope: 'machine', latest: true, fit: [0.5, 5], live: true,
  options: [
    { key: 'period', section: 'Data', title: 'Period', type: 'choice', values: ['live', 'hour', '1', '7', '30', '90'], names: ['live', '1 hour', '24 hours', '7 days', '30 days', '90 days'], default: 'live' },
    { key: 'by', section: 'Data', title: 'Divided by', type: 'choice', values: ['none', 'project', 'work', 'model'], names: ['nothing', 'project', 'type of work', 'model'], default: 'none' },
    { key: 'chart', section: 'Chart', title: 'Chart', type: 'choice', values: ['dots', 'line', 'bars'], icons: ['dots', 'line', 'bars'], names: ['dotted', 'line', 'bars'], default: 'dots' },
    { key: 'base', section: 'Chart', title: 'Measured against', type: 'choice', values: ['average', 'target', 'none'], names: ['average', 'a target', 'nothing'], default: 'average', hint: 'A line across the chart, one color above it and another below.' },
    { key: 'target', section: 'Chart', title: 'Target a work day', type: 'amount', default: '', when: { base: ['target'] }, hint: 'Tokens, such as 3M. A work day is 8 hours and a week 5 days: an hour is held to an eighth of it, a week to five.' },
    { key: 'above', section: 'Chart', title: 'Above', type: 'color', default: 'blue', when: { base: ['average', 'target'] } },
    { key: 'below', section: 'Chart', title: 'Below', type: 'color', default: 'amber', when: { base: ['average', 'target'] }, hint: 'The colors are for a chart that is not divided: each part of a divided one has its own.' },
    { key: 'kpis', section: 'KPIs and heatmap', title: 'KPIs', type: 'flag', values: ['on', 'off'], names: ['shown', 'hidden'], default: 'on' },
    { key: 'heatmap', section: 'KPIs and heatmap', title: 'Heatmap', type: 'flag', values: ['on', 'off'], names: ['shown', 'hidden'], default: 'on' },
    { key: 'side', section: 'KPIs and heatmap', title: 'Side of the chart', type: 'side', values: ['top', 'right', 'bottom', 'left'], default: 'bottom', hint: 'Which side of the chart they are on. A panel too narrow for them beside it has them underneath.' },
  ],
  load: () => import('./draw.js'),
})
