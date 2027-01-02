import test from 'node:test'
import assert from 'node:assert/strict'
import * as mobx from '../vendor/mobx.esm.js'

// a page as far as a panel needs one: what is listening, timed, drawn each frame and measured is counted
const live = { listeners: 0, timers: new Set(), frames: new Map(), observers: 0, els: 0 }
class El extends EventTarget {
  children = []
  names = new Set()
  classList = { add: (n) => this.names.add(n), remove: (n) => this.names.delete(n) }
  clientWidth = 300
  clientHeight = 200
  offsetWidth = 300
  textContent = ''
  addEventListener(...a) {
    live.listeners++
    super.addEventListener(...a)
  }
  removeEventListener(...a) {
    live.listeners--
    super.removeEventListener(...a)
  }
  append(...x) {
    this.children.push(...x)
    for (const c of x) if (c instanceof El) c.parent = this
  }
  remove() {
    live.els--
  }
}
const real = { setTimeout, clearTimeout, setInterval, clearInterval }
let ids = 0
Object.assign(globalThis, {
  document: { createElement: () => new El() },
  requestAnimationFrame: (f) => {
    live.frames.set(++ids, f)
    return ids
  },
  cancelAnimationFrame: (id) => live.frames.delete(id),
  ResizeObserver: class {
    observe() {
      live.observers++
    }
    disconnect() {
      live.observers--
    }
  },
  setTimeout: (f, ms, ...a) => {
    const t = real.setTimeout(() => {
      live.timers.delete(t)
      f(...a)
    }, ms)
    live.timers.add(t)
    return t
  },
  clearTimeout: (t) => {
    live.timers.delete(t)
    real.clearTimeout(t)
  },
  setInterval: (f, ms) => {
    const t = real.setInterval(f, ms)
    live.timers.add(t)
    return t
  },
  clearInterval: (t) => {
    live.timers.delete(t)
    real.clearInterval(t)
  },
})
const drawn = () => {
  const f = [...live.frames.values()]
  live.frames.clear()
  for (const x of f) x(0)
}
const { makePanel, Nothing, pointIn } = await import('./panel.js')
const counts = () => ({
  listeners: live.listeners,
  timers: live.timers.size,
  frames: live.frames.size,
  observers: live.observers,
  reactions: mobx.getObserverTree(seen).observers?.length ?? 0,
})
const seen = mobx.observable.box(0)
const session = { selection: { context: { scope: 'all' }, pick() {} } },
  target = new El()
const host = (more) => ({
  form: 'widget',
  session,
  element: () => {
    live.els++
    return new El()
  },
  waiting: {
    on: false,
    start() {
      this.on = true
    },
    done() {
      this.on = false
    },
  },
  ...more,
})
const OPT = [{ key: 'rows', type: 'number', default: 4, title: 'Rows' }]
const settle = async (p) => {
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setImmediate(r))
    drawn()
  }
  return p
}
const quiet = async (fn) => {
  const was = console.error,
    said = []
  console.error = (e) => said.push(e)
  try {
    await fn()
  } finally {
    console.error = was
  }
  return said
}

