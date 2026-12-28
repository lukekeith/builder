// The catalog's list — one row per visualization. `id` is the file under scenes/. `approved` marks the ones
// cleared for the monitoring dashboard, where each will be a widget: any size, its options set per widget.
export const SCENES = [
  { n: '01', id: '01-orbit', title: 'Machine orbit', question: 'What is every project on this machine doing right now?', scope: 'machine' },
  { n: '02', id: '02-river', title: 'Pipeline', question: 'Where is every feature right now, and is anything taking longer than usual?', scope: 'fleet', approved: true },
  { n: '04', id: '04-constellation', title: 'Dispatch constellation', question: 'Which agents did this build start, and who is talking to whom?', scope: 'feature' },
  { n: '05', id: '05-skyline', title: 'Plan skyline', question: 'How much of each plan is built, and where are the fix rounds?', scope: 'machine' },
  { n: '06', id: '06-ridges', title: 'Spend ridges', question: 'Which kind of agent is costing money, and when?', scope: 'machine', approved: true },
  { n: '08', id: '08-sphere', title: 'Verification sphere', question: 'Is this feature green, and which checks are still running?', scope: 'feature' },
  { n: '09', id: '09-tree', title: 'Branch tree', question: 'Which branches are open, merged or stuck off main?', scope: 'project' },
  { n: '10', id: '10-radar', title: 'Needs-you radar', question: 'What is waiting on a human, and for how long?', scope: 'machine' },
  { n: '11', id: '11-equalizer', title: 'Agent activity', question: 'Which agents are running right now, and how busy is each one?', scope: 'fleet', approved: true },
  { n: '12', id: '12-program', title: 'Program map', question: 'What unblocks what, and which chain decides the finish date?', scope: 'project' },
  { n: '13', id: '13-strata', title: 'Growth strata', question: 'Where is the app growing, how fast, and which areas grow together?', scope: 'project' },
  { n: '14', id: '14-blocks', title: 'Build blocks', question: 'What has builder built, where, and what is framed up to be built next?', scope: 'project' },
  { n: '15', id: '15-lines', title: 'Branch lines', question: 'When did every spec branch off main, how long was it out, and when did it merge back?', scope: 'project' },
  { n: '16', id: '16-run', title: 'Fleet run', question: 'Inside one real fleet session: what happened, and what could be known about the rest at each moment?', scope: 'fleet', approved: true },
  { n: '17', id: '17-tunnel', title: 'Time tunnel', question: 'When does work happen — watched as it happens, looking down time?', scope: 'machine', approved: true },
  { n: '18', id: '18-timeline', title: 'Master timeline', question: 'What moment is every view showing — and where in the run is that?', scope: 'fleet' },
  { n: '19', id: '19-agent-timeline', title: 'Agent timeline', question: 'When did fleets and agents run — over a day, a month, years?', scope: 'machine' },
]
