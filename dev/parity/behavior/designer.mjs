// The layout designer: its layouts, and lines drawn, moved, taken away and taken back. CAPABILITIES C14, C15, C16.
const fresh = async (w) => {
  await w.go({ board: 0 })
  await w.a.another(w.page).click()
  await w.settle()
}
const board = (w) => w.page.locator('.dz'),
  at = async (w, x, y) => {
    const b = await board(w).boundingBox()
    return [b.x + b.width * x, b.y + b.height * y]
  }
/** the board as drawn: its lines and words, to the pixel */
const drawn = (w) =>
  board(w)
    .locator(':scope > svg')
    .evaluate((s) => s.outerHTML.replace(/\d+\.\d+/g, (n) => Math.round(+n)))
const LAYOUTS = ['Single', 'Halves', 'Thirds', 'Sidebar and main', 'Stack', 'Quad', 'Strip']

export default [
  [0, 1, 2, 3],
  [4, 5, 6],
]
  .map((some) => ({
    name: `the ready layouts make their dashboards · ${some[0] + 1} on`,
    covers: 'C14 C16',
    async run(w) {
      await fresh(w)
      const names = await board(w).locator('.card b').allInnerTexts()
      w.say('offered', names)
      await w.shot('the choices')
      const first = names.length - 1 - LAYOUTS.length
      for (const i of some) {
        if (i !== some[0]) await fresh(w)
        await board(w)
          .locator('.card')
          .nth(first + i)
          .click()
        await w.until(w.panels())
        await w.look(names[first + i])
      }
    },
  }))
  .concat([
    {
      name: 'Custom: lines drawn, one moved, one deleted, undo, Escape by steps',
      covers: 'C14 C15',
      async run(w) {
        await fresh(w)
        await board(w)
          .getByRole('button', { name: /^Custom/ })
          .click()
        await w.pass(500)
        const look = async (n) => {
          await w.pass(400)
          w.say(n, await drawn(w))
          await w.shot(n)
        }
        await look('empty')
        await w.drag(await at(w, 0.4, 0.02), await at(w, 0.4, 0.98))
        await look('one line')
        await w.drag(await at(w, 0.42, 0.5), await at(w, 0.98, 0.5))
        await look('two')
        await w.drag(await at(w, 0.7, 0.52), await at(w, 0.7, 0.97))
        await look('three')
        const line = async () => {
          const b = await board(w).boundingBox()
          for (let f = 0.3; f < 0.5; f += 0.0025) {
            const p = [b.x + b.width * f, b.y + b.height * 0.25]
            await w.page.mouse.move(...p)
            await w.page.clock.runFor(20)
            if (
              /col|ew/.test(
                await board(w)
                  .locator(':scope > svg')
                  .evaluate((s) => getComputedStyle(s).cursor),
              )
            )
              return p
          }
          throw new Error('no line to take hold of')
        }
        const p = await line()
        w.say('the line is at', p.map(Math.round))
        await w.drag(p, [p[0] + 150, p[1]])
        await look('moved')
        await w.page.keyboard.press('Meta+z')
        await look('taken back')
        const q = await line()
        await w.page.mouse.click(...q)
        await look('picked out')
        await w.page.keyboard.press('Escape')
        await look('let go')
        await w.page.mouse.click(...(await line()))
        await w.page.keyboard.press('Delete')
        await look('deleted')
        await w.a.tool(w.page, 'undo').click()
        await look('and back')
        await w.page.keyboard.press('Escape')
        await look('to the layouts')
        await board(w)
          .getByRole('button', { name: /^Custom/ })
          .click()
        await w.pass(600)
        await look('drawn again')
        await w.a.tool(w.page, 'done').click()
        await w.until(w.panels())
        await w.look('made')
      },
    },
    {
      name: 'a size typed, on a dashboard that is there; Cancel; Hide',
      covers: 'C15',
      async run(w) {
        await w.go({ board: 2 })
        const edit = async () => {
          await w.a.tabs(w.page).locator('.more').click()
          await w.a.choice(w.page, 'Edit layout').click()
          await w.until(w.a.tool(w.page, 'done'))
        }
        await edit()
        await w.look('the editor')
        await w.shot('the editor')
        await w.page.mouse.click(...(await at(w, 0.25, 0.5)))
        await w.pass(400)
        await w.shot('a panel chosen')
        await board(w).locator('button.dv:not(.off)').first().click()
        await w.pass(200)
        await board(w)
          .getByRole('textbox', { name: /width|height/ })
          .fill('500px')
        await w.page.keyboard.press('Enter')
        await w.pass(500)
        w.say('500 px', await drawn(w))
        await w.a.tool(w.page, 'cancel').click()
        await w.until(w.panels())
        await w.look('left as it was')
        await edit()
        await w.page.mouse.click(...(await at(w, 0.25, 0.5)))
        await w.pass(300)
        await board(w).locator('button.dv:not(.off)').first().click()
        await board(w)
          .getByRole('textbox', { name: /width|height/ })
          .fill('30%')
        await w.page.keyboard.press('Enter')
        await w.pass(400)
        await w.a.tool(w.page, 'done').click()
        await w.until(w.panels())
        await w.look('30% kept')
      },
    },
    {
      name: 'a panel slid by its handle, a line shortened and run on, the toolbar moved and put away',
      covers: 'C14 C15',
      async run(w) {
        await fresh(w)
        await board(w)
          .getByRole('button', { name: /^Custom/ })
          .click()
        await w.pass(500)
        const look = async (n) => {
          await w.pass(400)
          w.say(n, await drawn(w))
          await w.shot(n)
        }
        for (const x of [0.25, 0.75]) await w.drag(await at(w, x, 0.03), await at(w, x, 0.97))
        await look('three across')
        await w.drag(await at(w, 0.5, 0.5), await at(w, 0.58, 0.5))
        await look('the middle one slid')
        await w.a.tool(w.page, 'undo').click()
        await look('and back')
        await w.drag(await at(w, 0.02, 0.3), await at(w, 0.98, 0.3))
        await look('a line across all three')
        await w.page.mouse.click(...(await at(w, 0.12, 0.3)))
        await look('picked out')
        await w.drag(await at(w, 0.998, 0.3), await at(w, 0.74, 0.3))
        await look('shortened')
        await w.drag(await at(w, 0.75, 0.3), await at(w, 0.99, 0.3))
        await look('run on')
        const g = await w.a.grip(w.page).boundingBox(),
          from = [g.x + g.width / 2, g.y + g.height / 2]
        await w.drag(from, [from[0] - 300, from[1] - 200])
        await look('the toolbar moved')
        await w.a.tool(w.page, 'go').click()
        await w.until(w.panels())
        await w.shot('made, its toolbar where it was left')
        await w.page.getByRole('button', { name: 'Hide', exact: true }).click()
        await w.pass(400)
        await w.shot('put away')
        await w.page.reload()
        await w.settle()
        await w.shot('and after a reload')
      },
    },
  ])
