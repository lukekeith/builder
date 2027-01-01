// Dashboards, their panels and the presets, as a page asks for them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Store } from '../core/store.mjs'
import { api } from './api.mjs'
import { ownersOf } from './owners.mjs'
import { listed } from '../dashboards/approval.mjs'
import { misfits } from '../dashboards/misfits.mjs'
import { seeded, served, viz } from '../testing.mjs'

test('dashboards: a ready-made one is planted whole on a blank dashboard, by its id', async () => {
  const ready = {
    id: 'watch',
    title: 'Fleet watch',
    layout: {
      split: 'row',
      sizes: [0, 100],
      parts: [
        { m: viz('worklist'), params: { limit: '30d' }, title: 'Work', fixed: 320 },
        { m: viz('timeline'), params: { span: '30d', controls: 'none' }, bar: 'none' },
      ],
    },
  }
  const db = seeded(),
    owners = ownersOf(db),
    D = owners.dashboards,
    handle = api(owners, { presets: [ready] })
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://x'))).listen(0)
  const at = `http://127.0.0.1:${server.address().port}`,
    send = async (m, p, b) => {
      const r = await fetch(at + p, {
        method: m,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(b),
      })
      return { status: r.status, body: await r.json() }
    }
  try {
    const made = (await send('POST', '/api/dashboards', { blank: true })).body
    assert.deepEqual(made.layout, {})
    assert.equal((await send('PATCH', `/api/dashboards/${made.id}`, { preset: 'nope', rev: made.rev })).status, 404)
    // a tree of the caller's own is not taken: only a ready-made one, by its id
    await send('PATCH', `/api/dashboards/${made.id}`, { tree: ready.layout, rev: made.rev })
    assert.deepEqual(D.get(made.id).panels, {})
    const rev = D.get(made.id).rev
    assert.equal((await send('PATCH', `/api/dashboards/${made.id}`, { preset: 'watch', rev })).status, 200)
    const d = D.get(made.id),
      panels = Object.values(d.panels)
    assert.equal(d.title, 'Fleet watch')
    assert.deepEqual(panels.map((p) => p.viz).sort(), [viz('timeline'), viz('worklist')].sort())
    assert.deepEqual(
      d.layout.parts.map((p) => typeof p.panel),
      ['string', 'string'],
    )
    const work = panels.find((p) => p.viz === viz('worklist'))
    assert.deepEqual([work.title, work.fixed, work.bar, work.config], ['Work', 320, 'top', { limit: '30d' }])
    assert.equal(panels.find((p) => p.viz === viz('timeline')).bar, 'none')
  } finally {
    server.close()
    db.close?.()
  }
})

