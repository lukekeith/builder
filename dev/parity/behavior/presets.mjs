// Presets in a panel's settings. CAPABILITIES C12.
export default [
  {
    name: 'saved, picked by the arrows, and its menu by keyboard: rename, duplicate, delete',
    covers: 'C12',
    async run(w) {
      await w.go({ board: 2 })
      await w.a.gear(w.page, 1).click()
      await w.pass(800)
      const d = w.a.dialog(w.page),
        k = w.page.keyboard,
        mine = async (n) => {
          await w.pass(900)
          w.say(n, [await w.read(d), (await w.get('/api/presets?viz=27-chart')).map((p) => [p.name, p.config, p.look])])
        }
      const name = d.getByRole('textbox', { name: 'name of the preset' }),
        tab = (n) =>
          d
            .getByRole('button', { name: n, exact: true })
            .or(d.getByRole('tab', { name: n, exact: true }))
            .first()
      await d.getByRole('button', { name: /^Save as/ }).click()
      await name.fill('Mine')
      await k.press('Enter')
      await mine('saved')
      await tab('Presets').click()
      await w.pass(1500)
      await mine('the list')
      await w.shot('the list')
      const dots = async (n) => {
        await d
          .getByRole('button', { name: `${n}: more` })
          .or(d.getByTitle(`${n}: more`))
          .first()
          .focus()
        await k.press('Enter')
        await w.pass(300)
      }
      await dots('Mine')
      w.say('its menu', await w.page.getByRole('menuitem').allInnerTexts())
      await k.press('ArrowDown')
      w.say('on', await w.page.evaluate(() => document.activeElement.textContent))
      await k.press('Escape')
      await w.pass(200)
      w.say('shut', await w.page.getByRole('menuitem').count())
      const pick = async (n, what) => {
        await dots(n)
        await w.page.getByRole('menuitem', { name: what }).click()
        await w.pass(300)
      }
      await pick('Mine', 'Rename')
      await name.fill('Ours')
      await k.press('Enter')
      await mine('renamed')
      await pick('Ours', 'Rename')
      await name.fill('No')
      await k.press('Escape')
      await mine('a rename taken back')
      await pick('Ours', 'Duplicate')
      await k.press('Enter')
      await mine('a copy')
      await pick('Ours', 'Delete')
      await w.shot('asked')
      await d.getByRole('button', { name: 'Delete', exact: true }).click()
      await mine('one deleted')
      await d.locator('.prs-pick').first().click()
      await w.pass(400)
      for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) {
        await k.press(key)
        await w.pass(400)
        w.say(key, [await w.read(d.locator('.prs-pick[aria-pressed=true]').first())])
      }
    },
  },
]
