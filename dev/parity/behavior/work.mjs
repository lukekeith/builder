// What is looked at: the work list, links to a run, KPIs, waits. CAPABILITIES C17, C20.
export default [
  {
    name: 'the work list: search, pick, pick several, arrows',
    covers: 'C17',
    async run(w) {
      await w.go({ board: 0 })
      const v = await w.a.view(w.page, 0),
        find = v.getByLabel('Search work'),
        row = (n) => w.a.row(v, n)
      w.say('list', await w.text(0))
      await find.fill('checkout')
      await w.pass(400)
      w.say('searched', await w.text(0))
      await find.press('ArrowDown')
      await find.press('ArrowDown')
      await find.press('Enter')
      await w.settle()
      await w.look('picked by the keys')
      await w.shot('picked')
      await find.press('Escape')
      await w.pass(500)
      w.say('search cleared', await w.text(0))
      await row(2).click()
      await w.settle()
      await w.look('picked by a click')
      await row(3).click({ modifiers: ['Meta'] })
      await w.settle()
      await w.look('and one more')
      await w.shot('two picked')
      await v.getByRole('button', { name: 'Filters' }).click()
      await w.pass(500)
      await w.shot('filters')
      await w.page.keyboard.press('Escape')
      await w.pass(300)
    },
  },
  {
    name: 'a link opens on the run it names, and a dead one does not break the page',
    covers: 'C17',
    async run(w) {
      const work = await w.get('/api/work'),
        one = JSON.stringify(work).match(/"id":"([0-9a-f-]{20,})"/)?.[1]
      for (const run of [`fleet:${one}`, 'fleet:gone', 'nonsense']) {
        await w.go({ path: `/d/${await w.board(0)}?run=${run}` })
        await w.look(run.startsWith('fleet:g') ? 'gone' : run === 'nonsense' ? run : 'named')
      }
    },
  },
  {
    name: 'KPIs: added, moved, edited, cancelled, removed',
    covers: 'C20',
    async run(w) {
      await w.go({ board: 1 })
      const n = (await w.saved()).dashboards[1].order.findIndex((p) => p.viz === '25-kpis'),
        v = await w.a.view(w.page, n),
        bar = w.a.bar(w.page, n)
      w.say('tiles', await w.text(n))
      await bar.getByTitle(/^edit the KPIs/).click()
      await w.pass(600)
      await w.shot('editing', n)
      w.say('editing', await w.text(n))
      await w.a.tile(v, 2).click()
      await w.pass(500)
      await w.shot("a tile's settings")
      await w.page.getByRole('button', { name: 'remove this KPI' }).click()
      await w.pass(600)
      await w.look('one removed')
      w.say('tiles left', await w.text(n))
      const mid = async (i) => {
        const b = await w.a.tile(v, i).boundingBox()
        return [b.x + b.width / 2, b.y + b.height / 2]
      }
      await w.drag(await mid(0), await mid(3))
      await w.look('one moved')
      w.say('in the new order', await w.text(n))
      const add = async () => {
        await w.page.getByRole('button', { name: 'Add a KPI' }).click()
        await w.pass(500)
        return w.page.getByRole('dialog', { name: 'choose a KPI' })
      }
      let d = await add()
      await w.shot('adding')
      await w.page.keyboard.press('Escape')
      await w.pass(500)
      w.say('closed', await d.count())
      await w.look('nothing added')
      d = await add()
      await d.getByRole('textbox', { name: 'search the KPIs' }).fill('agent')
      await w.pass(300)
      w.say('found', await w.read(d))
      await w.page.keyboard.press('Enter')
      await w.pass(600)
      await w.look('after Enter')
      w.say('tiles then', await w.text(n))
      await w.shot('after adding')
      await w.page.reload()
      await w.settle()
      w.say('after a reload', await w.text(n))
    },
  },
  {
    name: 'KPIs: keys after a tile was moved, which draws them all anew',
    covers: 'C20',
    async run(w) {
      await w.go({ board: 1 })
      const n = (await w.saved()).dashboards[1].order.findIndex((p) => p.viz === '25-kpis'),
        v = await w.a.view(w.page, n),
        middle = async (i) => {
          const b = await w.a.tile(v, i).boundingBox()
          return [b.x + b.width / 2, b.y + b.height / 2]
        }
      await w.a
        .bar(w.page, n)
        .getByTitle(/^edit the KPIs/)
        .click()
      await w.pass(600)
      await w.drag(await middle(0), await middle(1))
      await w.pass(600)
      w.say('moved', await w.text(n))
      await w.page.keyboard.press('Escape')
      await w.pass(600)
      w.say('and Escape', await w.read(w.a.bar(w.page, n)))
      await w.shot('done')
      await w.look('kept')
    },
  },
  {
    name: 'a KPI edited: its size, its layout, every lever, a target of its own',
    covers: 'C20',
    async run(w) {
      await w.go({ board: 1 })
      const n = (await w.saved()).dashboards[1].order.findIndex((p) => p.viz === '25-kpis'),
        v = await w.a.view(w.page, n),
        bar = w.a.bar(w.page, n),
        card = w.page.getByRole('dialog', { name: /how it is shown$/ })
      await bar.getByTitle(/^edit the KPIs/).click()
      await w.pass(600)
      await w.a.tile(v, 2).click()
      await w.pass(500)
      w.say('the card', await w.read(card))
      for (const size of ['full', 'sm', 'lg']) {
        await card.locator('.size button', { hasText: size }).click()
        await w.pass(400)
        await w.shot(size, card)
      }
      await card.locator('.lay button').nth(3).click()
      await w.pass(400)
      await w.shot('a layout', card)
      await card.getByRole('tab', { name: 'Customize' }).click()
      await w.pass(400)
      await w.shot('customize')
      const row = (name) => card.locator('.row', { has: w.page.locator('h5', { hasText: new RegExp(`^${name}$`) }) })
      const press = async (name, text) => {
        await row(name).getByRole('button', { name: text, exact: true }).first().click()
        await w.pass(400)
        await w.shot(`${name}: ${text}`)
        w.say(`${name}: ${text}`, await w.text(n))
      }
      for (const [name, ...texts] of [
        ['Accent', 'Custom'],
        ['Polarity', 'Lower is better', 'None', 'Higher is better'],
        ['Chart style', 'Bars', 'None', 'Dots'],
        ['Baseline', 'Average', 'Previous'],
        ['Chart colour', 'By baseline', 'Neutral', 'Custom'],
        ['Axis labels', 'Time + values'],
        ['KPI details', 'Hide', 'Show'],
        ['Change', 'Hide'],
        ['Subtitle', 'Hide'],
        ['Baseline', 'Target'],
      ])
        for (const t of texts) await press(name, t)
      const own = card.getByRole('textbox')
      await card.locator('.tgt button').last().click()
      await w.pass(300)
      w.say('the highest', await own.inputValue())
      await w.shot('the highest', card)
      await own.fill('nonsense')
      await w.pass(300)
      await w.shot('refused', card)
      await own.blur()
      await w.pass(300)
      w.say('put back', await own.inputValue())
      await own.fill('42')
      await w.pass(300)
      await w.shot('taken', card)
      await row('Accent').locator('.pal button').nth(20).click()
      await w.pass(300)
      await w.page.keyboard.press('ArrowDown')
      await w.page.keyboard.press('Enter')
      await w.pass(300)
      await w.shot('a colour by the keys')
      await card.getByRole('button', { name: 'Done', exact: true }).click()
      await w.pass(600)
      await w.look('kept')
      await w.a.tile(v, 1).click()
      await w.pass(500)
      await card.getByRole('button', { name: 'swap for another KPI' }).click()
      await w.pass(500)
      const list = w.page.getByRole('dialog', { name: 'choose a KPI' })
      await list.locator('.tags button', { hasText: 'Motion' }).click()
      await w.pass(300)
      w.say('those that move', await w.read(list))
      await w.shot('those that move')
      await list.locator('.tags button').last().click()
      await w.pass(300)
      w.say('and of a topic', await w.read(list))
      await list.locator('.tags button', { hasText: 'All' }).click()
      await list.locator('.opt').nth(2).click()
      await w.pass(600)
      w.say('swapped', await w.read(card))
      await card.getByRole('button', { name: 'Cancel', exact: true }).click()
      await w.pass(600)
      await w.look('as it was')
    },
  },
  {
    name: 'what is waiting: listed, ignored, counted again',
    covers: 'C20',
    async run(w) {
      for (const [name, path] of [
        ['samples', '/view.html?m=25-kpis&set=quality&sample'],
        ['records', '/view.html?m=25-kpis&set=quality'],
      ]) {
        await w.go({ path })
        await w.settle()
        const list = w.page.getByRole('dialog', { name: 'What is waiting on you' })
        await w.page.locator('.kt.opens').first().click()
        await w.pass(600)
        w.say(name, await w.read(list))
        await w.shot(name)
        const found = list.locator('summary').first()
        if (await found.count()) {
          await found.click()
          await w.pass(300)
          await w.shot(`${name}: what was found`)
        }
        const off = list.getByRole('button', { name: 'Ignore until it stops again' }).first()
        if ((await off.count()) && (await off.isEnabled())) {
          await off.click()
          await w.settle(1000)
          w.say('ignored', await w.read(list))
          await w.shot('ignored')
          await list.getByRole('button', { name: 'Count it again' }).first().click()
          await w.settle(1000)
          w.say('counted again', await w.read(list))
        }
        await w.page.keyboard.press('Escape')
        await w.pass(500)
        w.say(`${name}: closed`, await list.count())
      }
    },
  },
]
