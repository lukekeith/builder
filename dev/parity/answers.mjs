#!/usr/bin/env node
// Everything the monitor can be asked, asked of both sides in one order: status, headers that matter and every byte of
// the answer. What is refused now and was not (a setting that does not fit its view) is asked last, and named.
// With --against, the base is that commit instead of the one before the restructure of 2026-12-30: every answer is
// equal to the byte, the routes the old base had not are asked too, and what each side's socket sends is compared.
//   node dev/parity/answers.mjs [--against <commit>] [--show]
import { address, kept, sent } from './ids.mjs'
import { heardAlike } from './heard.mjs'
import { seed, start } from './serve.mjs'
import { AGAINST } from './trees.mjs'

seed()
const [pin, next] = await Promise.all([start('pin'), start('next')])
const boards = await pin.get('/api/dashboards'),
  board = await pin.get(`/api/dashboards/${boards[0].id}`),
  panels = Object.values(board.panels),
  panel = panels[0].id
const project = (await pin.get('/api/projects'))[0].id,
  runs = await pin.get('/api/fleet-runs'),
  run = runs[0].id,
  e = encodeURIComponent
const work = await pin.get('/api/work'),
  agent = work.agents.find((a) => a.kind === 'session').id,
  agents = work.agents.slice(0, 3).map((a) => a.id)
const waiting = await pin.get('/api/waits'),
  viz = panels.find((p) => p.viz !== 'empty').viz
const day = 864e5,
  t = pin.now()
const READ = [
  '/api/dashboards',
  '/api/dashboards/',
  `/api/dashboards/${board.id}`,
  '/api/dashboards/nothing',
  '/api/dashboards/a/b',
  '/api/panels/nothing',
  `/api/panels/${panel}`,
  '/api/presets',
  `/api/presets?viz=${viz}`,
  '/api/presets/x',
  '/api/waits',
  '/api/problems',
  '/api',
  '/api/',
  '/api/nothing',
  '/apix',
  '/api/vizzes',
  '/api/sessions',
  '/api/projects',
  '/api/focus',
  '/api/kpis',
  '/api/kpis/now',
  '/api/kpis/focus',
  '/api/kpis/agents',
  '/api/tokens',
  '/api/tokens/now',
  '/api/changes',
  '/api/changes?since=x',
  '/api/changes?since=0',
  '/api/changes?since=10&topics=work,project:1',
  '/api/view/work',
  '/api/view/work?days=7',
  '/api/view/work?days=x',
  '/api/view/detail',
  `/api/view/detail?ids=${e(agent)}`,
  `/api/view/detail?ids=${agents.map(e)}`,
  `/api/view/detail?fleet=${e(run)}`,
  '/api/view/detail?ids=nothing',
  '/api/view/session',
  `/api/view/session?ids=${e(agent)}`,
  `/api/view/session?ids=${agents.map(e)}`,
  '/api/view/session?ids=nothing',
  '/api/view/selection',
  '/api/view/selection?of=x',
  `/api/view/selection?of=fleet:${e(run)}`,
  `/api/view/selection?of=agents:${agents.map(e)}&of=fleet:${e(run)}`,
  '/api/view/selection?of=fleet:nothing',
  '/api/view/other',
  ...['fleet', 'activity', 'spend'].flatMap((x) => [
    `/api/view/${x}`,
    `/api/view/${x}?project=${project}`,
    `/api/view/${x}?project=*`,
    `/api/view/${x}?project=nothing`,
  ]),
  '/api/work',
  `/api/work?from=${t - 7 * day}&to=${t}`,
  '/api/work?from=x',
  '/api/work?from=5&to=2',
  `/api/work?project=${project}&kind=agent`,
  '/api/work?kind=other',
  '/api/work?project=nothing',
  '/api/fleet-runs',
  `/api/fleet-runs?project=${project}`,
  '/api/fleet-runs?project=nothing',
  `/api/fleet-runs/${e(run)}`,
  `/api/fleet-runs/${e(run)}/agents`,
  '/api/fleet-runs/nothing',
  '/api/fleet-runs/nothing/agents',
  '/api/fleet-runs/%E0%A4%A',
  '/api/activity',
  `/api/activity?from=${t - 7 * day}&to=${t}`,
  `/api/activity?from=${t - 7 * day}&to=${t}&project=${project}&bin=60000`,
  '/api/activity?bin=5',
  '/api/activity?bin=x',
  `/api/activity?from=${t - day}&to=${t}&project=nothing`,
  '/api/spend',
  `/api/spend?project=${project}`,
  '/api/spend?project=nothing',
  '/api/estimates',
  `/api/estimates?project=${project}&before=${t}`,
  '/api/estimates?before=x',
  '/api/estimates?project=nothing',
]
if (AGAINST) {
  // the kinds each takes are read from the base: it names them when it is asked for none
  const kinds = async (path) =>
    (await (await fetch(pin.url + path)).json()).error.replace('of is one of ', '').split(', ')
  const added = ['/api/kpis/hours', '/api/datasets', '/api/tests']
  for (const path of ['/api/view/measure', '/api/view/days']) {
    added.push(path)
    for (const of of [...(await kinds(path)), 'x'])
      added.push(`${path}?of=${of}`, ...['1', '7', '30', '90', '2', 'x'].map((d) => `${path}?of=${of}&days=${d}`))
  }
  READ.push(...added, ...added.map((p) => `/sample${p}`))
}
const own = 'its own page',
  tree = { split: 'row', parts: [{ m: viz, params: {} }, { m: 'empty' }] }
