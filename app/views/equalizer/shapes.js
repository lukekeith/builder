// The shapes the equalizer takes: a heatmap, a grid of cells, the whole fleet as one, a row for each agent.
import { INK } from '../../lib/palette.js'
import { esc } from '../../lib/text.js'

export function shapes(
  S,
  {
    U,
    set,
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
  },
) {
  // Small heatmap: grid + heatmap when the window is too small for readable cells. No titles, dots, feature
  // names or strip — one cell per agent, in the same order, sized so the whole grid fills the chart exactly.
  // Nothing scrolls. The hover card still names each cell.
  function heatmap() {
    const n = CELLS.length,
      aw = S.W - 2 * PAD,
      ah = S.H - 2 * PAD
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
    let s = `<svg width=${S.W} height=${S.H} viewBox="0 0 ${S.W} ${S.H}">`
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
    S.G = { len: 0, wide: false }
    S.TOTALS = null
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
      hov.setAttribute('stroke', INK.grey63)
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
    const GRAD = S.LOOK === 'heatmap',
      // the heatmap is the cells alone: the whole fleet's six meters are the equalizer's (and a panel of their own on a
      // grid)
      ALL = GRAD ? 0 : STRIP
    const room = S.H - 2 * PAD - ALL - BY.length * NAME - (BY.length - 1) * 8
    let cols = 1,
      best = -1 // the column count that gives the biggest cell of a sensible shape
    for (let c = 1; c <= 60; c++) {
      const w = (S.W - 2 * PAD + GAP) / c - GAP,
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
    if (best < 0) cols = Math.max(1, Math.floor((S.W - 2 * PAD) / MINW))
    const lines = BY.reduce((n, g) => n + Math.ceil(g.list.length / cols), 0),
      cw = Math.floor(Math.min((S.W - 2 * PAD + GAP) / cols - GAP, 300)),
      ch = Math.max(MINH, Math.floor(Math.min(room / lines - GAP, 220))),
      tall = Math.max(S.H, 2 * PAD + ALL + BY.length * NAME + (BY.length - 1) * 8 + lines * ch)
    const top = 20,
      foot = 15,
      m = 8,
      bh = Math.max(4, ch - top - foot),
      bw = (cw - 2 * m + 3) / 6,
      pitch = bh >= 120 ? 8 : bh >= 50 ? 5 : 4,
      gap = pitch >= 8 ? 2 : 1
    // bars are cut into steps, like a level meter: one mask, in each cell's own coordinates
    let s = `<svg width=${S.W} height=${tall} viewBox="0 0 ${S.W} ${tall}" style="height:${tall}px"><defs><pattern id="${U}steps" width=8 height=${pitch} y=${bh % pitch} patternUnits=userSpaceOnUse><rect width=8 height=${pitch - gap} y=${gap} fill="${INK.bright}"/></pattern><mask id="${U}meter" maskUnits=userSpaceOnUse x=0 y=0 width=${cw} height=${bh}><rect width=${cw} height=${bh} fill="url(#${U}steps)"/></mask></defs>`
    pg.tips.clear()
    // Above the grid, the whole fleet as one equalizer: the six kinds of work, added up over every agent
    // running now. It is also the key to the six columns inside each cell.
    const gw = (S.W - 2 * PAD) / 6,
      gl = Math.floor((gw - 14) / 5) * 5
    s = s.replace(
      '</defs>',
      `<pattern id="${U}gsteps" x=${PAD} width=5 height=8 patternUnits=userSpaceOnUse><rect width=4 height=8 fill="${INK.bright}"/></pattern><mask id="${U}gmeter" maskUnits=userSpaceOnUse x=0 y=0 width=${S.W} height=${tall}><rect width=${S.W} height=${tall} fill="url(#${U}gsteps)"/></mask></defs>`,
    )
    let all = ''
    for (let k = 0; k < 6 && !GRAD; k++) {
      const x = PAD + Math.round((k * gw) / 5) * 5
      s += `<text x=${x} y=${PAD + 11}><tspan fill="${INK.text}" font-weight=600>${gw >= 110 ? BANDS[k] : SHORT[k]}</tspan>${gw >= 340 ? `<tspan dx=8>${SHORT[k]} · ${MEANS[k]}</tspan>` : gw >= 110 ? `<tspan dx=8>${SHORT[k]}</tspan>` : ''}</text><text class=r id="${U}gv${k}" x=${x + gl} y=${PAD + 11}></text>`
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
    S.G = { len: gl, wide: gw >= 170 }
    S.TOTALS = null
    for (const g of BY) g.bars = g.row = null
    pg.chart.style.overflowY = tall > S.H ? 'auto' : 'hidden'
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
    const gw = (S.W - 2 * PAD) / 6,
      gl = Math.max(5, Math.floor((gw - 14) / 5) * 5),
      SM = set.size === 'sm',
      top = PAD + (SM ? 17 : 19),
      // ?size=sm: meters 4px high, for a strip that should take little room
      bh = SM ? 4 : Math.max(8, Math.min(40, S.H - top - PAD))
    let s = `<svg width=${S.W} height=${S.H} viewBox="0 0 ${S.W} ${S.H}"><defs><pattern id="${U}gsteps" x=${PAD} width=5 height=8 patternUnits=userSpaceOnUse><rect width=4 height=8 fill="${INK.bright}"/></pattern><mask id="${U}gmeter" maskUnits=userSpaceOnUse x=0 y=0 width=${S.W} height=${S.H}><rect width=${S.W} height=${S.H} fill="url(#${U}gsteps)"/></mask></defs>`,
      all = ''
    pg.tips.clear()
    for (let k = 0; k < 6; k++) {
      const x = PAD + Math.round((k * gw) / 5) * 5
      s += `<text x=${x} y=${PAD + 11}><tspan fill="${INK.text}" font-weight=600>${gw >= 110 ? BANDS[k] : SHORT[k]}</tspan>${gw >= 340 ? `<tspan dx=8>${SHORT[k]} · ${MEANS[k]}</tspan>` : gw >= 110 ? `<tspan dx=8>${SHORT[k]}</tspan>` : ''}</text><text class=r id="${U}gv${k}" x=${x + gl} y=${PAD + 11}></text>`
      all += `<rect class=track x=${x} y=${top} width=${gl} height=${bh} /><rect id="${U}gb${k}" x=${x} y=${top} width=0 height=${bh} fill="${GREY}" />`
    }
    S.G = { len: gl, wide: gw >= 170 }
    S.TOTALS = null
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
    const GRAD = S.LOOK === 'heatmap'
    S.G = null
    pg.chart.style.overflowY = 'hidden'
    const lines = BY.flatMap((g) => [{ g }, ...g.list.map((r) => ({ r }))]),
      n = lines.length
    const HEAD = 22,
      STEP = 5,
      COLGAP = 10,
      room = S.H - HEAD - PAD,
      rh = Math.max(MINROW, Math.min(room / (n || 1), 30)),
      colW = S.W - 2 * PAD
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
    const s = `<svg width=${S.W} height=${S.H} viewBox="0 0 ${S.W} ${S.H}"><defs><pattern id="${U}steps" width=${STEP} height=8 patternUnits=userSpaceOnUse><rect width=${STEP - 1} height=8 fill="${INK.bright}"/></pattern><mask id="${U}meter" maskUnits=userSpaceOnUse x=0 y=0 width=${mw} height=${tall}><rect width=${mw} height=${tall} fill="url(#${U}steps)"/></mask><clipPath id="${U}under"><rect x=0 y=${HEAD} width=${S.W} height=${S.H - HEAD} /></clipPath></defs>`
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
      heads += `<text x=${mx + k * bw} y=15 fill="${INK.text}" style="font-size:10.5px">${bw >= 90 ? BANDS[k] : SHORT[k]}</text><text class=r id="${U}ht${k}" x=${mx + k * bw + mw} y=15 style="font-size:10.5px"></text>`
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
    pg.chart.classList.toggle('pans', tall > S.H - HEAD)
    S.TOTALS = [0, 1, 2, 3, 4, 5].map((k) => pg.chart.querySelector(`#${U}ht` + k))
    S.ROWS = {
      el: pg.chart.querySelector(`#${U}pan`),
      head: HEAD,
      rh,
      view: S.H - HEAD,
      max: Math.max(0, tall - (S.H - HEAD)),
      off: Math.min(S.ROWS?.off ?? 0, Math.max(0, tall - (S.H - HEAD))),
      hand: 0,
    }
  }

  return { grid, fleet, rows }
}
