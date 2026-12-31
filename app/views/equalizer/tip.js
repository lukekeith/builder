// What an agent, or a whole feature, is told as under the pointer.
import { card } from '../../lib/fleet.js'
import { rate, quiet, counts, inCall } from '../../lib/eq.js'
import { duration } from '../../lib/text.js'

export function tips(S, { A, BANDS, clock, stopped }) {
  const sec = (a) => (A + S.NOW * 60000 - a.a) / 1000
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
    const ms = A + S.NOW * 60000,
      halt = stopped(g, ms),
      on = g.list.filter((r) => r.state === 'on').length
    return card(
      g.f.name,
      `feature · ${halt ? halt.status : ms < g.f.a ? 'scheduled' : ms >= g.f.b ? 'merged' : on ? on + ' running' : 'between runs'}`,
      [...why(halt), ['Agents', g.list.length], ['Parks in all', g.f.parks || '']],
    )
  }
  function tip(a) {
    const halt = stopped(a, A + S.NOW * 60000),
      ms = A + S.NOW * 60000,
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

  return { sec, callName, span, featTip, tip }
}