test('dashboards: made, copied, changed with a revision, and the last one is kept', async () => {
  const s = await served()
  try {
    const tree = {
      split: 'row',
      sizes: [30, 70],
      parts: [
        {
          m: viz('worklist'),
          params: { limit: '30d' },
          title: 'Work',
          fixed: 320,
          bar: 'bottom',
          memory: { kinds: ['fleet'] },
        },
        { m: viz('fleet-run'), params: { rows: 'auto' }, picks: { range: '3 h' } },
      ],
    }
    const made = (await s.send('POST', '/api/dashboards', { title: 'Watch', layout: tree })).body
    assert.deepEqual(
      [made.title, made.rev, made.layout.sizes, Object.keys(made.panels).length],
      ['Watch', 1, [30, 70], 2],
    )
    const [a, b] = made.layout.parts.map((p) => made.panels[p.panel])
    assert.deepEqual(
      [a.viz, a.config, a.title, a.fixed, a.bar, a.memory, b.viz, b.picks],
      [
        viz('worklist'),
        { limit: '30d' },
        'Work',
        320,
        'bottom',
        { kinds: ['fleet'] },
        viz('fleet-run'),
        { range: '3 h' },
      ],
    )
    // the Live button is there unless it is hidden, and a copy keeps it hidden
    assert.deepEqual([a.live, b.live], [true, true])
    assert.equal((await s.send('PATCH', `/api/panels/${a.id}`, { live: 0 })).body.live, false)
    const twin = (await s.send('POST', '/api/dashboards', { from: made.id })).body
    assert.deepEqual(
      Object.values(twin.panels)
        .map((p) => [p.viz, p.live])
        .sort(),
      [
        [viz('fleet-run'), true],
        [viz('worklist'), false],
      ],
    )
    await s.send('DELETE', `/api/dashboards/${twin.id}`)
    // a write made from the revision the page saw goes in; one made from an older revision is turned away
    const ok = await s.send('PATCH', `/api/dashboards/${made.id}`, {
      rev: made.rev,
      layout: { ...made.layout, sizes: [40, 60] },
      by: 'tab-1',
    })
    assert.deepEqual([ok.status, ok.body.rev], [200, 2])
    assert.equal((await s.send('PATCH', `/api/dashboards/${made.id}`, { rev: made.rev, title: 'Old' })).status, 409)
    assert.deepEqual((await s.get(`/api/dashboards/${made.id}`)).body.layout.sizes, [40, 60])
    // a line held to another line of the layout is kept with the layout; anything else given as a tie is dropped
    const laid = async () => (await s.get(`/api/dashboards/${made.id}`)).body
    assert.equal(
      (
        await s.send('PATCH', `/api/dashboards/${made.id}`, {
          rev: 2,
          layout: { ...(await laid()).layout, ties: ['1.0:2'] },
        })
      ).status,
      200,
    )
    assert.deepEqual((await laid()).layout.ties, ['1.0:2'])
    assert.equal(
      (
        await s.send('PATCH', `/api/dashboards/${made.id}`, {
          rev: 3,
          layout: { ...(await laid()).layout, ties: ['somewhere else'] },
        })
      ).status,
      200,
    )
    assert.equal('ties' in (await laid()).layout, false)
    // a panel: its viz and options, and pinning it to a project
    const p = (
      await s.send('PATCH', `/api/panels/${b.id}`, { viz: viz('tunnel'), config: { p: '3h' }, pin: 'p2', by: 'tab-1' })
    ).body
    assert.deepEqual([p.viz, p.config, p.pin, p.picks], [viz('tunnel'), { p: '3h' }, 'p2', { range: '3 h' }])
    assert.equal((await s.send('PATCH', `/api/panels/${b.id}`, { viz: '../etc' })).status, 400)
    assert.equal((await s.send('PATCH', '/api/panels/none', { title: 'x' })).status, 404)
    // a copy has panels of its own
    const copy = (await s.send('POST', '/api/dashboards', { from: made.id })).body
    assert.equal(copy.title, 'Watch copy')
    assert.equal(Object.keys(copy.panels).length, 2)
    assert.ok(!Object.keys(copy.panels).some((k) => k in made.panels))
    assert.equal(copy.panels[copy.layout.parts[1].panel].pin, 'p2')
    assert.deepEqual(
      (await s.get('/api/dashboards')).body.map((d) => d.title),
      ['Watch', 'Watch copy'],
    )
    // the tabs are put in another order, and stay in it; an id that is no dashboard's is passed over
    assert.deepEqual(
      (await s.send('PATCH', '/api/dashboards', { order: [copy.id, 'none', made.id] })).body.map((d) => d.title),
      ['Watch copy', 'Watch'],
    )
    assert.deepEqual(
      (await s.get('/api/dashboards')).body.map((d) => d.title),
      ['Watch copy', 'Watch'],
    )
    assert.equal((await s.send('PATCH', '/api/dashboards', { order: 'x' })).status, 400)
    await s.send('PATCH', '/api/dashboards', { order: [made.id] })
    assert.deepEqual(
      (await s.get('/api/dashboards')).body.map((d) => d.title),
      ['Watch', 'Watch copy'],
    )
    assert.equal((await s.send('DELETE', `/api/dashboards/${copy.id}`)).status, 200)
    assert.equal(s.db.get('select count(*) n from panel').n, 2)
    assert.equal((await s.send('DELETE', `/api/dashboards/${made.id}`)).status, 409) // the last one
    assert.equal((await s.send('POST', '/api/dashboards', { from: 'none' })).status, 404)
  } finally {
    s.close()
  }
})

