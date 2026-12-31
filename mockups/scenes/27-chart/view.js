import { defineView, asNumber } from '../../schema/view.js'
import { byId } from '../../lib/kpi-sample.js'

const DAYS = ['1', '7', '30', '90']
const anyKpi = (t) => (Object.hasOwn(byId, t) ? t : undefined)

export default defineView({
  n: '27', id: '27-chart', title: 'KPI chart',
  question: 'How did one figure move over the period — where it stood, where it stands, and against what?',
  scope: 'machine', latest: true, fit: [0.9, 4],
  options: [
    { key: 'kpi', section: 'Data', title: 'Figure', type: 'choice', values: ['spend', 'active-time', 'commits', 'tasks-done', 'features-landed', 'first-pass', 'lead-time', 'leverage', 'lasting-code'], names: ['spend', 'active time', 'commits', 'tasks completed', 'features landed', 'first-pass rate', 'lead time', 'leverage', 'lasting code'], default: 'spend', also: anyKpi },
    { key: 'vs', section: 'Data', title: 'Against', type: 'choice', values: ['', 'spend', 'active-time', 'commits', 'tasks-done', 'first-pass', 'leverage'], names: ['nothing', 'spend', 'active time', 'commits', 'tasks completed', 'first-pass rate', 'leverage'], default: '', hint: 'A second figure on a scale of its own, at the left.', also: anyKpi },
    { key: 'axes', section: 'Chart', title: 'Axes', type: 'choice', values: ['simple', 'full'], default: 'simple' },
    { key: 'sections', section: 'Chart', title: 'Sections', type: 'choice', values: ['none', 'usual', 'spans'], names: ['none', 'above · below usual', 'by span'], default: 'none' },
    { key: 'trends', section: 'Chart', title: 'Trends', type: 'choice', values: ['none', 'average', 'fit', 'before', 'all'], names: ['none', 'average', 'straight fit', 'period before', 'all'], default: 'none' },
    { key: 'as', section: 'Data', title: 'Counted as', type: 'choice', values: ['level', 'total'], names: ['level', 'running total'], default: 'level' },
    { key: 'period', section: 'Data', title: 'Period', type: 'choice', values: DAYS, names: ['today', '7 days', '30 days', '90 days'], default: '30', also: asNumber(DAYS) },
  ],
  load: () => import('./draw.js'),
})
