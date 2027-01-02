// What the card of a row says: all that the drawing leaves out. Words only — pointer.js puts it where the pointer is.
import { card } from '../../lib/fleet.js'
import { doing } from '../../lib/forecast.js'
import { kindName } from '../../lib/items.js'
import { LAG } from '../../lib/running.js'
import { durationMinutes } from '../../lib/text.js'
import { MINUTE } from '../../schema/units.js'

/** those at work at minute m; of the present it is only known how lately each of them wrote */
const outAt = (agents, m, now) => agents.filter(({ a, b }) => a <= m && m < (now ? b + LAG / MINUTE : b))
const agentsOut = (names) => [
  'agents out',
  names.length ? `${names.length} · ${[...new Set(names)].join(', ')}` : 'none',
]
const words = (...said) => said.filter(Boolean).join(' · ')

/** the task a feature is on at minute m, or was last */
function taskOf(f, m) {
  const run = f.runs.findLast((r) => r.a <= m),
    d = run?.lane === 'walk' ? null : run?.disp.findLast((x) => x.t && x.a <= m)
  if (!d) return null
  const n = /^T?(\d+)$/.exec(d.t)?.[1] // a run that is over says T4, one still going 4
  return words(n && f.size?.tasks ? `${n} of ${f.size.tasks}` : d.t, d.d)
}

function ofFeature({ climbed: f, state, a, ahead }, T, live) {
  if (!f || state === 'over') return []
  const at = (ms) => (ms - a) / MINUTE,
    m = at(T),
    { run, word } = doing(f, m, at(live)),
    out = outAt(run?.disp ?? [], m, live - T < MINUTE)
  const task = ['task', taskOf(f, m)]
  if (state === 'asks') return [['stands at', word], task]
  return [
    ['doing', out.at(-1)?.k ?? (run ? `${run.label} run` : word)],
    task,
    ['to the merge', ahead && `about ${durationMinutes((ahead.end - m) * MINUTE)}`],
    agentsOut(out.map((d) => d.k)),
  ]
}

function ofSession({ did, state }, T, live) {
  if (!did || state === 'over') return []
  const m = (T - did.A) / MINUTE,
    step = did.steps.findLast((s) => s.a <= m),
    agents = outAt(did.agents, m, live - T < MINUTE)
  return [
    [state === 'asks' ? 'last did' : 'doing', step && words(step.act, step.text || step.files?.join(', '))],
    ['task', did.asks.findLast((x) => x.a <= m)?.text],
    agentsOut(agents.map((x) => x.role ?? 'other')),
  ]
}

/**
 * a row as it was drawn at T (draw.js), in words → HTML. project: its name · picks: a click picks here · did: what a
 * session did, { A, steps, agents, asks } in minutes from A, or null until that is read
 */
export function cardOf(row, { T, live, project, picks }) {
  const { kind, state, a, till, mark, name } = row,
    over = state === 'over',
    long = over ? `took ${durationMinutes(till - a)}` : `${durationMinutes(T - a)} so far`
  return card(
    name,
    words(project, kindName[kind] ?? kind, long),
    [
      ...(over ? [[mark, `${durationMinutes(T - till)} ago`]] : []),
      ...(state === 'asks' ? [['needs you', `for ${durationMinutes(T - till)}`]] : []),
      ...(kind === 'feature' ? ofFeature(row, T, live) : ofSession(row, T, live)),
    ],
    picks && (row.fleet || row.item) ? 'Click: opens it in full' : '',
  )
}
