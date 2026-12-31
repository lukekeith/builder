// The fleet run as drawn: a frame for each feature, its climb through its stages, what landed on main.
import { C, INK } from '../../lib/palette.js'
import { LANE, card } from '../../lib/fleet.js'
import { esc, duration } from '../../lib/text.js'

export function picture(
  S,
  { panel, U, DATA, FEATS, GREY, PCOL, MIN, at, clock, date, pg, AXIS, MAINH, PADL, FRAME, placeRows },
) {
  function layout() {
    S.dirty = false
    S.W = pg.chart.clientWidth
    S.H = pg.chart.clientHeight
    const band = S.H - AXIS - MAINH - 14
    if (S.AUTO) S.ROWS = Math.max(1, Math.min(FEATS.length, Math.round(band / FRAME)))
    S.PX = (S.W - PADL - 8) / S.SPANM
    S.ROW = Math.max(30, band / S.ROWS)
    S.VYMAX = Math.max(0, FEATS.length * S.ROW - Math.max(band, S.ROW))
    S.x = (m) => PADL + (m - S.V0) * S.PX
    S.mainY = S.H - AXIS - MAINH / 2
    const seen = (a, b) => S.x(b) > PADL - 30 && S.x(a) < S.W + 30
    S.rowY = (i) => {
      const yb = S.mainY - 20 - i * S.ROW,
        yt = yb - Math.max(S.ROW - 24, 10)
      return { yb, yt, at: (p) => yb - p * (yb - yt) }
    } // each feature is a frame: floor yb, ceiling yt
    const step = [1, 2, 5, 10, 15, 30, 60, 120, 240, 480].find((s) => s * S.PX >= 64) ?? 480,
      o = at(0),
      first =
        Math.ceil((S.V0 + (o.getHours() * 60 + o.getMinutes())) / step) * step -
        (o.getHours() * 60 + o.getMinutes()) -
        o.getSeconds() / 60
    let s = `<svg viewBox="0 0 ${S.W} ${S.H}" preserveAspectRatio="none" style="--fill:url(#${U}fill);--fill-done:url(#${U}fillDone)"><defs><clipPath id="${U}past"><rect id="${U}pastRect" x="${PADL}" y=0 width=0 height="${S.H}"/></clipPath><clipPath id="${U}plot"><rect x="${PADL}" y=0 width="${S.W - PADL}" height="${S.H}"/></clipPath><clipPath id="${U}above"><rect x=0 y=0 width="${S.W}" height="${Math.max(0, S.H - AXIS - MAINH / 2 - 2)}"/></clipPath>
    <linearGradient id="${U}fill" x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="${LANE.build}" stop-opacity=.34 /><stop offset=1 stop-color="${LANE.build}" stop-opacity=.05 /></linearGradient>
    <linearGradient id="${U}fillDone" x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="${C.st.done}" stop-opacity=.3 /><stop offset=1 stop-color="${C.st.done}" stop-opacity=.05 /></linearGradient></defs>`
    for (let m = first; m <= S.V0 + S.SPANM; m += step)
      s += `<path d="M${S.x(m)} 6V${S.H - AXIS}" stroke="${INK.grey30}" stroke-opacity=".35"/><text x="${S.x(m)}" y="${S.H - 8}" text-anchor="middle">${clock(m) === '00:00' ? date(m) : clock(m)}</text>`
    s += `<path d="M${PADL} ${S.mainY}H${S.W - 8}" stroke="${GREY}" stroke-opacity=".22" stroke-width="4"/><text class=b x="8" y="${S.mainY + 4}">main</text><g clip-path="url(#${U}plot)"><g clip-path="url(#${U}past)"><path d="M${PADL} ${S.mainY}H${S.W - 8}" stroke="${GREY}" stroke-width="4"/><g clip-path="url(#${U}above)"><g class=rows>`
    let labels = '',
      ticks = '',
      dots = ''
    FEATS.forEach((f, i) => {
      const y = S.rowY(i),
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
      s += `<g class=feat data-f="${i}"><path id="${U}area${i}" class=area data-tip="f${i}" data-f="${i}" fill="url(#${U}fill)" d="M${S.x(f.a)} ${y.yb}${f.segs.map((g) => `L${S.x(g.a)} ${y.at(g.p0)}L${S.x(g.b)} ${y.at(g.p1)}`).join('')}L${S.x(f.b)} ${y.yb}Z"/>`
      s += `<path d="M${S.x(f.a)} ${S.mainY}V${y.yb}M${S.x(f.b)} ${y.yt}V${S.mainY}" stroke="${GREY}" stroke-opacity=".28" stroke-width="2"/>`
      // the merge stays on main, wherever the window is
      if (!f.open) dots += `<circle cx="${S.x(f.b)}" cy="${S.mainY}" r="5" fill="${C.st.done}"/>`
      f.runs.forEach((r, j) => {
        // the floor shows which lane was running; a gap in it is time spent waiting
        if (!seen(r.a, r.b)) return
        const d = `M${S.x(r.a)} ${y.yb}H${Math.max(S.x(r.b), S.x(r.a) + 1)}`
        s += `<path d="${d}" stroke="${LANE[r.lane] ?? LANE.build}" stroke-width="3" stroke-linecap="butt"/>`
        if (S.x(r.b) - S.x(r.a) > 34)
          labels += `<text class=run data-a="${r.a}" x="${S.x(r.a) + 3}" y="${y.yb + 14}">${r.label}</text>`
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
        const d = `M${S.x(g.a)} ${y.at(g.p0)}L${S.x(g.b)} ${y.at(g.p1)}`,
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
          (g) =>
            g.d?.k === 'implement' && S.x(g.b) > PADL && S.x(g.a) < S.W - 20 && !seenT.has(g.d.t) && seenT.add(g.d.t),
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
            x0 = Math.max(S.x(g.a), PADL) + 5,
            head = `${p.n ? `Phase ${p.n} · ` : ''}task${p.to > p.from ? 's' : ''} ${p.from}${p.to > p.from ? `–${p.to}` : ''}`,
            room = Math.floor((S.W - 12 - x0) / 6.1)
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
          labels += `<text class="task phase" data-a="${g.a}" x="${x0}" y="${yy}"><tspan fill="${INK.text}">${esc(head)}</tspan>${esc(goal)}</text>`
          below = { x0, y: yy }
          for (const t of mine)
            ticks += `<path class=tick d="M${S.x(t.a)} ${y.at(t.p0) - 4}v8" stroke="${INK.text}" stroke-opacity=".5" stroke-width="1"/>`
        }
        if (latest) {
          const x0 = Math.max(S.x(latest.a), PADL) + 5,
            title = `${latest.d.t} · ${(latest.d.d || '').replace(/^Implement Task \d+:\s*/i, '')}`,
            n = Math.floor((S.W - 12 - x0) / 6.1)
          labels += `<text class="task now" data-a="${latest.a}" text-anchor="end" x="${Math.max(S.x(latest.a) - 6, PADL + 60)}" y="${Math.max(y.at(latest.p1) - 8, y.yt + 12)}">${esc(title.length > n ? title.slice(0, Math.max(1, n - 1)).trimEnd() + '…' : title)}</text>`
        }
      }
      let nx = null
      for (const g of many ? [] : tasks.reverse()) {
        const x0 = Math.max(S.x(g.a), PADL) + 5,
          num = String(g.d.t),
          cut = (t, w) => {
            const n = Math.floor(w / 6.1)
            return t.length <= n ? t : n >= 9 ? t.slice(0, n - 1).trimEnd() + '…' : num
          }
        let text = cut(`${num} · ${(g.d.d || '').replace(/^Implement Task \d+:\s*/i, '')}`, S.W - 12 - x0),
          yy = y.at(g.p0) + 14
        if (nx && x0 + text.length * 6.1 > nx.x0 - 8) {
          if (Math.max(yy, nx.y + 12) <= y.yb - 5) yy = Math.max(yy, nx.y + 12)
          else text = cut(text, nx.x0 - 8 - x0)
        }
        yy = Math.min(yy, y.yb - 5)
        labels += `<text class=task data-a="${g.a}" data-k="${i}.${g.d.t}" x="${x0}" y="${yy}"><tspan fill="${INK.text}">${num}</tspan>${esc(text.slice(num.length))}</text>`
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
          `<g class=feat data-f="${i}"><rect x="${Math.max(S.x(f.a), PADL) + 7}" y="${S.rowY(i).yt + 7}" id="${U}sw${i}" width="9" height="9" rx="2" fill="${PCOL}"><title>${esc(DATA.project)}</title></rect><text class=b id="${U}name${i}" x="${Math.max(S.x(f.a), PADL) + 21}" y="${S.rowY(i).yt + 16}">${f.name}</text><text id="${U}meta${i}" x="${Math.max(S.x(f.a), PADL) + 7}" y="${S.rowY(i).yt + 31}"${S.rowY(i).yb - S.rowY(i).yt < 64 ? ' style="display:none"' : ''}><tspan></tspan><tspan x="${Math.max(S.x(f.a), PADL) + 7}" dy="14"></tspan></text></g>`,
      ).join('') +
      `</g></g>`
    if (S.VYMAX > 0) {
      // where the window sits in the stack of features: no scrollbar, just a marker
      const y0 = 8,
        len = S.mainY - 22 - y0,
        th = Math.max(18, (len * Math.min(S.ROWS, FEATS.length)) / FEATS.length)
      s += `<rect x="${S.W - 5}" y="${y0}" width="3" height="${len}" rx="1.5" fill="${INK.bright}" fill-opacity=".07"/><rect id="${U}vthumb" data-y0="${y0 + len - th}" data-run="${len - th}" x="${S.W - 5}" y="${y0 + len - th}" width="3" height="${th}" rx="1.5" fill="${GREY}" fill-opacity=".5"/>`
    }
    s +=
      `<path id="${U}hover" d="M0 6V${S.H - AXIS}" stroke="${INK.text}" stroke-opacity=".4" style="display:none;pointer-events:none"/><rect id="${U}dim" y="0" height="${S.H - AXIS}" width="0" fill="${INK.bg}" fill-opacity=".72" style="pointer-events:none"/>${names}<g id="${U}playhead" style="pointer-events:none"><path d="M0 0V${S.H - AXIS + 4}" stroke="${INK.text}" stroke-opacity=".9"/><rect x="-6" y="${S.H - AXIS - 12}" width="12" height="16" rx="3" fill="${INK.text}"/><path d="M-2 ${S.H - AXIS - 7.5}v7M2 ${S.H - AXIS - 7.5}v7" stroke="${INK.bg}" stroke-width="1.2" stroke-linecap="round"/></g>` +
      // where the playhead meets each feature, and what is going on there: over the dimmed future, not under it
      `<g clip-path="url(#${U}above)" style="pointer-events:none"><g class=rows>${FEATS.map((f, i) => `<circle id="${U}head${i}" r="3.2" fill="${INK.bright}"/><text id="${U}who${i}" class=who></text>`).join('')}</g></g></g></svg>`
    pg.chart.innerHTML = s
    S.taskEls = [...pg.chart.querySelectorAll('text.task, text.run, path.seg')].map((el) => ({
      el,
      a: +el.dataset.a,
      k: el.dataset.k,
      text: el.matches('text'),
    }))
    S.futures = FEATS.map((f, i) => ({
      area: pg.chart.querySelector(`#${U}area` + i),
      g: pg.chart.querySelector(`#${U}fut` + i),
      mark: pg.chart.querySelector(`#${U}mark` + i),
      head: pg.chart.querySelector(`#${U}head` + i),
      who: pg.chart.querySelector(`#${U}who` + i),
      name: pg.chart.querySelector(`#${U}name` + i),
      sw: pg.chart.querySelector(`#${U}sw` + i),
      meta: pg.chart.querySelector(`#${U}meta` + i).children,
    }))
    S.drawn = -1
    placeRows()
  }

  return { layout }
}
