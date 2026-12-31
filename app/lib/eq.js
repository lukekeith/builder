// The equalizer's arithmetic. An agent's calls are a flat list in start order — [second it started,
// band, seconds it ran, …] — and everything here answers "what does that list say at time t".
const N = 6,
  longest = new WeakMap()
/** how many calls had started by t */
const upto = (ev, t) => {
  let lo = 0,
    hi = ev.length / 3
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (ev[m * 3] <= t) lo = m + 1
    else hi = m
  }
  return lo
}
/** the longest any call ran: how far back a call that still matters can have started */
const reach = (ev) => {
  if (!longest.has(ev)) {
    let m = 0
    for (let i = 2; i < ev.length; i += 3) m = Math.max(m, ev[i])
    longest.set(ev, m)
  }
  return longest.get(ev)
}
/** each call that started by t and had not ended before `since`, newest first */
function* recent(ev, t, since) {
  const far = since - reach(ev)
  for (let i = upto(ev, t) - 1; i >= 0 && ev[i * 3] >= far; i--)
    if (ev[i * 3] + ev[i * 3 + 2] >= since) yield [ev[i * 3], ev[i * 3 + 1], ev[i * 3] + ev[i * 3 + 2]]
}

/** bar heights 0–1 per band: a call counts in full while it runs, then fades over w seconds */
export function levels(ev, t, w) {
  const sum = new Array(N).fill(0)
  for (const [, k, end] of recent(ev, t, t - w)) if (t - end < w) sum[k] += t <= end ? 1 : 1 - (t - end) / w
  return sum.map((l) => (l ? 1 - Math.exp(-l / 2) : 0))
}

/** tool calls started in the last minute (thinking is not a call) */
export function rate(ev, t) {
  let n = 0
  for (let i = upto(ev, t) - 1; i >= 0 && ev[i * 3] > t - 60; i--) if (ev[i * 3 + 1] !== 5) n++
  return n
}

/** seconds since the agent last did anything; 0 while a call is running */
export function quiet(ev, t) {
  let last = 0
  for (let i = upto(ev, t) - 1, far = -Infinity; i >= 0 && ev[i * 3] >= far; i--) {
    last = Math.max(last, ev[i * 3] + ev[i * 3 + 2])
    far = Math.max(far, last - reach(ev))
  }
  return Math.max(0, t - last)
}

/** the call still running at t that has run longest: { band, for: seconds }, or null */
export function inCall(ev, t) {
  let hit = null
  for (const [a, k, end] of recent(ev, t, t))
    if (end > t && a < t && (!hit || t - a > hit.for)) hit = { band: k, for: t - a }
  return hit
}

/** calls so far, per band */
export function counts(ev, t) {
  const n = new Array(N).fill(0)
  for (let i = upto(ev, t) - 1; i >= 0; i--) n[ev[i * 3 + 1]]++
  return n
}

/** seconds gone into each band by t; a call still running counts up to t */
export function spent(ev, t) {
  const sum = new Array(N).fill(0)
  for (let i = 0; i < ev.length && ev[i] <= t; i += 3) sum[ev[i + 1]] += Math.min(ev[i + 2], t - ev[i])
  return sum
}
