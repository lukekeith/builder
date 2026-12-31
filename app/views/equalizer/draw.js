// Every agent a real fleet session used, each with its own equalizer, and how busy each one is right
// now. The wall never changes — an agent that has not started or has finished keeps its place, dimmed —
// so the only thing that moves is the bars. A bar's height is what the agent is doing; how fast it
// bounces is how many calls it has made in the last minute. The six bars are kinds of work — reading, editing, shell,
// tests, dispatching, thinking — and a bar jumps when the agent makes that kind of call, then falls away. Nothing moves
// that was not a recorded call: an agent that is waiting shows flat bars.
//
// A call holds its bar up for as long as it ran, so a ten-minute test run reads as busy, not stalled.
//
// Two looks, switched at the top: Equalizer (the six bars) or Heatmap — one colour for everyone, no bars.
// A working cell pulses at the agent's own tempo (and in the grid fills as its run goes); afterwards it keeps the
// colour, stronger the more calls were made. Grid: one cell per agent. Rows: one cell per agent per kind of work.
//
// Two layouts of the same agents, switched at the top: a grid of small equalizers, or rows — one agent
// per row under six shared columns, the bars lying on their side.
//
// Same session, colours, hover card and transport as 16 · Fleet run. Features are stacked in the
// order the fleet picked them up; inside a feature its agents sit side by side in the order they started. Reads each
// agent's tool calls from the monitor (lib/api.js), which reads them from the fleet worktrees' Claude transcripts.
import { C, INK } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { KIND, LANE } from '../../lib/fleet.js'
import { levels, rate, quiet, counts, inCall, spent } from '../../lib/eq.js'
import { scrollBar } from '../../ui/layout/scrollview/scrollview.js'
import { esc, clock as hhmm, duration, monthDay } from '../../lib/text.js'
import { tips } from './tip.js'
import { shapes } from './shapes.js'

