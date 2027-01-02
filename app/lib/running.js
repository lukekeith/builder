// Is a run still going: what Claude Code says its session is doing (/api/sessions), or, where nothing says, how lately
// it wrote.
// ms: where nothing says what a session is doing, only when it last did something: quiet for this long, it has stopped
// (as monitor/agents/work.mjs tells a stretch of work)
export const QUIET = 10 * 60000
// ms: an agent left working by a session that is itself idle is still at it while it wrote this lately
export const LAG = 2 * 60000

/**
 * put on each run what Claude Code says its session is doing now (/api/sessions; null: it does not say): live is {
 * busy, since }, 'closed', or undefined when unknown
 */
export function mark(items, open) {
  for (const it of items)
    it.live =
      !open || it.k === 'fleet'
        ? undefined
        : (it.now && open.sessions[it.now]) || (it.k === 'session' ? 'closed' : undefined)
}

/**
 * is a run still going: a fleet run says so itself, and Claude Code says it of an open session; of any other it is told
 * by how long it and the agents it sent out have been quiet
 */
export function isRunning(it, at) {
  if (it.open) return true
  if (it.k === 'fleet' || it.live === 'closed') return false
  const till = it.till ?? 0
  if (it.live) return it.live.busy || (till > it.live.since && at - till < LAG)
  return at - Math.max(it.b, till) < QUIET
}