const all = (panel) => {
  panel.on(target, 'x', () => {})
  panel.keys(() => {})
  panel.after(1e6, () => {})
  panel.every(1e6, () => {})
  panel.frame(() => {})
  panel.next(() => {})
  panel.react(() => seen.get())
  panel.react(
    () => seen.get(),
    () => {},
  )
  panel.observe(panel.el, () => {})
  void panel.size
}
test('dispose leaves nothing behind', async () => {
  const before = counts(),
    p = makePanel({ name: 'x', options: OPT, addressing: [], mount: all }, host())
  await settle(p.mount())
  const during = counts()
  assert.ok(
    during.listeners > before.listeners &&
      during.timers >= before.timers + 2 &&
      during.frames &&
      during.observers &&
      during.reactions === 2,
  )
  const { panel } = p
  p.dispose()
  assert.deepEqual(counts(), before)
  all(panel)
  // what a view does after an await that outlived it
  assert.deepEqual(counts(), before, 'nor does anything asked for later')
})
test('one view failing leaves the others, says why, and is done loading', async () => {
  const wait = host(),
    bad = makePanel(
      {
        name: 'x',
        options: [],
        addressing: [],
        mount(panel) {
          panel.loading.start()
          all(panel)
          throw new Nothing('nothing on record')
        },
      },
      wait,
    ),
    good = makePanel({ name: 'y', options: [], addressing: [], mount: (panel) => panel.el.append('chart') }, host())
  const before = counts(),
    said = await quiet(() => settle(Promise.all([bad.mount(), good.mount()])))
  assert.equal(said.length, 1)
  assert.ok(said[0] instanceof Nothing)
  assert.match(bad.panel.el.children.at(-1).textContent, /^Error: nothing on record/)
  assert.deepEqual(good.panel.el.children, ['chart'])
  assert.equal(wait.waiting.on, false)
  assert.deepEqual(counts(), before)
})
// a dashboard, where what is looked at can move; reading it is counted with the other reactions
const looking = () => {
  const picks = [],
    session = {
      shared: true,
      selection: {
        get context() {
          return seen.get()
        },
        pick: (what) => picks.push(what),
      },
    }
  return { session, picks }
}
const at = (project, ...runs) => mobx.runInAction(() => seen.set({ project, runs }))
/** a view that can draw only the projects that have something on record, and how many times it was begun */
const only = (has, fail = () => new Nothing('nothing here')) => {
  const view = {
    name: 'x',
    options: [],
    addressing: [],
    begun: 0,
    mount(panel) {
      view.begun++
      all(panel)
      if (!has.includes(panel.context.project)) throw fail()
      panel.el.append('chart')
    },
  }
  return view
}
test('a view with nothing to draw is drawn once what the dashboard looks at has something', async () => {
  at('docs')
  const before = counts(),
    view = only(['shop']),
    wait = host(looking()),
    p = makePanel(view, wait)
  await quiet(async () => {
    await settle(p.mount())
    const first = p.panel
    assert.deepEqual(counts(), { ...before, reactions: before.reactions + 1 }, 'all it had is let go but the wait')
    at('docs')
    await settle()
    assert.equal(view.begun, 1, 'the same again is nothing new')
    at('blog')
    await settle()
    assert.equal(view.begun, 2)
    assert.match(p.panel.el.children.at(-1).textContent, /nothing here/)
    at('shop')
    assert.equal(wait.waiting.on, true)
    await settle()
    assert.notEqual(p.panel, first)
  })
  assert.deepEqual(p.panel.el.children, ['chart'])
  assert.equal(wait.waiting.on, false)
  at('docs')
  await settle()
  assert.equal(view.begun, 3, 'drawn, it is its own to follow')
  p.dispose()
  assert.deepEqual(counts(), before)
})
test('a view that goes while it waits for something to draw leaves nothing behind', async () => {
  at('docs')
  const before = counts(),
    view = only(['shop']),
    p = makePanel(view, host(looking()))
  await quiet(() => settle(p.mount()))
  p.dispose()
  assert.deepEqual(counts(), before)
  at('shop')
  await settle()
  assert.equal(view.begun, 1)
})
test('only a view with nothing to draw waits, and only on a dashboard', async () => {
  at('docs')
  const before = counts(),
    broken = makePanel(
      only([], () => new Error('broken')),
      host(looking()),
    ),
    { session } = looking(),
    alone = makePanel(only([]), host({ session: { ...session, shared: false } }))
  await quiet(() => settle(Promise.all([broken.mount(), alone.mount()])))
  assert.deepEqual(counts(), before)
  broken.dispose()
  alone.dispose()
})
test('what was looked at moved while a view was finding nothing: it is drawn for where that is now', async () => {
  at('docs')
  const view = only(['shop']),
    { mount } = view
  view.mount = async (panel) => {
    const { project } = panel.context
    await null
    if (project === 'docs') at('shop')
    if (project === 'docs') throw new Nothing('nothing in docs')
    mount(panel)
  }
  const p = makePanel(view, host(looking()))
  await quiet(() => settle(p.mount()))
  assert.deepEqual(p.panel.el.children, ['chart'])
  p.dispose()
})
test('a panel held to a project waits for another run, not for another project', async () => {
  at('docs')
  const view = only([]),
    p = makePanel(view, host({ ...looking(), pin: 'docs' }))
  await quiet(async () => {
    await settle(p.mount())
    at('shop')
    await settle()
    assert.equal(view.begun, 1)
    at('shop', { kind: 'fleet', id: 'r' })
    await settle()
  })
  assert.equal(view.begun, 2)
  p.dispose()
})
test('what is pressed in a view that waits still picks, until it goes', async () => {
  at('docs')
  const { session, picks } = looking(),
    p = makePanel(only([]), host({ session }))
  await quiet(() => settle(p.mount()))
  const { panel } = p
  panel.selection.set({ run: null })
  p.dispose()
  panel.selection.set({ run: 'late' })
  assert.deepEqual(picks, [{ run: null }])
})
test('restart: undone and drawn again on a fresh element, once, and the first is never heard again', async () => {
  let n = 0,
    late
  const said = [],
    bar = { set: (v) => said.push(v), scope() {}, fresh: () => said.push('fresh') },
    wait = new Promise((r) => {
      late = r
    }),
    before = counts()
  const p = makePanel(
    {
      name: 'x',
      options: OPT,
      addressing: [],
      async mount(panel) {
        const mine = ++n
        all(panel)
        panel.bar.set(mine)
        if (mine === 1) {
          panel.still(wait).then(() => said.push('heard'))
        }
      },
    },
    host({ bar }),
    { rows: '7' },
  )
  await settle(p.mount())
  const first = p.panel
  assert.equal(first.options.rows, 7)
  first.restart('other data')
  first.restart('again')
  await settle()
  assert.equal(n, 2)
  assert.notEqual(p.panel, first)
  assert.notEqual(p.panel.el, first.el)
  late()
  first.bar.set('late')
  await settle()
  assert.deepEqual(said, [1, 'fresh', 2])
  p.dispose()
  assert.deepEqual(counts(), before)
})
test('other settings are taken as it is by a view that can, and by no other', async () => {
  const got = []
  const make = (mount) => makePanel({ name: 'x', options: OPT, addressing: [], mount }, host(), { rows: '7' })
  const can = make((panel) => {
    panel.changes((to, was) => {
      got.push([was.rows, to.rows, panel.options.rows])
      return to.rows !== 9
    })
  })
  await settle(can.mount())
  const { panel } = can
  assert.equal(can.change({ rows: '8' }), true)
  assert.equal(can.change({ rows: 8 }), true, 'nothing is another')
  assert.equal(can.change({ rows: '9' }), false)
  assert.equal(panel.options.rows, 8, 'as it was, where it can not')
  assert.equal(can.panel, panel)
  assert.deepEqual(got, [
    [7, 8, 8],
    [8, 9, 9],
  ])
  can.dispose()
  assert.equal(can.change({ rows: '3' }), false)
  const not = make(() => {})
  await settle(not.mount())
  assert.equal(not.change({ rows: '8' }), false)
  not.dispose()
})
test('what only an address asks for is not taken as it is: the view was drawn for it', async () => {
  let told = 0
  const p = makePanel(
    {
      name: 'x',
      options: OPT,
      addressing: [{ key: 's', type: 'number', default: null }],
      mount: (panel) => panel.changes(() => told++),
    },
    host(),
    { rows: '7', s: '1' },
  )
  await settle(p.mount())
  assert.equal(p.change({ rows: '7', s: '2' }), false)
  assert.deepEqual([p.panel.options.s, told], [1, 0])
  assert.equal(p.change({ rows: '8', s: '1' }), true)
  assert.equal(told, 1)
  p.dispose()
})
test('its frames can be held still, and one that throws stops alone', async () => {
  let a = 0,
    b = 0
  const p = makePanel(
    {
      name: 'x',
      options: [],
      addressing: [],
      mount(panel) {
        panel.frame(() => {
          a++
        })
        panel.frame(() => {
          b++
          throw new Error('off')
        })
      },
    },
    host(),
  )
  p.mount()
  const step = () => {
    for (const [id, f] of [...live.frames]) {
      live.frames.delete(id)
      try {
        f(0)
      } catch {
        /* the page logs it */
      }
    }
  }
  step()
  step()
  step()
  assert.deepEqual([a, b], [3, 1])
  p.pause(true)
  step()
  step()
  const was = a
  step()
  assert.equal(a, was)
  p.pause(false)
  step()
  assert.equal(a, was + 1)
  p.dispose()
})
test('the pointer is in the element’s own pixels, however big it is drawn', () => {
  const el = (k) => ({ offsetWidth: 200, getBoundingClientRect: () => ({ left: 10, top: 20, width: 200 * k }) })
  assert.deepEqual(pointIn(el(1), { clientX: 60, clientY: 40 }), { x: 50, y: 20 })
  assert.deepEqual(pointIn(el(0.5), { clientX: 60, clientY: 40 }), { x: 100, y: 40 })
  assert.deepEqual(
    pointIn(el(1.002), { clientX: 60, clientY: 40 }),
    { x: 50, y: 20 },
    'a width that is not a whole number is not a scale',
  )
})
test('a view drawn in another’s place has its own settings and name, and that one’s panel', async () => {
  const names = [],
    base = host({ named: (v) => names.push(v.name) }),
    got = []
  const other = (name, mount) => ({
    name,
    options: [{ key: 'ids', type: 'number', default: 7, title: 'Ids' }],
    addressing: [],
    mount,
  })
  const none = other('none', () => {
      throw new Nothing('nothing here')
    }),
    two = other('two', (panel) => {
      got.push(panel)
      panel.on(target, 'x', () => {})
    })
  const before = counts(),
    p = makePanel(
      {
        name: 'one',
        options: OPT,
        addressing: [],
        async mount(panel) {
          try {
            await panel.draw(none)
          } catch (e) {
            assert.ok(e instanceof Nothing)
            await panel.draw(two)
          }
        },
      },
      base,
      { ids: '3' },
    )
  await settle(p.mount())
  assert.deepEqual(
    [got[0].options.ids, got[0].view.name, got[0].el === p.panel.el, p.panel.options.rows],
    [3, 'two', true, 4],
  )
  assert.deepEqual(names, ['one', 'none', 'one', 'two'])
  assert.deepEqual([...p.panel.el.names], ['v-two'])
  p.dispose()
  assert.deepEqual(counts(), before)
})
test('a view drawn in another’s place is given the title bar that one says, or the panel’s own', async () => {
  const told = [],
    mine = { set: (v) => told.push(['mine', v]) },
    says = (v) => ({ name: 'in', options: [], addressing: [], mount: (panel) => panel.bar.set(v) })
  const p = makePanel(
    {
      name: 'out',
      options: [],
      addressing: [],
      async mount(panel) {
        await panel.draw(says(1), { bar: mine })
        await panel.draw(says(2))
      },
    },
    host({ bar: { set: (v) => told.push(['own', v]), scope() {} } }),
  )
  await settle(p.mount())
  assert.deepEqual(told, [
    ['mine', 1],
    ['own', 2],
  ])
  p.dispose()
})
// ── in the page itself (lib/cell.js) ──
const { cellHost, inTurn } = await import('./cell.js')
const press = (el, key) => {
  let on = true
  for (let at = el; at && on; at = at.parent) {
    const e = Object.assign(new Event('keydown'), { key })
    e.stopPropagation = () => {
      on = false
    }
    at.dispatchEvent(e)
  }
}
test('a key in a panel stays there: arrows do not also change the page', async () => {
  const page = new El(),
    seat = new El(),
    heardByPage = [],
    heard = []
  page.addEventListener('keydown', (e) => heardByPage.push(e.key))
  page.append(seat)
  const p = makePanel(
    {
      name: 'x',
      options: [],
      addressing: [],
      mount(panel) {
        panel.keys((e) => heard.push(e.key))
      },
    },
    cellHost(seat, { session, domain: { feeds: {} } }),
  )
  await settle(p.mount())
  const { el } = p.panel
  press(el, 'ArrowDown')
  assert.deepEqual([heard, heardByPage], [['ArrowDown'], []])
  press(seat, 'ArrowDown')
  assert.equal(heardByPage.length, 1)
  assert.equal(el.tabIndex, -1)
  assert.match(el.className, /^panel v-x widget$/)
  p.dispose()
})
test('panels are begun one at a time, each in a turn of its own, and one that fails holds up none after it', async () => {
  const order = [],
    said = await quiet(async () => {
      const all = [1, 2, 3].map((n) =>
        inTurn(() => {
          order.push(n)
          if (n === 2) throw new Error('no')
        }),
      )
      order.push('asked')
      await Promise.all(all)
    })
  assert.deepEqual(order, ['asked', 1, 2, 3])
  assert.equal(said.length, 1)
})
