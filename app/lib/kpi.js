// The arithmetic of a KPI tile, apart from how it is drawn (views/25-kpis/draw.js): how a figure is written for its
// unit,
// how it changed against the period before, and what that change says — good, neutral, warning or bad.
//
//   fmt(unit, v) the figure as it is shown: '1,204' · '41.2 h' · '$318' · '87%' ·
//                                     '3.4×' · '2 h 10 m'
//   change(cur, prev, unit) { amount, pct, dir: 'up' | 'down' | 'flat', text, pctText
//                                     } — or null with nothing to compare
//   status(ch, good, alert, cur) 'good' | 'neutral' | 'warn' | 'bad' — good: which
//                                     way is better ('up' | 'down' | 'none');
//                                     alert: { over?: n, under?: n, as?: 'warn' | 'bad' } — a line the figure must not
//                                     cross
//   alerted(alert, cur)               is the figure across its line: the tile calls for attention
const N = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const short = (v) =>
  Math.abs(v) >= 1e6
    ? `${N(v / 1e6, 1)}M`
    : Math.abs(v) >= 1e4
      ? `${N(v / 1e3, 1)}k`
      : N(v, Math.abs(v) < 10 && v % 1 ? 1 : 0)
const span = (m) => {
  m = Math.round(Math.abs(m))
  return m >= 1440
    ? `${Math.floor(m / 1440)} d ${Math.round((m % 1440) / 60)} h`
    : m >= 60
      ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`
      : `${m} min`
}

// What a figure typed in for a KPI of each unit must be: its least and most, how many decimal places it keeps, and how
// to say so. A duration is typed in minutes.
export const ENTRY = {
  percent: { min: 0, max: 100, dp: 1, says: 'a percentage, 0 to 100' },
  count: { min: 0, dp: 0, says: 'a whole number, 0 or more' },
  money: { min: 0, dp: 2, says: 'dollars, 0 or more' },
  hours: { min: 0, dp: 1, says: 'hours, 0 or more' },
  duration: { min: 0, dp: 0, says: 'whole minutes, 0 or more' },
  ratio: { min: 0, dp: 2, says: 'a number, 0 or more' },
}
/** a figure as typed, held to what its unit allows: { ok, v } — or { ok: false, why } when it is not one */
export function entered(unit, text) {
  const rule = ENTRY[unit] ?? ENTRY.ratio,
    t = String(text ?? '')
      .trim()
      .replace(/^\$/, '')
      .replace(/[%×x]$/i, '')
      .replace(/,/g, '')
      .trim()
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return { ok: false, why: `Enter ${rule.says}.` }
  const v = Number(t)
  if (!Number.isFinite(v) || v < rule.min) return { ok: false, why: `Enter ${rule.says}.` }
  if (rule.max != null && v > rule.max) return { ok: false, why: `No more than ${rule.max}: ${rule.says}.` }
  if (rule.dp === 0 && !Number.isInteger(v)) return { ok: false, why: `No decimals: ${rule.says}.` }
  return { ok: true, v: +v.toFixed(rule.dp) }
}

export function fmt(unit, v) {
  if (v == null || Number.isNaN(v)) return '—'
  if (unit === 'text') return String(v)
  if (unit === 'hours') return `${N(v, v < 100 ? 1 : 0)} h`
  if (unit === 'money') return `$${v < 100 ? N(v, 2) : short(Math.round(v))}`
  if (unit === 'percent') return `${N(v, v < 10 && v % 1 ? 1 : 0)}%`
  if (unit === 'ratio') return `${N(v, 1)}×`
  if (unit === 'duration') return span(v) // minutes
  return short(v)
}

const FLAT = 0.5 // percent: a change smaller than this is none
export function change(cur, prev, unit) {
  if (cur == null || prev == null || unit === 'text') return null
  const amount = cur - prev,
    pct = prev ? (amount / Math.abs(prev)) * 100 : cur ? Infinity : 0
  const dir = Math.abs(pct) < FLAT ? 'flat' : amount > 0 ? 'up' : 'down',
    sign = amount > 0 ? '+' : amount < 0 ? '−' : ''
  // a share changes by points, never by "percent of a percent" alone; everything else by its own unit
  const text = unit === 'percent' ? `${sign}${N(Math.abs(amount), 1)} pts` : `${sign}${fmt(unit, Math.abs(amount))}`
  return {
    amount,
    pct,
    dir,
    text,
    pctText: Number.isFinite(pct) ? `${N(Math.abs(pct), Math.abs(pct) < 10 ? 1 : 0)}%` : 'new',
  }
}

export const alerted = (alert, cur) =>
  !!alert && cur != null && ((alert.over != null && cur > alert.over) || (alert.under != null && cur < alert.under))

const BAD = 15 // percent: the wrong way by more than this is bad, by less a warning
export function status(ch, good = 'none', alert = null, cur = null) {
  if (alerted(alert, cur)) return alert.as ?? 'bad'
  if (!ch || ch.dir === 'flat' || good === 'none') return 'neutral'
  if (ch.dir === good) return 'good'
  return Math.abs(ch.pct) >= BAD ? 'bad' : 'warn'
}

/**
 * How a panel w × h is cut up for its tiles so that they fill it exactly: columns and rows of equal size.
 * spans: how many cells wide each tile would like to be (a hero: 2). layout: grid — the cut that leaves tiles nearest
 * the shape a tile reads best at (WIDE) with no empty cell if it can; row — one line; stack — one column.
 * → { cols, rows, spans: the width each tile is given, min: true when the tiles would be too small and must scroll }
 */
const WIDE = 1.75,
  LEAST = { w: 96, h: 40 }
export function fit(spans, w, h, layout = 'grid') {
  const n = spans.length
  if (!n) return { cols: 1, rows: 1, spans: [], min: false }
  const pack = (cols) => {
    // tiles in order, each on the row it fits; a row's last tile takes what is left of it
    const out = spans.map((s) => Math.min(s, cols)),
      rows = []
    let used = cols,
      last = -1
    out.forEach((s, i) => {
      if (used + s > cols) {
        if (last >= 0) out[last] += cols - used
        rows.push(0)
        used = 0
      }
      used += s
      last = i
    })
    if (last >= 0) out[last] += cols - used
    return { cols, rows: rows.length, spans: out }
  }
  let best
  if (layout === 'row') best = { cols: spans.reduce((a, s) => a + s, 0), rows: 1, spans: [...spans] }
  else if (layout === 'stack') best = { cols: 1, rows: n, spans: spans.map(() => 1) }
  else {
    let score = Infinity
    for (let cols = 1; cols <= spans.reduce((a, s) => a + s, 0); cols++) {
      const p = pack(cols),
        tw = w / cols,
        th = h / p.rows,
        grown = p.spans.reduce((a, s, i) => a + (s - Math.min(spans[i], cols)), 0)
      // far from the best shape, cells a tile had to be stretched over, and tiles too small to read: each counts
      // against a cut
      const s = Math.abs(Math.log(tw / th / WIDE)) + grown * 0.3 + (tw < LEAST.w ? 4 : 0) + (th < LEAST.h ? 4 : 0)
      if (s < score) {
        score = s
        best = p
      }
    }
  }
  return {
    ...best,
    min: w / best.cols < (layout === 'row' ? 64 : LEAST.w) || h / best.rows < (layout === 'stack' ? 30 : LEAST.h),
  }
}

/** a large count as typed — 3500000, 3.5M, 800k — or nothing: { ok, v } (v null for nothing), or { ok: false, why } */
export function amount(text) {
  const m = /^(\d*\.?\d+)\s*([kmb]?)$/i.exec(
    String(text ?? '')
      .trim()
      .replace(/,/g, ''),
  )
  if (!String(text ?? '').trim()) return { ok: true, v: null }
  const v = m && Math.round(+m[1] * { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()])
  return v > 0 ? { ok: true, v } : { ok: false, why: 'Enter a number above 0, such as 3M or 800k.' }
}
/**
 * is an option of a view (lib/views.js) one to offer, with the others set as they are? when: { key: [values it is for]
 * }
 */
export const offered = (o, params, all) =>
  !o.when ||
  Object.entries(o.when).every(([k, vs]) =>
    vs.includes(String(params[k] ?? all.find((x) => x.key === k)?.default ?? '')),
  )
