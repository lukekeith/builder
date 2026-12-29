// The catalog's list — one row per visualization. `id` is the file under scenes/. `approved` marks the ones
// cleared for the monitoring dashboard, where each will be a widget: any size, its options set per widget.
// `options` are what a panel of a dashboard can set on the view (they go in its URL), each with a title, a type
// (choice, with `values` and perhaps `names` for them · number · text) and a default; a view with `options` — even
// none — can be chosen for a panel (monitor/serve.mjs hands the list to the dashboard at /api/vizzes).
// bare: true — a strip that is chosen without a title bar, unless the panel's settings say otherwise.
// fit: [narrowest, widest] — the panel shapes (width ÷ height) a view reads well in; the dashboard's view picker sorts by it.
export const SCENES = [
  { n: '01', id: '01-orbit', title: 'Machine orbit', question: 'What is every project on this machine doing right now?', scope: 'machine' },
  { n: '02', id: '02-river', title: 'Pipeline', fit: [1.6, 8], question: 'Where is every feature right now, and is anything taking longer than usual?', scope: 'fleet', approved: true,
    options: [{ key: 'rows', title: 'Features shown', type: 'choice', values: ['', '4', '6', '8', '12'], names: ['as many as fit', 'up to 4', 'up to 6', 'up to 8', 'up to 12'], default: '' }, { key: 'recent', title: 'Hours a landed feature stays listed', type: 'number', default: 24 }] },
  { n: '04', id: '04-constellation', title: 'Dispatch constellation', question: 'Which agents did this build start, and who is talking to whom?', scope: 'feature' },
  { n: '05', id: '05-skyline', title: 'Plan skyline', question: 'How much of each plan is built, and where are the fix rounds?', scope: 'machine' },
  { n: '06', id: '06-ridges', title: 'Spend ridges', fit: [1.2, 4], question: 'Which kind of agent is costing money, and when?', scope: 'machine', approved: true,
    options: [{ key: 'p', title: 'Range', type: 'text', default: '', hint: 'a length, such as 3d' }] },
  { n: '08', id: '08-sphere', title: 'Verification sphere', question: 'Is this feature green, and which checks are still running?', scope: 'feature' },
  { n: '09', id: '09-tree', title: 'Branch tree', question: 'Which branches are open, merged or stuck off main?', scope: 'project' },
  { n: '10', id: '10-radar', title: 'Needs-you radar', fit: [0.7, 1.6], question: 'What is waiting on a human, and for how long?', scope: 'fleet',
    options: [] },
  { n: '11', id: '11-equalizer', title: 'Agent activity', fit: [0.8, 8], question: 'Which agents are running right now, and how busy is each one?', scope: 'fleet', approved: true,
    options: [{ key: 'v', title: 'Shows', type: 'choice', values: ['grid', 'fleet'], names: ['every agent', 'the whole fleet as one'], default: 'grid' }, { key: 'look', title: 'Drawn as', type: 'choice', values: ['heatmap', 'equalizer'], default: 'heatmap' }, { key: 'size', title: 'Meter size', type: 'choice', values: ['', 'sm'], names: ['regular', 'small (4px)'], default: '' }] },
  { n: '12', id: '12-program', title: 'Program map', question: 'What unblocks what, and which chain decides the finish date?', scope: 'project' },
  { n: '13', id: '13-strata', title: 'Growth strata', question: 'Where is the app growing, how fast, and which areas grow together?', scope: 'project' },
  { n: '14', id: '14-blocks', title: 'Build blocks', question: 'What has builder built, where, and what is framed up to be built next?', scope: 'project' },
  { n: '15', id: '15-lines', title: 'Branch lines', question: 'When did every spec branch off main, how long was it out, and when did it merge back?', scope: 'project' },
  { n: '16', id: '16-run', title: 'Fleet run', fit: [1.3, 4], question: 'Inside one real fleet session: what happened, and what could be known about the rest at each moment?', scope: 'fleet', approved: true,
    options: [{ key: 'rows', title: 'Row height', type: 'choice', values: ['', 'auto'], names: ['fixed', 'fills the panel'], default: '' }] },
  { n: '17', id: '17-tunnel', title: 'Time tunnel', fit: [0.7, 2.2], question: 'When does work happen — watched as it happens, looking down time?', scope: 'machine', approved: true,
    options: [{ key: 'p', title: 'Range', type: 'text', default: '', hint: 'a length, such as 3h, 25h or week' }, { key: 'mode', title: 'Drawn as', type: 'choice', values: ['line', 'fill'], default: 'line' }, { key: 'c', title: 'Coloured by', type: 'choice', values: ['kind', 'project'], default: 'kind' }, { key: 'lap', title: 'One lap is', type: 'text', default: '', hint: 'follows the range unless set, such as 1h' }] },
  { n: '18', id: '18-timeline', title: 'Master timeline', fit: [5, 60], bare: true, question: 'What moment is every view showing — and where in the run is that?', scope: 'fleet',
    options: [{ key: 'controls', title: 'Controls', type: 'choice', values: ['below', 'above'], default: 'below' }, { key: 'span', title: 'Time shown', type: 'choice', values: ['1h', '3h', '6h', '12h', '24h', '3d', '7d', '30d', '90d'], names: ['1 hour', '3 hours', '6 hours', '12 hours', '24 hours', '3 days', '7 days', '30 days', '90 days'], default: '12h', hint: 'Up to a day: the strip itself, ending at now. Days: the long view, with a window on the stretch the other timeline shows.' }, { key: 'skip', title: 'Minutes a skip moves', type: 'number', default: 30 }] },
  { n: '19', id: '19-agent-timeline', title: 'Agent timeline', fit: [1.5, 8], question: 'When did fleets and agents run — over a day, a month, years?', scope: 'machine', approved: true,
    options: [{ key: 'p', title: 'Range', type: 'choice', values: ['1d', '7d', '1mo', '3mo', '1y', 'all'], default: 'all' }, { key: 'show', title: 'Shows', type: 'choice', values: ['both', 'fleets', 'agents'], default: 'both' }, { key: 'limit', title: 'No further back than', type: 'text', default: '', hint: 'such as 30d' }, { key: 'align', title: 'Rows sit at the', type: 'choice', values: ['bottom', 'top'], default: 'bottom' }] },
  { n: '20', id: '20-trends', title: 'Time trends', fit: [1, 4], question: 'Which work is growing, which has gone quiet — and since when?', scope: 'machine', approved: true,
    options: [{ key: 'p', title: 'Range', type: 'text', default: '', hint: 'a length, such as week or 25h' }, { key: 'by', title: 'A line is', type: 'choice', values: ['kind', 'project'], names: ['a kind of work', 'a project'], default: 'kind' }, { key: 'labels', title: 'Names', type: 'choice', values: ['', 'off'], names: ['shown', 'hidden'], default: '' }] },
  { n: '21', id: '21-worklist', title: 'Work list', fit: [0.1, 1.1], question: 'Which fleet run or agent built that — and where is it in time?', scope: 'machine', approved: true,
    options: [{ key: 'limit', title: 'No further back than', type: 'text', default: '', hint: 'such as 30d' }] },
  { n: '22', id: '22-session', title: 'Session run', fit: [1.3, 4], question: 'Inside one session: what was it asked, what did it do for each, when, and how long did it all take?', scope: 'machine', approved: true, options: [] },
  { n: '23', id: '23-run', title: 'Run', fit: [1.3, 4], question: 'The run picked in the work list — a fleet run, a session or an agent run — drawn as its kind is.', scope: 'machine', approved: true,
    options: [{ key: 'rows', title: 'Row height (fleet runs)', type: 'choice', values: ['', 'auto'], names: ['fixed', 'fills the panel'], default: '' }] },  { n: '24', id: '24-detail', title: 'Run detail', fit: [0.3, 1.6], question: 'What did the run that is picked do, step by step — which files changed, what was run, which agents went out?', scope: 'machine',
    options: [{ key: 'order', title: 'Order', type: 'choice', values: ['', 'oldest'], names: ['newest first', 'oldest first'], default: '' }] },
]