test('a setting that does not fit is refused when it is new, and is no bar to any other change when it is not', async () => {
  const said = [],
    views = await listed(),
    db = new Store(':memory:'),
    handle = api(ownersOf(db), {
      vizzes: views,
      misfit: misfits(
        () => views,
        (t) => said.push(t),
      ),
    })
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://x')))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const here = `http://127.0.0.1:${server.address().port}`
  const send = async (method, path, body) => {
    const r = await fetch(here + path, {
      method,
      headers: { 'content-type': 'application/json', origin: here },
      body: JSON.stringify(body),
    })
    return { status: r.status, body: await r.json() }
  }
  try {
    const bad = { period: 'soon', by: 'model' },
      made = await send('POST', '/api/dashboards', { title: 'Old', layout: { m: viz('tokens'), params: bad } })
    assert.equal(made.status, 201)
    assert.equal(said.length, 1) // a whole dashboard is never refused: it is written down
    const at = `/api/panels/${Object.keys(made.body.panels)[0]}`,
      patch = (b) => send('PATCH', at, b),
      keys = (r) => [r.status, r.body.fields?.map((f) => f.key)]
    const named = await patch({ title: 'New', config: bad })
    assert.deepEqual([named.status, named.body.title, named.body.config], [200, 'New', bad])
    assert.deepEqual(keys(await patch({ config: { ...bad, by: 'nothing' } })), [400, ['by']])
    assert.deepEqual(keys(await patch({ config: { ...bad, period: 'later' } })), [400, ['period']])
    assert.deepEqual(keys(await patch({ config: { period: ['7'] } })), [400, ['period']])
    // a key it does not know is kept
    assert.equal((await patch({ config: { period: '7', elsewhere: 'x' } })).status, 200)
    // asked only when it is set against a target
    assert.deepEqual(keys(await patch({ config: { period: '7', target: 'a lot' } })), [200, undefined])
    // and that one was there
    assert.deepEqual(keys(await patch({ config: { period: '7', base: 'target', target: 'a lot' } })), [200, undefined])
    assert.deepEqual(keys(await patch({ config: { period: '7', base: 'target', target: 'very many' } })), [
      400,
      ['target'],
    ])
    // by the view it will have
    assert.deepEqual(keys(await patch({ viz: viz('timeline'), config: { span: 'long' } })), [400, ['span']])
    assert.equal((await patch({ picks: { period: 'soon' }, memory: { a: 1 } })).status, 200)
    assert.deepEqual(
      keys(await send('POST', '/api/presets', { viz: viz('tokens'), name: 'One', config: { by: 'nothing' } })),
      [400, ['by']],
    )
    const one = await send('POST', '/api/presets', { viz: viz('tokens'), name: 'One', config: { by: 'model' } })
    assert.equal(one.status, 201)
    assert.deepEqual(keys(await send('PATCH', `/api/presets/${one.body.id}`, { config: { by: 'nothing' } })), [
      400,
      ['by'],
    ])
    assert.equal((await send('PATCH', `/api/presets/${one.body.id}`, { name: 'Two' })).status, 200)
  } finally {
    server.close()
    db.close()
  }
})
test('only an approved view can be given to a panel; the one it already has stays', async () => {
  const said = [],
    views = await listed()
  const db = new Store(':memory:'),
    owners = ownersOf(db),
    D = owners.dashboards,
    handle = api(owners, {
      allowed: (v) => v === 'empty' || v === viz('fleet-run'),
      misfit: misfits(
        () => views,
        (t) => said.push(t),
      ),
    })
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://x')))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const send = async (method, path, body) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { status: r.status, body: await r.json() }
  }
  try {
    const old = D.create({ title: 'Old', tree: { m: viz('timeline'), params: {} } }),
      pid = Object.keys(old.panels)[0]
    const kept = await send('PATCH', `/api/panels/${pid}`, { viz: viz('timeline'), config: { span: '6h' } })
    assert.deepEqual([kept.status, kept.body.config, said], [200, { span: '6h' }, []])
    // it does not fit, and is not saved
    const odd = await send('PATCH', `/api/panels/${pid}`, { config: { span: 'long' } })
    assert.deepEqual([odd.status, odd.body.fields.map((f) => f.key), said.length], [400, ['span'], 0])
    assert.deepEqual(D.panel(pid).config, { span: '6h' })
    assert.equal((await send('PATCH', `/api/panels/${pid}`, { viz: viz('focus') })).status, 400)
    assert.equal((await send('PATCH', `/api/panels/${pid}`, { viz: viz('fleet-run') })).status, 200)
    assert.equal((await send('PATCH', `/api/panels/${pid}`, { viz: viz('timeline') })).status, 400)
    assert.equal(
      (
        await send('POST', '/api/dashboards', {
          layout: { split: 'row', parts: [{ m: viz('fleet-run') }, { m: viz('focus') }] },
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await send('POST', '/api/dashboards', {
          layout: { split: 'row', parts: [{ m: viz('fleet-run') }, { m: 'empty' }] },
        })
      ).status,
      201,
    )
  } finally {
    server.close()
    db.close()
  }
})
test('a dashboard added blank has no layout until one is designed; each panel of that layout starts empty', async () => {
  const s = await served()
  try {
    const made = (await s.send('POST', '/api/dashboards', { title: 'New dashboard', blank: true })).body
    assert.deepEqual([made.layout, made.panels, made.rev], [{}, {}, 1])
    // the layout the designer hands over: leaves with no panel yet
    const drawn = {
      split: 'row',
      sizes: [0, 75],
      parts: [{ fixed: 320 }, { split: 'col', sizes: [80, 20], parts: [{}, {}] }],
    } // the first held to 320 px
    assert.equal((await s.send('PATCH', `/api/dashboards/${made.id}`, { rev: made.rev, layout: drawn })).status, 200)
    const now = (await s.send('GET', `/api/dashboards/${made.id}`)).body
    assert.deepEqual(
      [now.layout.split, now.layout.sizes, now.layout.parts[1].sizes, now.panels[now.layout.parts[0].panel].fixed],
      ['row', [0, 75], [80, 20], 320],
    )
    const ids = [now.layout.parts[0].panel, ...now.layout.parts[1].parts.map((p) => p.panel)]
    assert.equal(new Set(ids).size, 3)
    assert.deepEqual(
      ids.map((id) => now.panels[id].viz),
      ['empty', 'empty', 'empty'],
    )
    // one panel alone is a layout too; and a layout written again keeps the panels it has
    const one = (await s.send('POST', '/api/dashboards', { blank: true })).body
    await s.send('PATCH', `/api/dashboards/${one.id}`, { rev: one.rev, layout: {} })
    assert.equal(Object.keys((await s.send('GET', `/api/dashboards/${one.id}`)).body.panels).length, 1)
    await s.send('PATCH', `/api/dashboards/${made.id}`, { layout: { ...now.layout, sizes: [30, 70] } })
    assert.deepEqual(
      Object.keys((await s.send('GET', `/api/dashboards/${made.id}`)).body.panels).sort(),
      [...ids].sort(),
    )
    // the layout edited again: one panel joined away, one cut in two, one freed from its fixed size — a panel still
    // there keeps its view, and the one the layout no longer holds is gone
    await s.send('PATCH', `/api/panels/${ids[1]}`, { viz: viz('fleet-run') })
    const again = {
      split: 'row',
      sizes: [30, 70],
      parts: [
        { panel: ids[0], fixed: null },
        { split: 'col', sizes: [50, 50], parts: [{ panel: ids[1] }, {}] },
      ],
    }
    assert.equal((await s.send('PATCH', `/api/dashboards/${made.id}`, { layout: again })).status, 200)
    const last = (await s.send('GET', `/api/dashboards/${made.id}`)).body
    assert.deepEqual(
      [
        Object.keys(last.panels).length,
        ids[2] in last.panels,
        last.panels[ids[0]].fixed,
        last.panels[ids[1]].viz,
        last.panels[last.layout.parts[1].parts[1].panel].viz,
      ],
      [3, false, null, viz('fleet-run'), 'empty'],
    )
  } finally {
    await s.close()
  }
})
test('the first dashboard is the one this machine had, and only when there is none', () => {
  const db = new Store(':memory:'),
    D = ownersOf(db).dashboards
  const first = D.ensureFirst({
    kept: { layout: { m: viz('fleet-run'), params: {}, picks: { a: 'b' } } },
    start: { m: viz('river') },
  })
  assert.deepEqual(
    [first.title, Object.values(first.panels)[0].viz, Object.values(first.panels)[0].picks],
    ['Fleet watch', viz('fleet-run'), { a: 'b' }],
  )
  assert.equal(D.ensureFirst({ start: { m: viz('river') } }), null)
  assert.equal(db.get('select count(*) n from dashboard').n, 1)
})

test('presets: made, changed and deleted by a page of this monitor; a panel is not touched by it', async () => {
  const s = await served(),
    origin = `http://127.0.0.1:${s.port}`
  const send = async (method, path, body, from = origin) => {
    const r = await fetch(origin + path, {
      method,
      headers: { 'content-type': 'application/json', origin: from },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: r.status, body: await r.json() }
  }
  try {
    assert.deepEqual((await s.get('/api/presets?viz=' + viz('fleet-run'))).body, [])
    const one = {
      viz: viz('fleet-run'),
      name: '  Four   rows ',
      config: { rows: 4 },
      look: { bar: 'bottom', live: false, other: 1 },
      memory: { a: [1] },
    }
    assert.equal((await send('POST', '/api/presets', one, 'http://elsewhere.test')).status, 403)
    const made = await send('POST', '/api/presets', one),
      { id } = made.body
    assert.equal(made.status, 201)
    assert.deepEqual(made.body, {
      id,
      viz: viz('fleet-run'),
      name: 'Four rows',
      config: { rows: '4' },
      look: { bar: 'bottom', live: false },
      memory: { a: [1] },
    })
    for (const [bad, why] of [
      [{ ...one, name: 'four ROWS' }, /already/],
      [{ ...one, name: ' ' }, /name/],
      [{ ...one, viz: 'none' }, /view/],
      [{ ...one, name: 'x', config: [] }, /config/],
    ]) {
      const r = await send('POST', '/api/presets', bad)
      assert.equal(r.status, 400)
      assert.match(r.body.error, why)
    }
    assert.deepEqual((await send('PATCH', `/api/presets/${id}`, { name: 'FOUR rows', memory: null })).body, {
      ...made.body,
      name: 'FOUR rows',
      memory: null,
    })
    assert.deepEqual((await s.get('/api/presets?viz=other')).body, [])
    assert.equal((await s.get('/api/presets?viz=' + viz('fleet-run'))).body.length, 1)
    assert.equal((await send('DELETE', `/api/presets/${id}`)).status, 200)
    assert.equal((await send('DELETE', `/api/presets/${id}`)).status, 404)
    assert.equal((await send('PATCH', `/api/presets/${id}`, { name: 'x' })).status, 404)
  } finally {
    s.close()
  }
})
