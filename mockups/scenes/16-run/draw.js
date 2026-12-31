// One real fleet session on an even timescale, from the project's own fleet records
// (from the monitor: lib/api.js).
//
// Left of the playhead is what had happened by then, drawn exactly: each feature leaves main when the
// fleet picked it up, each headless run branches off the feature, each dispatched agent off its run.
//
// Right of the playhead is only what the fleet could have known at that moment, drawn coarsely:
//   · the stages still to come are certain (audit → plan → build → walk → ship), so each is a plain block
//   · how many tasks the build has is known once the plan is written: one square per task still to build
//   · before the plan exists the task count is not known: one fading block, no squares
//   · every length is an estimate — the median of the features that had landed before this session —
//     so the predicted merge carries a whisker, and the whole future slides as the present overruns it
//   · fix rounds, repeat walks and parks cannot be known ahead, so none are drawn
// Flat SVG that always exactly fills its container: nothing scrolls. Zooming and panning change which
// stretch of time is on screen (time only — heights stay put); a bar under the chart shows that window.
import { C } from '../../lib/colors.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { projectColors } from '../../lib/projects.js'
import { KIND, LANE, card } from '../../lib/fleet.js'
import {
  label,
  estimates,
  place,
  goOn,
  doing,
  standing,
  stamp as drawnOf,
  predict as forecast,
} from '../../lib/forecast.js'
import { esc, clock as hhmm, duration, monthDay } from '../../lib/text.js'