const WRITE = [
  ...[
    '/api/dashboards',
    `/api/dashboards/${board.id}`,
    `/api/panels/${panel}`,
    '/api/presets',
    '/api/presets/x',
    '/api/waits',
    '/api/projects',
    '/api/kpis',
    '/api/nothing',
    `/api/fleet-runs/${e(run)}`,
  ].flatMap((p) => [
    ['PUT', p],
    ['OPTIONS', p],
    ['HEAD', p],
    ['DELETE', p === `/api/dashboards/${board.id}` ? '/api/dashboards/nothing' : p],
  ]),
  ['POST', '/api/dashboards', { title: 'Made', layout: tree }],
  ['POST', '/api/dashboards', { blank: true }],
  ['POST', '/api/dashboards', { from: board.id }],
  ['POST', '/api/dashboards', { from: 'nothing' }],
  ['POST', '/api/dashboards', { layout: { m: '99-nothing' } }],
  ['POST', '/api/dashboards', { layout: { split: 'row', parts: [{ m: '26-focus' }] } }],
  ['POST', '/api/dashboards', 'not JSON'],
  ['POST', '/api/dashboards'],
  ['PATCH', '/api/dashboards', { order: boards.map((b) => b.id).reverse() }],
  ['PATCH', '/api/dashboards', { order: 'x' }],
  ['PATCH', '/api/dashboards', {}],
  ['PATCH', `/api/dashboards/${board.id}`, { title: 'Named' }],
  ['PATCH', `/api/dashboards/${board.id}`, { title: 'Named', rev: 1 }],
  ['POST', `/api/dashboards/${board.id}`, { focus: { project } }],
  ['PATCH', `/api/dashboards/${board.id}`, { preset: 'nothing' }],
  ['PATCH', '/api/dashboards/nothing', { title: 'x' }],
  ['PATCH', `/api/dashboards/${board.id}`, 'not JSON'],
  ['GET', `/api/dashboards/${board.id}`],
  ['PATCH', `/api/panels/${panel}`, { title: 'Titled', config: panels[0].config }],
  ['POST', `/api/panels/${panel}`, { live: false, pin: project }],
  ['PATCH', `/api/panels/${panel}`, { bar: 'side' }],
  ['PATCH', `/api/panels/${panel}`, { viz: '26-focus' }],
  ['PATCH', `/api/panels/${panel}`, { viz: '../x' }],
  ['PATCH', `/api/panels/${panel}`, { viz: 7 }],
  ['PATCH', `/api/panels/${panel}`, { viz: '99-nothing' }],
  ['PATCH', '/api/panels/nothing', { title: 'x' }],
  [
    'PATCH',
    `/api/panels/${panel}`,
    { viz: '28-tokens', config: { by: 'model', other: 'kept' }, memory: { a: 1 }, tags: null },
  ],
  ['PATCH', `/api/panels/${panel}`, 'not JSON'],
  ['POST', '/api/presets', { viz: '28-tokens', name: 'Mine', config: { by: 'model' } }], // not from a page of its own
  [
    'POST',
    '/api/presets',
    { viz: '28-tokens', name: ' My  own ', config: { by: 'model' }, look: { bar: 'top' }, memory: { a: 1 } },
    own,
  ],
  ['POST', '/api/presets', { viz: '28-tokens', name: 'my own' }, own],
  ['POST', '/api/presets', { viz: '28-tokens', name: '' }, own],
  ['POST', '/api/presets', { viz: 'nothing', name: 'x' }, own],
  ['POST', '/api/presets', { viz: '28-tokens', name: 'x', config: [] }, own],
  ['POST', '/api/presets', { viz: '28-tokens', name: 'x', look: 7 }, own],
  ['POST', '/api/presets', 'null', own],
  ['GET', '/api/presets?viz=28-tokens'],
  ['PATCH', '/api/presets/$made', { name: 'Again', config: { by: 'project' } }, own],
  ['PATCH', '/api/presets/$made', { config: 7 }, own],
  ['PATCH', '/api/presets/nothing', { name: 'x' }, own],
  ['DELETE', '/api/presets/$made'],
  ['DELETE', '/api/presets/$made', undefined, own],
  ['DELETE', '/api/presets/$made', undefined, own],
  ['POST', '/api/waits', { do: 'ignore', id: waiting.open?.[0]?.id ?? 'x' }],
  ['POST', '/api/waits', { do: 'ignore', id: waiting.open?.[0]?.id ?? 'x' }, own],
  ['POST', '/api/waits', { do: 'count', id: waiting.open?.[0]?.id ?? 'x' }, own],
  ['POST', '/api/waits', { do: 'ignore', id: 'nothing' }, own],
  ['POST', '/api/waits', { do: 'other' }, own],
  ['POST', '/api/waits', { do: 'run', id: 'nothing', choice: 0 }, own],
  ['GET', '/api/waits'],
  ['DELETE', `/api/dashboards/${board.id}`],
  ['GET', '/api/dashboards'],
  ['GET', '/sample/api/kpis'],
  ['GET', '/sample/api/nothing'],
  ['POST', '/sample/api/kpis'],
]
/** what the socket can be subscribed to beside the KPIs, a project and a dashboard (monitor/live.mjs) */
const TOPICS = [
  'kpis:now',
  'kpis:focus',
  'kpis:hours',
  'kpis:agents',
  'tokens',
  'tokens:now',
  'tests:now',
  'sessions:now',
  'waits',
  'problems',
]
const asked = [...READ.map((p) => ['GET', p]), ...WRITE],
  made = { pin: 'x', next: 'x' }
