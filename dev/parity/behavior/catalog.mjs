// The catalog and views alone. CAPABILITIES C21–C25, C29.
export default [
  {
    name: 'arrows change the view; the filter; modes; docs; a link comes back',
    covers: 'C21 C22 C23',
    async run(w) {
      await w.go({ path: '/catalog#02-river' })
      await w.look('one')
      for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp']) {
        await w.page.keyboard.press(key)
        await w.pass(1500)
        w.say(key, await w.where())
      }
      for (const name of ['Grid', 'Configure', 'Full screen']) {
        await w.a.modes(w.page).getByRole('button', { name, exact: true }).click()
        await w.pass(2500)
        await w.look(name)
        w.say(`${name}: views`, await w.a.stages(w.page))
      }
      await w.a.modes(w.page).getByRole('button', { name: 'Docs', exact: true }).click()
      await w.pass(800)
      await w.look('docs')
      await w.page.reload()
      await w.settle()
      await w.look('after a reload')
      w.say('kept in the browser', await w.page.evaluate(() => Object.keys(localStorage).sort()))
    },
  },
  {
    name: 'every form of the address',
    covers: 'C23',
    async run(w) {
      for (const h of [
        '#25-kpis?mode=configure&size=900x420&p.bar=bottom',
        '#25-kpis?mode=grid&docs&o.period=30',
        '#grid:fleet-watch',
        '#18-timeline?o.span=30d&o.controls=none',
        '#29-token-heatmap?o.base=target&o.target=3M',
        '#25-kpis?p.live=off&mode=configure',
      ]) {
        await w.go({ path: `/catalog${h}` })
        await w.look(h)
        await w.shot(h, w.a.stageBox(w.page))
      }
    },
  },
  {
    name: 'a view on its own page: its bar, its links, a choice in its address',
    covers: 'C25',
    async run(w) {
      for (const m of ['11-equalizer', '16-run', '20-trends', '10-radar']) {
        await w.go({ path: `/view.html?m=${m}&sample` })
        const b = w.a.alone(w.page).getByRole('button')
        w.say(m, await w.read(w.a.alone(w.page)))
        for (let i = 0; i < Math.min(5, await b.count()); i++) {
          if (await b.nth(i).isVisible()) {
            await b
              .nth(i)
              .click({ timeout: 1500 })
              .catch(() => {})
            await w.pass(400)
          }
        }
        await w.settle(1500)
        await w.look(`${m} after its first buttons`)
      }
      await w.go({ path: '/view.html?m=20-trends' })
      await w.page.keyboard.press('Space')
      await w.pass(300)
      await w.page.keyboard.press('ArrowLeft')
      await w.pass(600)
      await w.look('keys')
    },
  },
  {
    name: 'the grid page: a line dragged is kept in the browser',
    covers: 'C29',
    async run(w) {
      await w.go({ path: '/grid.html?g=fleet-watch&sample' })
      const b = await w.a.lines(w.page).nth(0).boundingBox()
      await w.drag([b.x + b.width / 2, 400], [b.x + 80, 400])
      await w.page.reload()
      await w.settle()
      w.say('line', Math.round((await w.a.lines(w.page).nth(0).boundingBox()).x))
      w.say(
        'kept',
        await w.page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('builder-viz-grid'))),
      )
    },
  },
  {
    name: 'approved and taken back, and where it is in use',
    covers: 'C24',
    dev: true,
    async run(w) {
      await w.go({ path: '/catalog#26-focus' })
      const press = async (name) => {
        await w.a.modes(w.page).getByRole('button', { name }).first().click()
        await new Promise((yes) => setTimeout(yes, 800))
        await w.page.waitForLoadState('load')
        await w.pass(600) /* its file changes, and the page loads again when the disk says so */
        await w.look(String(name))
        w.say(
          'approved',
          (await w.get('/api/vizzes')).filter((v) => v.approved).map((v) => v.id),
        )
      }
      await press(/^Approve$/)
      await press(/Approved/)
      await w.go({ path: '/catalog#21-worklist' })
      await press(/Approved/)
      await w.shot('in use', w.a.stageBox(w.page))
    },
  },
  {
    name: 'the list made wider and filtered; pictures of it stand still; Configure moved',
    covers: 'C21 C22 C23',
    async run(w) {
      await w.go({ path: '/catalog#02-river' })
      const edge = w.page.getByRole('separator', { name: /^width of the/ }),
        b = await edge.boundingBox(),
        wide = async () => Math.round((await edge.boundingBox()).x)
      await w.drag([b.x + b.width / 2, 500], [b.x + 90, 500])
      w.say('dragged', await wide())
      await edge.focus()
      await w.page.keyboard.press('ArrowRight')
      await w.pass(200)
      w.say('by an arrow', await wide())
      await w.page.keyboard.press('ArrowLeft')
      await w.page.mouse.dblclick((await wide()) + 1, 500)
      await w.pass(300)
      w.say('put back', await wide())
      await w.page.getByRole('navigation', { name: 'views' }).locator('input').first().fill('token')
      await w.pass(600)
      w.say('filtered', await w.read(w.page.getByRole('navigation', { name: 'views' })))
      await w.go({ path: '/catalog#17-tunnel?mode=configure' })
      await w.pass(4000)
      await w.shot('stills')
      await w.pass(3000)
      await w.shot('three seconds later')
    },
  },
]
