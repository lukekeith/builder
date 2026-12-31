// The pipeline, live: every feature the fleet has in hand, and where in the pipeline it is right now, from the
// project's own fleet records (from the monitor: lib/api.js).
//
// One row per feature, one column per stage. A stage's cell holds a bar for the time the feature has spent
// there, drawn against what that stage usually takes (the tick in the middle of the cell):
//   · a stage already passed: a grey bar, amber for the part past the usual
//   · the stage it is in now: the bar is still growing — blue while an agent is working, amber while it waits
//   · a stage still to come: an outline as long as it is expected to take (lib/forecast.js)
// So work piling up shows twice: as several features in one column, and as bars running past their tick.
// The last column is the merge: when it happened, or when it is expected, with its give-or-take.
//
// What "usual" means: the median time features that landed before this fleet session spent in that stage.
// It is the yardstick here, not the subject — the question is what is stuck now, not where time went last month.
//
// Which stage a feature is in is read off its runs: a run is audit, plan, build or walk; the gap before the
// first walk is "waiting for walk"; everything from the end of the first walk to the merge — sign-off, fixes,
// repeat walks — is "after walk", because the records cannot tell those apart.
//
// Flat SVG that always exactly fills its container. `?recent=<hours>` sets how long a shipped feature stays listed.
import { C, INK } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { LANE, card } from '../../lib/fleet.js'
import { label, estimates, place, goOn, doing, stamp, predict, walk1 } from '../../lib/forecast.js'
import { esc, clock as hhmm, duration, monthDay } from '../../lib/text.js'
import { median } from '../../lib/num.js'
import { HOUR } from '../../schema/units.js'

