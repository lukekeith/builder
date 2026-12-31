// What happens while the page is open: records come in, the clock goes round, the monitor goes away, a file is saved.
// CAPABILITIES C5, C26, C27, C28.
import { hourly } from '../hour.mjs'

const SHOP = 'sample-shop',
  real = (ms) => new Promise((yes) => setTimeout(yes, ms))
const all = async (w, name) => {
  const n = await w.panels().count(),
    text = []
  for (let i = 0; i < n; i++) text.push(await w.text(i))
  w.say(name, text)
  await w.shot(name)
}
const come = async (w, ...rows) => {
  await w.side.put(...rows)
  await real(900)
  await w.pass(9000)
  await w.settle()
} // the monitor gathers changes for a moment before it tells of them, and a page takes them every few seconds

export default [0, 1]
  .map((board) => ({
    name: `a run starts, moves on, ends, and its feature lands · dashboard ${board + 1}`,
    covers: 'C26',
    async run(w) {
      await w.go({ board })
      const now = w.side.now(),
        id = `${SHOP}/gift-notes`,
        run = `${id}#build#1`
      await come(
        w,
        [
          'feature',
          {
            id,
            project_id: SHOP,
            name: 'gift-notes',
            open: 1,
            status: 'building',
            picked_up: now - 60000,
            size: { tasks: 6, phases: 2, apps: 1 },
          },
        ],
        [
          'run',
          {
            id: run,
            feature_id: id,
            project_id: SHOP,
            n: 1,
            lane: 'build',
            stage: 'audit',
            a: now - 60000,
            open: 1,
            turns: 1,
            cost_usd: 0,
          },
        ],
      )
      await all(w, 'started')
      await come(
        w,
        ['feature', { id, project_id: SHOP, status: 'held', pct: 40, label: '2/6 tasks' }],
        ['run', { id: run, project_id: SHOP, open: 0, b: now, turns: 30, cost_usd: 1.25 }],
      )
      await all(w, 'held, its run over')
      await come(w, ['feature', { id, project_id: SHOP, status: 'merged', open: 0, landed_at: now, pct: 100 }])
      await all(w, 'landed')
    },
  }))
  .concat([
    {
      name: 'a fleet starts in another project: the dashboard goes to it',
      covers: 'C26',
      async run(w) {
        await w.go({ board: 0 })
        const now = w.side.now(),
          P = 'sample-billing',
          id = `${P}/late-fees`
        await come(
          w,
          ['fleet_run', { id: `${P}@now`, project_id: P, a: now, open: 1, feats: ['late-fees'] }],
          ['feature', { id, project_id: P, name: 'late-fees', open: 1, status: 'building', picked_up: now }],
          [
            'run',
            {
              id: `${id}#build#1`,
              feature_id: id,
              project_id: P,
              n: 1,
              lane: 'build',
              stage: 'audit',
              a: now,
              open: 1,
              turns: 1,
              cost_usd: 0,
            },
          ],
        )
        await all(w, 'after')
        await w.look('the page')
        // every panel is still its view: once, the views that load again for a new fleet loaded the dashboard in their
        // place
        const other = w.page
          .frames()
          .slice(1)
          .map((f) => new URL(f.url()).pathname)
          .filter((x) => x !== '/view.html')
        if (other.length) throw new Error(`${other.length} panels hold another page: ${other.join(' ')}`)
        const list = await w.a.view(w.page, 0)
        await w.a.row(list, 2).click()
        await w.settle()
        await w.look('and what is picked is shown')
        w.say('by the Run panel', await w.text(1))
      },
    },
    {
      name: 'a fleet starts, and the first dashboard is another one with a timeline of its own',
      covers: 'C26',
      async run(w) {
        const list = await w.get('/api/dashboards'),
          two = Object.keys((await w.get(`/api/dashboards/${list[2].id}`)).panels),
          now = w.side.now(),
          P = 'sample-billing',
          id = `${P}/late-fees`
        await w.send('PATCH', `/api/panels/${two[0]}`, { viz: '25-kpis', config: {} })
        await w.send('PATCH', `/api/panels/${two[1]}`, { viz: '18-timeline', config: { span: '30d' } })
        await w.send('PATCH', '/api/dashboards', { order: [2, 0, 1].map((i) => list[i].id) })
        await w.go({ board: 1 })
        const looks = () => w.a.looks(w.page)
        w.say('before', await looks())
        await come(
          w,
          ['fleet_run', { id: `${P}@now`, project_id: P, a: now, open: 1, feats: ['late-fees'] }],
          ['feature', { id, project_id: P, name: 'late-fees', open: 1, status: 'building', picked_up: now }],
          [
            'run',
            {
              id: `${id}#build#1`,
              feature_id: id,
              project_id: P,
              n: 1,
              lane: 'build',
              stage: 'audit',
              a: now,
              open: 1,
              turns: 1,
              cost_usd: 0,
            },
          ],
        )
        const after = await looks()
        w.say('after', after)
        if (after.scope !== 'project' || after.windows.length !== 2)
          throw new Error(`the page lost what it looks at: ${JSON.stringify(after)}`)
        await all(w, 'after')
      },
    },
    {
      name: 'an hour open, a fleet every five minutes: it goes to the project at work, and shows the last run',
      covers: 'C26',
      async run(w) {
        const list = await w.get('/api/dashboards'),
          two = Object.keys((await w.get(`/api/dashboards/${list[2].id}`)).panels)
        await w.send('PATCH', `/api/panels/${two[1]}`, { viz: '18-timeline', config: { span: '30d' } })
        await w.go({ board: 2 })
        const before = await w.a.looks(w.page),
          written = []
        w.say('before', before)
        for (let i = 1; i <= 12; i++) {
          await w.side.tick(5 * 60000)
          await w.page.clock.fastForward(5 * 60000)
          await come(w, ...hourly(i, w.side.now(), written))
          if (i % 4 === 0) await all(w, `${i * 5} minutes on`)
        }
        const after = await w.a.looks(w.page)
        w.say('an hour later', after)
        if (after.project !== 'sample-docs' || `${after.windows}` !== `${before.windows}`)
          throw new Error(`the page lost what it looks at: ${JSON.stringify([before, after])}`)
        const says = await w.text(0)
        if (!says.includes(written.at(-1))) throw new Error(`${written.at(-1)} is not in the work list: ${says}`)
      },
    },
    {
      name: 'an hour goes by, and midnight',
      covers: 'C26',
      async run(w) {
        await w.go({ board: 1 })
        const jump = async (ms, name) => {
          await w.side.tick(ms)
          await real(900)
          await w.page.clock.fastForward(ms)
          await w.pass(3000)
          await w.settle()
          await all(w, name)
        }
        await jump(3600000, 'an hour on')
        await jump(11.5 * 3600000, 'past midnight')
      },
    },
    {
      name: 'the monitor goes away and comes back',
      covers: 'C5 C27',
      async run(w) {
        await w.go({ board: 2 })
        const says = async (n) => w.say(n, [await w.read(w.page.locator('header').first()), w.p.line.tries()])
        await says('open')
        await w.p.line.cut()
        await w.pass(400)
        await says('gone')
        for (const s of [1, 2, 4, 8]) {
          await w.pass(s * 1000)
          await says(`after ${s} s more`)
        }
        await w.shot('gone')
        const now = w.side.now()
        await w.side.put([
          'feature',
          {
            id: `${SHOP}/gift-notes`,
            project_id: SHOP,
            name: 'gift-notes',
            open: 1,
            status: 'building',
            picked_up: now,
          },
        ])
        await real(500)
        w.p.line.mend()
        await w.pass(12000)
        await w.settle()
        await says('back')
        await all(w, 'back')
      },
    },
    {
      name: 'no monitor at all, then the page is asked for',
      covers: 'C5',
      async run(w) {
        await w.go({ board: 2 })
        await w.page.route('**/api/**', (r) => r.fulfill({ status: 503, body: '' }))
        await w.page.reload()
        await w.settle(1500)
        w.say('it says', await w.read(w.page.locator('body')))
        await w.shot('not answering')
      },
    },
    {
      name: 'a file is saved: its view alone loads again, or the whole page',
      covers: 'C28',
      dev: true,
      async run(w) {
        const { appendFileSync } = await import('node:fs'),
          { join } = await import('node:path')
        await w.go({ board: 1 })
        const same = () =>
          w.page.evaluate(() => {
            const was = window.stayed
            window.stayed = true
            return !!was
          })
        await same()
        const save = async (file) => {
          appendFileSync(join(w.side.at, file), '\n')
          await real(1200)
          await w.page.waitForLoadState('load')
          await w.pass(1500)
        }
        for (const id of ['06-ridges', '16-run', '23-run']) {
          await save(w.a.files.view(id))
          w.say(`${id}: the page stayed`, await same())
        }
        await w.look('and its panels are there')
        await save(w.a.files.shared)
        w.say('a shared file: the page stayed', await same())
        await w.settle()
        await w.look('after it')
      },
    },
  ])
