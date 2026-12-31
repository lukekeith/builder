// Geometry of the time tunnel (17): time wound into a coil and seen end-on. One turn of the coil holds one turn of
// time (an hour, a day), read clockwise from the top. The latest moment on screen sits at the centre
// edge, the earliest at the outer edge. Everything here is plain numbers, so it can be tested.
//
// A view is { turn, max, min, k }: turn is the length of one ring in time units; max and min are the
// latest and earliest moments on screen, counted in turns; k bends the rings — 0 keeps them evenly
// spaced (a flat slice of time), more makes them widen toward the viewer (looking down a tunnel).
export const TAU = Math.PI * 2

const bend = (x, k) => (k > 1e-6 ? Math.expm1(k * x) / Math.expm1(k) : x)
const unbend = (y, k) => (k > 1e-6 ? Math.log1p(y * Math.expm1(k)) / k : y)

/**
 * between the radii rc (centre edge) and rm (outer edge): r(s) is how far out the moment s (in turns) sits, s(r) the
 * moment at a radius
 */
export function scale(v, rc, rm) {
  const span = v.max - v.min
  return {
    r: (s) => rc + (rm - rc) * bend((v.max - s) / span, v.k),
    s: (r) => v.max - span * unbend((r - rc) / (rm - rc), v.k),
  }
}

/**
 * Time winds inward as one coil, a turn for each `turn` of time: the moment at s turns sits at angle s (0 = top,
 * clockwise) and, a share f of the way across the coil's thickness (0 its outer line, 1 its inner), at radius r(s + f).
 * under() reads a point back: the turn n it is on, the moment t, and that share f.
 */
export function under(theta, r, sc, turn) {
  const x = sc.s(r) - theta / TAU,
    n = Math.floor(x)
  return { n, t: (n + theta / TAU) * turn, f: x - n }
}

/** where lane j of nl sits across a ring's thickness (0 outer rim, 1 inner): its middle, and half its share */
export const PAD = 0.16
export const lane = (j, nl) => ({ mid: PAD + ((1 - 2 * PAD) * (j + 0.5)) / nl, half: (1 - 2 * PAD) / nl / 2 })

/**
 * Units of work that are out at the same time get a band each, so there are as many bands as there is work going on.
 * A unit takes the lowest band that has been free for `rest` — so one that starts right as another ends sits beside it,
 * not end to end with it. Sets band on each unit; returns how many bands that took.
 */
export function bands(units, rest = 0) {
  const busy = []
  for (const u of [...units].sort((p, n) => p.a - n.a)) {
    let j = busy.findIndex((end) => end + rest <= u.a)
    if (j < 0) j = busy.length
    busy[j] = u.b
    u.band = j
  }
  return Math.max(busy.length, 1)
}
