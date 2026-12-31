// What is under the pointer on the spiral, told in a card.
import { card } from '../../lib/fleet.js'
import { TAU, under, lane } from '../../lib/tunnel.js'
import { esc } from '../../lib/text.js'

export function tips(S, { panel, date, clock, dur, KINDS, rate, gapCard, shares, pg, cv, SH }) {
  S.pointer = null

  S.HOVER = null // HOVER: the unit under the pointer, lit while the rest dim
  pg.tip = (e) => {
    S.pointer = e
    S.HOVER = null
    if (!e || !S.sc) return null
    const p = panel.point(e, cv),
      dx = p.x - S.CX,
      dy = p.y - S.CY,
      rad = Math.hypot(dx, dy)
    if (rad <= S.RC || rad >= S.RM) return null
    const u = under((Math.atan2(dx, -dy) + TAU) % TAU, rad, S.sc, S.cur.turn),
      t = u.t - S.OFF
    const inLane = (j, nl) => {
      const L = lane(j, nl)
      return Math.abs(u.f - L.mid) <= Math.max(L.half, 3 / Math.max(S.sc.r(u.n) - S.sc.r(u.n + 1), 1))
    }
    if (t > S.NOW) {
      for (const [fi, { f, p }] of (S.FC?.list ?? []).entries()) {
        if (!inLane(S.FCL.j + fi, S.FCL.nl)) continue
        const g = p.segs.find((g) => t >= g.a && t < g.b)
        if (g)
          return card(
            f.name,
            `expected · ${g.label}`,
            [
              ['from', `${date(Math.max(g.a, S.NOW))} · ${clock(Math.max(g.a, S.NOW))}`],
              ['about', dur(g.b - Math.max(g.a, S.NOW))],
              ['tasks left', g.tasks ?? ''],
              ['merge expected', `${date(p.end)} · ${clock(p.end)}`],
            ],
            g.label === 'build' && g.tasks == null
              ? 'No plan yet, so the build is as long as builds usually are.'
              : 'An estimate from features that landed earlier.',
          )
        if (p.after && t >= p.after[0] && t < p.after[1])
          return card(
            f.name,
            'expected · sign-off, fixes and the merge',
            [
              ['about', dur(p.after[1] - p.after[0])],
              ['merge expected', `${date(p.end)} · ${clock(p.end)}`],
            ],
            'Fix rounds and repeat walks cannot be known ahead; only how long this stretch usually takes.',
          )
      }
      return null
    }
    if (S.MODE === 'fill') {
      // a fill has no unit under the pointer: it names what was working at that moment, colour by colour
      const all = shares(t - 1 / 120, Math.min(t + 1 / 120, S.NOW), SH)
      if (all < 0.02) return gapCard(t)
      const rows = S.SHADES.map((k, i) => [k, SH[i]])
        .filter(([, v]) => v >= 0.05)
        .sort((p, n) => n[1] - p[1])
        .map(([k, v]) => [
          `<i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:7px;background:${k.c}"></i>${esc(k.name)}`,
          `${Math.round((v / all) * 100)}% · ${v >= 0.95 ? Math.round(v) : v.toFixed(1)} working`,
        ])
      return card(`${date(t)} · ${clock(t)}`, `${Math.max(1, Math.round(all))} working`, rows)
    }
    let hit = null
    for (const x of S.UNITS) {
      if (x.a > t) break
      if (t < x.b && inLane(x.band, x.nb)) {
        hit = x
        break
      }
    }
    // between arcs while others work: nothing to say; where nothing was working at all: the gap
    if (!hit) return gapCard(t)
    S.HOVER = hit
    const end = Math.min(hit.b, S.NOW),
      r = rate(hit, t, 2 / 60),
      kind = KINDS.find((k) => k.id === hit.kind).name
    return card(
      S.PROJECTS[hit.p],
      hit.k === 'agent' ? `${kind === 'other agent' ? 'agent' : kind + ' agent'}` : kind,
      [
        ['what', hit.what],
        ['feature', hit.feature],
        ['when', `${date(hit.a)} · ${clock(hit.a)} → ${clock(end)}`],
        ['ran', dur(end - hit.a)],
        ['model', hit.model],
        ['tool calls', hit.n],
        ['here', `${r >= 10 ? Math.round(r) : r.toFixed(1)} calls a minute`],
      ],
      hit.b > S.NOW ? 'Still working at this moment.' : '',
    )
  }

  // The records are read again when the monitor says they have changed (lib/api.js).
}
