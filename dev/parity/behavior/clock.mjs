// The clock and the timelines: the master timeline alone, and on a dashboard with others. CAPABILITIES C18.
const at = async (w, strip, f, dy = 0.6) => {
  const b = await strip.boundingBox()
  return [b.x + b.width * f, b.y + b.height * dy]
}
const cursor = (strip) => strip.evaluate((el) => getComputedStyle(el).cursor)
const timeline = async (w, n = 0) => {
  const all = (await w.saved()).dashboards[w.on].order.flatMap((p, i) => (p.viz === '18-timeline' ? [i] : []))
  return w.a.view(w.page, all[n])
}

export default [
  {
    name: 'keys and buttons: play, pause, skip, tasks, speeds, Live',
    covers: 'C18',
    async run(w) {
      await w.go({ board: 1 })
      const v = await timeline(w),
        press = async (name, sel) => {
          await v.locator(sel).click()
          await w.pass(400)
          w.say(name, await w.read(v))
        }
      await press('paused', '.play')
      await press('back', '.prev')
      await press('back again', '.prev')
      await press('forward', '.next')
      await press('60×', '[data-p="60"]')
      await press('task before', '.ptask')
      await press('next task', '.ntask')
      await press('playing', '.play')
      await w.pass(2000)
      w.say('two seconds on', await w.text(4))
      await w.shot('in the past')
      await w.a.bar(w.page, 9).getByText('Live', { exact: true }).click()
      await w.pass(400)
      w.say('now', await w.read(v))
      await w.shot('live again')
      for (const key of ['Space', 'ArrowLeft', 'ArrowRight', 'Shift+ArrowLeft']) {
        await w.page.keyboard.press(key)
        await w.pass(300)
        w.say(key, await w.read(v))
      }
    },
  },
  {
    name: 'keys go on reaching a timeline when what was in focus in it is not any more',
    covers: 'C18',
    async run(w) {
      await w.go({ board: 1 })
      const v = await timeline(w)
      await v.locator('.prev').click()
      await v.locator('.prev').evaluate((b) => b.blur())
      await w.pass(400)
      w.say('back', await w.read(v))
      for (const key of ['ArrowLeft', 'ArrowRight', 'Space']) {
        await w.page.keyboard.press(key)
        await w.pass(300)
        w.say(key, await w.read(v))
      }
      await w.a.tabs(w.page).nth(1).click()
      await w.pass(300)
      await w.page.keyboard.press('ArrowLeft')
      await w.pass(300)
      w.say('not once the page itself was pressed', await w.read(v))
    },
  },
  {
    name: 'the strip: a click, a drag, a pull past the end, the wheel, reset',
    covers: 'C18',
    async run(w) {
      await w.go({ board: 1 })
      const v = await timeline(w),
        s = w.a.strip(v),
        look = async (n) => {
          await w.pass(500)
          w.say(n, await w.read(v))
          await w.shot(n)
        }
      await w.page.mouse.move(...(await at(w, s, 0.4)))
      await w.pass(200)
      w.say('cursor on the strip', await cursor(s))
      await w.page.mouse.click(...(await at(w, s, 0.4)))
      await look('clicked')
      await w.pass(200)
      w.say('cursor on the playhead', await cursor(s))
      await w.drag(await at(w, s, 0.4), await at(w, s, 0.7))
      await look('playhead dragged')
      await w.drag(await at(w, s, 0.2), await at(w, s, 0.5))
      await look('strip dragged back')
      await w.drag(await at(w, s, 0.9), await at(w, s, 0.1), { up: false })
      await look('pulled past now')
      await w.page.mouse.up()
      await w.pass(1500)
      await look('sprung back')
      await w.page.mouse.move(...(await at(w, s, 0.5)))
      for (let i = 0; i < 6; i++) {
        await w.page.mouse.wheel(0, -60)
        await w.pass(50)
      }
      await look('zoomed in')
      for (let i = 0; i < 4; i++) {
        await w.page.mouse.wheel(80, 0)
        await w.pass(50)
      }
      await look('moved by the wheel')
      const back = w.a
        .bar(
          w.page,
          (await w.saved()).dashboards[1].order.findIndex((p) => p.viz === '18-timeline'),
        )
        .getByTitle(/back|reset/i)
        .first()
      await back.click()
      await look('reset')
    },
  },
  {
    name: "one timeline's window on another: moved and stretched",
    covers: 'C18',
    async run(w) {
      await w.go({ board: 0 })
      const v = await timeline(w, 1),
        s = w.a.strip(v),
        look = async (n) => {
          await w.pass(500)
          w.say(n, [await w.read(v), await w.read(await timeline(w, 0))])
          await w.shot(n)
        }
      const find = async (want) => {
        for (let f = 0.995; f > 0; f -= 0.0025) {
          const p = await at(w, s, f, 0.8)
          await w.page.mouse.move(...p)
          await w.pass(100)
          if ((await cursor(s)) === want) return p
        }
        return null
      }
      const grab = await find('grab')
      w.say('its window is at', grab?.map(Math.round))
      await w.drag(grab, [grab[0] - 300, grab[1]])
      await look('window moved')
      await w.pass(1000)
      await look('and stays')
    },
  },
]
