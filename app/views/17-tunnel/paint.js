// One frame of the spiral: its turns, what was done on them, the hours round it and what is to come.
import { C } from '../../lib/colors.js'
import { TAU, scale } from '../../lib/tunnel.js'

export function painter(
  S,
  {
    GREY,
    BG,
    at,
    date,
    ampm,
    SESS,
    WOFF,
    WEEKDAY,
    marksOf,
    lineOf,
    ctx,
    rgba,
    seen,
    turns,
    point,
    arc,
    flushArcs,
    soak,
    ribbon,
    flood,
    text,
    PLATE,
    pill,
    hand,
  },
) {
  /** the whole picture for the view in `cur`, at a strength of alpha */
  function paint(T, alpha) {
    S.sc = scale(S.cur, S.RC, S.RM)
    S.OFF = S.cur.turn === 168 ? WOFF : 0
    const turn = S.cur.turn,
      sNow = (T + S.OFF) / turn,
      n0 = Math.floor(sNow),
      thNow = (sNow - n0) * TAU,
      small = Math.min(S.W, S.H) < 220
    ctx.globalAlpha = alpha

    ctx.save()
    ctx.beginPath()
    ctx.arc(S.CX, S.CY, S.RM, 0, TAU)
    ctx.arc(S.CX, S.CY, S.RC, 0, TAU, true)
    ctx.clip()

    // the coil's own line: one turn for each hour, day or week — drawn firmly as far as now, faintly past it,
    // and fading in as it leaves the centre
    ctx.lineWidth = 1
    for (
      let s = Math.max(Math.floor((S.cur.min - 1) * 8) / 8, sNow - (S.cur.fly ? 2400 : 400)), e = S.cur.max + 0.2;
      s < e;
      s += 1 / 8
    ) {
      // in a flying view only the laps there is room for are lines
      const w = S.cur.fly ? lineOf(Math.floor(s + 1e-9), S.cur.fly, turn) : 1
      if (w < 0.02) {
        s = Math.floor(s + 1e-9) + 7 / 8
        continue
      }
      const r = S.sc.r(s + 1 / 16)
      if (r < S.RC * 0.8 || S.sc.r(s + 1 / 8) > S.RM + 1) continue
      ctx.beginPath()
      for (let i = 0; i <= 12; i++) {
        const x = s + i / 96,
          q = Math.max(S.sc.r(x), 0)
        ctx.lineTo(S.CX + Math.sin(x * TAU) * q, S.CY - Math.cos(x * TAU) * q)
      }
      const past = Math.max(0, Math.min(1, (sNow - s) * 8))
      ctx.strokeStyle = `rgba(232,236,242,${(0.1 + 0.2 * past) * Math.max(0, Math.min(1, (r - S.RC) / (S.RC * 0.7))) * w})`
      ctx.stroke()
    }

    // the record, up to now
    // Where laps are thin, a unit that runs for a lap or more is a whole ring. There can be thousands, so they are
    // not drawn one by one: each is added to a profile across the radius (soak), which is then laid down in one go.
    const fill = S.MODE === 'fill',
      later = [],
      // the band under the pointer: drawn last, at full strength, over the rest dimmed
      lit = !fill && S.HOVER && S.HOVER.a < T && seen(S.HOVER.a, S.HOVER.b) ? S.HOVER : null
    if (fill) flood(T, alpha)
    if (lit) ctx.globalAlpha = alpha * 0.28
    if (S.cur.fly && !fill) {
      const n = (Math.ceil(S.RM) + 2) * 4
      if (!S.ACC || S.ACC.length !== n) S.ACC = new Float32Array(n)
      else S.ACC.fill(0)
    }
    for (const u of S.UNITS) {
      if (fill || u.a >= T) break
      if (!seen(u.a, u.b) || u === lit) continue
      const done = S.cur.fly ? soak(u, T) : 0
      if (done < 2) later.push(u, done)
    }
    if (S.cur.fly && !fill) {
      const n = S.ACC.length / 4,
        g = ctx.createRadialGradient(S.CX, S.CY, 0, S.CX, S.CY, n)
      let on = false
      for (let i = 0; i < n; i++) {
        const a = S.ACC[i * 4 + 3]
        if (a < 0.004) {
          if (on) g.addColorStop((i + 0.5) / n, 'rgba(232,236,242,0)')
          on = false
          continue
        }
        if (!on && i) g.addColorStop((i - 0.5) / n, 'rgba(232,236,242,0)')
        on = true
        g.addColorStop(
          (i + 0.5) / n,
          `rgba(${Math.round(S.ACC[i * 4] / a)},${Math.round(S.ACC[i * 4 + 1] / a)},${Math.round(S.ACC[i * 4 + 2] / a)},${Math.min(1, a).toFixed(3)})`,
        )
      }
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(S.CX, S.CY, S.RM, 0, TAU)
      ctx.fill()
    }
    for (let i = 0; i < later.length; i += 2) ribbon(later[i], T, later[i].band, later[i].nb, later[i + 1] === 1)
    flushArcs()
    if (lit) {
      ctx.globalAlpha = alpha
      ribbon(lit, T, lit.band, lit.nb)
      flushArcs()
    }
    // what is still expected of the running fleet: thinner and grey, the build one piece per task once that is known
    if (S.FC)
      S.FC.list.forEach(({ p }, fi) => {
        for (const g of p.segs) {
          const a = Math.max(g.a, T),
            n = g.label === 'build' && g.tasks > 0 ? Math.min(Math.ceil(g.tasks), 40) : 1,
            len = (g.b - a) / n
          for (let i = 0; i < n; i++)
            arc(
              a + i * len + (i ? len * 0.06 : 0),
              a + (i + 1) * len - (i < n - 1 ? len * 0.06 : 0),
              S.FCL.j + fi,
              S.FCL.nl,
              rgba(GREY, g.cur ? 0.42 : 0.3),
              0.6,
            )
        }
        if (p.after) arc(p.after[0], p.after[1], S.FCL.j + fi, S.FCL.nl, rgba(GREY, 0.16), 0.6)
      })
    // merges, on the coil's outer line: the ones that happened, and the ones expected
    const dot = (t, fill) => {
      if (!seen(t, t)) return
      const [x, y] = point(t, 0.07),
        rad = Math.max(2.5, Math.min(5, (S.sc.r(turns(t)) - S.sc.r(turns(t) + 1)) * 0.14))
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, TAU)
      if (fill) {
        ctx.fillStyle = C.st.done
        ctx.fill()
        ctx.strokeStyle = BG
        ctx.lineWidth = 1.5
        ctx.stroke()
      } else {
        ctx.fillStyle = BG
        ctx.fill()
        ctx.strokeStyle = C.st.done
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }
    for (const s of SESS)
      if (s.a < T && seen(s.a, s.b)) for (const f of s.feats) if (f.b <= T && f.b >= 0) dot(f.b, true)
    if (S.FC) for (const { p } of S.FC.list) dot(p.end, false)

    // it sweeps round without a step: the coil carries it inward as it goes
    hand(T, thNow, turn, (t) => S.sc.r((t + S.OFF) / turn))

    // the name of each line, in a row to the left of the centre, as far as they fit
    const names = !small
    if (names) {
      // one band behind the whole row, so the names read against whatever passes under them
      const x1 = S.CX - S.RC - 6,
        band = ctx.createLinearGradient(x1 - 28, 0, x1, 0)
      band.addColorStop(0, rgba(BG, 0.5))
      band.addColorStop(1, rgba(BG, 0)) // the page's own background at half strength; it lets go before the centre
      ctx.fillStyle = rgba(BG, 0.5)
      ctx.fillRect(0, S.CY - 10, x1 - 28, 20)
      ctx.fillStyle = band
      ctx.fillRect(x1 - 28, S.CY - 10, 28, 20)
    }
    if (names && S.cur.fly) {
      // on the line itself, where it crosses that row; the lines of a coarser set are placed first, so they keep their
      // names
      const took = [],
        lo = Math.max(Math.floor(S.cur.min), Math.ceil(S.cur.max) - 2400)
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
      const sets = marksOf(turn)
      for (let lv = sets.length - 1; lv >= 0; lv--)
        for (let n = Math.ceil(S.cur.max / sets[lv]) * sets[lv]; n >= lo; n -= sets[lv]) {
          if (lv < sets.length - 1 && n % sets[lv + 1] === 0) continue
          const w = lineOf(n, S.cur.fly, turn),
            r = S.sc.r(n + 0.75)
          if (w < 0.05) break
          if (r < S.RC + 14 || r > S.RM) continue
          const name = at(n * turn - S.OFF).getHours() === 0 ? date(n * turn - S.OFF) : ampm(n * turn - S.OFF, false),
            half = ctx.measureText(name).width / 2 + PLATE,
            x = S.CX - r
          if (x - half < 44 || took.some(([a, b]) => x + half + 5 > a && x - half - 5 < b)) continue
          took.push([x - half, x + half])
          ctx.globalAlpha = alpha * w
          text(name, x, S.CY + 0.5, C.dim)
        }
      ctx.globalAlpha = alpha
    } else if (names) {
      let edge = S.CX - S.RC - 2
      for (let n = Math.ceil(S.cur.max); n >= Math.floor(S.cur.min); n--) {
        const ri = Math.max(S.sc.r(n + 1.75), S.RC),
          ro = Math.min(S.sc.r(n + 0.75), S.RM) // where turn n crosses that row
        if (ro - ri < 6) continue
        const h = n * turn - S.OFF,
          name = turn < 24 ? (at(h).getHours() === 0 ? date(h) : ampm(h, false)) : date(h)
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
        const w = ctx.measureText(name).width,
          x = S.CX - (ri + ro) / 2
        if (x + w / 2 + PLATE > edge - 3 || x - w / 2 < 50 || ro - ri < w + PLATE * 2 + 4) continue
        text(name, x, S.CY + 0.5, n === n0 ? C.text : C.dim)
        edge = x - w / 2 - PLATE
      }
    }
    ctx.restore()

    // the clock face, along the container's edge
    if (names) {
      const marks = turn === 168 ? 7 : turn === 24 ? 24 : turn === 6 ? 6 : 12,
        // a 12 h turn is a clock face; 6 h and 3 h turns count hours on from the ring's start
        every = turn === 168 || turn === 6 ? 1 : turn === 3 ? 4 : turn === 24 && Math.min(S.W, S.H) <= 440 ? 6 : 3
      for (let i = 0; i < marks; i++) {
        const th = (i / marks) * TAU,
          sx = Math.sin(th),
          cy = -Math.cos(th),
          big = i % every === 0
        const d = Math.min(
          Math.abs(sx) > 1e-9 ? S.W / 2 / Math.abs(sx) : Infinity,
          Math.abs(cy) > 1e-9 ? S.H / 2 / Math.abs(cy) : Infinity,
        ) // how far the edge is in this direction
        ctx.strokeStyle = `rgba(232,236,242,${big ? 0.55 : 0.25})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(S.CX + sx * d, S.CY + cy * d)
        ctx.lineTo(S.CX + sx * (d - (big ? 6 : 4)), S.CY + cy * (d - (big ? 6 : 4)))
        ctx.stroke()
        if (!big) continue
        const name =
          turn === 1
            ? ':' + String(i * 5).padStart(2, '0')
            : turn === 24
              ? String(i).padStart(2, '0') + ':00'
              : turn === 168
                ? WEEKDAY[i]
                : turn === 12
                  ? String(i || 12)
                  : `+${turn === 6 ? i : i / 4} h`
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
        const w = ctx.measureText(name).width,
          x = S.CX + sx * (d - 9 - (w / 2) * Math.abs(sx) - 7 * Math.abs(cy)),
          y = S.CY + cy * (d - 9 - (w / 2) * Math.abs(sx) - 7 * Math.abs(cy))
        pill(
          name,
          Math.max(w / 2 + PLATE + 3, Math.min(S.W - w / 2 - PLATE - 3, x)),
          Math.max(12, Math.min(S.H - 12, y)),
          C.dim,
        )
      }
    }

    ctx.globalAlpha = 1
  }

  return { paint }
}
