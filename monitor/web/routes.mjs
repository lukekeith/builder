// Everything that can be asked of the monitor, under /api: JSON, on this machine only. api.mjs answers by this list.
//
//   { method, path, about, run(ask), own?, aside? }
//     path    a part that starts with a colon is a name: ask.at.id
//     run     what it answers: a value (or JSON already written), or no(status, why), or made(value). A HEAD is a GET
//     own     only for a page of this monitor, not for any other site open in the browser: what is said to another
//     aside   it is not named when another method is turned away
//   ask: { db, projects, agents, fleets, dashboards, presets, at, q, body, states, … } db: the store · projects,
//     agents, fleets, dashboards, presets: its owners · q: what follows the ? · body: what was sent, for one that
//     changes something · transcripts: what reads a session in detail, null where there are none · ready: the
//     ready-made dashboards · the rest is what api() was given · num(key) a number of q's: undefined where there is
//     none, NaN where it is not one
import { detailIds, detailView } from '../reports/detail.mjs'
import { STATES } from './states.mjs'
import * as V from '../reports/views.mjs'
import { MEASURES, measureView } from '../reports/measures.mjs'
import { commitsBy } from '../reports/commits.mjs'
import { DAYS, daysView } from '../reports/shares.mjs'
import { commandOf } from '../fleets/waits.mjs'
import * as W from '../reports/work.mjs'
import { indexOf } from '../../app/schema/datasets.js'
import { PERIODS } from '../../app/schema/units.js'

export class Answer {
  constructor(status, data) {
    this.status = status
    this.data = data
  }
}
const no = (status, why, more = null) => new Answer(status, { error: why, ...more }),
  made = (data) => new Answer(201, data),
  OK = { ok: true }

const UNAPPROVED = 'that view is not approved for dashboards yet',
  PAGE = 'only from the dashboard or the catalog'
/** is every view of a layout sent whole one a panel can be given? */
const fits = (n, allowed) =>
  n?.split ? (n.parts ?? []).every((x) => fits(x, allowed)) : allowed(n?.m ?? n?.viz ?? 'empty')
/** settings a change brings that the view does not take: refused, each with its reason */
const misfits = ({ misfit }, viz, was, config) => {
  const fields = misfit?.refused(viz, was, config) ?? []
  return fields.length ? no(400, `${fields.map((f) => `${f.key}: ${f.why}`).join(' · ')}`, { fields }) : null
}

/**
 * the project asked for by its id or name; with none asked for, the one whose fleet ran last. null: there is no such
 * one
 */
const project = ({ db, q }) => W.projectOf(db, q.get('project'))
const one = (ask, answer) => {
  const p = project(ask)
  return p ? answer(p) : no(404, 'no such project')
}
/** the one asked for, or every project: answer(its id, or null) */
const some = (ask, answer) => (ask.q.get('project') ? one(ask, (p) => answer(p.id)) : answer(null))
const range = ({ num }) => {
  const from = num('from'),
    to = num('to')
  return Number.isNaN(from) || Number.isNaN(to) || (from != null && to != null && from > to)
    ? null
    : { from: from ?? 0, to: to ?? Date.now() }
}
const ids = (text) => (text ?? '').split(',').filter(Boolean).slice(0, 200)
/**
 * what a run did is read into the database by the transcript reader; one it has not read is read now, once: a
 * transcript that is gone stays as it is
 */
const readNow = ({ transcripts }, seen, list) => {
  if (!transcripts) return // the sample records: there is nothing to read them from
  for (const id of list)
    if (!seen.has(id) && seen.add(id)) {
      try {
        transcripts.detail(id)
      } catch {
        /* unreadable: what there is of it is still shown */
      }
    }
}