export async function mount(panel) {
  const S = {} // what changes while it is on show, and more than one of its files reads
  const U = panel.uid(''),
    set = panel.options
  // On a dashboard it shows what is picked there (panel.context.runs) — some fleet runs, sessions and agent runs, alone
  // or several at once — whatever else is running. When nothing is, or the clock has been taken back to a moment
  // outside what is, it shows the fleet run of the clock's moment, as it always has.
  const PICKS =
    panel.clock.shared && !panel.data.pinned
      ? panel.context.runs.filter((r) => r.kind === 'fleet' || r.ids?.length)
      : []
  const PICKED = PICKS.length ? await panel.data.selection(PICKS) : null
  const within = () => {
    const s = PICKED?.fleet.sessions[0],
      t = panel.clock.now()
    return !!s && t >= s.a - 1000 && (s.open || t <= s.b || panel.clock.live() - t < 5000)
  }
  const MINE = within()
  const [DATA, ACT] = MINE
    ? [PICKED.fleet, PICKED.activity]
    : await Promise.all([panel.data.fleet(), panel.data.activity()])
  if (!DATA?.sessions.length || !ACT)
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
  const SI = !MINE && DATA.sessions[set.s] ? set.s : START,
    SES = DATA.sessions[SI],
    FEATS = SES.features
  for (const f of FEATS) if (f.open) f.b = Infinity // still in flight: not merged at any moment
  const AGENTS = ACT.sessions[SI] ?? [],
    A = SES.a,
    END = (SES.b - SES.a) / 60000
  // A feature still in flight has agents working now and agents still to come, and both have a cell.
  //   · working now: the fleet run that is going, and any agent whose transcript was still being written when the
  //     records were read. When it will end is not known, so it has no end here.
  //   · still to come: the agents the plan says there will be — an implementer and a reviewer for each task not begun,
  //     a review for each phase, the final review, the walk. They are expected, not on record: empty cells, in the
  //     order
  //     they should come. Fix rounds and repeat walks cannot be known ahead, so none are drawn until they happen.
  const READ = Date.parse(ACT.exported),
    LATER = 1e15
  for (const f of FEATS) {
    // picked by itself, a run that is over has nothing to come
    if (!f.open || (MINE && !f.runs.some((r) => r.open))) continue
    const mine = AGENTS.filter((a) => a.feature === f.name),
      has = (re) => mine.some((a) => re.test(a.what)),
      going = f.runs.some((r) => r.open)
    // the fleet run going now: its own agent is working for as long as it is, however long since its last call
    const run = f.runs.find((r) => r.open)
    for (const a of mine)
      if (going && (READ - a.b < 150000 || (a.role === 'orchestrator' && a.a >= run.a - 60000))) {
        a.live = true
        a.b = Infinity
      }
    if (f.alone) continue // a session or an agent run: nothing says what it will do next
    const next = [],
      add = (role, what) =>
        next.push({
          id: `next-${f.name}-${next.length}`,
          feature: f.name,
          role,
          what,
          model: '',
          a: LATER + AGENTS.length + next.length,
          b: Infinity,
          ev: [],
          future: true,
        })
    for (let t = 1; t <= (f.size?.tasks ?? 0); t++) {
      if (!has(new RegExp(`^implement · T${t}$`))) add('implement', `implement · T${t}`)
      if (!has(new RegExp(`^review · T${t}$`))) add('review', `review · T${t}`)
    }
    for (let k = mine.filter((a) => /^review phase/i.test(a.what)).length + 1; k <= (f.size?.phases ?? 0); k++)
      add('review', `Review phase ${k}`)
    if (!has(/final review/i)) add('review', 'Final review')
    if (!mine.some((a) => a.role === 'walk')) add('walk', 'Agent walk')
    AGENTS.push(...next)
  }
  const BANDS = ['read', 'edit', 'shell', 'tests', 'agents', 'think'],
    SHORT = ['rd', 'ed', 'sh', 'ts', 'ag', 'th'],
    MEANS = [
      'reading and searching files',
      'editing files',
      'shell commands',
      'test runs',
      'agents it sent out',
      'thinking',
    ],
    QUIET = 120,
    GREY = INK.grey76
  const color = (a) =>
    a.role === 'orchestrator'
      ? (LANE[a.lane] ?? LANE.build)
      : a.role === 'review'
        ? KIND['task-review']
        : (KIND[a.role] ?? GREY)

  const at = (m) => new Date(A + m * 60000)
  const clock = (m) => hhmm(at(m))
  const date = (m) => monthDay(at(m))

  const pg = page(panel, {
    source:
      'the fleet worktrees’ Claude transcripts (call times and tool names only) · parks from the fleet’s output log',
    real: `real records · ${DATA.project}`,
    encoding:
      'one equalizer per agent the session used, always in the same place · dot: muted = not started, white = working, green = done · six bars = kinds of work · a bar rises on a real call, stays up while the call runs, then falls away · the faster the bars bounce, the more calls a minute',
    time: {
      end: END,
      rate: 1 / 60,
      speeds: [1, 60, 600, 3600],
      speed: 1,
      ms: (ms) => (ms - A) / 60000,
      label: (m) => `${date(m)} · ${clock(m)} · ${duration(Math.max(0, m))} in`,
    },
    legend: [
      { c: LANE.build, label: 'build-lane run', shape: 'bar' },
      { c: LANE.walk, label: 'walk-lane run', shape: 'bar' },
      { c: KIND.audit, label: 'audit', shape: 'bar' },
      { c: KIND.implement, label: 'implement', shape: 'bar' },
      { c: KIND['task-review'], label: 'review', shape: 'bar' },
      { c: KIND.fix, label: 'fix round', shape: 'bar' },
      { c: C.st.waiting, label: 'gone quiet', shape: 'bar' },
    ],
  })
  // when the agents do not fit, the chart scrolls: under our own scrollbar (ui/layout/scrollview), as everywhere
  scrollBar(pg.chart)
  const pick = document.createElement('select')
  pick.innerHTML = DATA.sessions
    .map(
      (s, i) =>
        `<option value=${i}${i === SI ? ' selected' : ''}>${new Date(s.a).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${((s.b - s.a) / 3600000).toFixed(1)} h · ${s.features.length} feature${s.features.length > 1 ? 's' : ''} · ${
          ACT.sessions[i]
            ? s.features
                .map((f) => f.name)
                .join(', ')
                .slice(0, 50)
            : 'no transcripts kept'
        }</option>`,
    )
    .reverse()
    .join('')
  pick.addEventListener('change', () => {
    panel.choose('s', pick.value)
    panel.restart('another fleet run')
  })
  // Two ways to lay out the same agents: a grid of small equalizers, or one row per agent under six shared columns.
  let VIEW = set.v // fleet: only the strip that tops the grid — the whole fleet as one equalizer
  const views = pg.choice({
    title: 'how the agents are laid out',
    options: [['grid'], ['rows'], ['fleet']],
    value: VIEW,
    pick(v) {
      if (v === VIEW) return
      VIEW = v
      dirty = true
      views.set({ value: v })
      panel.choose('v', v)
    },
  })
  // Two ways to draw an agent at work: six bars by kind of work, or a heatmap cell that pulses and fills.
  S.SIZE = set.size
  S.LOOK = set.look // the heatmap unless the equalizer is asked for
  const looks = pg.choice({
    title: 'how a working agent is drawn',
    options: [
      ['equalizer', 'Equalizer'],
      ['heatmap', 'Heatmap'],
    ],
    value: S.LOOK,
    pick(v) {
      if (v === S.LOOK) return
      S.LOOK = v
      dirty = true
      looks.set({ value: v })
      panel.choose('look', v)
    },
  })
  // on a grid every view shows the same fleet run, laid out as its panel is set: there is nothing to choose
  if (panel.form !== 'widget') pg.put(pick, views, looks)
  pg.span.style.display = 'none' // the whole session is always in view: there is no window to show

  // Layout: the SVG is exactly the size of its container and holds the whole wall, cut once per size.
  // Features are bands, one above the other; every cell is the same size, as large as lets them all fit.
  const BY = FEATS.map((f) => ({
    f,
    list: AGENTS.filter((a) => a.feature === f.name)
      .sort((p, n) => p.a - n.a)
      .map((a) => ({ a, state: '', ph: Math.random() * 9 })),
    sum: [0, 0, 0, 0, 0, 0],
    heat: [0, 0, 0, 0, 0, 0],
    bars: null,
  })).filter((g) => g.list.length)
  for (const g of BY) for (const r of g.list) r.grp = g
  // Parks and failures, from the fleet's own log: each goes on the fleet run that had just ended when the
  // feature stopped, and stands until the feature's next run starts (someone retried it) — or for good.
  for (const s of ACT.stops ?? []) {
    const g = BY.find((x) => x.f.name === s.feature)
    const run = g?.list
      .filter((r) => r.a.role === 'orchestrator' && s.at - r.a.b > -90000 && s.at - r.a.b < 900000)
      .sort((p, n) => n.a.b - p.a.b)[0]
    if (!run) continue
    const from = Math.max(s.at, run.a.b),
      next =
        g.list
          .filter((r) => r.a.role === 'orchestrator' && r.a.a >= run.a.b)
          .map((r) => r.a.a)
          .sort((p, n) => p - n)[0] ?? Infinity
    const stop = { from, until: next, status: s.status, why: s.why ?? 'no reason recorded', next: s.next }
    ;(run.stops ??= []).push(stop)
    ;(run.a.stops ??= []).push(stop)
    ;(g.stops ??= []).push(stop)
  }
  const stopped = (x, ms) => x.stops?.find((p) => ms >= p.from && ms < p.until) ?? null
  const RED = C.st.failed
  const CELLS = BY.flatMap((g) => g.list),
    PAD = 12,
    GAP = 0,
    NAME = 20,
    MINW = 104,
    MINH = 62,
    MINROW = 16,
    ROWGAP = 2,
    DOT = 14,
    // MINW × MINH: the smallest cell that still shows its title and its six column labels · STRIP: the strip above the
    // grid for the whole fleet
    STRIP = 52
  let FBEAT = 0

  S.W = 0

  S.H = 0

  let dirty = true

  S.G = null

  S.TOTALS = null

  let KEY = null
  // The heatmap look uses one colour for every agent, not a rainbow of roles. In the grid a
  // finished agent's cell keeps that colour, stronger the more calls it made (against the session's busiest agent).
  const HEAT = INK.blue,
    MOST = Math.max(1, ...CELLS.map((r) => r.a.ev.length / 3))
  const heat = (a) => 0.14 + 0.86 * Math.sqrt(a.ev.length / 3 / MOST)
  // One cell of the rows heatmap (one agent x one kind of work): the whole cell in the colour at strength `o` (0 =
  // empty).
  function paint(el, c, full, o) {
    const key = c + o.toFixed(2)
    if (!el || el._key === key) return
    el._key = key
    el.setAttribute('width', o > 0 ? full : 0)
    el.setAttribute('fill', c)
    el.setAttribute('fill-opacity', o.toFixed(2))
  }
  // how strong a column's colour is: that agent's calls of that kind, against the most any agent made of any one kind
  const MOSTK = Math.max(1, ...CELLS.flatMap((r) => counts(r.a.ev, Infinity)))
  const heatK = (n) => (n ? 0.14 + 0.86 * Math.sqrt(n / MOSTK) : 0)
  const EMPTY = () =>
    `<text class=b x=${S.W / 2} y=${S.H / 2} text-anchor=middle>no transcripts kept for this session</text><text x=${S.W / 2} y=${S.H / 2 + 18} text-anchor=middle>the fleet records have its totals, but not when each call was made</text>`
  const cut = (s, px, f = 6.2) =>
    esc(px < 24 ? '' : s.length > px / f ? s.slice(0, Math.max(2, Math.floor(px / f) - 1)) + '…' : s)

  const { sec, callName, span, featTip, tip } = tips(S, { A, BANDS, clock, stopped })
  const { grid, fleet, rows } = shapes(S, {
    U,
    BANDS,
    SHORT,
    MEANS,
    GREY,
    color,
    pg,
    BY,
    CELLS,
    PAD,
    GAP,
    NAME,
    MINW,
    MINH,
    MINROW,
    ROWGAP,
    DOT,
    STRIP,
    HEAT,
    EMPTY,
    cut,
    featTip,
    tip,
  })

  // Panning the rows. Left alone, the stack glides to keep the running agents in view: centred when they
  // fit, from the first of them when they do not. A drag or a scroll takes over, and it follows again
  // a few seconds after the hand lets go.
  S.ROWS = null
  function pan(real) {
    if (!S.ROWS?.el) return
    const run = CELLS.filter((r) => r.state === 'on'),
      on = run.length ? run : CELLS.filter((r) => r.state === 'parked') // nothing running: go to what is parked
    if (on.length && performance.now() - S.ROWS.hand > 4000) {
      const a = on[0].y,
        b = on.at(-1).y + S.ROWS.rh,
        want = b - a <= S.ROWS.view - 2 * S.ROWS.rh ? (a + b) / 2 - S.ROWS.view / 2 : a - S.ROWS.rh
      S.ROWS.off += (Math.max(0, Math.min(S.ROWS.max, want)) - S.ROWS.off) * (1 - Math.exp(-real / 0.35))
    }
    S.ROWS.el.setAttribute('transform', `translate(0 ${S.ROWS.head - S.ROWS.off})`)
  }
  const nudge = (dy) => {
    if (VIEW === 'rows' && S.ROWS) {
      S.ROWS.off = Math.max(0, Math.min(S.ROWS.max, S.ROWS.off + dy))
      S.ROWS.hand = performance.now()
    }
  }
  pg.chart.addEventListener(
    'wheel',
    (e) => {
      if (VIEW === 'rows' && S.ROWS?.max) {
        e.preventDefault()
        nudge(e.deltaY)
      }
    },
    { passive: false },
  )
  let held = 0
  pg.grab = () => (held = S.ROWS?.off ?? 0)
  pg.drag = (dx, dy) => {
    if (VIEW === 'rows' && S.ROWS) {
      S.ROWS.off = held
      nudge(-dy)
    }
  }

  function build() {
    S.W = pg.chart.clientWidth
    S.H = pg.chart.clientHeight
    const flat = VIEW === 'rows'
    ;(VIEW === 'fleet' ? fleet : flat ? rows : grid)()
    // one way to set a bar for both layouts: `size` is its lit length, in whole steps
    const grad = S.LOOK === 'heatmap'
    pg.chart.classList.toggle('grad', grad)
    const key = pg.key
    if (key) {
      // the heatmap has one colour, so the key is its scale, not the roles
      KEY ??= key.innerHTML
      const sw = (o) => `<i class=bar style="--c:${HEAT};opacity:${o}"></i>`,
        red = `<li><i class=bar style="--c:${RED}"></i>parked or failed · hover for why</li>`
      key.innerHTML = !grad
        ? KEY
        : flat
          ? `<li>${sw(1)}pulsing = doing that kind of work right now · faster = more calls a minute</li><li>otherwise · fewer calls ${[0.14, 0.35, 0.57, 0.78, 1].map(sw).join('')} more calls</li>${red}`
          : `<li>${sw(1)}pulsing = working · faster = more calls a minute · fills as its run goes</li><li>done · fewer calls ${[0.14, 0.35, 0.57, 0.78, 1].map(sw).join('')} more calls</li>${red}`
    }
    // the heatmap paints a whole cell at once (paint, above): `full` is its length
    for (const r of CELLS) {
      r.full = flat ? r.len - 1 : r.len
      r.upright = !flat
    }
    for (const r of CELLS)
      r.set =
        grad || VIEW === 'fleet'
          ? () => {}
          : flat
            ? (k, size) => r.bars[k].setAttribute('width', size)
            : (k, size) => {
                r.bars[k].setAttribute('y', r.len - size)
                r.bars[k].setAttribute('height', size)
              }
    BY.forEach((g, i) => (g.meta = pg.chart.querySelector(`#${U}fm` + i)))
    if (S.G) {
      S.G.bars = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}gb` + k))
      S.G.vals = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}gv` + k))
    }
    dirty = false
  }

  S.NOW = 0

  panel.observe(pg.chart, () => (dirty = true))
  panel.changes((to) => {
    VIEW = to.v
    S.LOOK = to.look
    S.SIZE = to.size
    dirty = true
    views.set({ value: VIEW })
    looks.set({ value: S.LOOK })
  })
  let lastT = 0,
    lastMs = performance.now(),
    pace = 60,
    win = 72
  // On a grid the clock can be taken anywhere in the fleet's history, not only inside the run this page opened on.
  // The wall is one fleet run's agents, so when the moment on the shared clock belongs to another run the page moves
  // to that run: the one going at that moment, or else the last one that had started by then (its agents stand as
  // done). It waits for the clock to settle first, so scrubbing across a month does not reload at every run it passes.
  const runAt = (ms) => {
    let k = -1
    DATA.sessions.forEach((x, i) => {
      if (x.a <= ms) k = i
    })
    return k < 0 ? 0 : k
  }
  let wantRun = SI,
    wantSince = 0
  // The monitor says when this project's records have changed (lib/api.js). When this run has other agents on record
  // than the page was drawn with — an agent began, a run ended, the plan was written — the page takes the new.
  const stamp = (act, fleet) =>
    (act?.sessions?.[SI] ?? [])
      .filter((a) => !a.future)
      .map((a) => `${a.id}:${a.role !== 'orchestrator' && Date.parse(act.exported) - a.b < 150000 ? 1 : 0}`)
      .join(',') +
    '|' +
    (fleet?.sessions?.[SI]?.features ?? [])
      .map((f) => `${f.name}:${f.open ? 1 : 0}:${f.size?.tasks ?? ''}:${f.runs.length}`)
      .join(',')
  if (MINE || (panel.clock.shared && FEATS.some((f) => f.open))) {
    const STAMP = stamp(ACT, DATA),
      again = async () => {
        if (!MINE) return Promise.all([panel.data.fleet(), panel.data.activity()])
        const d = await panel.data.selection(PICKS)
        return [d?.fleet, d?.activity]
      }
    panel.data.on(MINE ? 'work' : 'project', async () => {
      const [f, a] = await again()
      if (!f || !a) return
      if (stamp(a, f) !== STAMP) return panel.restart('other agents are on record')
      // the same agents: what they have done since
      const now = new Map((a.sessions[SI] ?? []).map((x) => [`${x.parent}/${x.id}`, x.ev]))
      for (const r of CELLS) {
        const ev = r.a.future ? null : now.get(`${r.a.parent}/${r.a.id}`)
        if (ev && r.state === 'on') r.a.ev = ev
      }
    })
  }
  // something else is picked: this view is drawn again for that
  if (panel.clock.shared && !panel.data.pinned)
    panel.react(
      () => JSON.stringify(panel.context.runs),
      () => fresh(),
    )
  const fresh = () => {
    panel.choose('s', null)
    panel.restart('something else is picked')
  }
  let inside = MINE,
    // is the clock where what is picked was at work? When that has changed for good, not in passing, the view follows
    since = 0
  function followRun() {
    if (PICKED) {
      if (within() !== inside) {
        inside = !inside
        since = performance.now()
      }
      if (inside !== MINE && since && performance.now() - since > 350) {
        since = 0
        return fresh()
      }
      if (MINE || inside) return
    }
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
    const ms = A + T * 60000,
      nowMs = performance.now(),
      real = Math.min((nowMs - lastMs) / 1000, 0.1)
    // the bars' memory is about a second of watching, whatever the playback speed (never under 20 s of session)
    if (moving && real > 0 && T > lastT) {
      pace += (((T - lastT) * 60) / real - pace) * 0.1
      win = Math.max(20, Math.min(900, pace * 1.2))
    }
    lastMs = nowMs
    lastT = T
    S.NOW = T
    if (dirty) build()
    let live = 0,
      calls = 0,
      still = 0,
      top = null
    const sum = [0, 0, 0, 0, 0, 0],
      who = [0, 0, 0, 0, 0, 0],
      made = [0, 0, 0, 0, 0, 0] // the whole fleet, per kind of work
    for (const g of BY) {
      g.sum.fill(0)
      g.heat.fill(0)
    }
    const grad = S.LOOK === 'heatmap'
    if (moving) FBEAT += real * 2.5 // a feature row's own steady beat; nothing moves on pause
    for (const r of CELLS) {
      const a = r.a,
        state = ms < a.a ? 'before' : ms < a.b ? 'on' : stopped(r, ms) ? 'parked' : 'done',
        over = state === 'done' || state === 'parked'
      if (state !== 'on') {
        // not running: it keeps its place, with nothing on it
        if (grad && !S.G && over) {
          r.kept ??= counts(a.ev, Infinity).map(heatK)
          for (let k = 0; k < 6; k++) r.grp.heat[k] += r.kept[k]
        }
        if (r.state === state) continue
        r.state = state
        r.g.classList.remove('on')
        r.g.classList.toggle('done', over)
        r.g.classList.toggle('parked', state === 'parked')
        const hue = state === 'parked' ? RED : HEAT,
          floor = state === 'parked' ? 0.6 : 0 // a parked run turns red, and never too faint to see
        for (let k = 0; k < 6; k++) r.set(k, 0)
        if (grad && !S.G)
          for (let k = 0; k < 6; k++)
            paint(r.bars[k], hue, r.full, over ? (r.kept[k] ? Math.max(floor, r.kept[k]) : 0) : 0)
        if (r.wash) {
          r.wash.setAttribute('y', r.wy)
          r.wash.setAttribute('height', r.wh)
          r.wash.setAttribute('fill', hue)
          r.wash.setAttribute('fill-opacity', over ? Math.max(floor, heat(a)) : 0)
        } // done: it keeps its colour, by how much it did
        if (r.note) r.note.textContent = ''
        continue
      }
      if (r.state !== 'on') {
        r.state = 'on'
        r.g.classList.add('on')
        r.g.classList.remove('done', 'parked')
        if (S.G) r.g.parentNode?.appendChild(r.g)
        if (r.wash) r.wash.setAttribute('fill', HEAT)
      } // drawn last, so its outline is not under a neighbour's
      const t = sec(a),
        l = levels(a.ev, t, win),
        n = rate(a.ev, t),
        gone = quiet(a.ev, t),
        call = inCall(a.ev, t),
        flat = gone >= QUIET
      // Movement is the work itself, and nothing else. A lit bar bounces at the agent's own tempo: its calls in the
      // last minute — one long call sways slowly, a dozen calls a minute dances. An agent that is running but doing
      // nothing (no call under way, none in the last minute — a fleet run waiting on its agents, say) stands still; so
      // does everything on pause.
      const busy = Math.min(1, n / 12),
        swing = 0.34 + 0.36 * busy,
        active = n > 0 || !!call
      if (moving && active) r.ph += real * (2.2 + 14 * busy)
      const sofar = grad && !S.G ? counts(a.ev, t) : null
      // Heatmap: a working cell's colour pulses, and how fast is the agent's own tempo — about 5 s a beat on one long
      // call, under 1 s at a dozen calls a minute. In the grid it also fills like a progress bar: the share of the
      // agent's run that has passed.
      // An idle one settles to a steady, low colour: there, and not pulsing.
      if (grad && moving && active) r.beat = (r.beat ?? 0) + real * (1.2 + 6 * busy)
      r.glow =
        (r.glow ?? 0.3) +
        ((active ? 0.62 - 0.38 * Math.cos(r.beat ?? 0) : 0.3) - (r.glow ?? 0.3)) * (moving ? Math.min(1, real * 6) : 0)
      const beat = r.glow,
        // still working: when it ends is not known, so the whole cell
        part = a.live ? 1 : (ms - a.a) / Math.max(1, a.b - a.a)
      if (r.wash) {
        // grid: the whole cell, from the bottom up
        r.wash.setAttribute('fill-opacity', beat.toFixed(3))
        // and it fills from the bottom like a progress bar: how far through its run the agent is (known here because
        // the run is over)
        const h = Math.max(2, Math.round(r.wh * part))
        r.wash.setAttribute('y', r.wy + r.wh - h)
        r.wash.setAttribute('height', h)
      }
      for (let k = 0; k < 6; k++) {
        const wave = 0.5 + 0.3 * Math.sin(r.ph * (1 + k * 0.23) + k * 1.9) + 0.2 * Math.sin(r.ph * 2.7 + k * 4.1),
          // one call alone already stands over half-way up, so there is room to move
          lit = l[k] ** 0.6 * (1 - swing * wave)
        r.set(k, Math.max(l[k] ? r.unit : 0, Math.round((lit * r.len) / r.unit) * r.unit))
        if (l[k]) {
          sum[k] += lit
          who[k]++
          r.grp.sum[k] += lit
        }
        if (grad && !S.G) {
          const o = heatK(sofar[k])
          r.grp.heat[k] += o
          paint(r.bars[k], HEAT, r.full, l[k] > 0 ? beat : o)
          // rows: pulsing while that kind of work is on, else what it has earned so far. No fill: nothing records how
          // far along one kind of work is
        }
      }
      if (r.note) {
        r.note.textContent =
          call && call.for >= 30
            ? `${callName(call.band)} · ${duration(call.for / 60)}`
            : flat
              ? `quiet ${duration(gone / 60)}`
              : `${n}/min`
        r.note.style.fill = flat ? C.st.waiting : INK.text
      }
      if (S.G) {
        const c1 = counts(a.ev, t),
          c0 = counts(a.ev, t - 60)
        for (let k = 0; k < 6; k++) made[k] += c1[k] - c0[k]
      }
      live++
      calls += n
      if (flat) still++
      if (n && (!top || n > top.n)) top = { n, a }
    }
    if (S.G?.bars?.[0])
      for (let k = 0; k < 6; k++) {
        // two agents busy on one kind of work fill about two thirds; it takes a crowd to fill it
        S.G.bars[k].setAttribute('width', Math.round(((1 - Math.exp(-sum[k] / 1.1)) * S.G.len) / 5) * 5)
        S.G.vals[k].textContent = who[k]
          ? S.G.wide
            ? `${who[k]} agent${who[k] > 1 ? 's' : ''} · ${made[k]}/min`
            : `${who[k]} · ${made[k]}/min`
          : ''
      }
    for (const g of BY) {
      // beside each feature's name: where it stands — and, in rows, its agents added up
      if (grad && !S.G && g.bars?.[0])
        for (let k = 0; k < 6; k++)
          paint(
            g.bars[k],
            stopped(g, ms) ? RED : GREY,
            g.len - 1,
            g.sum[k] > 0 ? 0.62 - 0.38 * Math.cos(FBEAT) : g.heat[k] / g.list.length,
          )
      if (!grad && !S.G && g.bars?.[0])
        for (let k = 0; k < 6; k++)
          g.bars[k].setAttribute('width', Math.round(((1 - Math.exp(-g.sum[k] / 1.1)) * g.len) / 5) * 5)
      const on = g.list.filter((r) => r.state === 'on').length,
        done = g.list.filter((r) => r.state === 'done' || r.state === 'parked').length,
        halt = stopped(g, ms)
      if (g.row)
        g.row.setAttribute(
          'class',
          'slice ' + (halt ? 'parked' : ms < g.f.a ? '' : ms >= g.f.b ? 'done' : on ? 'on' : 'wait'),
        )
      g.meta?.classList.toggle('parked', !!halt)
      if (g.meta)
        g.meta.textContent = `${halt ? halt.status : ms < g.f.a ? 'Scheduled' : ms >= g.f.b ? 'merged ' + clock((g.f.b - A) / 60000) : on ? on + ' running' : 'between runs'} · ${done} of ${g.list.length} agents done`
    }
    const finished = CELLS.filter((r) => r.state === 'done' || r.state === 'parked').length
    // In a grid cell's title bar, a few short figures: how many are running, done and still to come — and "quiet" only
    // when some have gone quiet. On a page of its own, the longer set.
    if (panel.form === 'widget')
      pg.stats(
        VIEW === 'fleet'
          ? [['calls/min', calls]] // the meters are about tempo; the counts are the agents view's, beside it
          : [
              ['running', live, live ? C.st.running : undefined],
              ['done', finished],
              ['to come', CELLS.length - finished - live],
              ...(still ? [['quiet', still, C.st.waiting]] : []),
            ],
      )
    else
      pg.stats([
        ['agents running', `${live} of ${CELLS.length}`],
        ['agents done', finished],
        ['calls / min', calls],
        ['busiest', top ? `${esc(top.a.feature)} · ${esc(top.a.what)} · ${top.n}/min` : '—'],
        ['gone quiet', still, still ? C.st.waiting : undefined],
        ['features in flight', FEATS.filter((f) => f.a <= ms && ms < f.b).length + ' of ' + FEATS.length],
      ])
    if (S.TOTALS?.[0] && S.TOTALS[0].isConnected) {
      // time gone into each kind of work, over every agent, up to the playhead
      const all = [0, 0, 0, 0, 0, 0]
      for (const r of CELLS) {
        if (r.state === 'before' || !r.state) continue
        const mine = r.state === 'done' ? (r.total ??= spent(r.a.ev, Infinity)) : spent(r.a.ev, sec(r.a))
        for (let k = 0; k < 6; k++) all[k] += mine[k]
      }
      for (let k = 0; k < 6; k++) S.TOTALS[k].textContent = span(all[k])
    }
    if (VIEW === 'rows') pan(real)
    pg.retip()
  })
}
