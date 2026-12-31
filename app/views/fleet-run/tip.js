// What is under the pointer on a fleet run, told in a card.
import { C } from '../../lib/palette.js'
import { KIND, LANE } from '../../lib/fleet.js'
import { doing } from '../../lib/forecast.js'
import { esc, duration } from '../../lib/text.js'

export function tips(S, { panel, SES, FEATS, GREY, MIN, lev, clock, date, predict, pg, PADL, placeHover }) {
  pg.tip = (e, own) => {
    const px = e ? panel.point(e, pg.chart).x : -1
    S.hoverX = px >= PADL && px <= S.W - 8 ? px : null
    placeHover()
    // the title of whichever task each feature was on at that minute — implementing it, reviewing it or fixing it
    const mh = S.hoverX == null ? null : S.V0 + (px - PADL) / S.PX,
      on = new Set()
    if (mh != null && mh <= S.EDGE)
      FEATS.forEach((f, i) => {
        const r = f.runs.find((r) => mh >= r.a && mh < r.b),
          t = r?.lane === 'walk' ? null : r?.disp.findLast((p) => p.t && p.a <= mh)?.t
        if (t) on.add(`${i}.${t}`)
      }) // between two agents, the task stays the one last picked up
    for (const t of S.taskEls) t.el.classList.toggle('on', on.has(t.k))
    if (S.hoverX == null) return own
    const m = S.V0 + (px - PADL) / S.PX,
      ahead = m > S.EDGE
    const row = (f, c, state, val = '') =>
      `<i style="background:${c}"></i><div class=fn>${esc(f.name)}</div><div class=fs>${state}</div><div class=fv>${val}</div>`
    let h = `<div class=tt>${clock(m)} <em>${date(m)}</em></div><div class=ts>${ahead ? `${duration(m - S.EDGE)} ahead of ${S.EDGE > S.NOW ? 'what is on record' : 'the playhead'} — expected, not known` : `${duration(Math.max(0, m - MIN(SES.a)))} into the session`}</div><div class=feats>`
    for (const f of FEATS) {
      if (f.b <= Math.min(m, S.EDGE)) {
        h += row(f, C.st.done, 'merged', clock(f.b))
        continue
      }
      if (f.a > S.EDGE) {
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
        const p = predict(f, S.EDGE),
          g = p.segs.find((g) => m >= g.a && m < g.b)
        h +=
          m >= p.end
            ? row(f, C.st.done, 'expected merged', `est. ${clock(p.end)}`)
            : row(f, g ? LANE[g.lane] : GREY, g ? `expected ${g.label}` : 'expected waiting')
      }
    }
    return h + '</div>' + (own ? `<div class=own>${own}</div>` : '')
  }
}
