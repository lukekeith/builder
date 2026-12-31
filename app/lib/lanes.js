// Bars with words on them, laid out on a few lanes (views/22-session/draw.js).

/**
 * Give each bar a lane, and its words as much of it as they can have. A bar: { x0, x1 (px), want: px its words would
 * like }, in
 * the order they begin. The first lane that is clear — of the last bar's words too — is taken; with none clear and no
 * more to
 * be had (most), the one that is clear soonest, and the words in the way are cut short there.
 * → { count: lanes used, items: the bars, each with its lane and room: px from its start that are its own }
 */
export function lanes(bars, most) {
  const last = [],
    items = bars.map((b) => ({ ...b, lane: 0, room: Math.max(b.x1 - b.x0, b.want) }))
  const barEnd = (k) => last[k].x1,
    end = (k) => last[k].x0 + last[k].room
  for (const it of items) {
    let k = last.findIndex((_, i) => end(i) + 6 <= it.x0)
    if (k < 0)
      k =
        last.length < most
          ? last.length
          : last
              .map((_, i) => i)
              .sort((p, q) => Math.max(barEnd(p) - it.x0, 0) - Math.max(barEnd(q) - it.x0, 0) || end(p) - end(q))[0]
    if (last[k] && end(k) + 6 > it.x0) last[k].room = Math.max(0, it.x0 - 6 - last[k].x0)
    it.lane = k
    last[k] = it
  }
  return { count: last.length, items }
}

/**
 * marks too small and close to tell apart, drawn as one: more says how many went into it. marks: { x0, x1, line, how },
 * in the order they begin
 */
export function fold(marks) {
  const out = [],
    at = new Map()
  for (const m of marks) {
    const p = at.get(m.line)
    if (p && m.x0 < p.x1 && m.x1 - m.x0 <= 3 && p.last <= 3) {
      p.x1 = Math.max(p.x1, m.x1)
      p.b = Math.max(p.b, m.b)
      p.more++
      if (m.how === 'failed') p.how = 'failed'
      continue
    }
    const it = { ...m, more: 0, last: m.x1 - m.x0 }
    out.push(it)
    at.set(m.line, it)
  }
  return out
}
