// The way a feature is expected to go from here to its merge, as the corners of a line: what predict (lib/forecast.js)
// says of the stages left, each rising by its share (WT, lib/climb.js) of what is still to be filled.

/**
 * { segs, end }, what predict gave · from: how full it is now, 0 to 1 → [{ t, level }], in the forecast's own unit. A
 * build whose tasks are known goes up a step a task; any other stage is a slope. Between two stages it is level.
 */
export function pathOf({ segs, end }, from, WT) {
  const whole = segs.reduce((n, s) => n + WT[s.label], 0) || 1,
    path = [],
    corner = (t, level) => {
      const last = path.at(-1)
      if (last?.t !== t || last.level !== level) path.push({ t, level })
    }
  let level = from
  for (const { label, a, b, tasks } of segs) {
    const rise = ((1 - from) * WT[label]) / whole,
      steps = tasks > 0 ? Math.ceil(tasks) : 0
    corner(a, level)
    for (let k = 1; k <= steps; k++) {
      const t = a + ((b - a) * k) / steps
      corner(t, level + (rise * (k - 1)) / steps)
      corner(t, level + (rise * k) / steps)
    }
    level += rise
    if (!steps) corner(b, level)
  }
  path[path.length - 1] = { t: end, level: 1 } // the shares add up to all of it, but for rounding
  return path
}
