// Sparkline: a small chart of a figure over a period, in the color of the text around it (color), with the line it is
// read against and the marks of its time. What it was drawn of is on it (data-facts), for what reads it under the
// pointer.
//   sparkline(into, { xs, …the rest as drawn() has them }) → { el, set(props), dispose() }
//   drawn(xs, opts)         the same as HTML, for a tile that is written in one piece
import { NOW as NOWS, nameOf, usual } from '../../../lib/buckets.js'
import { esc } from '../../../lib/text.js'
import { h } from '../../el.js'

export function sparkline(into, { xs, ...opts }) {
  const el = h('div'),
    now = { xs, ...opts },
    draw = () => {
      el.innerHTML = drawn(now.xs, now)
    }
  el.style.display = 'contents'
  draw()
  into?.append(el)
  return {
    el,
    set(v) {
      Object.assign(now, v)
      draw()
    },
    dispose: () => el.remove(),
  }
}
/**
 * The chart, as HTML: xs, a value for each bucket of the period (lib/buckets.js), drawn `as` area · line · dots · bars.
 * counted: its last bucket is not over, so there is less in it for that alone — drawn fainter, and dashed where it is a
 * line. base: { v, name } — a dotted line across it at that value. axis: 'time' — when it starts, its middle and its
 * end, under it; 'both' — and its highest and lowest values beside it. f: the figure (its step, for the times); show: a
 * value as text.
 * @param {number[]} xs
 * @param {{ as?: string, base?: any, axis?: string, f?: any, show?: (v: number) => string, sides?: any, counted?: any,
 *   [more: string]: any }} [props]
 */
export function drawn(xs, { as = 'area', base = null, axis = 'none', f, show, sides = null, counted = false } = {}) {
  if (xs.length < 2) return ''
  const mo = !!f?.motion,
    m = mo ? xs.length - 1 : xs.length // a motion chart's last point is off its right edge, on its way in
  const bars = as === 'bars' ? xs : null
  const seen = bars ?? xs,
    W = 100,
    H = 28,
    PAD = 3
  let lo = Math.min(...seen, ...(base ? [base.v] : [])),
    hi = Math.max(...seen, ...(base ? [base.v] : []))
  if (bars) lo = Math.min(0, lo) // bars stand on nothing
  // a motion chart keeps one scale as it moves — from nothing to a round figure above its highest — so it slides and
  // does not jump
  if (mo) {
    lo = 0
    const top = Math.max(hi, base?.v ?? 0) * 1.15 || 1,
      p = 10 ** Math.floor(Math.log10(top))
    hi = [1, 1.5, 2, 3, 4, 5, 7.5, 10].map((s) => s * p).find((s) => s >= top)
  }
  const y = (v) =>
      bars
        ? H - ((v - lo) / (hi - lo || 1)) * (H - PAD)
        : hi === lo
          ? H / 2
          : H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD),
    // edge to edge: the chart is as wide as the tile's padding leaves it
    x = (i) => (m > 1 ? (i / (m - 1)) * W : W / 2),
    pc = (v) => ((y(v) / H) * 100).toFixed(1)
  const svg = (inner) => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${inner}</svg>`
  let pic
  if (bars) {
    // a bar a bucket
    const n = mo ? m : bars.length,
      bw = W / (n - 0.28) // the first bar starts and the last ends at the edges: the gaps are only between them
    pic = svg(
      bars
        .map((v, b) => {
          const top = y(v),
            h = Math.max(v ? 0.8 : 0.25, H - top)
          return `<rect x="${(b * bw).toFixed(2)}" y="${(H - h).toFixed(1)}" width="${(bw * 0.72).toFixed(2)}" height="${h.toFixed(1)}" fill="currentColor" opacity="${b === n - 1 ? 0.45 : 0.8}"/>`
        })
        .join(''),
    )
  } else {
    const pts = xs.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(1)}`)
    const part = counted && !mo && pts.length > 2 ? 1 : 0,
      stroked = (l, more = '') =>
        `<path d="M${l.join('L')}" fill="none" stroke="currentColor" stroke-width="1.25" vector-effect="non-scaling-stroke" stroke-linejoin="round"${more}/>`
    const stroke =
      stroked(part ? pts.slice(0, -1) : pts) +
      (part ? stroked(pts.slice(-2), ' stroke-dasharray="2 3" opacity=".6"') : '')
    // dots: a field of them under the line, fading as they fall away from it — not part of the stretched drawing, so
    // they stay round
    const dots =
      as === 'dots'
        ? `<i class=dots style="clip-path:polygon(${xs.map((v, i) => `${x(i).toFixed(2)}% ${pc(v)}%`).join(',')},${x(xs.length - 1).toFixed(2)}% 100%,0% 100%)"></i>`
        : ''
    const wash =
      as === 'area'
        ? `<path d="M${pts.join('L')}L${x(xs.length - 1).toFixed(1)},${H}L0,${H}z" fill="currentColor" opacity=".14"/>`
        : ''
    pic = dots + svg(wash + stroke)
  }
  // moving: the drawing slides one step to the left over the length of a step, at an even pace, and is then drawn again
  // one step on
  if (mo)
    pic = `<div class=slide style="--dx:${(-100 / (bars ? m - 0.28 : m - 1)).toFixed(4)}%;animation-duration:${f.step}ms;animation-delay:${-Math.max(0, Math.min(f.step, Date.now() - f.end))}ms">${pic}</div>`
  // either side of its line in its own colour: the drawing twice, each cut to its side
  if (sides && base) {
    const at = pc(base.v)
    pic = `<div class=half style="clip-path:inset(-4px -4px ${(100 - +at).toFixed(1)}% -4px);color:${sides.above}">${pic}</div><div class=half style="clip-path:inset(${at}% -4px -4px -4px);color:${sides.below}">${pic}</div>`
  }
  const line = base
    ? `<i class=base style="top:${pc(base.v)}%"><em>${esc(base.name)} ${esc(base.says ?? show(base.v))}</em></i>`
    : ''
  const vals = axis === 'both' ? `<em class="yv hi">${esc(show(hi))}</em><em class="yv lo">${esc(show(lo))}</em>` : ''
  const at = (i) =>
    mo ? `${Math.round((((xs.length - 1 - i) * f.step) / 6e4) * 2) / 2} min ago` : nameOf(f.by, f.at[i])
  const times =
    axis !== 'none'
      ? `<div class=ax><span>${esc(at(0))}</span><span>${esc(at((xs.length - 1) >> 1))}</span><span>${mo ? 'now' : NOWS[f.by]}</span></div>`
      : ''
  const facts = {
    v: seen.map((v) => +v.toPrecision(5)),
    lo,
    hi,
    bars: !!bars,
    base: base ? [base.name, base.v, base.says] : null,
    avg: usual(xs, counted),
    counted,
    ...(mo ? { n: xs.length, last: f.end + f.step, step: f.step } : { by: f.by, at: f.at, look: f.look ?? 0 }),
  }
  return `<div class="sparkline${axis === 'both' ? ' sparkline-yax' : ''}${mo ? ' sparkline-moving' : ''}"${mo ? ` data-end=${f.end}` : ''} data-facts='${esc(JSON.stringify(facts))}'><div class=plot>${pic}${line}${vals}</div>${times}</div>`
}