export async function mount(panel) {
  const set = panel.options
  const DATA = await panel.data.fleet()
  if (!DATA?.sessions.length)
    throw new Nothing('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
  let RECENT = set.recent,
    ROWS = +set.rows || Infinity // rows=4: no more than this many features, however much room there is
  const GREY = INK.grey76,
    AMBER = C.st.waiting
  const STAGES = [
    ['queued', 'queued'],
    ['audit', 'audit'],
    ['plan', 'plan'],
    ['build', 'build'],
    ['towalk', 'waiting for walk'],
    ['walk', 'walk'],
    ['after', 'after walk'],
  ].map(([id, name]) => ({ id, name }))
  const IDX = Object.fromEntries(STAGES.map((s, i) => [s.id, i]))

  // time is hours from local midnight of the first day on record
  const day0 = new Date(DATA.sessions[0].a)
  day0.setHours(0, 0, 0, 0)
  const A = +day0,
    at = (h) => new Date(A + h * HOUR)
  const clock = (h) => hhmm(at(h))
  const date = (h) => monthDay(at(h))
  const dur = (h) => duration(h * 60)

  // Estimates are made per fleet session, from the features that had landed before it began (as in Fleet run).
  const FEATS = DATA.sessions.flatMap((s) => s.features)
  FEATS.forEach(label)
  const SESS = DATA.sessions.map((s) => {
    const before = FEATS.filter((f) => f.b <= s.a),
      hist = before.length >= 5 ? before : FEATS.filter((f) => !s.features.includes(f))
    return { ms: [s.a, s.b], feats: s.features, hist, est: estimates(hist, HOUR) }
  })
  for (const f of FEATS) place(f, A, HOUR)
  for (const s of SESS) {
    s.a = (s.ms[0] - A) / HOUR
    s.b = (s.ms[1] - A) / HOUR
    for (const f of s.feats) f.ses = s
  }
  // a run started or ended, or a feature stands elsewhere: the page takes the new (as Fleet run does)
  const STAMP = stamp(FEATS)
  if (panel.clock.shared)
    panel.data.on('project', async () => {
      const d = await panel.data.fleet()
      if (d?.sessions.length && stamp(d.sessions.flatMap((s) => s.features)) !== STAMP)
        panel.restart('the fleet’s runs have changed')
    })
  const N = Math.max(...SESS.map((s) => s.b))
  // a fleet with a feature in flight has not ended
  for (const s of SESS) if (s.feats.some((f) => f.open)) s.b = N * 20 + 1e6
  for (const f of FEATS)
    if (f.open) {
      f.b = N * 20 + 1e6
      goOn(f)
    } // still in flight: not merged at any moment there is, and its run going now not ended

  /**
   * a feature's life as stretches of one stage each: { id, a, b, working } — working while a run is going, waiting
   * otherwise
   */
  for (const f of FEATS) {
    const w = walk1(f),
      tl = (f.tl = [])
    const push = (id, a, b, working) => {
      if (b > a) tl.push({ id, a, b, working })
    }
    push('queued', f.ses.a, f.a, false) // the session held it before the fleet picked it up
    let t = f.a,
      prev = 'audit'
    for (const r of f.runs) {
      const walked = w && r !== w && r.a >= w.b,
        id = r === w ? 'walk' : walked ? 'after' : r.label === 'fixes' || r.label === 'ship' ? 'build' : r.label
      push(walked ? 'after' : r === w ? 'towalk' : prev, t, r.a, false)
      push(id, Math.max(r.a, t), r.b, true)
      t = Math.max(t, r.b)
      prev = id
    }
    push(w && t >= w.b ? 'after' : prev, t, f.b, false)
  }
  const inStage = (f, id, T = Infinity) =>
    f.tl.reduce((n, g) => n + (g.id === id ? Math.max(Math.min(g.b, T) - g.a, 0) : 0), 0)
  for (const s of SESS)
    s.usual = Object.fromEntries(STAGES.map((st) => [st.id, median(s.hist.map((f) => inStage(f, st.id)))]))

  /** everything the view says about feature f at hour T */
  function state(f, T, free) {
    const s = f.ses,
      shipped = T >= f.b,
      queued = T < f.a,
      now = shipped ? null : (f.tl.find((g) => T >= g.a && T < g.b) ?? f.tl.at(-1))
    const p = shipped ? null : predict(f, T, s.est, queued ? Math.max(free, T) : T)
    // how long each stage still ahead is expected to take; for the stage under way, how much longer
    const more = {}
    if (p) {
      for (const g of p.segs) if (g.label in IDX) more[g.label] = (more[g.label] ?? 0) + (g.b - g.a)
      if (p.after) more.after = p.after[1] - p.after[0]
      // the wait between the build ending and the walk starting
      if (IDX[now.id] < IDX.towalk) more.towalk = s.est.toWalk
      if (queued) more.queued = Math.max(free - T, 0)
    }
    const cells = STAGES.map((st, k) => {
      const spent = inStage(f, st.id, T),
        usual = s.usual[st.id],
        cur = !shipped && now.id === st.id,
        ahead = !shipped && k > IDX[now.id]
      return {
        st,
        spent,
        usual,
        cur,
        ahead,
        working: cur && now.working,
        expect: ahead ? (more[st.id] ?? 0) : cur ? spent + (more[st.id] ?? 0) : 0,
      }
    })
    const here = cells.find((c) => c.cur)
    return { f, shipped, queued, now, p, cells, here, over: here && here.usual ? here.spent / here.usual : 0 }
  }

  const pg = page(panel, {
    source: '.builder/fleet/archive.jsonl (run times and lanes)',
    real: `real records · ${DATA.project}`,
    encoding:
      'one row per feature the fleet has in hand, one column per stage · a bar = time spent in that stage, against the usual (the tick) · blue = an agent is working, amber = waiting or past the usual · outlines = stages still to come, as long as expected · usual = median of features landed earlier',
    time: {
      // on a dashboard, a fleet in flight goes on past its last record: up to now
      end: panel.clock.shared && FEATS.some((f) => f.open) ? N * 20 : N,
      rate: 1 / 3600,
      speeds: [1, 60, 600, 3600, 21600],
      speedNames: ['real time', '1 min/s', '10 min/s', '1 h/s', '6 h/s'],
      speed: 2,
      speedMenu: true,
      start: (() => {
        const s = SESS[DATA.default] ?? SESS.at(-1)
        return s.a + (s.b - s.a) * 0.3
      })(), // the replay opens part-way into a busy fleet session, as a live view would be found
      label: (h) => `${date(h)} · ${clock(h)}`,
      ms: (ms) => (ms - A) / HOUR,
    },
    legend: [
      { c: LANE.build, label: 'agent working', shape: 'bar' },
      { c: LANE.walk, label: 'walk under way', shape: 'bar' },
      { c: AMBER, label: 'waiting, or past the usual', shape: 'bar' },
      { c: GREY, label: 'time spent in a stage passed', shape: 'bar' },
      { c: GREY, label: 'expected, for a stage still to come', shape: 'sq soft' },
      { c: C.st.done, label: 'merged' },
      { c: C.st.done, label: 'estimated merge', shape: 'ring' },
    ],
  })
  pg.span.style.display = 'none' // no time axis here: nothing to zoom or pan
  pg.chart.style.cursor = 'default'

  let dirty = true,
    shown = -1
  panel.observe(pg.chart, () => (dirty = true))

  function draw(T) {
    const W = pg.chart.clientWidth,
      H = pg.chart.clientHeight,
      small = W < 760
    // who is listed: every feature of a fleet session that is running, and whatever shipped lately
    let free = T
    const rows = []
    for (const s of SESS) {
      if (T < s.a || T >= s.b) continue
      free = T
      for (const f of s.feats) {
        const r = state(f, T, free)
        if (r.p) free = Math.max(free, r.p.segs.findLast((g) => g.label === 'build')?.b ?? T)
        rows.push(r)
      }
    }
    for (const f of FEATS) if (f.b <= T && f.b > T - RECENT && !rows.some((r) => r.f === f)) rows.push(state(f, T, T))
    const rank = (r) => (r.shipped ? 2 : r.queued ? 1 : 0)
    rows.sort(
      (p, n) => rank(p) - rank(n) || (rank(p) === 0 ? n.over - p.over : rank(p) === 1 ? p.f.a - n.f.a : n.f.b - p.f.b),
    ) // the most overdue first
    const live = rows.filter((r) => !r.shipped && !r.queued)

    const HEAD = 46,
      PADL = small ? 150 : 230,
      PADR = small ? 96 : 168,
      cw = (W - PADL - PADR) / STAGES.length
    const fit = Math.max(1, Math.min(ROWS, Math.floor((H - HEAD - 8) / 34))),
      list = rows.slice(0, fit),
      rh = Math.min(64, (H - HEAD - 8) / Math.max(list.length, 1))
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`
    // the columns: a stage, how many features are in it now, and what it usually takes
    STAGES.forEach((st, k) => {
      const x = PADL + k * cw,
        n =
          live.filter((r) => r.here?.st === st).length + (st.id === 'queued' ? rows.filter((r) => r.queued).length : 0),
        usual = (live[0] ?? rows[0])?.f.ses.usual[st.id]
      if (n) s += `<rect x="${x}" y="0" width="${cw}" height="${H}" fill="${INK.bright}" fill-opacity=".025"/>`
      s +=
        `<path d="M${x} 0V${H}" stroke="${INK.grey30}" stroke-opacity=".35"/><text class="${n ? 'b' : ''}" x="${x + 9}" y="18">${cw > 96 || !st.name.includes(' ') ? st.name : st.name.split(' ').at(-1)}</text>` +
        // how many are in it now, at the column's right edge
        (n ? `<text class=b x="${x + cw - 9}" y="18" text-anchor="end">${n}</text>` : '')
      if (usual && cw > 70) s += `<text class=dim x="${x + 9}" y="34">usual ${dur(usual)}</text>`
    })
    s += `<path d="M${W - PADR} 0V${H}" stroke="${INK.grey30}" stroke-opacity=".35"/><text x="${W - PADR + 10}" y="18">merge</text><path d="M0 ${HEAD}H${W}" stroke="${INK.grey30}" stroke-opacity=".5"/>`
    if (!rows.length)
      s += `<text x="${W / 2}" y="${(H + HEAD) / 2}" text-anchor="middle">no fleet is running, and nothing shipped in the last ${RECENT} h</text>`
    list.forEach((r, i) => {
      const y0 = HEAD + i * rh,
        yc = y0 + rh / 2,
        f = r.f,
        cut = (t, w) => (t.length * 6.6 > w ? t.slice(0, Math.max(3, Math.floor(w / 6.6) - 1)) + '…' : t)
      const { word } = doing(f, T, (panel.clock.live() - A) / HOUR, 1 / 30),
        // walking, held … as the fleet says; before now, a gap is only 'waiting'
        how = r.now?.working && word !== 'walking' ? 'agent working' : word
      const what = r.shipped
        ? `shipped ${clock(f.b)} · took ${dur(f.b - f.a)}`
        : r.queued
          ? 'in the queue'
          : `${how} · ${dur(r.here.spent)} in ${r.here.st.name}`
      pg.tips.set(`f${i}`, () =>
        card(
          f.name,
          r.shipped ? 'shipped' : r.queued ? 'in the queue' : `in ${r.here.st.name} · ${how}`,
          [
            ['Size', f.size ? `${f.size.tasks} tasks · ${f.size.phases} phases · ${f.size.apps} apps` : ''],
            ['Picked up', T >= f.a ? `${date(f.a)} · ${clock(f.a)}` : ''],
            ...r.cells
              .filter((c) => c.spent > 0 || c.expect > 0)
              .map((c) => [
                c.st.name,
                c.ahead ? `expected ${dur(c.expect)}` : `${dur(c.spent)}${c.usual ? ` · usual ${dur(c.usual)}` : ''}`,
              ]),
            [
              r.shipped ? 'Merged' : 'Expected merge',
              r.shipped
                ? `${date(f.b)} · ${clock(f.b)}`
                : `${date(r.p.end)} · ${clock(r.p.end)}, give or take ${dur(r.p.sd)}`,
            ],
          ],
          r.shipped ? '' : 'Stages still to come are estimates from features that landed earlier.',
        ),
      )
      s += `<g class=row data-tip="f${i}"><rect class=bg x="0" y="${y0}" width="${W}" height="${rh}" fill="${INK.bright}" fill-opacity="0"/><path d="M0 ${y0 + rh}H${W}" stroke="${INK.grey30}" stroke-opacity=".22"/>`
      s += `<text class="b${r.queued ? ' dim' : ''}" x="12" y="${yc - 2}">${esc(cut(f.name, PADL - 20))}</text><text class="${r.over > 1 ? 'warn' : 'dim'}" x="12" y="${yc + 13}">${esc(cut(r.over > 1 ? `${what} · ${r.over.toFixed(1)}× the usual` : what, PADL - 20))}</text>`
      r.cells.forEach((c, k) => {
        const x0 = PADL + k * cw + 9,
          bw = cw - 18,
          by = yc + 5,
          full = (c.usual || Math.max(c.spent, c.expect) || 1) * 2,
          // the cell is twice the usual wide, so the usual sits on the tick in the middle
          X = (h) => Math.min(h / full, 1) * bw
        const say = (t, cls = '') => (cw > 70 ? `<text class="${cls}" x="${x0}" y="${by - 6}">${t}</text>` : '')
        if (c.usual) s += `<path d="M${x0 + bw / 2} ${by - 3}V${by + 9}" stroke="${GREY}" stroke-opacity=".35"/>`
        if (c.ahead) {
          if (c.expect > 0)
            s +=
              `<rect x="${x0}" y="${by}" width="${Math.max(X(c.expect), 2)}" height="6" rx="1.5" fill="${GREY}" fill-opacity=".07" stroke="${GREY}" stroke-opacity=".35"/>` +
              say(`~${dur(c.expect)}`, 'dim')
          return
        }
        if (!(c.spent > 0)) {
          if (!c.cur) s += `<path d="M${x0} ${by + 3}h8" stroke="${GREY}" stroke-opacity=".25"/>`
          return
        } // a stage this feature never spent time in
        const late = c.usual && c.spent > c.usual,
          col = c.cur
            ? c.working
              ? c.st.id === 'walk'
                ? LANE.walk
                : LANE.build
              : c.st.id === 'queued'
                ? GREY
                : AMBER
            : GREY // a place in the queue is not a hold-up
        if (c.cur && c.expect > c.spent)
          s += `<rect x="${x0}" y="${by}" width="${X(c.expect)}" height="6" rx="1.5" fill="none" stroke="${GREY}" stroke-opacity=".35"/>`
        s += `<rect x="${x0}" y="${by}" width="${Math.max(X(late ? c.usual : c.spent), 2)}" height="6" rx="1.5" fill="${col}" fill-opacity="${c.cur ? 1 : 0.5}"/>`
        if (late)
          s +=
            `<rect x="${x0 + X(c.usual)}" y="${by}" width="${Math.max(X(c.spent) - X(c.usual), 1)}" height="6" fill="${AMBER}" fill-opacity="${c.cur ? 1 : 0.6}"/>` +
            (c.spent > full ? `<path d="M${x0 + bw + 2} ${by - 1}l4 4l-4 4" fill="none" stroke="${AMBER}"/>` : '')
        if (c.cur) s += `<circle cx="${x0 + X(c.spent)}" cy="${by + 3}" r="4" fill="${c.working ? INK.text : col}"/>`
        s += say(dur(c.spent), c.cur ? (late ? 'warn' : 'b') : 'dim')
      })
      const xm = W - PADR + 16
      if (r.shipped)
        s += `<circle cx="${xm}" cy="${yc}" r="5" fill="${C.st.done}"/><text x="${xm + 12}" y="${yc + 4}">${clock(f.b)}${small ? '' : ` · ${date(f.b)}`}</text>`
      else
        s += `<circle cx="${xm}" cy="${yc}" r="4.5" fill="none" stroke="${C.st.done}" stroke-opacity="${r.queued ? 0.4 : 0.8}" stroke-width="1.5"/><text class="${r.queued ? 'dim' : ''}" x="${xm + 12}" y="${yc - 2}">est. ${clock(r.p.end)}${date(r.p.end) === date(T) ? '' : ` · ${date(r.p.end)}`}</text><text class=dim x="${xm + 12}" y="${yc + 12}">± ${dur(r.p.sd)}</text>`
      s += '</g>'
    })
    if (rows.length > list.length)
      s += `<text class=dim x="${W - 10}" y="${H - 6}" text-anchor="end">+ ${rows.length - list.length} more</text>`
    pg.chart.innerHTML = s + '</svg>'

    const worst = live.find((r) => r.over > 1),
      next = rows.filter((r) => r.p).sort((p, n) => p.p.end - n.p.end)[0]
    pg.stats([
      ['in flight', live.length, C.st.running],
      ['agents working', live.filter((r) => r.now.working).length, LANE.build],
      ['waiting', live.filter((r) => !r.now.working).length, live.some((r) => !r.now.working) ? AMBER : undefined],
      [
        'most overdue',
        worst ? `${worst.f.name} · ${worst.here.st.name} · ${worst.over.toFixed(1)}×` : 'nothing past the usual',
        worst ? AMBER : undefined,
      ],
      ['in the queue', rows.filter((r) => r.queued).length],
      [`shipped, last ${RECENT} h`, FEATS.filter((f) => f.b <= T && f.b > T - RECENT).length, C.st.done],
      ['next merge expected', next ? `${clock(next.p.end)} · ${next.f.name}` : 'no fleet running'],
    ])
  }

  panel.changes((to) => {
    RECENT = to.recent
    ROWS = +to.rows || Infinity
    dirty = true
  })
  pg.onFrame((T) => {
    const key = Math.floor(T * 240) // bars move every fifteen seconds of fleet time
    if (!dirty && key === shown) return
    dirty = false
    shown = key
    draw(T)
    pg.retip()
  })
}