async function ask(side, [method, path, body, from]) {
  const now = side.side === 'next' || AGAINST,
    to = path.replace('$made', made[side.side]),
    said = body === undefined || typeof body === 'string' ? body : JSON.stringify(body)
  const r = await fetch(side.url + (now ? address(to) : to), {
    method,
    headers: {
      ...(body !== undefined || from ? { 'content-type': 'application/json' } : {}),
      ...(from ? { origin: side.url } : {}),
    },
    body: now && said ? sent(said) : said,
  })
  const text = now ? kept(await r.text()) : await r.text()
  if (path === '/api/presets' && r.status === 201) made[side.side] = JSON.parse(text).id
  return `${r.status} ${r.headers.get('content-type')} ${r.headers.get('cache-control')} ${text}`
}
/** the sample machine is made at random */
/** the views: nine are gone, an option says more of itself than it did, and there are some the pin has never had */
const list = (a) => JSON.parse(a.slice(a.indexOf('['))),
  both = (a, b) => list(b).filter((v) => list(a).some((w) => w.id === v.id)),
  seen = (views) =>
    JSON.stringify(
      views.map(({ options, name: _, ...v }) => ({
        ...v,
        keys: options.map((o) => [o.key, o.title, o.values, o.names]),
      })),
    )
const same = (a, b, path) =>
  a === b ||
  (!AGAINST &&
    ((path === '/api/vizzes' && seen(list(a)) === seen(both(a, b))) ||
      (path.startsWith('/sample/') && a.slice(0, 60) === b.slice(0, 60))))
