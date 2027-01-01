// A treemap's sums: what its blocks are, where they go, and how large the words in the middle of each can be.
//
//   MAPS                    the ready-made maps: what each is grouped by, sized by and coloured by
//   KNOWN                   what a figure is known by, where that is not everything
//   pivot(rows, how) the monitor's rows (monitor/reports/kpis.mjs focusOf) put together → [{ key,
//                           name, value, prev, work, parts: [the same] }]
//   agentsBy(agents, dim)   the agents at work now, the same way: a block each
//   steady(was, items) the order to lay blocks in: as before, while that is still nearly by
//                           size, so they stay where they are
//   squarify · label        a block's place, and its words
import { ACTS } from './work.js'

export const MAPS = {
  time: { name: 'Projects and features', group: 'project', within: 'feature', size: 'time', color: 'group' },
  now: { name: 'Working now', group: 'project', within: 'agent', size: 'tokens', color: 'work' },
  money: { name: 'Where money goes', group: 'work', within: 'project', size: 'spend', color: 'group' },
  rework: { name: 'Rework', group: 'feature', within: 'work', size: 'time', color: 'within' },
  models: { name: 'Model mix', group: 'work', within: 'model', size: 'spend', color: 'within' },
  activity: { name: 'What time goes on', group: 'project', within: 'act', size: 'time', color: 'within' },
}
const NOT = { feature: 'no feature' },
  MOST = 9,
  FEATURES = 12,
  PARTS = 8
export const KNOWN = {
  commits: ['project'],
  sessions: ['project'],
  'fleet-runs': ['project'],
  'features-landed': ['project', 'feature'],
  'tasks-done': ['project', 'feature', 'model'],
}
/** what is asked for, as it can be had: what time went on is known in hours alone, some by their project alone */
export function possible({ group, within, size }) {
  if (group === 'act' || within === 'act') size = 'time'
  const known = KNOWN[size]
  if (known && !known.includes(group)) group = 'project'
  if (known && !known.includes(within)) within = 'none'
  return { group, within: within === group ? 'none' : within, size }
}
const keyOf = (dim, r) => (dim === 'feature' && r.feature ? `${r.project}|${r.feature}` : (r[dim] ?? ''))
function gather(rows, dim, size, had, most, rest) {
  const all = new Map()
  for (const r of rows) {
    const key = keyOf(dim, r),
      g =
        all.get(key) ??
        all
          .set(key, {
            key,
            name: r[dim] ?? NOT[dim] ?? 'not recorded',
            value: 0,
            prev: had ? 0 : null,
            rows: [],
            by: {},
          })
          .get(key),
      v = r[size] ?? 0
    g.value += v
    if (had) g.prev += r.was[size] ?? 0
    if (r.work) g.by[r.work] = (g.by[r.work] ?? 0) + v
    g.rows.push(r)
  }
  let list = [...all.values()].filter((g) => g.value > 0).sort((a, b) => b.value - a.value)
  if (list.length > most) {
    const tail = list.slice(most - 1)
    list = [
      ...list.slice(0, most - 1),
      {
        key: '+',
        name: `${tail.length} ${rest}`,
        value: tail.reduce((n, x) => n + x.value, 0),
        prev: had ? tail.reduce((n, x) => n + x.prev, 0) : null,
        rows: tail.flatMap((x) => x.rows),
        by: {},
      },
    ]
  }
  return list.map(({ by, ...g }) => ({ ...g, work: Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }))
}
/** how: { group, within, size, had } — group and within: project, feature, work, model or act (within: or none) */
export function pivot(rows, how) {
  const { group, within, size } = possible(how),
    acts = group === 'act' || within === 'act',
    had = !!how.had?.[size] && !acts
  if (acts) rows = rows.flatMap((r) => (r.act ?? []).map((v, i) => ({ ...r, act: ACTS[i], time: v })))
  // a map of features: work that was for none is not in it
  if (group === 'feature') rows = rows.filter((r) => r.feature)
  const all = gather(
    rows,
    group,
    size,
    had,
    group === 'feature' ? Infinity : MOST,
    `other ${{ project: 'projects', feature: 'features', model: 'models' }[group] ?? 'kinds'}`,
  ).map(({ rows: mine, ...g }) => ({
    ...g,
    parts:
      within === 'none'
        ? [{ ...g, key: '' }]
        : gather(mine, within, size, had, PARTS, 'more').map(({ rows: _, ...p }) => p),
  }))
  // features are many and the rest of them together would be the largest block: the largest are shown, and how many
  // there are is said
  const list = group === 'feature' ? all.slice(0, FEATURES) : all
  return Object.assign(list, {
    of: all.length,
    total: all.reduce((n, g) => n + g.value, 0),
    was: had ? all.reduce((n, g) => n + g.prev, 0) : 0,
  })
}
export function agentsBy(agents, dim) {
  const all = new Map(),
    top = Math.max(1, ...agents.map((a) => a.out))
  for (const a of agents) {
    const key = keyOf(dim, a),
      g =
        all.get(key) ??
        all
          .set(key, {
            key,
            name: a[dim] ?? NOT[dim] ?? 'not recorded',
            value: 0,
            out: 0,
            prev: null,
            work: null,
            parts: [],
          })
          .get(key),
      value = Math.max(a.out, top * 0.05)
    g.value += value
    g.out += a.out
    g.parts.push({ key: a.id, name: a.name, value, out: a.out, prev: null, work: a.work, a: a.a })
  } // one that has written nothing yet is still there to be seen
  return [...all.values()].sort((a, b) => b.value - a.value)
}
export function steady(was, items) {
  const by = new Map(items.map((x) => [x.key, x])),
    kept = (was ?? []).filter((k) => by.has(k)).map((k) => by.get(k))
  const near =
    kept.length === items.length &&
    was.length === items.length &&
    kept.every((x, i) => !i || x.value <= kept[i - 1].value * 1.6)
  return near ? kept : [...items].sort((a, b) => b.value - a.value)
}
/**
 * rectangles for values that fill a box, each as near square as the rest allow (a squarified treemap): [{ i, x, y, w, h
 * }]. inOrder: in the order given, not the largest first
 */
