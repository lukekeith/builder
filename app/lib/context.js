// What a dashboard is looking at, as one value every panel answers to: panel.context (stores/session/selection.js).
//
//   { scope: 'all', project: '*', fleetRun: null, run: null, runs: [] } nothing on the dashboard selects anything:
//   every
//                                                                 panel shows everything there is, all projects
//                                                                 together
//   { scope: 'project', project: <id>, fleetRun, run, runs }      something was picked: every panel shows that. Several
//                                                                 can be: runs is all of them, and run the one picked
//                                                                 last, for a panel that shows one
//   { scope: null, project: null, … }                             not a dashboard: a view on a page of its own
//
// It is worked out from two things and nothing else: what was picked last (focus), and whether anything on the
// dashboard can pick (a view that lists `provides` in lib/views.js — the dashboard counts them, whichever they are).
// So a new view that selects something only declares it and calls panel.selection.set, and a new view that shows
// something
// only reads the context (panel.data already does): neither knows of the other.
export const ALL = '*' // every project, as the monitor's API has it (?project=*)

/** focus: what was picked last · provided: can anything here pick? (null: this is not a dashboard) */
export function contextOf(focus, provided) {
  const project = focus?.project ?? null,
    picked = {
      fleetRun: focus?.fleetRun ?? null,
      run: focus?.run ?? null,
      runs: focus?.run ? [focus.run, ...(focus.more ?? [])] : [],
    }
  if (provided == null) return { scope: project ? 'project' : null, project, ...picked }
  if (provided && project) return { scope: 'project', project, ...picked }
  return {
    scope: 'all',
    project: ALL,
    fleetRun: null,
    run: provided ? picked.run : null,
    runs: provided ? picked.runs : [],
  } // a session of a project no fleet has run in can be picked by itself
}
/**
 * the views of a dashboard ([view id…]) → what they can select between them, by what each declares in the list of views
 */
export const providedBy = (views, listed) => [
  ...new Set(views.flatMap((id) => listed.find((s) => s.id === id)?.provides ?? [])),
]