/**
 * what each side's socket sends: on subscribing to each topic, after records are added, and as time passes. Each side
 * is started anew, so nothing the questions above set going is still on its way. Answers how many topics differ.
 */
async function sockets() {
  const sides = await Promise.all(['pin', 'next'].map((s) => start(s, { own: `heard-${s}` })))
  const [{ id: project }] = await sides[0].get('/api/projects'),
    [{ id: dashboard }] = await sides[0].get('/api/dashboards')
  let last = performance.now()
  /** until neither has spoken for a second */
  const quiet = async () => {
    const from = performance.now()
    while (performance.now() - Math.max(last, from) < 1000) {
      if (performance.now() - from > 30000) throw new Error('a socket does not stop speaking')
      await new Promise((yes) => setTimeout(yes, 50))
    }
  }
  await quiet() // what a monitor does on starting is done
  const heard = await Promise.all(
    sides.map(async (side) => {
      const socket = new WebSocket(`${side.url.replace('http', 'ws')}/api/live`),
        messages = []
      socket.onmessage = ({ data }) => {
        messages.push(JSON.parse(data))
        last = performance.now()
      }
      await new Promise((yes, no) => {
        socket.onopen = yes
        socket.onerror = () => no(new Error(`${side.side}: no socket`))
      })
      return { socket, messages }
    }),
  )
  const subscribe = (topics) => heard.forEach(({ socket }) => socket.send(JSON.stringify({ sub: topics })))
  // the KPIs first: where time went is counted from the present until they have been asked for
  subscribe(['kpis'])
  await quiet()
  subscribe(['work', `project:${project}`, `dashboard:${dashboard}`, ...TOPICS])
  await quiet()
  await Promise.all(sides.map((s) => s.tick(6000)))
  await quiet()
  const at = sides[0].now(),
    feature = `${project}/gift-wrap`
  await Promise.all(
    sides.map((s) =>
      s.put(
        ['feature', { id: feature, project_id: project, name: 'gift-wrap', open: 1, picked_up: at }],
        ['run', { id: `${feature}#build#1`, feature_id: feature, project_id: project, n: 1, lane: 'build', stage: 'build', a: at, open: 1 }], // prettier-ignore
        ['stop', { id: `${feature}#stop`, project_id: project, feature: 'gift-wrap', at, status: 'parked', why: 'a product decision is open', next: 'rule on it, then resume' }], // prettier-ignore
      ),
    ),
  )
  await quiet()
  await Promise.all(sides.map((s) => s.tick(61000)))
  await quiet()
  const [was, is] = heard.map((h) => h.messages),
    differ = heardAlike(was, is)
  for (const topic of differ) {
    const [a, b] = [was, is].map((m) => JSON.stringify(m.filter((x) => (x.topic ?? 'hello') === topic)))
    let i = 0
    while (a[i] === b[i]) i++
    const near = (text) => text.slice(Math.max(0, i - 40), i + 80)
    console.log(`DIFFERS  socket ${topic}\n    was ${near(a)}\n    is  ${near(b)}`)
  }
  console.log(`${was.length} messages on the socket, ${differ.length} topics heard otherwise`)
  if (process.argv.includes('--show'))
    for (const [t, m] of Map.groupBy(was, (x) => x.topic ?? 'hello')) console.log(`socket ${t}: ${m.length}`)
  for (const { socket } of heard) socket.close()
  await Promise.all(sides.map((s) => s.stop()))
  return differ.length
}
let bad = 0
for (const q of asked) {
  const [a, b] = await Promise.all([ask(pin, q), ask(next, q)])
  if (process.argv.includes('--show')) console.log(`${q[0]} ${q[1]} → ${a.slice(0, 110)}`)
  if (!same(a, b, q[1])) {
    bad++
    let i = 0
    while (a[i] === b[i]) i++
    console.log(
      `DIFFERS  ${q[0]} ${q[1]} ${q[2] ? JSON.stringify(q[2]).slice(0, 80) : ''}\n    was ${a.slice(Math.max(0, i - 40), i + 80)}\n    is  ${b.slice(Math.max(0, i - 40), i + 80)}`,
    )
  }
}
console.log(`${asked.length} questions, ${bad} answered otherwise`)
await Promise.all([pin.stop(), next.stop()])
if (AGAINST) bad += await sockets()
process.exit(bad ? 1 : 0)
