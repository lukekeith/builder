// What a dashboard is looking at, as one value every panel answers to: panel.context (stores/session/selection.js).
//
//   { scope: 'all', project: '*', fleetRun: null, run, runs }      nothing was picked that names a project here: every
//                                                                 panel shows everything there is, all projects
//                                                                 together (run: null where nothing can be picked)
//   { scope: 'project', project: <id>, fleetRun, run, runs }      something was picked: every panel shows that. Several
//                                                                 can be: runs is all of them, and run the one picked
//                                                                 last, for a panel that shows one
//   { scope: null, project: null, … }                             not a dashboard: a view on a page of its own
//
// It is worked out from two things and nothing else: what was picked last (focus), and what can be picked on the
// dashboard (what its views list in `provides`, lib/views.js — the dashboard counts them, whichever they are). A
// project is looked at where one was picked and `project` can be picked there, or only a run can and one is: until
// then, all projects.
// So a new view that selects something only declares it and calls panel.selection.set, and a new view that shows
// something only reads the context (panel.data already does): neither knows of the other.
export const ALL = '*' // every project, as the monitor's API has it (?project=*)

/** focus: what was picked last · provided: what can be picked here, [] for nothing (null: this is not a dashboard) */
export function contextOf(focus, provided) {
  const project = focus?.project ?? null,
    picked = {
      fleetRun: focus?.fleetRun ?? null,
      run: focus?.run ?? null,
      runs: focus?.run ? [focus.run, ...(focus.more ?? [])] : [],
    }
  if (provided == null) return { scope: project ? 'project' : null, project, ...picked }
  const can = provided.length > 0
  if (project && (provided.includes('project') || (provided.includes('run') && picked.run)))
    return { scope: 'project', project, ...picked }
  return {
    scope: 'all',
    project: ALL,
    fleetRun: null,
    run: can ? picked.run : null,
    runs: can ? picked.runs : [],
  } // a session of a project no fleet has run in can be picked by itself
}
/** pick everything: no run and no project; the clock goes back to now where picking the run had moved it */
export function pickAll(panel) {
  const moved = panel.selection.now.took // picking nothing forgets it
  panel.selection.set({ project: null, fleetRun: null, run: null })
  if (moved) panel.timelines.goLive()
}
/**
 * the views of a dashboard ([view id…]) → what they can select between them, by what each declares in the list of views
 */
export const providedBy = (views, listed) => [
  ...new Set(views.flatMap((id) => listed.find((s) => s.id === id)?.provides ?? [])),
]