export function squarify(values, x, y, w, h, inOrder = false) {
  const total = values.reduce((a, b) => a + b, 0),
    out = []
  if (!(total > 0) || w <= 0 || h <= 0) return out
  const items = values.map((v, i) => ({ i, a: (v / total) * w * h })).filter((t) => t.a > 0)
  if (!inOrder) items.sort((p, n) => n.a - p.a)
  const worst = (row, side) => {
    const s = row.reduce((a, t) => a + t.a, 0),
      hi = Math.max(...row.map((t) => t.a)),
      lo = Math.min(...row.map((t) => t.a))
    return Math.max((side * side * hi) / (s * s), (s * s) / (side * side * lo))
  }
  let row = []
  const lay = () => {
    const s = row.reduce((a, t) => a + t.a, 0),
      across = w >= h,
      thick = s / (across ? h : w)
    let o = across ? y : x
    for (const t of row) {
      const len = t.a / thick
      out.push(across ? { i: t.i, x, y: o, w: thick, h: len } : { i: t.i, x: o, y, w: len, h: thick })
      o += len
    }
    if (across) {
      x += thick
      w -= thick
    } else {
      y += thick
      h -= thick
    }
    row = []
  }
  for (const t of items) {
    const side = Math.min(w, h)
    if (row.length && worst([...row, t], side) > worst(row, side)) lay()
    row.push(t)
  }
  if (row.length) lay()
  return out
}

const PAD = 6,
  LEAST = 10,
  LINE = 1.12,
  VALUE = 0.5 // px round the words; the smallest type; a line's height; the value's size beside the name's
/** the ways a name can be set: whole, or in two lines broken where it has a space or a hyphen, as even as can be */
function settings(name, measure) {
  const cuts = [...name.matchAll(/[ -]/g)]
    .map((m) => [name.slice(0, m.index + (m[0] === '-' ? 1 : 0)), name.slice(m.index + 1)])
    .filter((l) => l[0] && l[1])
  const wide = (lines) => Math.max(...lines.map(measure)),
    two = cuts.sort((a, b) => wide(a) - wide(b))[0]
  return [[name], ...(two ? [two] : [])].map((lines) => ({ lines, wide: wide(lines) }))
}
/**
 * the words in the middle of a block w by h: in how many lines, the largest they can be (px), and whether the value
 * has
    room under them. want: the size its value asks for; measure(text): its width at 1 px. null: there is room for none.
    cut: the name does not fit even at the smallest, and is cut short. */
export function label(name, value, { w, h, want, measure }) {
  const across = w - PAD * 2,
    down = h - PAD
  if (across < 18 || down < LEAST * LINE) return null
  const pick = (under) => {
    const all = settings(name, measure).map((s) => ({
      lines: s.lines,
      fit: Math.min(
        across / s.wide,
        (down - (under && LEAST * 1.3)) / (s.lines.length * LINE),
        under ? down / (s.lines.length * LINE + VALUE * 1.3) : Infinity,
      ),
    }))
    return all.find((s) => s.fit >= want) ?? all.sort((a, b) => b.fit - a.fit)[0]
  }
  const both = pick(true),
    size = Math.max(LEAST, Math.min(both.fit, want))
  if (both.fit >= LEAST && measure(value) * Math.max(LEAST, size * VALUE) <= across) return { ...both, value: true }
  const alone = pick(false)
  if (alone.fit >= LEAST) return { ...alone, value: false }
  return across >= 40 ? { lines: [name], fit: LEAST, value: false, cut: true } : null
}
