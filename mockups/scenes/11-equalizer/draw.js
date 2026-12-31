// Every agent a real fleet session used, each with its own equalizer, and how busy each one is right
// now. The wall never changes — an agent that has not started or has finished keeps its place, dimmed —
// so the only thing that moves is the bars. A bar's height is what the agent is doing; how fast it
// bounces is how many calls it has made in the last minute. The six bars are kinds of work — reading, editing, shell,
// tests, dispatching, thinking —
// and a bar jumps when the agent makes that kind of call, then falls away. Nothing moves that was not a
// recorded call: an agent that is waiting shows flat bars.
//
// A call holds its bar up for as long as it ran, so a ten-minute test run reads as busy, not stalled.
//
// Two looks, switched at the top: Equalizer (the six bars) or Heatmap — one colour for everyone, no bars.
// A working cell pulses at the agent's own tempo (and in the grid fills as its run goes); afterwards it keeps the
// colour,
// stronger the more calls were made. Grid: one cell per agent. Rows: one cell per agent per kind of work.
//
// Two layouts of the same agents, switched at the top: a grid of small equalizers, or rows — one agent
// per row under six shared columns, the bars lying on their side.
//
// Same session, colours, hover card and transport as 16 · Fleet run. Features are stacked in the
// order the fleet picked them up; inside a feature its agents sit side by side in the order they started. Reads each
// agent's tool calls from the monitor (lib/api.js), which reads them
// from the fleet worktrees' Claude transcripts.
import { C } from '../../lib/colors.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { KIND, LANE, card } from '../../lib/fleet.js'
import { levels, rate, quiet, counts, inCall, spent } from '../../lib/eq.js'
import { scrollBar } from '../../ui/layout/scrollview/scrollview.js'
import { esc, clock as hhmm, duration, monthDay } from '../../lib/text.js'

