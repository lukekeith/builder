// The colour of each project, the same in every view: the fleet timeline's rectangles, the mark on a fleet run's
// features, the work list's rows and its project filter all read it from here.
//
// The busiest eight projects (by tool calls, over the work export) take the palette; the rest get a hue of their own
// from their name, so a project is the same colour every time, whatever else is on record.
import { C } from './colors.js'

export const hue = (name) => {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `hsl(${h % 360} 45% 62%)`
}
/** a stretch of a transcript that is work: one opened and left is not */
export const isWork = (u) => u.n > 0 || u.b - u.a >= 120000

/**
 * work (data.work(), lib/api.js) → { color: [per project], calls: [per project], rank: [project indexes, busiest
 * first], of(name) }
 */
export function projectColors(work) {
  const projects = work?.projects ?? [],
    calls = projects.map(() => 0)
  for (const u of work?.units ?? []) if (isWork(u)) calls[u.p] += u.n
  const rank = calls.map((n, i) => i).sort((x, y) => calls[y] - calls[x])
  const color = projects.map((name, i) => C.cat[rank.indexOf(i)] ?? hue(name))
  return { color, calls, rank, of: (name) => color[projects.indexOf(name)] ?? hue(name ?? '') }
}
