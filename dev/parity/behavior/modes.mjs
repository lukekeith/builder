// Configure and Edit layout as they are now, played on the changed side alone (now: true): a blue line round the
// dashboard, the bar over it dark, and a press on the dark or Escape leaves. The pinned side had a floating bar.
const enter = async (w, what) => {
  await w.a.tabs(w.page).locator('.more').click()
  await w.a.choice(w.page, what).click()
}
const is = (got, want, what) => {
  if (JSON.stringify(got) !== JSON.stringify(want))
    throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`)
}
const line = (w) => w.page.locator('.outline-page.in')
const kept = async (w) => (await w.saved()).dashboards[w.on].layout
const at = async (w, x, y) => {
  const b = await w.page.locator('.dz').boundingBox()
  return [b.x + b.width * x, b.y + b.height * y]
}
const size = async (w, to) => {
  await w.page.locator('.dz button.dv:not(.off)').first().click()
  await w.page.locator('.dz input.dv').fill(to)
}
/** the middle of another dashboard's tab: dark while a mode is on */
const tab = async (w, n) => {
  const b = await w.a.tabs(w.page).nth(n).boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}

/** what the line offers, and one of them pressed */
const offers = (w) => w.page.locator('.outline-page-hung button').allInnerTexts()
const press = (w, name) => w.page.locator('.outline-page-hung').getByRole('button', { name, exact: true }).click()
const all = async (w) => (await w.saved()).dashboards[w.on]
const gear = (w, n) =>
  w.page
    .locator('.cfgo')
    .getByRole('button', { name: /^settings for/ })
    .nth(n)
    .click()

export default [
  {
    name: 'configure: nothing is written before Save, Cancel has all of it back, over the reload of a delete too',
    async run(w) {
      await w.go({ board: 2 })
      const before = await all(w),
        covers = () => w.page.locator('.cfgo b').allInnerTexts()
      await enter(w, 'Configure')
      await w.pass(400)
      const names = await covers()
      is(await offers(w), ['Cancel', 'Done'], 'nothing changed')
      const b = await w.page.locator('.outline-page-hung').boundingBox()
      is([b.x + b.width / 2, b.y + b.height], [800, 36], 'in the middle of the top edge')
      const change = async () => {
        await gear(w, 0)
        await w.pass(800)
        const box = w.a.dialog(w.page)
        await box.getByLabel('Title', { exact: true }).fill('Renamed')
        await box.locator('[data-do=apply]').click()
        await w.pass(800)
        is(await offers(w), ['Cancel', 'Save'], 'one changed')
        is((await covers())[0], 'Renamed', 'its new name')
        await w.page
          .locator('.cfgo')
          .getByRole('button', { name: /^delete/ })
          .nth(1)
          .click()
        await w.page.locator('.cfgo').getByRole('button', { name: 'Delete', exact: true }).click()
        await w.pass(1500)
        await w.until(line(w))
        is([await covers(), await offers(w)], [['Renamed'], ['Cancel', 'Save']], 'and one deleted')
        is(await all(w), before, 'nothing is written yet')
      }
      await change()
      await press(w, 'Cancel')
      await w.pass(1500)
      is([await line(w).count(), await w.panels().count()], [0, 2], 'cancelled: both panels again')
      is(await all(w), before, 'cancelled: as it was')
      await enter(w, 'Configure')
      await w.pass(400)
      is([await covers(), await offers(w)], [names, ['Cancel', 'Done']], 'and nothing of it is left')
      await change()
      await w.shot('to be saved')
      await press(w, 'Save')
      await w.pass(800)
      const now = await all(w)
      is([await line(w).count(), JSON.stringify(now).includes('Renamed')], [0, true], 'saved')
      if (JSON.stringify(now.layout) === JSON.stringify(before.layout)) throw new Error('the delete was not saved')
      await w.page.reload()
      await w.settle()
      is([await line(w).count(), await w.panels().count()], [0, 1], 'after a reload')
    },
  },
  {
    name: 'configure: a size changed is held over the reload it brings, and Escape keeps it',
    async run(w) {
      await w.go({ board: 2 })
      const before = await all(w)
      const resize = async () => {
        await enter(w, 'Configure')
        await w.pass(400)
        await gear(w, 0)
        await w.pass(800)
        await w.a
          .dialog(w.page)
          .getByRole('textbox', { name: /^Width/ })
          .fill('420px')
        await w.a.dialog(w.page).locator('[data-do=apply]').click()
        await w.pass(1500)
        await w.until(line(w))
        is(await offers(w), ['Cancel', 'Save'], 'a size changed')
        is((await w.panels().first().boundingBox()).width, 420, 'and on show')
        is(await all(w), before, 'nothing is written yet')
      }
      await resize()
      await press(w, 'Cancel')
      await w.pass(1500)
      is(await all(w), before, 'cancelled')
      await resize()
      await w.page.keyboard.press('Escape')
      await w.pass(800)
      is(await line(w).count(), 0, 'left')
      await w.page.reload()
      await w.settle()
      is((await w.panels().first().boundingBox()).width, 420, 'kept')
    },
  },
  {
    name: 'KPIs: Cancel puts all of them back, whatever was done and kept since',
    async run(w) {
      await w.go({ board: 1 })
      const n = (await w.saved()).dashboards[1].order.findIndex((p) => p.viz === '25-kpis'),
        v = await w.a.view(w.page, n),
        list = async () => (await w.saved()).dashboards[1].order[n].memory?.kpis ?? null,
        // a figure still on its way after a reload is marked as a made-up one: its name is what counts
        tiles = async () =>
          (await w.a.panels(w.page).nth(n).locator('.kt .l').allInnerTexts()).map((t) => t.replace(/\s*sample$/, '')),
        hung = w.page.locator('.outline-hung').getByRole('button')
      const was = [await list(), await tiles()]
      const edit = async () => {
        await w.a
          .bar(w.page, n)
          .getByTitle(/^edit the KPIs/)
          .click()
        await w.pass(600)
      }
      const mid = async (i) => {
        const b = await w.a.tile(v, i).boundingBox()
        return [b.x + b.width / 2, b.y + b.height / 2]
      }
      await edit()
      is(await hung.allInnerTexts(), ['Cancel', 'Add a KPI'], 'on the line')
      await w.shot('editing the KPIs')
      await w.a.tile(v, 2).click()
      await w.pass(500)
      await w.page.getByRole('button', { name: 'remove this KPI' }).click()
      await w.pass(600)
      await w.drag(await mid(0), await mid(3))
      await w.pass(600)
      if ((await tiles()).join() === was[1].join() || (await list()) === was[0]) throw new Error('nothing was changed')
      await hung.first().click()
      await w.pass(800)
      is([await list(), await tiles(), await hung.count()], [...was, 0], 'cancelled')
      await w.page.reload()
      await w.settle()
      is([await list(), await tiles()], was, 'after a reload')
      await edit()
      await w.drag(await mid(0), await mid(1))
      await w.pass(600)
      await w.page.keyboard.press('Escape')
      await w.pass(600)
      is(await hung.count(), 0, 'Escape leaves, a tile just moved or not')
      const [a, b, ...rest] = was[1]
      is(await tiles(), [b, a, ...rest], 'and keeps it')
      await edit()
      await w.a.tile(v, 2).click()
      await w.pass(500)
      await w.page.keyboard.press('Escape')
      await w.pass(500)
      is(await hung.count(), 2, 'Escape puts away only the card that is open')
    },
  },
  {
    name: 'edit layout: a panel deleted from its corner, taken back, and saved',
    async run(w) {
      await w.go({ board: 2 })
      const before = await kept(w),
        views = (await all(w)).order.map((p) => p.viz),
        bins = w.page.locator('.dz .del')
      await enter(w, 'Edit layout')
      await w.until(line(w))
      is(await bins.count(), 2, 'one on each panel')
      const b = await bins.first().boundingBox()
      is([b.x + b.width < 800, b.y], [true, 44], 'in the corner of the first')
      await size(w, '30%') // still being typed as the bin is pressed: both are done
      await bins.nth(1).click()
      await w.pass(300)
      is([await bins.count(), await offers(w)], [0, ['Cancel', 'Save']], 'the last one has none')
      await w.page.keyboard.press('Meta+z')
      await w.pass(300)
      is(await bins.count(), 2, 'taken back')
      is(Math.round((await bins.first().boundingBox()).x), 480 - 32, 'and the size typed is there')
      await w.page.keyboard.press('Meta+z')
      await w.pass(300)
      is(await offers(w), ['Cancel', 'Done'], 'all taken back')
      await bins.first().click()
      is(await kept(w), before, 'nothing is written yet')
      await press(w, 'Save')
      await w.until(w.panels())
      is(
        (await all(w)).order.map((p) => p.viz),
        [views[1]],
        'saved: the other one is left',
      )
    },
  },
  {
    name: 'edit layout: Cancel leaves it as it was, Done is Save once something is changed',
    async run(w) {
      await w.go({ board: 2 })
      const before = await kept(w)
      const edit = async () => {
        await enter(w, 'Edit layout')
        await w.until(line(w))
        is(await offers(w), ['Cancel', 'Done'], 'nothing changed')
      }
      await edit()
      await press(w, 'Done')
      await w.until(w.panels())
      await edit()
      await size(w, '30%')
      await w.page.keyboard.press('Enter')
      await w.pass(300)
      is(await offers(w), ['Cancel', 'Save'], 'one size changed')
      await press(w, 'Cancel')
      await w.until(w.panels())
      is(await kept(w), before, 'cancelled')
      await edit()
      await size(w, '30%')
      await w.page.locator('.outline-page-hung [data-do=save]').click()
      await w.until(w.panels())
      if (JSON.stringify(await kept(w)) === JSON.stringify(before)) throw new Error('Save lost the change')
    },
  },
  {
    name: 'configure: the line, a press on a cover stays, on the dark leaves and opens no tab',
    async run(w) {
      await w.go({ board: 1 })
      const covers = () => w.page.locator('.cfgo').count()
      await enter(w, 'Configure')
      await w.pass(400)
      is([await line(w).count(), await covers(), await w.page.locator('.floatbar').count()], [1, 10, 0], 'on')
      const r = await line(w).boundingBox()
      is([r.x, r.y, r.width, r.height], [0, 36, 1600, 964], 'the line is round the dashboard')
      await w.shot('configure')
      await w.page.mouse.click(700, 130)
      await w.pass(300)
      is(await covers(), 10, 'after a press on a cover')
      const where = w.page.url()
      await w.page.mouse.click(...(await tab(w, 0)))
      await w.pass(600)
      is([await line(w).count(), await covers(), w.page.url()], [0, 0, where], 'after a press on the dark')
    },
  },
  {
    name: 'configure: Escape puts away the settings over it first, then leaves',
    async run(w) {
      await w.go({ board: 2 })
      await enter(w, 'Configure')
      await w.pass(400)
      await w.page
        .locator('.cfgo')
        .getByRole('button', { name: /^settings for/ })
        .nth(1)
        .click()
      await w.pass(800)
      is(await w.a.dialog(w.page).count(), 1, 'its settings')
      await w.shot('settings over it')
      await w.page.keyboard.press('Escape')
      await w.pass(500)
      is([await w.a.dialog(w.page).count(), await w.page.locator('.cfgo').count()], [0, 2], 'after one Escape')
      await w.page.keyboard.press('Escape')
      await w.pass(500)
      is([await line(w).count(), await w.page.locator('.cfgo').count()], [0, 0], 'after another')
    },
  },
  {
    name: 'edit layout: left by the dark or by Escape the changes are kept, a size still being typed too',
    async run(w) {
      await w.go({ board: 2 })
      const edit = async () => {
        await enter(w, 'Edit layout')
        await w.until(line(w))
      }
      await edit()
      is(await w.page.locator('.dz .floatbar').count(), 0, 'floating bars')
      await w.shot('edit layout')
      const before = await kept(w)
      await w.page.keyboard.press('Escape')
      await w.until(w.panels())
      is(await kept(w), before, 'left with nothing changed')
      await edit()
      await size(w, '500px')
      await w.page.mouse.click(...(await tab(w, 0)))
      await w.until(w.panels())
      const px = await kept(w)
      if (JSON.stringify(px) === JSON.stringify(before)) throw new Error('the size being typed was lost')
      is(await w.panels().count(), 2, 'and the same dashboard is there, with its panels')
      await edit()
      await w.page.mouse.click(...(await at(w, 500 / 1600, 0.3)))
      await w.pass(300)
      await w.page.keyboard.press('Escape')
      await w.pass(300)
      is(await line(w).count(), 1, 'Escape lets go of a line first')
      await size(w, '30%')
      await w.page.keyboard.press('Enter')
      await w.pass(300)
      await w.page.keyboard.press('Escape')
      await w.until(w.panels())
      const part = await kept(w)
      if (JSON.stringify(part) === JSON.stringify(px)) throw new Error('left by Escape, the change was lost')
      await edit()
      await size(w, '60%')
      await w.page.keyboard.press('Enter')
      await w.pass(300)
      await w.page.keyboard.press('Meta+z')
      await w.pass(300)
      await w.page.keyboard.press('Escape')
      await w.until(w.panels())
      is(await kept(w), part, 'all taken back, then left')
    },
  },
  {
    name: 'a new dashboard: asked for over the one that is open, made once chosen; drawn, the dark makes it',
    async run(w) {
      await w.go({ board: 0 })
      const had = (await w.get('/api/dashboards')).length,
        before = await w.panels().count()
      const asked = w.page.getByRole('dialog', { name: 'new dashboard' }),
        here = w.page.url()
      for (const away of [() => w.page.keyboard.press('Escape'), () => w.page.mouse.click(8, 400)]) {
        await w.a.another(w.page).click()
        await w.pass(300)
        is([await asked.count(), await line(w).count()], [1, 0], 'asked over the dashboard')
        await away()
        await w.pass(300)
        is([await asked.count(), w.page.url(), await w.panels().count()], [0, here, before], 'put away')
      }
      is((await w.get('/api/dashboards')).length, had, 'nothing was made')
      const custom = async () => {
        await w.a.another(w.page).click()
        await w.pass(300)
        await asked.getByRole('button', { name: /^Custom/ }).click()
        await w.page.waitForURL(/\?draw$/)
        await w.settle()
      }
      await custom()
      await w.pass(500)
      is(await line(w).count(), 1, 'while drawing')
      await w.page.mouse.click(...(await tab(w, 0)))
      await w.pass(500)
      await w.until(w.panels())
      is([await line(w).count(), w.page.url()], [0, here], 'nothing drawn: back where it was asked for')
      await custom()
      await w.pass(500)
      await w.drag(await at(w, 0.4, 0.02), await at(w, 0.4, 0.98))
      await w.page.keyboard.press('Enter') // not for the card that was pressed: what is drawn stays
      await w.page.mouse.click(...(await tab(w, 0)))
      await w.until(w.panels())
      is([(await w.get('/api/dashboards')).length, await w.panels().count()], [had + 1, 2], 'made')
      const bars = await w.page.getByRole('button', { name: /^(Layout|Hide)$/ }).count()
      is(bars, 0, 'nothing floats over it, though its panels are empty')
      await w.a.another(w.page).click()
      await w.pass(300)
      await asked.getByRole('button', { name: /^Three columns/ }).click()
      await w.page.waitForURL((u) => /\/d\/\w+$/.test(u.pathname) && u.href !== here)
      await w.until(w.panels())
      const all = await w.get('/api/dashboards')
      is([all.length, all.at(-1).title], [had + 2, 'New dashboard'], 'made from a layout')
    },
  },
].map((s) => ({ ...s, covers: 'C6 C15 C16', now: true }))
