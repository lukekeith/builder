// The ridges as drawn: one for each kind of agent, its past, and what is likely to come.
import { INK } from '../../lib/palette.js'
import { card } from '../../lib/fleet.js'
import { esc } from '../../lib/text.js'

export function picture(
  S,
  {
    U,
    DATA,
    GREY,
    MEANS,
    N,
    NC,
    clock,
    date,
    usd,
    dur,
    near,
    BINS,
    scale,
    LIVE,
    pg,
    AXIS,
    PADL,
    PADR,
    OVER,
    MINROW,
    scroller,
    spacer,
    rail,
  },
) {
  function layout() {
    S.dirty = false
    S.W = pg.chart.clientWidth
    S.H = pg.chart.clientHeight
    const bottom = S.H - AXIS - 12,
      n = S.ROWS.length
    const fits = (bottom - 10) / (n - 1 + OVER) >= MINROW,
      top = 10,
      room = bottom - top
    const over = fits ? OVER : 1,
      shownRows = fits ? n : Math.max(1, Math.min(n, Math.floor(room / MINROW))),
      row = Math.max(12, room / (shownRows - 1 + over))
    S.ROW = row
    S.MAXS = (n - shownRows) * row
    S.RIX = Math.min(S.RIX, n - shownRows)
    S.scrolled = S.RIX * row
    scroller.style.top = pg.chart.offsetTop + 'px'
    scroller.style.left = pg.chart.offsetLeft + 'px'
    scroller.style.width = pg.chart.offsetWidth + 'px'
    scroller.style.height = pg.chart.offsetHeight + 'px'
    spacer.style.height = scroller.clientHeight + S.MAXS + 'px'
    if (Math.abs(scroller.scrollTop - S.scrolled) > 0.5) scroller.scrollTop = S.scrolled
    rail.refresh()
    S.PX = (S.W - PADL - PADR) / S.SPAN
    S.BIN = BINS.find((b) => b * S.PX >= 5) ?? BINS.at(-1)
    S.SC = scale(S.BIN)
    // a round rate that fits inside one row
    const TICK =
      [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].findLast((v) => v <= S.SC.max / over) ?? S.SC.max / over
    S.x = (h) => PADL + (h - S.V0) * S.PX
    S.base = (i) => top + (over + i) * row // where it stands before any scrolling
    S.y = (i, v) => S.base(i) - (v / S.SC.max) * over * row
    const b0 = Math.max(0, Math.floor(S.V0 / S.BIN)),
      b1 = Math.min(Math.round(N / S.BIN), Math.ceil((S.V0 + S.SPAN) / S.BIN)),
      X = (h) => S.x(h).toFixed(1)
    let s = `<svg viewBox="0 0 ${S.W} ${S.H}" preserveAspectRatio="none"><defs><clipPath id="${U}past"><rect id="${U}pastRect" x="${PADL}" y=0 width=0 height="${S.H}"/></clipPath><clipPath id="${U}plot"><rect x="${PADL}" y=0 width="${S.W - PADL - PADR}" height="${S.H}"/></clipPath><clipPath id="${U}rowsClip"><rect x=0 y="${fits ? 0 : top + 1}" width="${S.W}" height="${fits ? S.H : bottom - top}"/></clipPath></defs><g clip-path="url(#${U}plot)">`
    // nights, once a day is wide enough to tell one from the next
    if (S.PX * 24 >= 36)
      for (let d = Math.floor(S.V0 / 24) * 24; d < S.V0 + S.SPAN; d += 24)
        s += `<rect x="${X(d)}" y="6" width="${(6 * S.PX).toFixed(1)}" height="${S.H - AXIS - 6}" fill="${INK.bright}" fill-opacity=".03"/>`
    const step = [1 / 6, 0.25, 0.5, 1, 2, 3, 6, 12, 24, 48, 96, 168, 336].find((h) => h * S.PX >= 64) ?? 336
    let axis = ''
    for (let k = Math.ceil(S.V0 / step); k * step <= S.V0 + S.SPAN; k++) {
      const h = k * step,
        midnight = Math.abs(h / 24 - Math.round(h / 24)) < 1e-6
      s += `<path d="M${X(h)} 6V${S.H - AXIS}" stroke="${INK.grey30}" stroke-opacity="${midnight ? 0.4 : 0.2}"/>`
      if (S.x(h) < S.W - PADR - 14)
        axis += `<text x="${X(h)}" y="${S.H - 8}" text-anchor="middle">${step >= 24 || midnight ? date(h) : clock(h)}</text>`
    }
    // when the fleet was running: a bar along the foot of the chart
    s += `<g clip-path="url(#${U}past)">`
    LIVE.forEach((f, k) => {
      if (f.b < S.V0 || f.a > S.V0 + S.SPAN) return
      const w = Math.max((f.b - f.a) * S.PX, 2).toFixed(1)
      pg.tips.set(`s${k}`, () =>
        card(f.feats.map((t) => t.name).join(', '), 'fleet session', [
          ['Began', `${date(f.a)} · ${clock(f.a)}`],
          [f.b > S.NOW ? 'Running for' : 'Ran', dur(Math.min(f.b, S.NOW) - f.a)],
          ['Features', f.feats.length],
          ['Fleet’s own total', usd(f.feats.reduce((n, t) => n + t.cost, 0))],
        ]),
      )
      s += `<rect x="${X(f.a)}" y="${S.H - AXIS - 5}" width="${w}" height="3" rx="1.5" fill="${GREY}" fill-opacity=".55"/><rect data-tip="s${k}" x="${X(f.a)}" y="${S.H - AXIS - 11}" width="${w}" height="12" fill="transparent"/>`
    })
    s += `</g><g id="${U}foot"></g><g clip-path="url(#${U}rowsClip)"><g id="${U}rows" transform="translate(0 ${-S.scrolled.toFixed(1)})">`
    let labels = ''
    S.ROWS.forEach((r, i) => {
      const yb = S.base(i).toFixed(1),
        val = (b) => (r.cum[(b + 1) * S.SC.m] - r.cum[b * S.SC.m]) / S.BIN,
        est = (b) => (r.gcum[(b + 1) * S.SC.m] - r.gcum[b * S.SC.m]) / S.BIN
      // each stretch of steps with spend is one closed shape; a step with none stays on the floor
      const steps = (v) => {
        let d = ''
        for (let b = b0; b < b1;) {
          if (!(v(b) > 1e-6)) {
            b++
            continue
          }
          d += `M${X(b * S.BIN)} ${yb}`
          for (; b < b1 && v(b) > 1e-6; b++) d += `V${S.y(i, v(b)).toFixed(1)}H${X((b + 1) * S.BIN)}`
          d += `V${yb}Z`
        }
        return d
      }
      // what is recorded, solid; what is estimated on top of it, lighter
      const d = steps(val),
        rec = steps((b) => val(b) - est(b))
      let g = ''
      for (let b = b0; b < b1; b++)
        if (est(b) > 1e-6) {
          const lo = S.y(i, val(b) - est(b)).toFixed(1)
          g += `M${X(b * S.BIN)} ${lo}V${S.y(i, val(b)).toFixed(1)}H${X((b + 1) * S.BIN)}V${lo}Z`
        }
      pg.tips.set(`r${i}`, () =>
        card(r.name, MEANS[r.name] ?? 'kind of agent', [
          ['Spend, all on record', near(r.gcum, 0, N) + usd(r.total)],
          ['Share', Math.round((r.total / S.CUM[NC]) * 100) + '%'],
          ['Agents', DATA.agents[r.name]],
          ...Object.entries(r.models)
            .sort((p, q) => q[1] - p[1])
            .map(([m, v]) => [m, usd(v)]),
        ]),
      )
      s += `<path d="M${PADL} ${yb}H${S.W - PADR}" stroke="${r.c}" stroke-opacity=".22"/><path d="M${PADL} ${S.y(i, TICK).toFixed(1)}H${S.W - PADR}" stroke="${INK.bright}" stroke-opacity=".07" stroke-dasharray="2 5"/>`
      s += `<g id="${U}fc${i}"></g>` // what is expected, redrawn as now moves
      // a lower ridge stands in front of the one above it: a dark backing, then the colour
      s += `<g clip-path="url(#${U}past)"><path d="${d}" fill="${INK.bg}" fill-opacity=".85"/>${g ? `<path class=ridge data-tip="r${i}" d="${g}" fill="${r.c}" fill-opacity=".2" stroke="${r.c}" stroke-opacity=".6" stroke-width="1" stroke-dasharray="3 2"/>` : ''}<path class=ridge data-tip="r${i}" d="${rec}" fill="${r.c}" fill-opacity=".42" stroke="${r.c}" stroke-width="1.25" stroke-linejoin="round"/></g>`
      labels +=
        `<rect x="10" y="${S.base(i) - 25}" width="8" height="8" rx="2" fill="${r.c}"/><text class=b x="24" y="${S.base(i) - 17}">${esc(r.name)}</text><text id="${U}tot${i}" x="24" y="${S.base(i) - 3}"></text>` +
        `<text x="${S.W - PADR + 6}" y="${S.y(i, TICK) + 4}" fill-opacity="${i ? 0.45 : 1}">$${TICK}/h</text>`
    })
    const pk = S.SC.peak
    s += `</g></g></g>${axis}<g clip-path="url(#${U}rowsClip)"><g id="${U}labs" transform="translate(0 ${-S.scrolled.toFixed(1)})">${labels}<text id="${U}peak" class="b" text-anchor="middle" x="${Math.max(PADL + 60, Math.min(S.W - PADR - 60, S.x(pk.h + S.BIN / 2)))}" y="${Math.max(14, S.y(pk.ri, pk.v) - 7)}">${usd(pk.v)} an hour · ${S.ROWS[pk.ri].name}</text></g></g>`
    s += `<path id="${U}hover" d="M0 6V${S.H - AXIS}" stroke="${INK.text}" stroke-opacity=".4" style="display:none;pointer-events:none"/><path id="${U}playhead" d="M0 0V${S.H - AXIS + 4}" stroke="${INK.text}" stroke-opacity=".9"/></svg>`
    pg.chart.innerHTML = s
    const $ = (id) => pg.chart.querySelector('#' + U + id)
    S.els = {
      rows: $('rows'),
      labs: $('labs'),
      past: $('pastRect'),
      foot: $('foot'),
      fc: S.ROWS.map((_, i) => $('fc' + i)),
      head: $('playhead'),
      hover: $('hover'),
      peak: $('peak'),
      tot: S.ROWS.map((_, i) => $('tot' + i)),
    }
    S.drawn = S.shown = -1
  }

  return { layout }
}
