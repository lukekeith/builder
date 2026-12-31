// The sizes the catalog's Grid shows a view at: six panels of true pixel size, shaped by what the view says it suits
// (`fit` in lib/views.js: width over height, narrowest and widest), and one just outside that, to see where it breaks.
//
//   sizesFor(fit) → [{ id, name, w, h, suits }]
const W = [120, 1600],
  H = [80, 900],
  SMALL = 40000,
  MEDIUM = 160000,
  LARGE = 480000 // px, px, square px
import { clamp } from '../../lib/num.js'

/** a panel of about `area`, this many times as wide as it is high, kept to what a dashboard could hold */
function box(area, shape) {
  let h = clamp(Math.sqrt(area / shape), ...H)
  const w = clamp(h * shape, ...W)
  h = clamp(w / shape, ...H) // a width that was cut takes the height with it, so the shape is kept where it can be
  return { w: Math.round(w), h: Math.round(h) }
}

export function sizesFor(fit) {
  const [lo, hi] = fit ?? [0.5, 4],
    mid = Math.sqrt(lo * hi)
  const near = hi <= 1 / lo ? 1 / hi : lo // which end is nearer to square: past that one there is most to see
  const out = near === lo ? lo * 0.6 : hi * 1.7
  const all = [
    { id: 'small', name: 'Small', ...box(SMALL, mid) },
    { id: 'medium', name: 'Medium', ...box(MEDIUM, mid) },
    { id: 'large', name: 'Large', ...box(LARGE, mid) },
    { id: 'wide', name: 'Wide', ...box(MEDIUM, hi) },
    { id: 'tall', name: 'Tall', ...box(MEDIUM, lo) },
    { id: 'outside', name: 'Outside', ...box(MEDIUM, out) },
  ].map((s) => ({ ...s, suits: s.w / s.h >= lo * 0.98 && s.w / s.h <= hi * 1.02 }))
  return all.filter((s, i) => !all.slice(0, i).some((x) => Math.abs(x.w - s.w) < 24 && Math.abs(x.h - s.h) < 24))
}
