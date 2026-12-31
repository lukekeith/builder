import { defineView, asNumber } from '../../schema/view.js'

const DAYS = ['1', '7', '30', '90']

export default defineView({
  n: '26', id: '26-focus', title: 'Treemap',
  question: 'Where do the time, the money and the tokens go — by project, feature, kind of work or model — and what is at work right now?',
  scope: 'machine', latest: true, fit: [0.6, 2.4],
  options: [
    { key: 'map', section: 'Data', title: 'Map', type: 'choice', values: ['time', 'now', 'money', 'rework', 'models', 'activity'], names: ['where time goes', 'working now (live)', 'where money goes', 'rework', 'model mix', 'what time goes on'], default: 'time' },
    { key: 'group', section: 'Data', title: 'Grouped by', type: 'choice', values: ['', 'project', 'feature', 'work', 'model', 'act'], names: ['as the map has it', 'project', 'feature', 'type of work', 'model', 'activity'], default: '' },
    { key: 'within', section: 'Data', title: 'And inside', type: 'choice', values: ['', 'none', 'project', 'feature', 'work', 'model', 'act'], names: ['as the map has it', 'nothing', 'project', 'feature', 'type of work', 'model', 'activity'], default: '' },
    { key: 'by', section: 'Look', title: 'Sized by', type: 'choice', values: ['', 'time', 'spend', 'tokens', 'commits'], names: ['as the map has it', 'active time', 'spend', 'tokens', 'commits'], default: '', hint: 'Activity is known in time alone, and commits by their project alone.' },
    { key: 'color', section: 'Look', title: 'Colored by', type: 'choice', values: ['', 'group', 'within', 'work', 'change'], names: ['as the map has it', 'group', 'what is inside', 'type of work', 'change'], default: '', hint: 'Change: against the period before. More spend or tokens is red; more time or commits, green.' },
    { key: 'period', section: 'Data', title: 'Period', type: 'choice', values: DAYS, names: ['24 hours', '7 days', '30 days', '90 days'], default: '7', also: asNumber(DAYS) },
    { key: 'as', section: 'Look', title: 'Drawn as', type: 'choice', values: ['', 'map', 'list'], names: ['what fits', 'treemap', 'list'], default: '' },
    { key: 'labels', section: 'Look', title: 'Labels', type: 'choice', values: ['center', 'corner'], icons: ['center', 'corner'], default: 'center', hint: 'In the treemap: in the middle of each block and as large as its value, or small in its corner.' },
  ],
  load: () => import('./draw.js'),
})
