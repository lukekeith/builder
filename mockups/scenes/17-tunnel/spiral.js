// Where a moment is on the spiral, and how a stretch of time is drawn along it.
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { TAU, lane } from '../../lib/tunnel.js'

export function spiral(S, { panel, BIN, rate, colorOf, shares, WOFF, pg }) {
  // The view looks back over SPAN hours, and SPAN is continuous: the wheel zooms it, a shortcut sends it to its
  // length, and either way the view glides there (SPANNOW follows SPAN). Zooming changes one thing only — how far
  // from the centre a moment sits — and that at the same pace at every length:
  //   · While the lap stays as long as it is, no arc ever moves round: it only moves in or out. When the lap changes
  //     (auto, as the range passes two days; or a pick) the rings mean something else, so the old picture fades into
  //     the new.
  //   · A lap that starts on a round time is a line that can be shown: midnight, noon, 6 pm, each hour. Which ones
  //     are shown depends on room alone (lineOf): zooming in, lines fade in between the ones there; zooming out, the
  //     in-between ones fade away. A line that is shown is never moved or swapped. Their names sit on them, in a row
  //     to the left of the centre.
  //   · Where laps are too thin to draw a unit's own chart, it is drawn as a plain groove instead (groove()).
  const MARKS = [1, 3, 6, 12, 24, 48, 96, 192, 168, 336, 672],
    // hours between lines, each set holding the next · a set shows in full while no more than 24 of its lines fit, and
    // is gone by 36
    ROOM = [24, 36]
  const unit = (x) => Math.max(0, Math.min(1, x)),
    smooth = (x) => x * x * (3 - 2 * x)
  // the longer the stretch, the more the coil widens toward the viewer
  const widen = (h) => 1.3 + 0.4 * unit(Math.log(h / 8) / Math.log(3))
  /**
   * how strongly the lap that starts at hour n is drawn as a line when h hours are on screen, 0 to 1 — by the coarsest
   * set it belongs to
   */
  /** the sets of lines a lap of this many hours can show: the ones made of whole laps, each holding the next */
  const marksOf = (lap) =>
    MARKS.filter((v) => v % lap === 0 && (lap === 168 ? v % 168 === 0 : v < 168 || lap === 168)).map((v) => v / lap)
  const lineOf = (n, h, lap = 1) => {
    const m = marksOf(lap)
    return unit((ROOM[1] - h / (m[m.findLastIndex((v) => n % v === 0)] * lap)) / (ROOM[1] - ROOM[0]))
  }
  /**
   * the view of the last h hours at moment T, a lap `lap` hours long — held still at HELD for a replay, and then spread
   * more evenly
   */
  const flown = (T, h, lap = S.LAP) => {
    const B = (S.HELD ?? T) + (lap === 168 ? WOFF : 0)
    return {
      turn: lap,
      fly: h,
      max: (B + lap) / lap,
      min: (B - h) / lap,
      k: S.HELD == null ? widen(h) : Math.min(widen(h), 0.8),
    }
  }
  S.cur = null

  S.lastReal = performance.now()

  S.W = 0

  S.H = 0

  S.CX = 0

  S.CY = 0

  S.RC = 0

  S.RM = 0

  S.sc = null

  S.NOW = 0

  S.FC = null

  S.FCL = null
  const { el: cv, g: ctx } = canvas(pg.chart, {
    observe: panel.observe,
    onSize(w, h) {
      S.W = w
      S.H = h
      S.CX = S.W / 2
      S.CY = S.H / 2
      S.RM = Math.max(30, Math.hypot(S.W, S.H) / 2)
      // the outer edge is at the corners: the tunnel fills the container, whatever its shape
      S.RC = Math.max(16, Math.min(46, Math.min(S.W, S.H) * 0.085))
    },
  })

  const rgba = (hex, o) =>
    `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${o})`
  const seen = (a, b) => (b + S.OFF) / S.cur.turn > S.cur.min - 1 && (a + S.OFF) / S.cur.turn < S.cur.max + 1
  // Time winds inward as one unbroken coil: a moment's distance from the centre keeps changing as its angle does,
  // so nothing — the hand, an arc being drawn — ever steps from one ring to the next at the top.
  const turns = (t) => (t + S.OFF) / S.cur.turn
  /** where moment t sits, a share f of the way across the coil's thickness (0 its outer line, 1 its inner) */
  const point = (t, f) => {
    const s = turns(t),
      r = Math.max(S.sc.r(s + f), 0),
      th = s * TAU
    return [S.CX + Math.sin(th) * r, S.CY - Math.cos(th) * r, r]
  }
  /**
   * A stretch of time drawn along band j of nl. share(t) is how much of the band's thickness it fills at t, 0 to 1:
   * a constant for a plain arc, or the work a unit was doing, moment by moment, for a chart of its own.
   */
  function strip(a, b, j, nl, color, share, step = Infinity) {
    if (!(b > a) || !seen(a, b)) return
    const L = lane(j, nl),
      turn = S.cur.turn
    a = Math.max(a, (S.cur.min - 1.2) * turn - S.OFF)
    b = Math.min(b, (S.cur.max + 0.2) * turn - S.OFF) // only the part that can be on screen is walked
    if (!(b > a)) return
    const n = Math.max(1, Math.ceil((b - a) / Math.min(step, turn / 180))),
      out = [],
      inn = []
    // a hair short, so two arcs on one band stay two
    b -= Math.min((b - a) * 0.3, (1.5 / Math.max(point(b, L.mid)[2], 1) / TAU) * turn)
    for (let i = 0; i <= n; i++) {
      const t = a + ((b - a) * i) / n,
        s = turns(t),
        th = s * TAU,
        mid = Math.max(S.sc.r(s + L.mid), 0.5),
        w = Math.min(S.sc.r(s + L.mid - L.half * 0.9) - S.sc.r(s + L.mid + L.half * 0.9), 22)
      const half = Math.max(1.2, w * share(t)) / 2,
        x = Math.sin(th),
        y = -Math.cos(th)
      out.push(S.CX + x * (mid + half), S.CY + y * (mid + half))
      inn.push(S.CX + x * (mid - half), S.CY + y * (mid - half))
    }
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i <= n; i++) ctx.lineTo(out[i * 2], out[i * 2 + 1])
    for (let i = n; i >= 0; i--) ctx.lineTo(inn[i * 2], inn[i * 2 + 1])
    ctx.closePath()
    ctx.fill()
  }
  const arc = (a, b, j, nl, color, k = 1) => strip(a, b, j, nl, color, () => k)
  /**
   * a unit drawn as thick, moment by moment, as the work it was doing: the tool calls a minute it was making, against
   * the busiest any unit gets
   */
  S.ACC = null
  const ARCS = new Map()
  function flushArcs() {
    const base = ctx.globalAlpha
    for (const { color, lw, alpha, at } of ARCS.values()) {
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.globalAlpha = alpha
      ctx.beginPath()
      for (let i = 0; i < at.length; i += 3) {
        ctx.moveTo(S.CX + Math.cos(at[i + 1]) * at[i], S.CY + Math.sin(at[i + 1]) * at[i])
        ctx.arc(S.CX, S.CY, at[i], at[i + 1], at[i + 2])
      }
      ctx.stroke()
    }
    ARCS.clear()
    ctx.globalAlpha = base
  }
  const RGB = new Map(),
    rgbOf = (c) => {
      let v = RGB.get(c)
      if (!v) {
        v =
          c[0] === '#'
            ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
            : c
                .match(/[\d.]+/g)
                .slice(0, 3)
                .map(Number)
        RGB.set(c, v)
      }
      return v
    }
  /**
   * add a unit to the profile across the radius, if it is one that shows as a ring: 0 = it is not, 1 = its ring is in
   * and its chart is still to draw, 2 = all done
   */
  function soak(u, T) {
    const b = Math.min(u.b, T),
      sa = turns(u.a),
      sb = turns(b)
    if (sb - sa < 1) return 0
    const sm = (sa + sb) / 2,
      q = unit((S.sc.r(sm) - S.sc.r(sm + 1) - 5) / 3)
    if (q >= 1) return 0
    const L = lane(u.band, u.nb),
      wt = (1 - q) * Math.max(0.45, Math.min(1, L.half * 2)),
      [cr, cg, cb] = rgbOf(colorOf(u))
    let ra = S.sc.r(sa + L.mid),
      rb = S.sc.r(sb + L.mid)
    if (ra - rb < 1.2) {
      const m = (ra + rb) / 2
      ra = m + 0.6
      rb = m - 0.6
    }
    const n = S.ACC.length / 4
    for (let i = Math.max(0, Math.floor(rb)), e = Math.min(n - 1, Math.floor(ra)); i <= e; i++) {
      const w = wt * Math.max(0, Math.min(ra, i + 1) - Math.max(rb, i)),
        k = i * 4
      S.ACC[k] = S.ACC[k] * (1 - w) + cr * w
      S.ACC[k + 1] = S.ACC[k + 1] * (1 - w) + cg * w
      S.ACC[k + 2] = S.ACC[k + 2] * (1 - w) + cb * w
      S.ACC[k + 3] += w * (1 - S.ACC[k + 3])
    }
    return q > 0 ? 1 : 2
  }
  function ribbon(u, T, j, nl, ringed = false) {
    const b = Math.min(u.b, T),
      sm = turns((u.a + b) / 2),
      q = unit((S.sc.r(sm) - S.sc.r(sm + 1) - 5) / 3),
      base = ctx.globalAlpha // q: is a lap thick enough here to draw a chart in
    if (q < 1 && !ringed) {
      ctx.globalAlpha = base * (1 - q)
      groove(u.a, b, j, nl, colorOf(u))
    }
    if (q > 0) {
      const step = Math.max(BIN, S.cur.turn / 240),
        win = Math.max(step, 2 / 60)
      ctx.globalAlpha = base * q
      strip(u.a, b, j, nl, colorOf(u), (t) => 0.1 + 0.9 * Math.min(1, rate(u, t, win) / S.PEAK) ** 0.7, step)
    }
    ctx.globalAlpha = base
  }
  /**
   * a unit where laps are only a few pixels thick: a plain arc, or — once it runs for a lap or more — the ring it fills
   */
  function groove(a, b, j, nl, color) {
    if (!(b > a) || !seen(a, b)) return
    const L = lane(j, nl),
      sa = turns(a),
      sb = turns(b),
      ra = S.sc.r(sa + L.mid),
      rb = S.sc.r(sb + L.mid),
      r = Math.max((ra + rb) / 2, 0.5)
    if (ra < S.RC * 0.8 || rb > S.RM + 2) return
    const base = ctx.globalAlpha,
      laps = sb - sa
    ctx.strokeStyle = color
    ctx.beginPath()
    if (laps >= 1) {
      ctx.globalAlpha = base * Math.max(0.45, Math.min(1, L.half * 2))
      ctx.lineWidth = Math.max(1.2, ra - rb)
      ctx.arc(S.CX, S.CY, r, 0, TAU)
    } else {
      // short arcs come by the thousand: they are gathered by colour, width and strength, and each lot is stroked once
      // (flushArcs)
      const lw = Math.round(Math.max(1.2, (S.sc.r(sa) - S.sc.r(sa + 1)) * L.half * 1.2) * 2) / 2,
        key = `${color}|${lw}|${Math.round(base * 10)}`
      let lot = ARCS.get(key)
      if (!lot) ARCS.set(key, (lot = { color, lw, alpha: Math.round(base * 10) / 10, at: [] }))
      lot.at.push(r, sa * TAU - TAU / 4, Math.max(sb, sa + 1.5 / (TAU * r)) * TAU - TAU / 4)
      ctx.globalAlpha = base
      return
    }
    ctx.stroke()
    ctx.globalAlpha = base
  }
  /**
   * The record as a fill: wherever anything was working, the coil is filled across its thickness and shared out between
   * the colours by how many units of each were out. Where a lap is thick enough it is cut into short steps along time,
   * each a stack of the colours; where laps are thinner than that, a ring's worth of time is mixed into one colour,
   * as strong as the share of that time anything was working — the two fade into each other.
   */
  const SH = new Float64Array(16),
    STEPS = new Map(),
    LEVELS = 4
  function flood(T, alpha) {
    const turn = S.cur.turn,
      sNow = turns(T),
      K = S.SHADES.length
    const thick = (s) => S.sc.r(s) - S.sc.r(s + 1),
      cells = (w) => unit((w - 2) / 2) // how much of a lap this thick is drawn step by step
    // the rings, for laps too thin to cut up: one colour for each pixel of radius
    const n = Math.ceil(S.RM) + 2,
      g = ctx.createRadialGradient(S.CX, S.CY, 0, S.CX, S.CY, n)
    let on = false,
      any = false
    for (let i = Math.floor(S.RC * 0.8); i < n; i++) {
      const x = S.sc.s(i + 0.5),
        q = cells(thick(x - 1)),
        b = Math.min(x, sNow) * turn - S.OFF,
        a = (x - 1) * turn - S.OFF // the ring at this radius crosses one lap of time
      const all = q < 1 && b > a ? shares(a, b, SH) * ((b - a) / turn) : 0
      if (all < 0.004) {
        if (on) g.addColorStop((i + 0.5) / n, 'rgba(232,236,242,0)')
        on = false
        continue
      }
      if (!on && i) g.addColorStop((i - 0.5) / n, 'rgba(232,236,242,0)')
      on = any = true
      let cr = 0,
        cg = 0,
        cb = 0,
        sum = 0
      for (let k = 0; k < K; k++) {
        cr += S.SHADES[k].rgb[0] * SH[k]
        cg += S.SHADES[k].rgb[1] * SH[k]
        cb += S.SHADES[k].rgb[2] * SH[k]
        sum += SH[k]
      }
      g.addColorStop(
        (i + 0.5) / n,
        `rgba(${Math.round(cr / sum)},${Math.round(cg / sum)},${Math.round(cb / sum)},${((1 - q) * Math.min(1, all) ** 0.5).toFixed(3)})`,
      )
    }
    if (any) {
      ctx.globalAlpha = alpha
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(S.CX, S.CY, S.RM, 0, TAU)
      ctx.fill()
    }
    // the steps: lap by lap, each step a stack of the colours across the coil's thickness
    const lo = Math.max(Math.floor(S.cur.min - 1.2), Math.floor(S.sc.s(S.RM + 2)) - 1, Math.floor(-S.OFF / turn))
    for (let lap = lo, top = Math.floor(sNow); lap <= top; lap++) {
      const w = thick(lap + 0.5),
        q = cells(w)
      if (q <= 0 || S.sc.r(lap) < S.RC * 0.8) continue
      const rim = Math.min(0.08, 0.6 / w),
        // rim: a hair of room on either side, so one lap stays apart from the next
        per = Math.max(24, Math.min(360, turn * 120, Math.ceil((TAU * S.sc.r(lap + 0.5)) / 4)))
      for (let i = 0; i < per; i++) {
        const s0 = lap + i / per,
          s1 = Math.min(lap + (i + 1) / per, sNow)
        if (s1 <= s0) break
        const all = shares(s0 * turn - S.OFF, s1 * turn - S.OFF, SH)
        if (all < 0.02) continue
        const lv = Math.max(1, Math.round(Math.min(1, all) ** 0.5 * q * LEVELS)),
          a0 = s0 * TAU,
          a1 = s1 * TAU,
          x0 = Math.sin(a0),
          y0 = -Math.cos(a0),
          x1 = Math.sin(a1),
          y1 = -Math.cos(a1)
        let f = rim
        for (let k = 0; k < K; k++) {
          if (SH[k] <= 0) continue
          const f2 = f + (SH[k] / all) * (1 - 2 * rim),
            key = k * 8 + lv
          let path = STEPS.get(key)
          if (!path) STEPS.set(key, (path = new Path2D()))
          const ra = Math.max(S.sc.r(s0 + f), 0),
            rb = Math.max(S.sc.r(s1 + f), 0),
            rc = Math.max(S.sc.r(s1 + f2), 0),
            rd = Math.max(S.sc.r(s0 + f2), 0)
          path.moveTo(S.CX + x0 * ra, S.CY + y0 * ra)
          path.lineTo(S.CX + x1 * rb, S.CY + y1 * rb)
          path.lineTo(S.CX + x1 * rc, S.CY + y1 * rc)
          // left open: a fill closes each piece itself, and closePath gets slower with every piece on the path
          path.lineTo(S.CX + x0 * rd, S.CY + y0 * rd)
          f = f2
        }
      }
    }
    for (const [key, path] of STEPS) {
      ctx.globalAlpha = (alpha * (key % 8)) / LEVELS
      ctx.fillStyle = S.SHADES[key >> 3].c
      ctx.fill(path)
    }
    STEPS.clear()
    ctx.globalAlpha = alpha
  }

  return { smooth, marksOf, lineOf, flown, cv, ctx, rgba, seen, turns, point, arc, flushArcs, soak, ribbon, SH, flood }
}
