// Which view Run draws, and the button it adds to what that view says to the title bar. No page here.

/**
 * 'all': everything at work (running-now) · 'fleet' (fleet-run) · 'session': a session or an agent run
 *   shared  on a dashboard, where run is what is picked (panel.context.run), or null
 *   kind    what is asked for on a page of its own
 *   all     is running-now approved? Until it is, the fleet is drawn in its place
 */
export function whichOf({ shared, run, kind, all }) {
  const everything = all ? 'all' : 'fleet'
  if (!shared) return kind === 'all' ? everything : kind === 'fleet' ? 'fleet' : 'session'
  if (!run) return everything
  return run.kind !== 'fleet' && run.ids?.length ? 'session' : 'fleet'
}

/** a panel's title bar (panel.bar) with a tool that stays: first among those of each set(), which replaces them all */
export const barWith = (bar, tool) => ({
  ...bar,
  set: (v) => bar.set({ ...v, tools: [tool, ...(v?.tools ?? [])] }),
})
