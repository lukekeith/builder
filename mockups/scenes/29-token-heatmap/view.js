import { defineView } from '../../schema/view.js'

export default defineView({
  n: '29', id: '29-token-heatmap', title: 'Token heatmap',
  question: 'At which hours of which days are tokens written?',
  scope: 'machine', fit: [0.8, 8],
  options: [
    { key: 'period', section: 'Data', title: 'Period', type: 'choice', values: ['1', '7', '30', '90'], names: ['24 hours', '7 days', '30 days', '90 days'], default: '30' },
    { key: 'totals', section: 'Cells', title: 'Total bars', type: 'flag', values: ['on', 'off'], names: ['shown', 'hidden'], default: 'on', hint: 'What each day comes to, along the top, and each hour of the day, down the right.' },
    { key: 'gap', section: 'Cells', title: 'Gap', type: 'flag', values: ['on', 'off'], default: 'on', hint: 'The space between the cells.' },
    { key: 'hours', section: 'Axes', title: 'Hours', type: 'choice', values: ['ampm', 'short', 'military', 'two', 'colon'], names: ['1 PM', '01p', '1300', '13', '13:00'], default: 'ampm', hint: 'As 1 PM is written. 1300 begins at 000; 13 goes from 01 to 24, which is midnight.' },
    { key: 'days', section: 'Axes', title: 'Days', type: 'choice', values: ['', 'month', 'day', 'slash', 'slash-day', 'week'], names: ['automatic', 'Dec 7', '7 Dec', '12/07', '07/12', 'Mon 7'], default: '', when: { period: ['7', '30', '90'] }, hint: 'Automatic: a week by its weekdays, more by their dates.' },
    { key: 'base', section: 'Color', title: 'Measured against', type: 'choice', values: ['none', 'average', 'target'], names: ['nothing', 'average', 'a target'], default: 'none', hint: 'One color above it and another below.' },
    { key: 'target', section: 'Color', title: 'Target a work day', type: 'amount', default: '', when: { base: ['target'] }, hint: 'Tokens, such as 3M. A work day is 8 hours: an hour is held to an eighth of it.' },
    { key: 'above', section: 'Color', title: 'Above', type: 'color', default: 'blue', when: { base: ['average', 'target'] } },
    { key: 'below', section: 'Color', title: 'Below', type: 'color', default: 'amber', when: { base: ['average', 'target'] } },
    { key: 'color', section: 'Color', title: 'Color', type: 'color', default: 'blue', when: { base: ['none'] } },
  ],
  load: () => import('./draw.js'),
})
