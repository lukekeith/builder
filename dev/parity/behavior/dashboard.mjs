// The dashboard page: its bar, its tabs, configure mode, lines, and what is saved. CAPABILITIES C1–C8, C11, C13, C16.
export default [
  {
    name: 'tabs: renamed, and a rename taken back',
    covers: 'C1',
    async run(w) {
      await w.go({ board: 0 })
      const tab = w.a.tabs(w.page).first()
      for (const [how, text, key] of [
        ['Enter keeps it', 'Morning', 'Enter'],
        ['Escape does not', 'Nothing', 'Escape'],
        ['80 letters at most', 'x'.repeat(100), 'Enter'],
      ]) {
        await tab.dblclick()
        await w.page.getByRole('textbox', { name: 'dashboard name' }).fill(text.slice(0, 80))
        await w.page.keyboard.type(text.slice(80))
        await w.page.keyboard.press(key)
        await w.pass(600)
        await w.look(how)
      }
      await tab.dblclick()
      await w.page.getByRole('textbox', { name: 'dashboard name' }).fill('Left')
      await w.page.mouse.click(800, 500)
      await w.pass(600)
      await w.look('leaving the field keeps it')
    },
  },
  {
    name: 'tabs: put in another order, one opened',
    covers: 'C2',
    async run(w) {
      await w.go({ board: 0 })
      const [from, to] = [await w.a.tabs(w.page).nth(0).boundingBox(), await w.a.tabs(w.page).nth(2).boundingBox()]
      await w.drag([from.x + 20, from.y + 12], [to.x + to.width - 5, to.y + 12])
      await w.look('the first is last')
      await w.a.tabs(w.page).nth(0).click()
      await w.settle()
      await w.look('another is open')
    },
  },
  {
    name: 'the menu: duplicate, ask, keep, delete, down to the last',
    covers: 'C3',
    async run(w) {
      await w.go({ board: 2 })
      const open = async () => {
          await w.a.tabs(w.page).locator('.more').click()
          await w.pass(200)
        },
        pick = (name) => w.a.choice(w.page, name).click()
      await open()
      await w.shot('menu')
      await w.page.keyboard.press('Escape')
      w.say('closed by Escape', await w.a.menu(w.page).count())
      await open()
      await pick('Duplicate')
      await w.settle()
      await w.look('a copy is open')
      for (let i = 0; i < 4; i++) {
        await open()
        const del = w.a.choice(w.page, /^Delete/)
        if (await del.isDisabled()) {
          w.say(`delete, with ${i} gone`, 'not offered')
          break
        }
        await del.click()
        if (!i) {
          await w.shot('asked')
          await pick('Keep')
          await pick(/^Delete/)
        }
        await pick('Delete')
        await w.settle()
        await w.look(`${i + 1} deleted`)
      }
    },
  },
  {
    name: 'a dashboard made in another window shows up when this one is looked at',
    covers: 'C4',
    async run(w) {
      await w.go({ board: 0 })
      await w.send('POST', '/api/dashboards', { title: 'From elsewhere', blank: true })
      await w.page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await w.pass(400)
      await w.look('listed')
    },
  },
  {
    name: 'configure mode: covers, a panel deleted, left by Escape and by a press',
    covers: 'C6',
    async run(w) {
      await w.go({ board: 1 })
      const enter = async () => {
        await w.a.tabs(w.page).locator('.more').click()
        await w.a.choice(w.page, 'Configure').click()
        await w.pass(400)
      }
      await enter()
      await w.shot('covered')
      await w.page.reload()
      await w.settle()
      w.say('still on after a reload', await w.page.getByRole('button', { name: /^delete / }).count())
      await w.page
        .getByRole('button', { name: /^delete / })
        .nth(1)
        .click()
      await w.shot('asked')
      await w.page.getByRole('button', { name: 'Delete', exact: true }).click()
      await w.settle()
      await w.page.keyboard.press('Escape')
      await w.pass(800)
      await w.look('one panel fewer') // once it is left: only then is it written now
      w.say('left by Escape', await w.page.getByRole('button', { name: /^delete / }).count())
    },
  },
  {
    name: 'lines: dragged, snapped to another, freed with Alt',
    covers: 'C13',
    async run(w) {
      await w.go({ board: 1 })
      const at = async (n) => {
        const b = await w.a.lines(w.page).nth(n).boundingBox()
        return [b.x + b.width / 2, b.y + b.height / 2]
      }
      for (const [n, dx, dy] of [
        [1, 90, 0],
        [3, -60, 0],
        [4, 0, 50],
      ]) {
        const p = await at(n)
        await w.drag(p, [p[0] + dx, p[1] + dy])
        await w.look(`line ${n} moved`)
      }
      const count = await w.a.lines(w.page).count(),
        xs = []
      for (let i = 0; i < count; i++) xs.push((await at(i)).map(Math.round))
      w.say('lines', xs)
      const a = await at(1),
        b = xs
          .filter((p) => Math.abs(p[1] - a[1]) > 100 && Math.abs(p[0] - a[0]) > 12)
          .sort((p, q) => Math.abs(p[0] - a[0]) - Math.abs(q[0] - a[0]))[0]
      await w.drag(a, [b[0] + 5, a[1]])
      await w.look('it rests on the other line')
      await w.page.setViewportSize({ width: 1300, height: 900 })
      await w.pass(400)
      w.say('and stays on it', (await at(1)).map(Math.round))
      await w.page.setViewportSize({ width: 1600, height: 1000 })
      await w.page.keyboard.down('Alt')
      const c = await at(1)
      await w.drag(c, [c[0] + 4, c[1]])
      await w.page.keyboard.up('Alt')
      await w.look('Alt: four pixels off')
    },
  },
  {
    name: 'a double-click opens the settings of a panel with no title bar',
    covers: 'C11',
    async run(w) {
      await w.go({ board: 0 })
      const n = (await w.saved()).dashboards[0].order.findIndex((p) => p.bar === 'none')
      w.say('panel', n)
      const b = await w.a.panels(w.page).nth(n).boundingBox()
      await w.page.mouse.dblclick(b.x + b.width - 40, b.y + b.height - 8)
      await w.pass(500)
      w.say('open', await w.a.dialog(w.page).count())
    },
  },
  {
    name: 'an edit in another tab is taken; a change unsaved on leaving is kept',
    covers: 'C7 C8',
    async run(w) {
      await w.go({ board: 2 })
      const id = await w.board(2),
        d = await w.get(`/api/dashboards/${id}`),
        panel = Object.keys(d.panels)[1]
      await w.send('PATCH', `/api/panels/${panel}`, { config: { kpi: 'tasks-done' }, title: 'Changed elsewhere' })
      await w.settle()
      await w.look('the page has the change')
      await w.send('PATCH', `/api/dashboards/${id}`, {
        title: 'Renamed elsewhere',
        rev: (await w.get(`/api/dashboards/${id}`)).rev,
      })
      await w.settle()
      await w.look('and the name')
      const b = await w.a.lines(w.page).nth(0).boundingBox()
      await w.drag([b.x + b.width / 2, 500], [b.x + 120, 500], { wait: 0 })
      await w.page.goto('about:blank')
      await new Promise((yes) => setTimeout(yes, 200))
      w.say('kept on the way out', await w.saved())
    },
  },
  {
    name: 'a draft: left empty it is nothing, named it is a dashboard, a layout makes one',
    covers: 'C16',
    async run(w) {
      await w.go({ board: 0 })
      const add = async () => {
        await w.a.another(w.page).click()
        await w.settle()
      }
      await add()
      await w.look('open')
      await w.page.keyboard.press('Escape')
      await w.settle()
      await w.look('left by Escape')
      await add()
      await w.page.getByText('Sidebar and main').click()
      await w.settle()
      await w.look('a layout was picked')
      await w.shot('its panels are empty')
      await add()
      await w.a.tabs(w.page).last().dblclick()
      await w.page.getByRole('textbox', { name: 'dashboard name' }).fill('Named')
      await w.page.keyboard.press('Enter')
      await w.settle()
      await w.look('named')
    },
  },
]