export async function mount(panel) {
  const U = panel.uid(''),
    set = panel.options
  const DATA = await panel.data.fleet({ one: true }) // one fleet run: of all projects', the one running or the last
  if (!DATA?.sessions.length)
    throw new Nothing('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
  // which fleet run: the one asked for (?s); on a grid, the one the grid's clock is in; else the one the export marked
  const START = (() => {
    let k = -1
    if (panel.clock.shared)
      DATA.sessions.forEach((x, i) => {
        if (x.a <= panel.clock.now()) k = i
      })
    return k < 0 ? DATA.default : k
  })()
  const SES = DATA.sessions[set.s ?? START] ?? DATA.sessions[DATA.default],
    FEATS = SES.features,
    SI = DATA.sessions.indexOf(SES)
  const GREY = '#aebcd6'
  // the project these fleet records are of, in its colour — the one it has on the fleet timeline and in the work list
  const PCOL = projectColors(await panel.data.work()).of(DATA.project)

  DATA.sessions.forEach((s) => s.features.forEach(label)) // what each run was for (lib/forecast.js)

  // estimates: medians over the features that had already landed when this session began
  const all = DATA.sessions.flatMap((s) => s.features).filter((f) => !f.open),
    before = all.filter((f) => f.b <= SES.a),
    HIST = before.length >= 5 ? before : all.filter((f) => !FEATS.includes(f))
  const EST = estimates(HIST, 60000)
  // A feature still in flight (open) has not merged: where its record ends is only when it was read. The run going now
  // is given a little past that, so it is still the run going until the next read; and the axis is given the room the
  // rest of the feature usually takes, since that is what will be drawn there.
  const FLYING = FEATS.some((f) => f.open)
  for (const f of FEATS) for (const r of f.runs) if (r.open) r.b += 3 * 60000
  if (FLYING)
    SES.b =
      Math.max(SES.b, Date.parse(DATA.exported)) +
      (EST.plan + EST.build + EST.toWalk + EST.walk + EST.afterWalk) * 60000

  // minutes from the left edge; dispatch starts are not recorded, so each is placed in order inside its run
  const PAD = (SES.b - SES.a) * 0.02,
    A = SES.a - PAD,
    END = (SES.b + PAD * 6 - A) / 60000,
    MIN = (ms) => (ms - A) / 60000
  for (const f of FEATS) place(f, A, 60000)
  for (const f of FEATS) if (f.open) f.b = END * 20 // not merged: no moment on this chart is after its merge
  // How full a feature is, 0 to 1, over time. It only ever climbs or holds: an implement step climbs, a review
  // or a fix round holds level, waiting holds level. The share each stage gets is a drawing choice, not a record.
  const WT = { audit: 0.06, plan: 0.1, build: 0.62, walk: 0.14, fixes: 0.03, ship: 0.05 }
  const implMin = (r) => r.disp.filter((d) => d.k === 'implement').reduce((n, d) => n + (d.b - d.a), 0)
  for (const f of FEATS) {
    const size = (r) => (r.label === 'build' ? implMin(r) : r.b - r.a) || 1e-6,
      sum = {}
    f.runs.forEach((r) => (sum[r.label] = (sum[r.label] ?? 0) + size(r)))
    const total = f.open
      ? WT.audit + WT.plan + WT.build + WT.walk + WT.ship
      : Object.keys(sum).reduce((n, l) => n + WT[l], 0) // in flight: the stages still to come keep their share
    let lv = 0,
      t = f.a
    f.segs = []
    const seg = (a, b, rise, o) => {
      if (b > a) f.segs.push({ a, b, p0: lv, p1: (lv += rise), ...o })
    }
    f.runs.forEach((r, j) => {
      const share = (WT[r.label] / total) * (size(r) / sum[r.label]),
        side = r.disp.some((d) => d.row > 0)
      seg(t, r.a, 0, { c: null })
      const cuts = [
        ...new Set(
          [r.a, ...(side ? [] : r.disp.flatMap((d) => [d.a, d.b])), r.b].map((v) => Math.min(Math.max(v, r.a), r.b)),
        ),
      ].sort((p, n) => p - n)
      for (let k = 0; k < cuts.length - 1; k++) {
        const u = cuts[k],
          v = cuts[k + 1],
          n = side ? -1 : r.disp.findIndex((d) => (u + v) / 2 >= d.a && (u + v) / 2 < d.b),
          d = r.disp[n]
        const rise =
          r.label === 'build'
            ? d?.k === 'implement'
              ? (share * (v - u)) / implMin(r)
              : 0
            : (share * (v - u)) / (r.b - r.a)
        seg(u, v, rise, {
          c: d ? (KIND[d.k] ?? '#8d97a8') : side ? KIND.audit : (LANE[r.lane] ?? LANE.build),
          soft: !d && !side,
          j,
          n,
          d,
        })
      }
      t = Math.max(t, r.b)
    })
    seg(t, f.b, 0, { c: null })
    // in flight: how full it is now is what the fleet itself says (its own percentage, read with the records), and the
    // climb to there keeps the shape the runs gave it; with no such reading, the stages' shares stand
    const full = f.open ? (f.progress && lv > 0 ? lv / (f.progress.pct / 100 || 0.01) : 1) : lv || 1
    f.segs.forEach((g) => {
      g.p0 /= full
      g.p1 /= full
    })
    goOn(f)
    const going = f.runs.findIndex((r) => r.open),
      rest = f.segs.at(-1)
    if (going >= 0 && rest?.b === f.b)
      Object.assign(rest, { c: LANE[f.runs[going].lane] ?? LANE.build, soft: true, j: going, n: -1 })
    // And where the monitor has kept the fleet's own readings of it (each time the percentage moved while the monitor
    // was
    // running), the climb from the first reading on is the recorded one: level until a reading, then up to it. Before
    // the first reading the shape the runs gave stands, brought to meet it. A stretch the monitor was not running for
    // is not known, and is drawn without a colour.
    const R = f.open
      ? (f.readings ?? [])
          .map(([ms, pct]) => [(ms - A) / 60000, Math.min(1, pct / 100)])
          .filter(([t]) => t > f.a && t < f.b)
      : []
    if (R.length) {
      const [t1, p1] = R[0],
        cut = f.segs.findIndex((g) => g.b > t1),
        was = (() => {
          const g = f.segs[cut]
          return g ? g.p0 + ((g.p1 - g.p0) * (t1 - g.a)) / (g.b - g.a) : (f.segs.at(-1)?.p1 ?? 0)
        })()
      const kept = (cut < 0 ? f.segs : f.segs.slice(0, cut + 1)).map((g) => ({ ...g }))
      if (cut >= 0) {
        kept[cut].b = t1
        kept[cut].p1 = was
        if (kept[cut].b <= kept[cut].a) kept.pop()
      }
      const k = was > 0 ? p1 / was : 0
      kept.forEach((g) => {
        g.p0 *= k
        g.p1 *= k
      })
      // From the first reading on, the level is the recorded one; who was working — and so the colour, and each task's
      // title — still comes from the runs, so the line is cut wherever an agent started or stopped.
      const RISE = 0.25,
        // a reading is a step: drawn as a rise over its last quarter minute
        off = (a, b) => (DATA.off ?? []).some(([x, y]) => (x - A) / 60000 < b && (y - A) / 60000 > a)
      const ups = R.map(([t], i) => (R[i + 1] ? Math.max(t, R[i + 1][0] - RISE) : Infinity))
      const levR = (t) => {
        let i = R.findLastIndex(([a]) => a <= t)
        if (i < 0) i = 0
        const nx = R[i + 1]
        return !nx || t <= ups[i] ? R[i][1] : R[i][1] + ((nx[1] - R[i][1]) * (t - ups[i])) / (nx[0] - ups[i] || 1)
      }
      const inside = (v) => v > t1 && v < f.b
      const cuts = [
        ...new Set(
          [
            t1,
            ...R.map(([t]) => t),
            ...ups,
            ...(DATA.off ?? []).flat().map((ms) => (ms - A) / 60000),
            ...f.runs.flatMap((r) => [
              r.a,
              r.b,
              ...(r.disp.some((d) => d.row > 0) ? [] : r.disp.flatMap((d) => [d.a, d.b])),
            ]),
            f.b,
          ].filter((v) => v === t1 || v === f.b || inside(v)),
        ),
      ].sort((p, n) => p - n)
      for (let i = 0; i < cuts.length - 1; i++) {
        const u = cuts[i],
          v = cuts[i + 1],
          mid = Math.min((u + v) / 2, u + 1e6),
          j = f.runs.findIndex((r) => mid >= r.a && mid < r.b),
          r = f.runs[j],
          side = r?.disp.some((d) => d.row > 0)
        const n = !r || side ? -1 : r.disp.findIndex((d) => mid >= d.a && mid < d.b),
          d = r?.disp[n]
        kept.push({
          a: u,
          b: v,
          p0: levR(u),
          p1: levR(v),
          c: off(u, v) || !r ? null : d ? (KIND[d.k] ?? '#8d97a8') : side ? KIND.audit : (LANE[r.lane] ?? LANE.build),
          soft: !d && !side,
          j,
          n,
          d,
          recorded: true,
        })
      }
      f.segs = kept
    }
  }
  const lev = (f, T) => {
    if (T >= f.b) return 1
    const g = f.segs.find((g) => T >= g.a && T < g.b)
    return g ? g.p0 + ((g.p1 - g.p0) * (T - g.a)) / (g.b - g.a) : 0
  }
  const at = (m) => new Date(A + m * 60000)
  const clock = (m) => hhmm(at(m))
  const date = (m) => monthDay(at(m))

  /**
   * What could be said at minute T about the rest of feature f: the stages left, their estimated lengths, the merge
   * (lib/forecast.js).
   */
  const predict = (f, T, t0 = T) => forecast(f, T, EST, t0)

  // The session is over when its last feature has merged: playback and the scrubber stop there. The axis keeps a little
  // room past it (END), because an estimate made mid-run can land later than the real merge did.
  const STOP = FLYING ? END : Math.max(...FEATS.map((f) => f.b))

  // the estimate made when the plan was written, to hold against how long the feature really took
  for (const f of FEATS) f.est0 = Number.isFinite(f.planned) && f.planned < f.b ? predict(f, f.planned).end - f.a : null

  const pg = page(panel, {
    source: '.builder/fleet/archive.jsonl (timing, meter.dispatches)',
    real: `real records · ${DATA.project}`,
    encoding: `scroll zooms time · drag pans, sideways through time and up or down through the features · each frame fills as work lands · level = review, fix or waiting · grey steps = expected, as far as it could be known then · lengths estimated from the ${HIST.length} features landed earlier`,
    time: {
      end: STOP,
      rate: 1 / 60,
      speeds: [1, 60, 600, 3600],
      speed: 2,
      ms: (ms) => MIN(ms),
      label: (m) => `${date(m)} · ${clock(m)} · ${duration(Math.max(0, m - MIN(SES.a)))} in`,
    },
    legend: [
      { c: LANE.build, label: 'build-lane run', shape: 'bar' },
      { c: LANE.walk, label: 'walk-lane run', shape: 'bar' },
      { c: KIND.audit, label: 'audit', shape: 'bar' },
      { c: KIND.implement, label: 'implement', shape: 'bar' },
      { c: KIND['task-review'], label: 'review', shape: 'bar' },
      { c: KIND.fix, label: 'fix round', shape: 'bar' },
      { c: C.st.done, label: 'merged' },
      { c: LANE.build, label: 'built so far', shape: 'sq soft' },
      { c: GREY, label: 'expected path, a step per task', shape: 'bar' },
      { c: C.st.done, label: 'estimated merge', shape: 'ring' },
    ],
  })
  const pick = document.createElement('select')
  pick.innerHTML = DATA.sessions
    .map(
      (s, i) =>
        `<option value=${i}${s === SES ? ' selected' : ''}>${new Date(s.a).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${((s.b - s.a) / 3600000).toFixed(1)} h · ${s.features.length} feature${s.features.length > 1 ? 's' : ''} · ${s.features
          .map((f) => f.name)
          .join(', ')
          .slice(0, 50)}</option>`,
    )
    .reverse()
    .join('')
  pick.addEventListener('change', () => {
    panel.choose('s', pick.value)
    panel.restart('another fleet run')
  })
  // a widget shows the session it was given; choosing another is for the full page
  if (panel.form !== 'widget' && FEATS.length <= 1) pg.put(pick)
  // how much height each feature gets: from all of them at once to one filling the chart
  const rowsOn =
    FEATS.length > 1 &&
    pg.choice({
      title:
        "features on screen: how many share the chart's height — drag up or down in the chart to move between them",
      options: [
        ['auto', 'auto', 'as many as the height has room for'],
        ...Array.from({ length: Math.min(FEATS.length, 6) }, (_, i) => [i + 1]),
      ],
      value: set.rows === 'auto' ? 'auto' : Math.min(FEATS.length, +set.rows || 2),
      pick(v) {
        AUTO = v === 'auto'
        if (!AUTO) ROWS = v
        rowsOn.set({ value: v })
        follow = true
        dirty = true
      },
    })
  // a widget set to auto has nothing to pick
  if (rowsOn && !(panel.form === 'widget' && set.rows === 'auto')) pg.put(rowsOn)

  // Layout. The SVG is always exactly the size of its container: nothing scrolls. What changes is the
  // window of time on screen, [V0, V0 + SPANM] minutes — the whole session to begin with.
  const AXIS = 26,
    MAINH = 30,
    PADL = 46
  const FRAME = 240 // px: about the height one feature needs to read well; auto gives each as near to this as fits
  const AHEAD = 0.28 // how strongly a title is drawn when what it names is past the playhead: as the dimmed lines are
  let W,
    H,
    PX,
    ROW,
    x,
    rowY,
    mainY,
    futures,
    taskEls = [],
    V0 = 0,
    SPANM = END,
    dirty = true
  // Height works the same way as time: no scrolling. ROWS features share the chart's height, so each gets a readable
  // frame; the rest sit above or below the window, and VY (pixels) says how far up the window has moved.
  let AUTO = set.rows === 'auto', // rows=auto: as many features as the height has room for, a readable frame each
    ROWS = Math.min(FEATS.length, +set.rows || 2), // rows=3: how many features share the height
    VY = 0,
    VYMAX = 0,
    follow = true,
    focusKey = ''
  const setVY = (v, free = false) => {
    if (!free) v = Math.max(0, Math.min(VYMAX, v))
    if (v === VY) return
    VY = v
    placeRows()
  }
  // Past an edge a drag stretches instead of stopping dead: the further out, the less it gives, and it springs back on
  // release.
  const rub = (d, dim) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / dim + 1)) * dim
  const stretch = (v, lo, hi, dim, k = 1) =>
    v < lo ? lo + rub((v - lo) * k, dim) / k : v > hi ? hi + rub((v - hi) * k, dim) / k : v // k: pixels per unit of v
  let held = false
  const placeRows = () => {
    for (const g of pg.chart.querySelectorAll('.rows')) g.setAttribute('transform', `translate(0 ${VY})`)
    const th = pg.chart.querySelector(`#${U}vthumb`)
    if (th) th.setAttribute('y', th.dataset.y0 - (VYMAX ? Math.max(0, Math.min(1, VY / VYMAX)) : 0) * th.dataset.run)
  }
  function layout() {
    dirty = false
    W = pg.chart.clientWidth
    H = pg.chart.clientHeight
    const band = H - AXIS - MAINH - 14
    if (AUTO) ROWS = Math.max(1, Math.min(FEATS.length, Math.round(band / FRAME)))
    PX = (W - PADL - 8) / SPANM
    ROW = Math.max(30, band / ROWS)
    VYMAX = Math.max(0, FEATS.length * ROW - Math.max(band, ROW))
    x = (m) => PADL + (m - V0) * PX
    mainY = H - AXIS - MAINH / 2
    const seen = (a, b) => x(b) > PADL - 30 && x(a) < W + 30
    rowY = (i) => {
      const yb = mainY - 20 - i * ROW,
        yt = yb - Math.max(ROW - 24, 10)
      return { yb, yt, at: (p) => yb - p * (yb - yt) }
    } // each feature is a frame: floor yb, ceiling yt
    const step = [1, 2, 5, 10, 15, 30, 60, 120, 240, 480].find((s) => s * PX >= 64) ?? 480,
      o = at(0),
      first =
        Math.ceil((V0 + (o.getHours() * 60 + o.getMinutes())) / step) * step -
        (o.getHours() * 60 + o.getMinutes()) -
        o.getSeconds() / 60
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="--fill:url(#${U}fill);--fill-done:url(#${U}fillDone)"><defs><clipPath id="${U}past"><rect id="${U}pastRect" x="${PADL}" y=0 width=0 height="${H}"/></clipPath><clipPath id="${U}plot"><rect x="${PADL}" y=0 width="${W - PADL}" height="${H}"/></clipPath><clipPath id="${U}above"><rect x=0 y=0 width="${W}" height="${Math.max(0, H - AXIS - MAINH / 2 - 2)}"/></clipPath>
    <linearGradient id="${U}fill" x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="${LANE.build}" stop-opacity=.34 /><stop offset=1 stop-color="${LANE.build}" stop-opacity=.05 /></linearGradient>
    <linearGradient id="${U}fillDone" x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="${C.st.done}" stop-opacity=.3 /><stop offset=1 stop-color="${C.st.done}" stop-opacity=.05 /></linearGradient></defs>`
    for (let m = first; m <= V0 + SPANM; m += step)
      s += `<path d="M${x(m)} 6V${H - AXIS}" stroke="#3a4760" stroke-opacity=".35"/><text x="${x(m)}" y="${H - 8}" text-anchor="middle">${clock(m) === '00:00' ? date(m) : clock(m)}</text>`
    s += `<path d="M${PADL} ${mainY}H${W - 8}" stroke="${GREY}" stroke-opacity=".22" stroke-width="4"/><text class=b x="8" y="${mainY + 4}">main</text><g clip-path="url(#${U}plot)"><g clip-path="url(#${U}past)"><path d="M${PADL} ${mainY}H${W - 8}" stroke="${GREY}" stroke-width="4"/><g clip-path="url(#${U}above)"><g class=rows>`
    let labels = '',
      ticks = '',
      dots = ''
    FEATS.forEach((f, i) => {
      const y = rowY(i),
        hit = (d, key, fn) => {
          pg.tips.set(key, fn)
          return `<path class=hit data-tip="${key}" data-f="${i}" d="${d}"/>`
        }
      const sz = f.size ? `${f.size.tasks} tasks · ${f.size.phases} phases · ${f.size.apps} apps` : ''
      pg.tips.set(`f${i}`, () =>
        card(f.name, 'feature', [
          ['Size', sz],
          ['Picked up', `${date(f.a)} · ${clock(f.a)}`],
          ...(f.open
            ? [['Merged', 'not yet · in flight']]
            : [
                ['Merged', `${date(f.b)} · ${clock(f.b)}`],
                ['Time out', duration(f.b - f.a)],
              ]),
          ['Fleet runs', f.runs.length],
          ['Fix rounds', f.fix],
          ['Parks', f.parks],
          ['Cost', '$' + (f.cost ?? 0).toFixed(2)],
          ['Walks', (f.walk ?? []).join(', ')],
        ]),
      )
      // the fill: everything under the line, from pickup to merge
      s += `<g class=feat data-f="${i}"><path id="${U}area${i}" class=area data-tip="f${i}" data-f="${i}" fill="url(#${U}fill)" d="M${x(f.a)} ${y.yb}${f.segs.map((g) => `L${x(g.a)} ${y.at(g.p0)}L${x(g.b)} ${y.at(g.p1)}`).join('')}L${x(f.b)} ${y.yb}Z"/>`
      s += `<path d="M${x(f.a)} ${mainY}V${y.yb}M${x(f.b)} ${y.yt}V${mainY}" stroke="${GREY}" stroke-opacity=".28" stroke-width="2"/>`
      // the merge stays on main, wherever the window is
      if (!f.open) dots += `<circle cx="${x(f.b)}" cy="${mainY}" r="5" fill="${C.st.done}"/>`
      f.runs.forEach((r, j) => {
        // the floor shows which lane was running; a gap in it is time spent waiting
        if (!seen(r.a, r.b)) return
        const d = `M${x(r.a)} ${y.yb}H${Math.max(x(r.b), x(r.a) + 1)}`
        s += `<path d="${d}" stroke="${LANE[r.lane] ?? LANE.build}" stroke-width="3" stroke-linecap="butt"/>`
        if (x(r.b) - x(r.a) > 34)
          labels += `<text class=run data-a="${r.a}" x="${x(r.a) + 3}" y="${y.yb + 14}">${r.label}</text>`
        s += hit(d, `r${i}.${j}`, () =>
          card(`${r.label} run`, f.name, [
            ['Lane', r.lane],
            ['Run', '#' + r.n],
            ['Ran', r.open ? `since ${clock(r.a)}` : `${clock(r.a)} → ${clock(r.b)}`],
            ['Length', r.open ? `${duration(MIN(panel.clock.live()) - r.a)} so far` : duration(r.b - r.a)],
            ['Turns', r.turns ?? '?'],
            ['Agents', r.disp.length],
            ['Cost', '$' + r.cost.toFixed(2)],
          ]),
        )
      })
      for (const g of f.segs) {
        // the line: coloured by who was working, level whenever nothing was being added
        if (!seen(g.a, g.b)) continue
        const d = `M${x(g.a)} ${y.at(g.p0)}L${x(g.b)} ${y.at(g.p1)}`,
          p = g.d
        s += `<path${p?.t ? ` class=seg data-k="${i}.${p.t}"` : ''} d="${d}" stroke="${g.c ?? GREY}" stroke-opacity="${g.c ? (g.soft ? 0.55 : 1) : 0.45}" stroke-width="2.5"/>`
        if (!p) continue
        s += hit(d, `d${i}.${g.j}.${g.n}`, () =>
          card(
            (p.d || p.k).replace(/^Implement Task \d+:\s*/i, ''),
            `${f.name} · ${p.k}${p.t ? ' · task ' + p.t : ''}`,
            [
              ['Length', duration(p.ms / 60000)],
              ['Model', p.m],
              ['Tool calls', p.u],
              ['Test runs', p.x],
            ],
            'Placed in order inside its run; its exact start is not recorded.',
          ),
        )
      }
      s += `</g>`
      // Task titles, in full at every zoom: each starts under its own stretch and runs to the right inside the fill.
      // Later tasks sit higher, so titles stack like a list; one is cut short only when the floor leaves it no row.
      const seenT = new Set(),
        tasks = f.segs.filter(
          (g) => g.d?.k === 'implement' && x(g.b) > PADL && x(g.a) < W - 20 && !seenT.has(g.d.t) && seenT.add(g.d.t),
        )
      // Too many to read as a list: the plan's phases stand for them — one line a phase, where its first task starts —
      // with the task going now (or the last one built) still written out. Zoomed in to a few, they are back in full.
      const MANY = 8,
        many = tasks.length > MANY
      if (many) {
        const groups = f.size?.groups?.length
          ? f.size.groups
          : Array.from({ length: Math.ceil(Math.max(...tasks.map((g) => g.d.t)) / 5) }, (_, n) => ({
              n: null,
              from: n * 5 + 1,
              to: n * 5 + 5,
              goal: null,
            }))
        const latest = f.open ? tasks.at(-1) : null
        let below = null
        for (const p of [...groups].reverse()) {
          const mine = tasks.filter((g) => g.d.t >= p.from && g.d.t <= p.to)
          if (!mine.length) continue
          const g = mine[0],
            x0 = Math.max(x(g.a), PADL) + 5,
            head = `${p.n ? `Phase ${p.n} · ` : ''}task${p.to > p.from ? 's' : ''} ${p.from}${p.to > p.from ? `–${p.to}` : ''}`,
            room = Math.floor((W - 12 - x0) / 6.1)
          const fit = (n) =>
            p.goal && n > head.length + 12
              ? ` · ${p.goal.length > n - head.length - 3 ? p.goal.slice(0, n - head.length - 4).trimEnd() + '…' : p.goal}`
              : ''
          let goal = fit(room),
            yy = y.at(g.p0) + 14
          // under its own stretch, inside the fill; where the phase after it is in its way it drops a row, or is cut
          // short
          if (below && x0 + (head.length + goal.length) * 6.1 > below.x0 - 8) {
            if (Math.max(yy, below.y + 13) <= y.yb - 5) yy = Math.max(yy, below.y + 13)
            else goal = fit(Math.floor((below.x0 - 8 - x0) / 6.1))
          }
          yy = Math.min(yy, y.yb - 5)
          labels += `<text class="task phase" data-a="${g.a}" x="${x0}" y="${yy}"><tspan fill="#e8ecf2">${esc(head)}</tspan>${esc(goal)}</text>`
          below = { x0, y: yy }
          for (const t of mine)
            ticks += `<path class=tick d="M${x(t.a)} ${y.at(t.p0) - 4}v8" stroke="#e8ecf2" stroke-opacity=".5" stroke-width="1"/>`
        }
        if (latest) {
          const x0 = Math.max(x(latest.a), PADL) + 5,
            title = `${latest.d.t} · ${(latest.d.d || '').replace(/^Implement Task \d+:\s*/i, '')}`,
            n = Math.floor((W - 12 - x0) / 6.1)
          labels += `<text class="task now" data-a="${latest.a}" text-anchor="end" x="${Math.max(x(latest.a) - 6, PADL + 60)}" y="${Math.max(y.at(latest.p1) - 8, y.yt + 12)}">${esc(title.length > n ? title.slice(0, Math.max(1, n - 1)).trimEnd() + '…' : title)}</text>`
        }
      }
      let nx = null
      for (const g of many ? [] : tasks.reverse()) {
        const x0 = Math.max(x(g.a), PADL) + 5,
          num = String(g.d.t),
          cut = (t, w) => {
            const n = Math.floor(w / 6.1)
            return t.length <= n ? t : n >= 9 ? t.slice(0, n - 1).trimEnd() + '…' : num
          }
        let text = cut(`${num} · ${(g.d.d || '').replace(/^Implement Task \d+:\s*/i, '')}`, W - 12 - x0),
          yy = y.at(g.p0) + 14
        if (nx && x0 + text.length * 6.1 > nx.x0 - 8) {
          if (Math.max(yy, nx.y + 12) <= y.yb - 5) yy = Math.max(yy, nx.y + 12)
          else text = cut(text, nx.x0 - 8 - x0)
        }
        yy = Math.min(yy, y.yb - 5)
        labels += `<text class=task data-a="${g.a}" data-k="${i}.${g.d.t}" x="${x0}" y="${yy}"><tspan fill="#e8ecf2">${num}</tspan>${esc(text.slice(num.length))}</text>`
        nx = { x0, y: yy }
      }
    })
    s +=
      `</g></g>${dots}</g><g clip-path="url(#${U}above)"><g class=rows>` +
      ticks +
      FEATS.map((f, i) => `<g class="feat future" data-f="${i}" id="${U}fut${i}"></g>`).join('') +
      `</g></g>` +
      FEATS.map((f, i) => `<g id="${U}mark${i}" style="pointer-events:none"></g>`).join('')
    // the names and titles go over the dimmed future: each is dimmed as a whole when what it names had not begun, never
    // cut in two
    const names =
      `<g clip-path="url(#${U}above)"><g class=rows>` +
      labels +
      FEATS.map(
        (f, i) =>
          `<g class=feat data-f="${i}"><rect x="${Math.max(x(f.a), PADL) + 7}" y="${rowY(i).yt + 7}" id="${U}sw${i}" width="9" height="9" rx="2" fill="${PCOL}"><title>${esc(DATA.project)}</title></rect><text class=b id="${U}name${i}" x="${Math.max(x(f.a), PADL) + 21}" y="${rowY(i).yt + 16}">${f.name}</text><text id="${U}meta${i}" x="${Math.max(x(f.a), PADL) + 7}" y="${rowY(i).yt + 31}"${rowY(i).yb - rowY(i).yt < 64 ? ' style="display:none"' : ''}><tspan></tspan><tspan x="${Math.max(x(f.a), PADL) + 7}" dy="14"></tspan></text></g>`,
      ).join('') +
      `</g></g>`
    if (VYMAX > 0) {
      // where the window sits in the stack of features: no scrollbar, just a marker
      const y0 = 8,
        len = mainY - 22 - y0,
        th = Math.max(18, (len * Math.min(ROWS, FEATS.length)) / FEATS.length)
      s += `<rect x="${W - 5}" y="${y0}" width="3" height="${len}" rx="1.5" fill="#fff" fill-opacity=".07"/><rect id="${U}vthumb" data-y0="${y0 + len - th}" data-run="${len - th}" x="${W - 5}" y="${y0 + len - th}" width="3" height="${th}" rx="1.5" fill="${GREY}" fill-opacity=".5"/>`
    }
    s +=
      `<path id="${U}hover" d="M0 6V${H - AXIS}" stroke="#e8ecf2" stroke-opacity=".4" style="display:none;pointer-events:none"/><rect id="${U}dim" y="0" height="${H - AXIS}" width="0" fill="#06080c" fill-opacity=".72" style="pointer-events:none"/>${names}<g id="${U}playhead" style="pointer-events:none"><path d="M0 0V${H - AXIS + 4}" stroke="#e8ecf2" stroke-opacity=".9"/><rect x="-6" y="${H - AXIS - 12}" width="12" height="16" rx="3" fill="#e8ecf2"/><path d="M-2 ${H - AXIS - 7.5}v7M2 ${H - AXIS - 7.5}v7" stroke="#06080c" stroke-width="1.2" stroke-linecap="round"/></g>` +
      // where the playhead meets each feature, and what is going on there: over the dimmed future, not under it
      `<g clip-path="url(#${U}above)" style="pointer-events:none"><g class=rows>${FEATS.map((f, i) => `<circle id="${U}head${i}" r="3.2" fill="#fff"/><text id="${U}who${i}" class=who></text>`).join('')}</g></g></g></svg>`
    pg.chart.innerHTML = s
    taskEls = [...pg.chart.querySelectorAll('text.task, text.run, path.seg')].map((el) => ({
      el,
      a: +el.dataset.a,
      k: el.dataset.k,
      text: el.matches('text'),
    }))
    futures = FEATS.map((f, i) => ({
      area: pg.chart.querySelector(`#${U}area` + i),
      g: pg.chart.querySelector(`#${U}fut` + i),
      mark: pg.chart.querySelector(`#${U}mark` + i),
      head: pg.chart.querySelector(`#${U}head` + i),
      who: pg.chart.querySelector(`#${U}who` + i),
      name: pg.chart.querySelector(`#${U}name` + i),
      sw: pg.chart.querySelector(`#${U}sw` + i),
      meta: pg.chart.querySelector(`#${U}meta` + i).children,
    }))
    drawn = -1
    placeRows()
  }
  const svg = () => pg.chart.firstElementChild
  // The time window. Scroll zooms it around the pointer (time only — heights never change), a sideways
  // swipe or a drag moves it, and the bar under the chart shows where it sits in the whole session.
  const look = (v0, span = SPANM, free = false) => {
    SPANM = Math.max(Math.min(span, END), Math.min(END, (W - PADL - 8) / 60))
    V0 = free ? v0 : Math.max(0, Math.min(END - SPANM, v0))
    dirty = true
  }
  pg.chart.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        loose = false
        touched = performance.now()
        return look(V0 + (e.deltaX / (W - PADL - 8)) * SPANM)
      }
      // The zoom is about the pointer and nothing else: the moment under it stays under it, even when that leaves an
      // edge
      // of the session short of the chart's edge. Nothing pulls the window back afterwards — that is what made it
      // slide.
      // (the scale is worked out here from the window as it is this instant: PX is only refreshed once a frame, and
      // several
      // wheel steps can land inside one — measured against a stale PX, each would shift the window a little further
      // off)
      const px = panel.point(e, pg.chart).x,
        m = V0 + ((px - PADL) / (W - PADL - 8)) * SPANM,
        span = SPANM * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))
      touched = performance.now()
      look(
        m - ((px - PADL) / (W - PADL - 8)) * Math.max(Math.min(span, END), Math.min(END, (W - PADL - 8) / 60)),
        span,
        true,
      )
      loose = V0 < 0 || V0 > END - SPANM
    },
    { passive: false },
  )
  let held0 = 0,
    heldY = 0,
    loose = false,
    touched = 0,
    // loose: a zoom left the window past an edge, where it stays · touched: when the window was last moved by hand ·
    // wasIn: was the playhead on screen last frame
    wasIn = true
  // the line of the moment on show, to take by hand
  pg.play = { x: () => drawn, at: (px) => V0 + (px - PADL) / PX, ms: (m) => A + m * 60000 }
  pg.grab = () => {
    held0 = V0
    heldY = VY
    held = true
  }
  pg.drop = () => (held = false) // anything left stretched past an edge springs back, in the frame loop
  pg.drag = (dx, dy = 0) => {
    // the chart follows the pointer exactly, both ways
    touched = performance.now()
    look(loose ? held0 - dx / PX : stretch(held0 - dx / PX, 0, END - SPANM, W - PADL, PX), SPANM, true)
    if (loose) loose = V0 < 0 || V0 > END - SPANM
    if (Math.abs(dy) > 4 || !follow) {
      follow = false
      setVY(stretch(heldY + dy, 0, VYMAX, H), true)
    } // a pan by hand holds until the fleet moves on to another feature
  }
  // where the window should sit to show what is being worked on at minute T
  const focus = (T) => {
    const idx = (ok) => FEATS.map((f, i) => (ok(f) ? i : -1)).filter((i) => i >= 0)
    let on = idx((f) => f.runs.some((r) => T >= r.a && T < r.b)) // an agent is on it right now
    if (!on.length) on = idx((f) => T >= f.a && T < f.b) // else whatever is in flight
    if (!on.length)
      on = [
        Math.max(
          0,
          FEATS.findLastIndex((f) => f.a <= T),
        ),
      ] // else the last one picked up
    const lo = on[0],
      hi = on.at(-1),
      n = Math.max(H - AXIS - MAINH - 14, ROW) / ROW
    return {
      key: on.join(),
      vy: Math.max(0, Math.min(VYMAX, hi - lo + 1 > n ? (hi + 1 - n) * ROW : ((lo + hi + 1) / 2 - n / 2) * ROW)),
    }
  }
  const win = pg.span.querySelector('.win')
  let bar0 = null
  pg.span.addEventListener('pointerdown', (e) => {
    const r = pg.span.getBoundingClientRect(),
      m = ((e.clientX - r.left) / r.width) * END
    if (e.target !== win) look(m - SPANM / 2) // a click on the bar centres the window there
    bar0 = { x: e.clientX, v0: V0, w: r.width }
    pg.span.setPointerCapture(e.pointerId)
  })
  pg.span.addEventListener('pointermove', (e) => {
    if (bar0) look(bar0.v0 + ((e.clientX - bar0.x) / bar0.w) * END)
  })
  pg.span.addEventListener('pointerup', () => (bar0 = null))
  panel.observe(pg.chart, () => (dirty = true))

  const runs = FEATS.flatMap((f) => f.runs),
    disp = runs.flatMap((r) => r.disp)
  // The hover line: a vertical line under the pointer, and what every feature was doing at that minute. Right of
  // the playhead it says only what was expected then, never what later turned out to happen.
  let NOW = 0,
    EDGE = 0,
    hoverX = null // EDGE: how far what is on record runs — the playhead, or the present when the playhead is behind it
  const placeHover = () => {
    const l = svg()?.querySelector(`#${U}hover`)
    if (l) {
      l.style.display = hoverX == null ? 'none' : ''
      l.setAttribute('transform', `translate(${hoverX ?? 0} 0)`)
    }
  }
  pg.tip = (e, own) => {
    const px = e ? panel.point(e, pg.chart).x : -1
    hoverX = px >= PADL && px <= W - 8 ? px : null
    placeHover()
    // the title of whichever task each feature was on at that minute — implementing it, reviewing it or fixing it
    const mh = hoverX == null ? null : V0 + (px - PADL) / PX,
      on = new Set()
    if (mh != null && mh <= EDGE)
      FEATS.forEach((f, i) => {
        const r = f.runs.find((r) => mh >= r.a && mh < r.b),
          t = r?.lane === 'walk' ? null : r?.disp.findLast((p) => p.t && p.a <= mh)?.t
        if (t) on.add(`${i}.${t}`)
      }) // between two agents, the task stays the one last picked up
    for (const t of taskEls) t.el.classList.toggle('on', on.has(t.k))
    if (hoverX == null) return own
    const m = V0 + (px - PADL) / PX,
      ahead = m > EDGE
    const row = (f, c, state, val = '') =>
      `<i style="background:${c}"></i><div class=fn>${esc(f.name)}</div><div class=fs>${state}</div><div class=fv>${val}</div>`
    let h = `<div class=tt>${clock(m)} <em>${date(m)}</em></div><div class=ts>${ahead ? `${duration(m - EDGE)} ahead of ${EDGE > NOW ? 'what is on record' : 'the playhead'} — expected, not known` : `${duration(Math.max(0, m - MIN(SES.a)))} into the session`}</div><div class=feats>`
    for (const f of FEATS) {
      if (f.b <= Math.min(m, EDGE)) {
        h += row(f, C.st.done, 'merged', clock(f.b))
        continue
      }
      if (f.a > EDGE) {
        h += row(f, GREY, 'in the queue')
        continue
      }
      if (f.a > m) continue // not picked up yet at that minute
      if (!ahead) {
        const { run: r, d, word } = doing(f, m, MIN(panel.clock.live()))
        h += row(
          f,
          d ? (KIND[d.k] ?? GREY) : r ? (LANE[r.lane] ?? LANE.build) : GREY,
          d ? `${d.k}${d.t ? ' · task ' + d.t : ''}` : r ? `${r.label} run` : word,
          Math.round(lev(f, m) * 100) + '%',
        )
      } else {
        const p = predict(f, EDGE),
          g = p.segs.find((g) => m >= g.a && m < g.b)
        h +=
          m >= p.end
            ? row(f, C.st.done, 'expected merged', `est. ${clock(p.end)}`)
            : row(f, g ? LANE[g.lane] : GREY, g ? `expected ${g.label}` : 'expected waiting')
      }
    }
    return h + '</div>' + (own ? `<div class=own>${own}</div>` : '')
  }
  let drawn = -1,
    drawnE = -1,
    shown = -1
  // On a grid the clock can be taken anywhere in the fleet's history — a click on a run in the Fleet runs strip takes
  // it there. The chart is one fleet run, so when the moment on the shared clock belongs to another the page moves to
  // that run: the one going at that moment, or else the last that had started by then. It waits for the clock to
  // settle first, so scrubbing across a month does not reload at every run it passes. (As 11-equalizer does.)
  const runAt = (ms) => {
    let k = -1
    DATA.sessions.forEach((x, i) => {
      if (x.a <= ms) k = i
    })
    return k < 0 ? 0 : k
  }
  let wantRun = SI,
    wantSince = 0
  // The monitor says when this project's records have changed (lib/api.js). When what is on
  // record for this run has changed — a run ended, another began, a feature joined or merged — the page takes the new.
  const stamp = (d) => {
    const s = d?.sessions?.[SI]
    return s ? `${d.sessions.length}:${drawnOf(s.features)}` : ''
  }
  const STAMP = stamp(DATA)
  if (panel.clock.shared)
    panel.data.on('project', async () => {
      const d = await panel.data.fleet({ one: true })
      if (d && stamp(d) !== STAMP) panel.restart('the fleet run has changed')
    })
  function followRun() {
    const k = runAt(panel.clock.now())
    if (k !== wantRun) {
      wantRun = k
      wantSince = performance.now()
    }
    if (wantRun === SI || performance.now() - wantSince < 350) return
    wantSince = Infinity
    panel.choose('s', String(wantRun))
    panel.restart('the clock is in another fleet run')
  }
  pg.onFrame((T, moving) => {
    if (panel.clock.shared) followRun()
    // keep the playhead on screen while it plays — when it walks off by itself. A window the viewer has just moved, or
    // moved away from the playhead, is left where they put it.
    if (moving && wasIn && performance.now() - touched > 1500 && (T < V0 || T > V0 + SPANM * 0.92) && SPANM < END)
      look(T - SPANM * 0.3)
    wasIn = T >= V0 && T <= V0 + SPANM
    // What is on record is drawn as the record, on both sides of the playhead: a playhead taken back over a fleet run
    // takes nothing away from the chart. Only what lies past the record — past the present, on a fleet still going — is
    // an estimate, and it starts where the record ends (E), not at the playhead.
    const E = Math.max(T, MIN(panel.clock.live()))
    if (T !== NOW || E !== EDGE) {
      NOW = T
      EDGE = E
      if (hoverX != null) pg.retip()
    }
    const nowMs = performance.now(),
      dt = Math.min(nowMs - (pg.lastMs ?? nowMs), 100),
      back = 1 - Math.exp(-dt / 110)
    pg.lastMs = nowMs
    if (!held) {
      // spring back from any edge the window was dragged past (not one a zoom left it past)
      const hi = END - SPANM,
        to = V0 < 0 ? 0 : hi,
        vt = VY < 0 ? 0 : VYMAX
      if (!loose && (V0 < 0 || V0 > hi)) {
        V0 = Math.abs(to - V0) * PX < 0.5 ? to : V0 + (to - V0) * back
        dirty = true
      }
      if (VY < 0 || VY > VYMAX) setVY(Math.abs(vt - VY) < 0.5 ? vt : VY + (vt - VY) * back, true)
    }
    if (dirty) {
      layout()
      placeHover()
      if (hoverX != null) pg.retip()
    }
    const fo = focus(T)
    if (fo.key !== focusKey) {
      focusKey = fo.key
      follow = true
    }
    if (follow && !(VY < 0 || VY > VYMAX) && fo.vy !== VY)
      setVY(Math.abs(fo.vy - VY) < 0.5 ? fo.vy : VY + (fo.vy - VY) * (1 - Math.exp(-dt / 160))) // glide, don't jump
    const w0 = Math.max(0, V0),
      w1 = Math.min(END, V0 + SPANM)
    win.style.left = (w0 / END) * 100 + '%'
    // stretched past an edge, the marker squeezes against it; nowTick.style.left = (T / END) * 100 + '%'
    win.style.width = (Math.max(w1 - w0, 0) / END) * 100 + '%'
    const px = x(T)
    const ex = x(E)
    if (Math.abs(px - drawn) >= 0.4 || Math.abs(ex - drawnE) >= 0.4) {
      drawn = px
      drawnE = ex
      svg()
        .querySelector(`#${U}pastRect`)
        .setAttribute('width', Math.max(0, ex - PADL))
      svg().querySelector(`#${U}playhead`).setAttribute('transform', `translate(${px} 0)`)
      // what the record holds past the moment on show has not happened yet, at that moment: it is dimmed
      const dim = svg().querySelector(`#${U}dim`)
      dim.setAttribute('x', Math.max(px, PADL))
      dim.setAttribute('width', Math.max(0, Math.min(ex, W) - Math.max(px, PADL)))
      for (const t of taskEls)
        if (t.a === t.a) {
          t.el.style.display = E >= t.a ? '' : 'none'
          if (t.text) t.el.style.opacity = t.a > T ? AHEAD : ''
        } // a title appears whole when its task starts
      // A feature still in the queue is drawn too, as far as it can be known: it is next in line, so it should start
      // when the build lane frees up (free), and its stages take what they usually take. No task count, no real start.
      let free = E
      const buildEnd = (p) => p.segs.findLast((g) => g.label === 'build')?.b ?? E
      FEATS.forEach((f, i) => {
        const y = rowY(i),
          u = futures[i],
          open = T >= f.a && T < f.b,
          queued = E < f.a
        const p = E >= f.b ? null : queued ? predict(f, E, free) : predict(f, E),
          sa = queued ? free : f.a,
          xa = Math.max(x(sa), PADL) + 7
        if (p) free = Math.max(free, buildEnd(p))
        u.name.setAttribute('fill-opacity', queued ? 0.6 : 1)
        u.sw.setAttribute('x', xa)
        u.sw.setAttribute('fill-opacity', queued ? 0.6 : 1)
        u.name.setAttribute('x', xa + 14)
        u.meta[0].parentNode.setAttribute('x', xa)
        u.meta[1].setAttribute('x', xa) // the name sits where the feature starts, or is expected to
        u.name.parentNode.style.opacity = !queued && f.a > T ? AHEAD : ''
        u.head.style.display = u.who.style.display = open ? '' : 'none'
        u.area.classList.toggle('done', E >= f.b)
        // under the name: size once the plan exists, then the estimate against the clock
        u.meta[0].textContent =
          (queued
            ? 'in the queue · not planned yet'
            : E >= f.planned && f.size
              ? `${f.size.tasks} tasks · ${f.size.phases} phases · ${f.size.apps} app${f.size.apps > 1 ? 's' : ''}`
              : 'not planned yet') +
          (f.open && f.progress && !queued ? ` · ${f.progress.pct}% · ${f.progress.label}` : '') +
          (standing(f) && f.status !== 'building' && !queued ? ` · ${standing(f)}` : '')
        u.meta[1].textContent = queued
          ? `est. start ${clock(sa)} · est. ${duration(p.end - sa)}`
          : E >= f.b
            ? `${f.est0 ? `est. ${duration(f.est0)} · ` : ''}took ${duration(f.b - f.a)}` +
              (open ? ` · ${duration(T - f.a)} in at the playhead` : '')
            : // a merged feature is a finished one
              `est. ${duration(p.end - f.a)} · ${duration(Math.max(0, T - f.a))} so far`
        const frame = (xr) =>
          `<path d="M${x(sa)} ${y.yb}V${y.yt}H${xr}V${y.yb}" stroke="${GREY}" stroke-opacity=".3" stroke-width="2" stroke-linecap="butt" stroke-linejoin="miter"/>`
        // the head: where the playhead meets this feature's line, and what was going on there
        const { run, word } = doing(f, T, MIN(panel.clock.live())),
          LT = lev(f, T),
          hy = y.at(LT)
        u.head.setAttribute('cx', px)
        u.head.setAttribute('cy', hy)
        u.head.setAttribute('fill-opacity', run ? 1 : 0.45)
        u.who.setAttribute('x', px + 8)
        u.who.setAttribute('y', hy - 7)
        u.who.textContent = word + ` · ${Math.round(LT * 100)}%`
        if (!p) {
          u.g.innerHTML = frame(x(f.b))
          u.mark.innerHTML = ''
          return
        } // all of it is on record: nothing to estimate
        // the estimate starts where the record ends — or, for a feature still in the queue, at its expected pickup
        const L0 = queued ? 0 : lev(f, E),
          fy = y.at(L0),
          fx = queued ? x(sa) : ex
        // The rest, at the resolution it could be known: the frame out to the estimated merge, and a square-cornered
        // path to full — one step per task once the plan exists, a plain ramp before that.
        const xe = x(p.end),
          wsum = p.segs.reduce((n, g) => n + WT[g.label], 0) || 1
        let s = frame(xe),
          L = L0,
          path = `M${fx} ${fy}`
        for (const g of p.segs) {
          const a = Math.max(x(g.a), fx),
            b = Math.max(x(g.b), a + 2),
            rise = ((1 - L0) * WT[g.label]) / wsum,
            n = g.tasks > 0 ? Math.ceil(g.tasks) : 0
          path += `H${a}`
          if (n) for (let k = 1; k <= n; k++) path += `H${a + ((b - a) * k) / n}V${y.at(L + (rise * k) / n)}`
          else path += `L${b} ${y.at(L + rise)}`
          L += rise
          s +=
            `<rect x="${a}" y="${y.yb - 1.5}" width="${b - a}" height="3" fill="${LANE[g.lane]}" fill-opacity=".3"/>` +
            (b - a > 30 ? `<text x="${a + 3}" y="${y.yb + 14}" fill-opacity=".6">${g.label}</text>` : '')
          if (g.tasks === null && b - a > 110)
            s += `<text x="${(a + b) / 2}" y="${y.at(L - rise / 2) - 9}" text-anchor="middle" fill-opacity=".6">tasks not planned yet</text>`
        }
        s += `<path d="${path}H${xe}" stroke="${GREY}" stroke-opacity=".5" stroke-width="2" stroke-linecap="butt" stroke-linejoin="miter"/>`
        const sd = p.sd * PX
        s += `<path d="M${xe} ${y.yb}V${mainY}" stroke="${GREY}" stroke-opacity=".25" stroke-width="2" stroke-linecap="butt"/><path d="M${Math.max(xe - sd, fx)} ${y.yt}H${xe + sd}" stroke="${C.st.done}" stroke-opacity=".45" stroke-width="2" stroke-linecap="butt"/><text x="${xe + 7}" y="${y.yt + 15}" fill-opacity=".8">est. merge ${clock(p.end)} ± ${duration(p.sd)}</text>`
        if (queued)
          s += `<path d="M${fx} ${mainY}V${y.yb}" stroke="${GREY}" stroke-opacity=".28" stroke-width="2" stroke-linecap="butt"/>`
        u.g.innerHTML = s
        u.g.setAttribute('opacity', queued ? 0.55 : 1)
        u.mark.innerHTML = `<circle cx="${xe}" cy="${mainY}" r="4.5" fill="#06080c" stroke="${C.st.done}" stroke-opacity="${queued ? 0.4 : 0.8}" stroke-width="1.5"/>`
      })
    }
    // the last minute is cut short by the stop: count the final merge too
    const key = T >= STOP ? Infinity : Math.floor(T)
    if (key === shown) return
    shown = key
    const live = runs.filter((r) => T >= r.a && T < r.b),
      n = (k) => live.filter((r) => r.lane === k).length
    pg.stats([
      ['in flight', `${FEATS.filter((f) => T >= f.a && T < f.b).length} of ${FEATS.length}`, C.st.running],
      ['build runs now', n('build'), LANE.build],
      ['walk runs now', n('walk'), LANE.walk],
      ['agents working', disp.filter((d) => T >= d.a && T < d.b).length],
      ['dispatched', `${disp.filter((d) => T >= d.a).length} of ${disp.length}`],
      ['fix rounds', disp.filter((d) => d.k === 'fix' && T >= d.a).length],
      ['merged', `${FEATS.filter((f) => T >= f.b).length} of ${FEATS.length}`, C.st.done],
      [
        'spend',
        '$' +
          runs
            .reduce((a, r) => a + r.cost * Math.max(0, Math.min(1, (T - r.a) / Math.max(r.b - r.a, 1e-6))), 0)
            .toFixed(2),
      ],
    ])
  })
}