export async function mount(panel) {
  const U = panel.uid(''),
    set = panel.options
  // On a dashboard it shows what is picked there (panel.context.runs) — some fleet runs, sessions and agent runs, alone
  // or
  // several at once — whatever else is running. When nothing is, or the clock has been taken back to a moment outside
  // what
  // is, it shows the fleet run of the clock's moment, as it always has.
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
    GREY = '#aebcd6'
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
  let LOOK = set.look // the heatmap unless the equalizer is asked for
  const looks = pg.choice({
    title: 'how a working agent is drawn',
    options: [
      ['equalizer', 'Equalizer'],
      ['heatmap', 'Heatmap'],
    ],
    value: LOOK,
    pick(v) {
      if (v === LOOK) return
      LOOK = v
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
  let FBEAT = 0,
    W = 0,
    H = 0,
    dirty = true,
    G = null,
    TOTALS = null,
    KEY = null
  // The heatmap look uses one colour for every agent, not a rainbow of roles. In the grid a
  // finished agent's cell keeps that colour, stronger the more calls it made (against the session's busiest agent).
  const HEAT = '#338ced',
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
    `<text class=b x=${W / 2} y=${H / 2} text-anchor=middle>no transcripts kept for this session</text><text x=${W / 2} y=${H / 2 + 18} text-anchor=middle>the fleet records have its totals, but not when each call was made</text>`
  const cut = (s, px, f = 6.2) =>
    esc(px < 24 ? '' : s.length > px / f ? s.slice(0, Math.max(2, Math.floor(px / f) - 1)) + '…' : s)

  // Small heatmap: grid + heatmap when the window is too small for readable cells. No titles, dots, feature
  // names or strip — one cell per agent, in the same order, sized so the whole grid fills the chart exactly.
  // Nothing scrolls. The hover card still names each cell.
  function heatmap() {
    const n = CELLS.length,
      aw = W - 2 * PAD,
      ah = H - 2 * PAD
    let cols = 1,
      best = -Infinity // the squarest cells with the fewest empty places in the last line
    for (let c = 1; c <= n; c++) {
      const lines = Math.ceil(n / c),
        w = aw / c,
        h = ah / lines,
        score = Math.min(w, h) / Math.max(w, h) - (c * lines - n) / n
      if (score > best) {
        best = score
        cols = c
      }
    }
    const lines = Math.ceil(n / cols),
      X = (i) => PAD + Math.round((i * aw) / cols),
      Y = (j) => PAD + Math.round((j * ah) / lines)
    let s = `<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}">`
    CELLS.forEach((r, i) => {
      const x = X(i % cols),
        y = Y(Math.floor(i / cols)),
        w = X((i % cols) + 1) - x,
        h = Y(Math.floor(i / cols) + 1) - y
      s += `<g class=cell id="${U}c${i}" data-tip="${r.a.id}"><rect class=box x=${x + 0.5} y=${y + 0.5} width=${w} height=${h} /><rect class=wash x=${x + 1} y=${y + 1} width=${w - 1} height=${h - 1} fill="${HEAT}" fill-opacity=0 /></g>`
      r.id = i
      r.len = h
      r.unit = 4
      pg.tips.set(r.a.id, () => tip(r.a))
    })
    G = { len: 0, wide: false }
    TOTALS = null
    for (const g of BY) g.bars = g.row = null
    pg.chart.style.overflowY = 'hidden'
    pg.chart.classList.remove('pans')
    pg.chart.innerHTML = s + '</svg>'
    for (const r of CELLS) {
      const g = pg.chart.querySelector(`#${U}c` + r.id)
      r.g = g
      r.bars = []
      r.wash = g.querySelector('.wash')
      r.wy = +r.wash.getAttribute('y')
      r.wh = +r.wash.getAttribute('height')
      r.note = null
      r.state = ''
    }
  }

  // A grid cell shares each border with a neighbour drawn over it, so a hovered cell's own outline shows only
  // in part. One outline drawn on top of everything, moved to the cell under the pointer, shows all four sides.
  pg.chart.addEventListener('mouseover', (e) => {
    const cell = e.target.closest?.('.cell:not(.row)'),
      svg = pg.chart.querySelector('svg')
    if (!svg) return
    let hov = svg.querySelector(`#${U}hov`)
    if (!cell) {
      hov?.setAttribute('visibility', 'hidden')
      return
    }
    if (!hov) {
      hov = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      hov.id = U + 'hov'
      hov.setAttribute('fill', 'none')
      hov.setAttribute('stroke', '#9a9ea6')
      hov.setAttribute('shape-rendering', 'crispEdges')
      hov.style.pointerEvents = 'none'
    }
    const box = cell.querySelector('.box')
    for (const k of ['x', 'y', 'width', 'height']) hov.setAttribute(k, box.getAttribute(k))
    hov.setAttribute('visibility', 'visible')
    svg.appendChild(hov) // last, so nothing is drawn over it
  })
  pg.chart.addEventListener('mouseleave', () =>
    pg.chart.querySelector(`#${U}hov`)?.setAttribute('visibility', 'hidden'),
  )

  function grid() {
    const GRAD = LOOK === 'heatmap',
      // the heatmap is the cells alone: the whole fleet's six meters are the equalizer's (and a panel of their own on a
      // grid)
      ALL = GRAD ? 0 : STRIP
    const room = H - 2 * PAD - ALL - BY.length * NAME - (BY.length - 1) * 8
    let cols = 1,
      best = -1 // the column count that gives the biggest cell of a sensible shape
    for (let c = 1; c <= 60; c++) {
      const w = (W - 2 * PAD + GAP) / c - GAP,
        h = room / BY.reduce((n, g) => n + Math.ceil(g.list.length / c), 0) - GAP,
        size = Math.min(w, h * 1.5) * Math.min(h, w / 0.9)
      if (w >= MINW && h >= MINH && size > best) {
        best = size
        cols = c
      }
    }
    // no room for readable cells, so drop the words and fit the window
    if (GRAD && best < 0 && CELLS.length) return heatmap()
    // Too many agents for this window at a readable size: keep the cells readable and let the grid run on down the
    // page.
    if (best < 0) cols = Math.max(1, Math.floor((W - 2 * PAD) / MINW))
    const lines = BY.reduce((n, g) => n + Math.ceil(g.list.length / cols), 0),
      cw = Math.floor(Math.min((W - 2 * PAD + GAP) / cols - GAP, 300)),
      ch = Math.max(MINH, Math.floor(Math.min(room / lines - GAP, 220))),
      tall = Math.max(H, 2 * PAD + ALL + BY.length * NAME + (BY.length - 1) * 8 + lines * ch)
    const top = 20,
      foot = 15,
      m = 8,
      bh = Math.max(4, ch - top - foot),
      bw = (cw - 2 * m + 3) / 6,
      pitch = bh >= 120 ? 8 : bh >= 50 ? 5 : 4,
      gap = pitch >= 8 ? 2 : 1
    // bars are cut into steps, like a level meter: one mask, in each cell's own coordinates
    let s = `<svg width=${W} height=${tall} viewBox="0 0 ${W} ${tall}" style="height:${tall}px"><defs><pattern id="${U}steps" width=8 height=${pitch} y=${bh % pitch} patternUnits=userSpaceOnUse><rect width=8 height=${pitch - gap} y=${gap} fill="#fff"/></pattern><mask id="${U}meter" maskUnits=userSpaceOnUse x=0 y=0 width=${cw} height=${bh}><rect width=${cw} height=${bh} fill="url(#${U}steps)"/></mask></defs>`
    pg.tips.clear()
    // Above the grid, the whole fleet as one equalizer: the six kinds of work, added up over every agent
    // running now. It is also the key to the six columns inside each cell.
    const gw = (W - 2 * PAD) / 6,
      gl = Math.floor((gw - 14) / 5) * 5
    s = s.replace(
      '</defs>',
      `<pattern id="${U}gsteps" x=${PAD} width=5 height=8 patternUnits=userSpaceOnUse><rect width=4 height=8 fill="#fff"/></pattern><mask id="${U}gmeter" maskUnits=userSpaceOnUse x=0 y=0 width=${W} height=${tall}><rect width=${W} height=${tall} fill="url(#${U}gsteps)"/></mask></defs>`,
    )
    let all = ''
    for (let k = 0; k < 6 && !GRAD; k++) {
      const x = PAD + Math.round((k * gw) / 5) * 5
      s += `<text x=${x} y=${PAD + 11}><tspan fill="#e8ecf2" font-weight=600>${gw >= 110 ? BANDS[k] : SHORT[k]}</tspan>${gw >= 340 ? `<tspan dx=8>${SHORT[k]} · ${MEANS[k]}</tspan>` : gw >= 110 ? `<tspan dx=8>${SHORT[k]}</tspan>` : ''}</text><text class=r id="${U}gv${k}" x=${x + gl} y=${PAD + 11}></text>`
      all += `<rect class=track x=${x} y=${PAD + 19} width=${gl} height=16 /><rect id="${U}gb${k}" x=${x} y=${PAD + 19} width=0 height=16 fill="${GREY}" />`
    }
    s += `<g mask="url(#${U}gmeter)">${all}</g>`
    let y = PAD + ALL,
      id = 0
    for (const g of BY) {
      s += `<text class=b x=${PAD} y=${y + 13}>${esc(g.f.name)}</text><text id="${U}fm${BY.indexOf(g)}" x=${PAD + g.f.name.length * 7.4 + 12} y=${y + 13}></text>`
      y += NAME
      g.list.forEach((r, j) => {
        const x = PAD + (j % cols) * (cw + GAP),
          cy = y + Math.floor(j / cols) * (ch + GAP),
          c = color(r.a)
        s += `<g class=cell id="${U}c${id}" data-tip="${r.a.id}"><rect class=box x=${x + 0.5} y=${cy + 0.5} width=${cw} height=${ch} />`
        if (GRAD)
          // heatmap: the whole cell is the mark
          s += `<rect class=wash x=${x + 1} y=${cy + 1} width=${cw - 1} height=${ch - 1} fill="${HEAT}" fill-opacity=0 />`
        s +=
          `<circle class=dot cx=${x + m + 3.5} cy=${cy + 10.5} r=3 /><text class=w x=${x + m + 12} y=${cy + 14} style="font-size:10.5px">${cut(r.a.what, cw - 2 * m - 12 - (cw >= 190 ? 96 : 0))}</text>` +
          (cw >= 190
            ? `<text class=r id="${U}n${id}" x=${x + cw - m} y=${cy + 14} style="font-size:10.5px"></text>`
            : '')
        let meter = ''
        for (let k = 0; k < 6 && !GRAD; k++) {
          const bx = m + k * bw
          meter += `<rect class=track x=${bx} width=${bw - 3} height=${bh} /><rect class=bar x=${bx} y=${bh} width=${bw - 3} height=0 fill="${c}" fill-opacity=.92 />`
          s += `<text class=m x=${x + bx + (bw - 3) / 2} y=${cy + top + bh + 11} style="font-size:9.5px">${bw >= 40 ? BANDS[k] : SHORT[k]}</text>`
        }
        s += `<g transform="translate(${x} ${cy + top})"><g mask="url(#${U}meter)">${meter}</g></g></g>`
        r.id = id++
        r.len = bh
        r.unit = pitch
        pg.tips.set(r.a.id, () => tip(r.a))
      })
      y += Math.ceil(g.list.length / cols) * (ch + GAP) + 8
    }
    G = { len: gl, wide: gw >= 170 }
    TOTALS = null
    for (const g of BY) g.bars = g.row = null
    pg.chart.style.overflowY = tall > H ? 'auto' : 'hidden'
    pg.chart.classList.remove('pans')
    if (!CELLS.length) s += EMPTY()
    pg.chart.innerHTML = s + '</svg>'
    for (const r of CELLS) {
      const g = pg.chart.querySelector(`#${U}c` + r.id)
      r.g = g
      r.bars = [...g.querySelectorAll('.bar')]
      r.wash = g.querySelector('.wash')
      if (r.wash) {
        r.wy = +r.wash.getAttribute('y')
        r.wh = +r.wash.getAttribute('height')
      }
      r.note = g.querySelector(`#${U}n` + r.id)
      r.state = ''
    }
  }

  // Only the whole fleet's equalizer — the strip that tops the grid — filling the chart: six meters, one per kind of
  // work, added up over every agent running now. For a grid cell of its own (?v=fleet). The agents are still followed,
  // to add them up; they just have nothing of their own on screen. ?size=sm draws the meters 4px high.
  function fleet() {
    const gw = (W - 2 * PAD) / 6,
      gl = Math.max(5, Math.floor((gw - 14) / 5) * 5),
      SM = set.size === 'sm',
      top = PAD + (SM ? 17 : 19),
      // ?size=sm: meters 4px high, for a strip that should take little room
      bh = SM ? 4 : Math.max(8, Math.min(40, H - top - PAD))
    let s = `<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}"><defs><pattern id="${U}gsteps" x=${PAD} width=5 height=8 patternUnits=userSpaceOnUse><rect width=4 height=8 fill="#fff"/></pattern><mask id="${U}gmeter" maskUnits=userSpaceOnUse x=0 y=0 width=${W} height=${H}><rect width=${W} height=${H} fill="url(#${U}gsteps)"/></mask></defs>`,
      all = ''
    pg.tips.clear()
    for (let k = 0; k < 6; k++) {
      const x = PAD + Math.round((k * gw) / 5) * 5
      s += `<text x=${x} y=${PAD + 11}><tspan fill="#e8ecf2" font-weight=600>${gw >= 110 ? BANDS[k] : SHORT[k]}</tspan>${gw >= 340 ? `<tspan dx=8>${SHORT[k]} · ${MEANS[k]}</tspan>` : gw >= 110 ? `<tspan dx=8>${SHORT[k]}</tspan>` : ''}</text><text class=r id="${U}gv${k}" x=${x + gl} y=${PAD + 11}></text>`
      all += `<rect class=track x=${x} y=${top} width=${gl} height=${bh} /><rect id="${U}gb${k}" x=${x} y=${top} width=0 height=${bh} fill="${GREY}" />`
    }
    G = { len: gl, wide: gw >= 170 }
    TOTALS = null
    for (const g of BY) g.bars = g.row = null
    pg.chart.style.overflowY = 'hidden'
    pg.chart.classList.remove('pans')
    pg.chart.innerHTML = s + `<g mask="url(#${U}gmeter)">${all}</g></svg>`
    for (const r of CELLS) {
      r.g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      r.bars = []
      r.wash = r.note = null
      r.state = ''
      r.len = r.unit = 1
    }
  }

  // The same agents as one stack, under six shared columns, the bars lying on their side. Each feature is
  // a row of its own — its name in white, its bars the sum of its agents — followed by a row per agent,
  // all in one column, one text size and one spacing. A row is never thinner than its text, so the stack
  // can be taller than the chart: the column heads stay put and the stack pans under them, on its own, to
  // wherever agents are running (ROWS, below).
  function rows() {
    const GRAD = LOOK === 'heatmap'
    G = null
    pg.chart.style.overflowY = 'hidden'
    const lines = BY.flatMap((g) => [{ g }, ...g.list.map((r) => ({ r }))]),
      n = lines.length
    const HEAD = 22,
      STEP = 5,
      COLGAP = 10,
      room = H - HEAD - PAD,
      rh = Math.max(MINROW, Math.min(room / (n || 1), 30)),
      colW = W - 2 * PAD
    const lab = colW >= 420 ? Math.min(240, colW * 0.3) : 0,
      note = colW >= 560 ? 190 : 0,
      fs = Math.min(11.5, rh - 4)
    const mw = Math.floor(((colW - DOT - lab - note - 8) / 6 - COLGAP) / STEP) * STEP - 1,
      bw = mw + COLGAP,
      x0 = PAD,
      mx = x0 + DOT + lab,
      tall = n * rh + PAD
    // bars are cut into steps, like a level meter: one mask, used by each column in its own coordinates, so every
    // column starts on a whole step
    const s = `<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}"><defs><pattern id="${U}steps" width=${STEP} height=8 patternUnits=userSpaceOnUse><rect width=${STEP - 1} height=8 fill="#fff"/></pattern><mask id="${U}meter" maskUnits=userSpaceOnUse x=0 y=0 width=${mw} height=${tall}><rect width=${mw} height=${tall} fill="url(#${U}steps)"/></mask><clipPath id="${U}under"><rect x=0 y=${HEAD} width=${W} height=${H - HEAD} /></clipPath></defs>`
    let body = ''
    const meters = ['', '', '', '', '', '']
    pg.tips.clear()
    lines.forEach(({ g, r }, j) => {
      const y = j * rh,
        h = rh - ROWGAP,
        ty = y + h / 2 + fs * 0.36
      if (g) {
        // the feature: same column and size as its agents, in white, with all of them added up
        const i = BY.indexOf(g)
        g.len = mw + 1
        body +=
          `<g class=slice id="${U}sl${i}" data-tip="feat${i}"><circle class=dot cx=${x0 + 4} cy=${y + h / 2} r=3.5 /><text x=${x0 + DOT} y=${ty} style="font-size:${fs}px">${cut(g.f.name, lab - 10, fs * 0.56)}</text></g>` +
          (note ? `<text class=r id="${U}fm${i}" x=${x0 + colW} y=${ty} style="font-size:${fs}px"></text>` : '')
        for (let k = 0; k < 6; k++)
          meters[k] +=
            `<rect class=track y=${y} width=${mw} height=${h} /><rect id="${U}gs${i}_${k}" y=${y} width=0 height=${h} fill="${GREY}" />`
        return
      }
      r.id = j
      r.len = mw + 1
      r.unit = STEP
      r.y = y
      body += `<g class="cell row" id="${U}c${j}" data-tip="${r.a.id}"><rect class=hit x=${x0 - 4} y=${y} width=${colW + 4} height=${rh} /><circle class=dot cx=${x0 + 4} cy=${y + h / 2} r=3.5 />`
      if (lab)
        body += `<text class=w x=${x0 + DOT} y=${ty} style="font-size:${fs}px">${cut(r.a.what, lab - 10, fs * 0.56)}</text>`
      if (note) body += `<text class=r id="${U}n${j}" x=${x0 + colW} y=${ty} style="font-size:${fs}px"></text>`
      body += '</g>'
      for (let k = 0; k < 6; k++)
        meters[k] +=
          `<rect class=track y=${y} width=${mw} height=${h} /><rect class=bar id="${U}b${j}_${k}" y=${y} width=0 height=${h} fill="${color(r.a)}" fill-opacity=.92 />`
      pg.tips.set(r.a.id, () => tip(r.a))
    })
    let heads = ''
    // each column's head: its name on the left, and on the right the time the whole session has put into it so far
    for (let k = 0; k < 6; k++)
      heads += `<text x=${mx + k * bw} y=15 fill="#e8ecf2" style="font-size:10.5px">${bw >= 90 ? BANDS[k] : SHORT[k]}</text><text class=r id="${U}ht${k}" x=${mx + k * bw + mw} y=15 style="font-size:10.5px"></text>`
    pg.chart.innerHTML =
      s +
      (n
        ? `<g clip-path="url(#${U}under)"><g id="${U}pan">${body}${meters.map((m, k) => `<g transform="translate(${mx + k * bw} 0)"${GRAD ? '' : ` mask="url(#${U}meter)"`} style="pointer-events:none">${m}</g>`).join('')}</g></g>${heads}`
        : EMPTY()) +
      '</svg>'
    for (const r of CELLS) {
      r.g = pg.chart.querySelector(`#${U}c` + r.id)
      r.bars = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}b${r.id}_${k}`))
      r.wash = null
      r.note = pg.chart.querySelector(`#${U}n` + r.id)
      r.state = ''
    }
    BY.forEach((g, i) => {
      pg.tips.set('feat' + i, () => featTip(g))
      g.bars = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}gs${i}_${k}`))
      g.row = pg.chart.querySelector(`#${U}sl` + i)
    })
    pg.chart.classList.toggle('pans', tall > H - HEAD)
    TOTALS = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}ht` + k))
    ROWS = {
      el: pg.chart.querySelector(`#${U}pan`),
      head: HEAD,
      rh,
      view: H - HEAD,
      max: Math.max(0, tall - (H - HEAD)),
      off: Math.min(ROWS?.off ?? 0, Math.max(0, tall - (H - HEAD))),
      hand: 0,
    }
  }

  // Panning the rows. Left alone, the stack glides to keep the running agents in view: centred when they
  // fit, from the first of them when they do not. A drag or a scroll takes over, and it follows again
  // a few seconds after the hand lets go.
  let ROWS = null
  function pan(real) {
    if (!ROWS?.el) return
    const run = CELLS.filter((r) => r.state === 'on'),
      on = run.length ? run : CELLS.filter((r) => r.state === 'parked') // nothing running: go to what is parked
    if (on.length && performance.now() - ROWS.hand > 4000) {
      const a = on[0].y,
        b = on.at(-1).y + ROWS.rh,
        want = b - a <= ROWS.view - 2 * ROWS.rh ? (a + b) / 2 - ROWS.view / 2 : a - ROWS.rh
      ROWS.off += (Math.max(0, Math.min(ROWS.max, want)) - ROWS.off) * (1 - Math.exp(-real / 0.35))
    }
    ROWS.el.setAttribute('transform', `translate(0 ${ROWS.head - ROWS.off})`)
  }
  const nudge = (dy) => {
    if (VIEW === 'rows' && ROWS) {
      ROWS.off = Math.max(0, Math.min(ROWS.max, ROWS.off + dy))
      ROWS.hand = performance.now()
    }
  }
  pg.chart.addEventListener(
    'wheel',
    (e) => {
      if (VIEW === 'rows' && ROWS?.max) {
        e.preventDefault()
        nudge(e.deltaY)
      }
    },
    { passive: false },
  )
  let held = 0
  pg.grab = () => (held = ROWS?.off ?? 0)
  pg.drag = (dx, dy) => {
    if (VIEW === 'rows' && ROWS) {
      ROWS.off = held
      nudge(-dy)
    }
  }

  function build() {
    W = pg.chart.clientWidth
    H = pg.chart.clientHeight
    const flat = VIEW === 'rows'
    ;(VIEW === 'fleet' ? fleet : flat ? rows : grid)()
    // one way to set a bar for both layouts: `size` is its lit length, in whole steps
    const grad = LOOK === 'heatmap'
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
    if (G) {
      G.bars = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}gb` + k))
      G.vals = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}gv` + k))
    }
    dirty = false
  }

  let NOW = 0
  const sec = (a) => (A + NOW * 60000 - a.a) / 1000
  const callName = (k) => (k === 4 ? 'agent out' : k === 5 ? 'thinking' : `${BANDS[k]} call`)
  const span = (sec) => (sec < 7200 ? (sec / 60).toFixed(1) + 'm' : (sec / 3600).toFixed(1) + 'h') // 15.2m, 3.4h
  // why something is parked, for a hover card: the fleet's own reason, and the step it named to clear it
  const why = (halt) =>
    halt
      ? [
          [halt.status === 'failed' ? 'Failed' : 'Parked', halt.why],
          ['Since', clock((halt.from - A) / 60000)],
          ['Next', halt.next ?? ''],
        ]
      : []
  function featTip(g) {
    const ms = A + NOW * 60000,
      halt = stopped(g, ms),
      on = g.list.filter((r) => r.state === 'on').length
    return card(
      g.f.name,
      `feature · ${halt ? halt.status : ms < g.f.a ? 'scheduled' : ms >= g.f.b ? 'merged' : on ? on + ' running' : 'between runs'}`,
      [...why(halt), ['Agents', g.list.length], ['Parks in all', g.f.parks || '']],
    )
  }
  function tip(a) {
    const halt = stopped(a, A + NOW * 60000),
      ms = A + NOW * 60000,
      on = a.a <= ms && ms < a.b,
      t = Math.min(sec(a), (a.b - a.a) / 1000),
      n = t > 0 ? counts(a.ev, t) : [],
      call = on && inCall(a.ev, t),
      still = on ? quiet(a.ev, t) : 0
    return card(
      a.what,
      `${a.feature} · ${a.role !== 'orchestrator' ? 'agent' : a.what === 'session' || a.what === 'agent run' ? a.what : 'fleet run'} · ${a.future ? 'expected · not started' : ms < a.a ? 'not started yet' : on ? 'running' : halt ? `${halt.status} after this run` : 'finished'}`,
      [
        ...why(halt),
        ['Model', a.model],
        [ms < a.a ? 'Starts' : 'Started', clock((a.a - A) / 60000)],
        [on ? 'Running' : 'Ran', ms < a.a ? '' : duration(t / 60)],
        ['Last minute', on ? `${rate(a.ev, t)} calls` : ''],
        ['In a call', call ? `${BANDS[call.band]} · ${duration(call.for / 60)}` : ''],
        ['Quiet for', still >= 30 ? duration(still / 60) : ''],
        ...BANDS.map((b, k) => [b[0].toUpperCase() + b.slice(1), n[k] || '']),
      ],
    )
  }

  panel.observe(pg.chart, () => (dirty = true))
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
  // than the page was drawn
  // with — an agent began, a run ended, the plan was written — the page takes the new.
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
    NOW = T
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
    const grad = LOOK === 'heatmap'
    if (moving) FBEAT += real * 2.5 // a feature row's own steady beat; nothing moves on pause
    for (const r of CELLS) {
      const a = r.a,
        state = ms < a.a ? 'before' : ms < a.b ? 'on' : stopped(r, ms) ? 'parked' : 'done',
        over = state === 'done' || state === 'parked'
      if (state !== 'on') {
        // not running: it keeps its place, with nothing on it
        if (grad && !G && over) {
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
        if (grad && !G)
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
        if (G) r.g.parentNode?.appendChild(r.g)
        if (r.wash) r.wash.setAttribute('fill', HEAT)
      } // drawn last, so its outline is not under a neighbour's
      const t = sec(a),
        l = levels(a.ev, t, win),
        n = rate(a.ev, t),
        gone = quiet(a.ev, t),
        call = inCall(a.ev, t),
        flat = gone >= QUIET
      // Movement is the work itself, and nothing else. A lit bar bounces at the agent's own tempo: its calls in the
      // last
      // minute — one long call sways slowly, a dozen calls a minute dances. An agent that is running but doing nothing
      // (no
      // call under way, none in the last minute — a fleet run waiting on its agents, say) stands still; so does
      // everything
      // on pause.
      const busy = Math.min(1, n / 12),
        swing = 0.34 + 0.36 * busy,
        active = n > 0 || !!call
      if (moving && active) r.ph += real * (2.2 + 14 * busy)
      const sofar = grad && !G ? counts(a.ev, t) : null
      // Heatmap: a working cell's colour pulses, and how fast is the agent's own tempo — about 5 s a beat on one long
      // call,
      // under 1 s at a dozen calls a minute. In the grid it also fills like a progress bar: the share of the agent's
      // run that has passed.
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
        if (grad && !G) {
          const o = heatK(sofar[k])
          r.grp.heat[k] += o
          paint(r.bars[k], HEAT, r.full, l[k] > 0 ? beat : o)
          // rows: pulsing while that kind of work is on, else what it has earned so far. No fill: nothing records how
          // far
          // along one kind of work is
        }
      }
      if (r.note) {
        r.note.textContent =
          call && call.for >= 30
            ? `${callName(call.band)} · ${duration(call.for / 60)}`
            : flat
              ? `quiet ${duration(gone / 60)}`
              : `${n}/min`
        r.note.style.fill = flat ? C.st.waiting : '#e8ecf2'
      }
      if (G) {
        const c1 = counts(a.ev, t),
          c0 = counts(a.ev, t - 60)
        for (let k = 0; k < 6; k++) made[k] += c1[k] - c0[k]
      }
      live++
      calls += n
      if (flat) still++
      if (n && (!top || n > top.n)) top = { n, a }
    }
    if (G?.bars?.[0])
      for (let k = 0; k < 6; k++) {
        // two agents busy on one kind of work fill about two thirds; it takes a crowd to fill it
        G.bars[k].setAttribute('width', Math.round(((1 - Math.exp(-sum[k] / 1.1)) * G.len) / 5) * 5)
        G.vals[k].textContent = who[k]
          ? G.wide
            ? `${who[k]} agent${who[k] > 1 ? 's' : ''} · ${made[k]}/min`
            : `${who[k]} · ${made[k]}/min`
          : ''
      }
    for (const g of BY) {
      // beside each feature's name: where it stands — and, in rows, its agents added up
      if (grad && !G && g.bars?.[0])
        for (let k = 0; k < 6; k++)
          paint(
            g.bars[k],
            stopped(g, ms) ? RED : GREY,
            g.len - 1,
            g.sum[k] > 0 ? 0.62 - 0.38 * Math.cos(FBEAT) : g.heat[k] / g.list.length,
          )
      if (!grad && !G && g.bars?.[0])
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
    if (TOTALS?.[0] && TOTALS[0].isConnected) {
      // time gone into each kind of work, over every agent, up to the playhead
      const all = [0, 0, 0, 0, 0, 0]
      for (const r of CELLS) {
        if (r.state === 'before' || !r.state) continue
        const mine = r.state === 'done' ? (r.total ??= spent(r.a.ev, Infinity)) : spent(r.a.ev, sec(r.a))
        for (let k = 0; k < 6; k++) all[k] += mine[k]
      }
      for (let k = 0; k < 6; k++) TOTALS[k].textContent = span(all[k])
    }
    if (VIEW === 'rows') pan(real)
    pg.retip()
  })
}