const DASHBOARDS = [
  {
    method: 'GET',
    path: '/api/dashboards',
    about: 'every dashboard, in the order of the tabs',
    run: ({ dashboards }) => dashboards.list(),
  },
  {
    method: 'POST',
    path: '/api/dashboards',
    about: 'a new one: { title, layout | from | blank }',
    run({ dashboards, body: b, allowed, misfit }) {
      if (b.layout && !fits(b.layout, allowed)) return no(400, UNAPPROVED)
      misfit?.tree(b.layout, 'a new dashboard')
      const d = dashboards.create({ title: b.title, from: b.from, tree: b.layout, blank: b.blank === true, by: b.by })
      return d ? made(d) : no(404, 'no dashboard to copy')
    },
  },
  {
    method: 'PATCH',
    path: '/api/dashboards',
    about: 'the order of the tabs: { order: [id, …] }',
    run: ({ dashboards, body }) =>
      dashboards.order(body.order) ?? no(400, 'order: the ids of the dashboards, first to last'),
  },
  {
    method: 'GET',
    path: '/api/dashboards/:id',
    about: 'one, with its panels',
    run: ({ dashboards, at }) => dashboards.get(at.id) ?? no(404, 'no such dashboard'),
  },
  ...['PATCH', 'POST'].map((method) => ({
    method,
    aside: method === 'POST',
    path: '/api/dashboards/:id',
    about: '{ title, layout, focus, rev | preset }',
    run({ dashboards, at, body, ready }) {
      // POST: a page on its way out can only send that
      // preset: a ready-made dashboard, by its id — its tree is ours, never the caller's
      const { tree, preset, ...rest } = body
      const picked = preset == null ? null : ready.find((g) => g.id === preset)
      if (preset != null && !picked) return no(404, 'no such ready-made dashboard')
      const r = dashboards.patch(
        at.id,
        picked ? { ...rest, tree: picked.layout, title: rest.title ?? picked.title } : rest,
      )
      return r === 'stale' ? no(409, 'the dashboard was changed elsewhere') : (r ?? no(404, 'no such dashboard'))
    },
  })),
  {
    method: 'DELETE',
    path: '/api/dashboards/:id',
    about: 'gone, unless it is the last',
    run({ dashboards, at }) {
      const r = dashboards.remove(at.id)
      return r === 'last' ? no(409, 'the last dashboard is kept') : r ? OK : no(404, 'no such dashboard')
    },
  },
  ...['PATCH', 'POST'].map((method) => ({
    method,
    aside: method === 'POST',
    path: '/api/panels/:id',
    about: '{ viz, title, config, picks, memory, tags, pin, fixed, bar, live }: any of them',
    run({ dashboards, at, body: b, allowed, misfit }) {
      const had = dashboards.panel(at.id)
      if (typeof b.viz === 'string' && /^[\w-]+$/.test(b.viz) && !allowed(b.viz) && had && had.viz !== b.viz)
        return no(400, UNAPPROVED) // the view a panel already has stays, approved or not
      const wrong = had && 'config' in b ? misfits({ misfit }, b.viz ?? had.viz, had.config, b.config) : null
      if (wrong) return wrong
      /** @type {any} */
      const r = dashboards.patchPanel(at.id, b)
      if (r?.viz && ('config' in b || 'viz' in b)) misfit?.panel(r.viz, r.config, `panel ${at.id}`)
      return r === 'bad' ? no(400, 'no such kind of view') : (r ?? no(404, 'no such panel'))
    },
  })),
]
const PRESETS = [
  {
    method: 'GET',
    path: '/api/presets',
    about: "a view's own presets, made on this machine: ?viz=",
    run: ({ presets, q }) => presets.list(q.get('viz')),
  },
  {
    method: 'POST',
    path: '/api/presets',
    own: PAGE,
    about: '{ viz, name, config, look, memory }',
    run(ask) {
      const { presets, body: b, vizzes, misfit } = ask
      if (!b || typeof b !== 'object') return no(400, 'a preset')
      if (!vizzes.some((v) => v.id === b.viz)) return no(400, 'no such view')
      return misfits(ask, b.viz, {}, b.config) ?? kept(presets.create(b), misfit, made)
    },
  },
  {
    method: 'PATCH',
    path: '/api/presets/:id',
    own: PAGE,
    about: 'any of the same',
    run(ask) {
      const { presets, at, body: b, misfit } = ask,
        had = presets.get(at.id)
      if (!b || typeof b !== 'object') return no(400, 'a preset')
      return (
        (had && 'config' in b ? misfits(ask, had.viz, had.config, b.config) : null) ??
        kept(presets.patch(at.id, b), misfit)
      )
    },
  },
  {
    method: 'DELETE',
    path: '/api/presets/:id',
    own: PAGE,
    about: 'gone; panels that took it keep what they have',
    run: ({ presets, at }) => (presets.remove(at.id) ? OK : no(404, 'no such preset')),
  },
]
/** a preset that was saved, or why it was not */
function kept(r, misfit, as = (x) => x) {
  if (r?.config) misfit?.panel(r.viz, r.config, `preset ${r.id}`)
  return !r ? no(404, 'no such preset') : r.why ? no(400, r.why) : as(r)
}
const WAITS = [
  {
    method: 'POST',
    path: '/api/waits',
    own: 'only from the dashboard',
    aside: true,
    about: '{ do: ignore | count | run, id, choice, message } — the one thing here that starts something',
    async run({ db, fleets, body: b, states, onState, launch }) {
      const id = String(b.id ?? '')
      if (b.do === 'ignore' || b.do === 'count') {
        const done = fleets.ignore(id, b.do === 'ignore')
        states.waits.stale()
        states.kpis.stale()
        if (done) onState('waits')
        return done ? OK : no(404, 'no such feature')
      }
      if (b.do !== 'run') return no(400, 'do: ignore, count or run')
      const c = commandOf(db, id, Number(b.choice), b.message)
      if (c.why) return no(409, c.why)
      await launch(c)
      return OK
    },
  },
]
const VIEWS = [
  // the shapes the views draw from (reports/)
  {
    method: 'GET',
    path: '/api/view/work',
    about: 'the work of every project: ?days=',
    run({ db, num, cached }) {
      const days = num('days') ?? 35
      return Number.isNaN(days) ? no(400, 'days') : cached(`work:${days}`, () => V.workView(db, { days }))
    },
  },
  {
    method: 'GET',
    path: '/api/view/measure',
    about: `what each run came to, by ten minutes: ?of=${MEASURES.join(' | ')}, ?days=`,
    run({ db, q, num, cached }) {
      const of = q.get('of') ?? '',
        days = num('days') ?? 35
      if (!MEASURES.includes(of)) return no(400, `of is one of ${MEASURES.join(', ')}`)
      return Number.isNaN(days) ? no(400, 'days') : cached(`measure:${of}:${days}`, () => measureView(db, of, { days }))
    },
  },
  {
    method: 'GET',
    path: '/api/view/days',
    about: `what each hour, day or week of a period came to, and whose: ?of=${DAYS.join(' | ')}, ?days=1 | 7 | 30 | 90, ?only= a project by its id, for what is its own`,
    async run({ db, q, num, cached }) {
      const of = q.get('of') ?? '',
        days = num('days') ?? 30
      if (!DAYS.includes(of)) return no(400, `of is one of ${DAYS.join(', ')}`)
      if (!PERIODS.some(([d]) => d === days)) return no(400, 'days is 1, 7, 30 or 90')
      const commits = of === 'commits' ? await commitsBy(db) : null
      const project = q.get('only') || null
      return cached(`days:${of}:${days}:${project ?? ''}`, () => daysView(db, of, { days, commits, project }))
    },
  },
  {
    method: 'GET',
    path: '/api/view/detail',
    about:
      'what a session, an agent run, a fleet run or a feature did, step by step: ?ids=<agent id>[,…], ?fleet=<fleet run id> or ?feature=<feature id>; &brief=1 for its latest steps alone',
    run(ask) {
      const { db, q, stepped } = ask,
        fleet = q.get('fleet'),
        feature = q.get('feature'),
        of = fleet ? { fleetRun: fleet } : feature ? { feature } : { ids: ids(q.get('ids')) }
      readNow(ask, stepped, detailIds(db, of))
      return (
        (fleet || feature || of.ids.length ? detailView(db, { ...of, brief: q.get('brief') === '1' }) : null) ??
        no(404, 'no such run')
      )
    },
  },
  {
    method: 'GET',
    path: '/api/view/session',
    about: 'one session or agent run over time, its work, the agents it sent, its spend: ?ids=<agent id>[,…]',
    run(ask) {
      const { db, q, detailed, cached } = ask,
        list = ids(q.get('ids'))
      readNow(
        ask,
        detailed,
        list.filter((id) => db.get('select 1 x from agent where id = ? and steps is null', id)),
      )
      const text = list.length ? cached(`session:${list.join()}`, () => V.sessionView(db, list)) : 'null'
      return text === 'null' ? no(404, 'no such session') : text
    },
  },
  {
    method: 'GET',
    path: '/api/view/selection',
    about: 'what is picked, as one: ?of=fleet:<fleet run id>&of=agents:<agent id>[,…]',
    run({ db, q, cached }) {
      const of = q.getAll('of').slice(0, 20),
        picks = of.map((o) => {
          const i = o.indexOf(':'),
            kind = o.slice(0, i),
            id = o.slice(i + 1)
          return kind === 'fleet' && id ? { kind, id } : kind === 'agents' && id ? { kind, ids: ids(id) } : null
        })
      if (!picks.length || picks.includes(null)) return no(400, 'of is fleet:<id> or agents:<id>[,<id>…]')
      const text = cached(`selection:${of.join('|')}`, () => V.selectionView(db, picks))
      return text === 'null' ? no(404, 'nothing of it is on record') : text
    },
  },
  ...Object.entries({
    fleet: (db, p, machine) => V.fleetView(db, p, undefined, machine),
    activity: (db, p) => V.activityView(db, p),
    spend: (db, p) => V.spendView(db, p),
  }).map(([name, make]) => ({
    method: 'GET',
    path: `/api/view/${name}`,
    about: `the ${name} of a project: ?project=, * for every one together`,
    run(ask) {
      const { db, projects, q, cached } = ask,
        p = q.get('project') === W.ALL.id ? W.ALL : project(ask)
      return p
        ? cached(`${name}:${p.id}`, () => make(db, p, projects.known))
        : no(404, q.get('project') ? 'no such project' : 'no fleet on record yet')
    },
  })),
]
const RECORDS = [
  // what is on record, as it is kept (reports/work.mjs)
  {
    method: 'GET',
    path: '/api/vizzes',
    about: 'the views there are, and what can be set on each',
    run: ({ vizzes }) => vizzes,
  },
  {
    method: 'GET',
    path: '/api/datasets',
    about: 'what there is to show: each dataset, the forms it comes in, and the charts that can show it',
    run: () => indexOf(),
  },
  {
    method: 'GET',
    path: '/api/projects',
    about: 'every project, busiest first',
    run: ({ db, projects }) => W.projects(db, projects.known),
  },
  {
    method: 'GET',
    path: '/api/focus',
    about:
      'the project a dashboard looks at when none has been picked; running: the fleet run going now, which it moves to if it has not shown it yet',
    run({ db }) {
      const p = W.projectOf(db, null),
        r = W.running(db)
      return {
        project: p?.id ?? null,
        name: p?.name ?? null,
        running: r && { id: r.id, project: r.project_id, a: r.a },
      }
    },
  },
  {
    method: 'GET',
    path: '/api/changes',
    about: 'the change log after a number: ?since=<seq>&topics=a,b',
    run({ db, q, num }) {
      const since = num('since')
      if (since == null || Number.isNaN(since)) return no(400, 'since=<seq>')
      return db.cutOff(since)
        ? { seq: db.lastSeq(), reset: true, changes: [] }
        : { seq: db.lastSeq(), changes: db.changesSince(since, q.get('topics')?.split(',') ?? null) }
    },
  },
  {
    method: 'GET',
    path: '/api/work',
    about: 'fleet runs and the agents that worked, in a stretch of time: ?from&to&project&kind',
    run(ask) {
      const r = range(ask),
        kind = ask.q.get('kind')
      if (!r) return no(400, 'from and to are times in ms, from before to')
      return some(ask, (id) =>
        kind && !['session', 'run', 'agent'].includes(kind)
          ? no(400, 'kind is session, run or agent')
          : W.workIn(ask.db, { ...r, project: id, kind }),
      )
    },
  },
  {
    method: 'GET',
    path: '/api/fleet-runs',
    about: 'every fleet run: ?project=',
    run: (ask) => some(ask, (id) => W.fleetRuns(ask.db, id)),
  },
  {
    method: 'GET',
    path: '/api/fleet-runs/:name',
    about: 'one, with everything in it',
    run: ({ db, at }) => W.fleetRun(db, at.name) ?? no(404, 'no such fleet run'),
  },
  {
    method: 'GET',
    path: '/api/fleet-runs/:name/agents',
    about: 'its agents, with their tool calls',
    run: ({ db, at }) => W.fleetRunAgents(db, at.name) ?? no(404, 'no such fleet run'),
  },
  {
    method: 'GET',
    path: '/api/activity',
    about: 'agents working per bin, by project and kind: ?from&to&bin&project',
    run(ask) {
      const r = range(ask),
        bin = ask.num('bin') ?? 3600000
      if (!r || Number.isNaN(bin) || bin < 60000) return no(400, 'from, to and bin (at least a minute) in ms')
      if ((r.to - r.from) / bin > 20000) return no(400, 'too many bins')
      return some(ask, (id) => W.activity(ask.db, { ...r, bin, project: id }))
    },
  },
  {
    method: 'GET',
    path: '/api/spend',
    about: 'what each kind of agent cost: ?project=',
    run: (ask) => one(ask, (p) => V.spendView(ask.db, p)),
  },
  {
    method: 'GET',
    path: '/api/estimates',
    about: 'how long each stage usually takes, from what landed before a moment: ?project&before',
    run(ask) {
      const before = ask.num('before')
      return Number.isNaN(before) ? no(400, 'before') : one(ask, (p) => W.estimates(ask.db, p, before))
    },
  },
]
/** what is also sent as it changes (web/states.mjs) */
const SENT = Object.entries(STATES).map(([topic, s]) => ({
  method: 'GET',
  path: s.path,
  about: s.about,
  run: ({ states }) => states[topic].make(),
}))

/** @type {{ method: string, path: string, about: string, run(ask: any): any, own?: string, aside?: boolean }[]} */
export const ROUTES = [...DASHBOARDS, ...PRESETS, ...SENT, ...WAITS, ...VIEWS, ...RECORDS]
