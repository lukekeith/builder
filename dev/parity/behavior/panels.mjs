// A panel's settings: choosing a view, every option of every view, presets, the title bar. CAPABILITIES C9, C10, C12,
// C19, C20.
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { make } from '../trees.mjs'
import SPREAD from '../../../app/views/spread/view.js'
import { VIEWS } from '../../../app/views/index.js'
import { approved } from '../../../app/views/approved.js'

const { SCENES } = await import(pathToFileURL(join(make('pin'), 'mockups/lib/scenes.js')).href)
const other = (o) =>
  o.values
    ? o.values.find((v) => String(v) !== String(o.default ?? ''))
    : {
        number: '12',
        amount: '3M',
        color: 'green',
        side: 'top',
        text: { p: '3d', lap: '6h', limit: '30d' }[o.key] ?? '7d',
      }[o.type]

const kindOf = (o) => (o.type === 'choice' && o.values.length > 3 ? 'many' : o.type)

// each option set in turn, saved, read back, and cleared again, by what the page is told and what it then draws
const options = SCENES.filter((v) => v.approved).map((v) => ({
  name: `${v.id}: each option set and cleared`,
  covers: 'C10',
  async run(w) {
    const id = await w.board(2),
      panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1]
    for (const o of v.options.filter((x) => x.key && other(x) != null).concat({ key: null })) {
      const r = await w.send('PATCH', `/api/panels/${panel}`, { viz: v.id, config: o.key ? { [o.key]: other(o) } : {} })
      w.say(`${o.key} saved`, r)
      if (!w.page) await w.go({ board: 2 })
      else {
        await w.page.goto(w.url(`/d/${id}`))
        await w.settle(1500)
      }
      w.say(`${o.key} drawn`, await w.text(1))
      await w.shot(`${o.key}`, 1)
    }
  },
}))

// each view that has settings: one of them changed, left, changed again and applied
const inPlace = [0, 1, 2].map((part) => ({
  name: `a setting is taken by the view that is up, and the dashboard has it only once it is applied: ${part + 1} of 3`,
  covers: 'C10',
  now: true,
  async run(w) {
    const id = await w.board(2),
      panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1],
      kept = async () => (await w.get(`/api/dashboards/${id}`)).panels[panel].config ?? {},
      must = (ok, what) => {
        if (!ok) throw new Error(what)
      },
      // the view's own element: another in its place is the view drawn again
      mark = (of) => of.evaluate((el) => (el.dataset.mine = 'yes')),
      same = (of) => of.evaluate((el) => el.dataset.mine === 'yes')
    for (const v of Object.values(VIEWS).filter(
      (x) => approved.includes(x.name) && approved.indexOf(x.name) % 3 === part,
    )) {
      const can = ['flag', 'choice'].flatMap((t) => v.options.filter((x) => x.type === t && !x.when))
      let o = null
      if (!can.length) continue
      const given = await w.send('PATCH', `/api/panels/${panel}`, { viz: v.id, config: {} })
      if (given.status !== 200) {
        w.say(`${v.name}: not one this monitor allows`, true)
        continue
      }
      if (w.page) {
        await w.page.goto(w.url(`/d/${id}`))
        await w.settle(900)
      } else await w.go({ board: 2 })
      const own = w.page.locator('.panelframe-view .panel').nth(1),
        d = w.a.dialog(w.page),
        shown = d.locator('.shot .panel').first(),
        change = async () => {
          await w.a.gear(w.page, 1).click()
          const conf = d.getByRole('tab', { name: 'Configure' })
          if (await conf.count()) await conf.click()
          await w.pass(900)
          await mark(shown)
          const box = (x) =>
            x.type === 'flag'
              ? d.getByRole('checkbox', { name: x.title })
              : d.getByRole('group', { name: x.title, exact: true }).getByRole('button')
          for (const x of can) if (!o && (await box(x).count())) o = x
          must(o, `${v.name}: none of its settings is there: ${await d.innerText()}`)
          if (o.type === 'flag') await d.getByRole('checkbox', { name: o.title }).first().click()
          else {
            const all = d.getByRole('group', { name: o.title, exact: true }).first().getByRole('button'),
              to = o.values.findLast((x) => String(x) !== String(o.default))
            if ((await all.count()) >= o.values.length) await all.nth(o.values.indexOf(to)).click()
            else {
              await all.last().click()
              await w.page
                .getByRole('button', { name: String(o.names?.[o.values.indexOf(to)] ?? to), exact: true })
                .last()
                .click()
            }
          }
          await w.pass(400)
          must(await same(shown), `${v.name} ${o.key}: its preview was drawn again`)
        }
      await mark(own)
      await change()
      await d.locator('[data-do=cancel]').first().click()
      await w.pass(300)
      must(!Object.keys(await kept()).length && (await same(own)), `${v.name}: left, and yet changed`)
      await change()
      await d.getByRole('button', { name: 'Apply' }).click()
      await w.pass(500)
      must(o.key in (await kept()), `${v.name} ${o.key}: applied, and not kept: ${JSON.stringify(await kept())}`)
      must(await same(own), `${v.name} ${o.key}: the panel was drawn again`)
      w.say(v.name, o.key)
    }
  },
}))

export default [
  {
    name: 'a view chosen: searched for, picked, named, sized, pinned, saved',
    covers: 'C9 C10',
    now: true,
    async run(w) {
      await w.go({ board: 2 })
      await w.a.gear(w.page, 1).click()
      await w.pass(800)
      const d = w.a.dialog(w.page)
      await w.shot('settings')
      w.say('settings', await w.read(d))
      await d.locator('.bar [data-do=back]').click()
      await w.pass(4000)
      w.say('views, best fit first', await w.read(d))
      await w.shot('views')
      await d.getByRole('textbox', { name: 'search views' }).fill('token')
      await w.pass(400)
      w.say('searched', await w.read(d))
      await d.getByRole('button', { name: /Token monitor/ }).click()
      await w.pass(1200)
      w.say('presets of the view', await w.read(d))
      await w.shot('presets')
      await d
        .getByRole('tab', { name: 'Configure' })
        .or(d.getByRole('button', { name: 'Configure' }))
        .first()
        .click()
      await w.pass(800)
      w.say('its form', await w.read(d))
      await w.shot('form')
      await d.getByRole('textbox').first().fill('Tokens here')
      await w.page.keyboard.press('Enter')
      await w.pass(2500)
      await w.look('saved')
    },
  },
  {
    name: 'a metric picked, and a kind of chart: the views that show it, set up to, and another way to show it',
    covers: 'C9 C10',
    now: true,
    async run(w) {
      const id = await w.board(2),
        panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1],
        must = (ok, what) => {
          if (!ok) throw new Error(what)
        }
      await w.go({ board: 2 })
      await w.a.gear(w.page, 1).click()
      await w.pass(800)
      const d = w.a.dialog(w.page)
      await d.locator('[data-do=back]').first().click()
      await d.getByRole('textbox', { name: 'search views' }).fill('lines')
      const cards = d.locator('.vc'),
        tag = (name) => d.getByRole('group', { name: 'chart type' }).getByRole('button', { name, exact: true })
      must((await cards.count()) === 7, 'seven views show lines added')
      must((await d.locator('.vl .panel').count()) === 0, 'a view was drawn, where a picture does')
      must(await tag('Treemap').isDisabled(), 'a kind of chart it has no view of')
      await tag('Line').click()
      must((await cards.count()) === 1, 'the metric and the kind together')
      await d.getByRole('textbox', { name: 'search views' }).fill('')
      await tag('Density').click()
      must((await cards.count()) === 13, 'Run density and Spread, once for each metric they show')
      await w.shot('density')
      await tag('Heatmap').click()
      must((await cards.filter({ hasText: 'Commits' }).count()) === 1, 'the heatmap, for each metric it shows')
      await tag('Line').click()
      must((await d.locator('.list h4').count()) > 3, 'many cards, under headings')
      await tag('Radial').click()
      await cards.filter({ hasText: 'Sessions' }).click()
      await w.pass(800)
      must((await d.locator('.set button.on[data-v=rings]').count()) === 1, 'a card opens as its picture has it')
      await d.locator('[data-do=back]').first().click()
      await d.getByRole('button', { name: 'All', exact: true }).click()
      await tag('Board').click()
      must((await cards.filter({ hasText: 'Pipeline' }).count()) === 1, 'the boards, with no metric picked')
      await d.getByRole('button', { name: 'Lines added', exact: true }).click()
      must((await cards.count()) === 7, 'a metric with no board shows what it has')
      await cards.filter({ hasText: 'KPIs' }).click()
      await w.pass(800)
      await d.getByRole('tab', { name: 'Data' }).click()
      await d.getByRole('button', { name: 'KPI chart' }).click()
      await w.pass(800)
      await d.getByRole('button', { name: 'Apply' }).click()
      await w.pass(2500)
      const now = (await w.get(`/api/dashboards/${id}`)).panels[panel]
      must(now.config?.kpi === 'lines-added', `kept: ${JSON.stringify(now)}`)
      must(!('kpis' in now.config), 'the view left behind left its setting')
    },
  },
  {
    name: 'other data picked in the settings: the same chart shows it, set up as it was',
    covers: 'C10',
    now: true,
    async run(w) {
      const id = await w.board(2),
        panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1],
        must = (ok, what) => {
          if (!ok) throw new Error(what)
        },
        set = { measure: 'tokens', drawn: 'flow', by: 'project' }
      await w.send('PATCH', `/api/panels/${panel}`, { viz: SPREAD.id, config: set })
      await w.go({ board: 2 })
      await w.a.gear(w.page, 1).click()
      await w.pass(800)
      const d = w.a.dialog(w.page),
        cards = d.locator('.data-card'),
        on = d.locator('.data-card.on')
      await d.getByRole('tab', { name: 'Data' }).click()
      must((await cards.count()) === 7, 'everything Spread can show')
      must(/Tokens written[^]*Best for:/.test(await on.innerText()), 'it says what is shown, and what that is best for')
      await w.shot('data')
      await cards.getByRole('button', { name: /^Lines added/ }).click()
      await w.pass(800)
      must((await on.innerText()).includes('Lines added'), 'it says what is shown now')
      await d.getByRole('tab', { name: 'Configure' }).click()
      await d.locator('.pform .select-drop button').first().click()
      await w.page.keyboard.press('Escape')
      must(
        (await w.page.locator('.select-menu').count()) === 0 && (await d.isVisible()),
        'Escape closes the menu alone',
      )
      await d.getByRole('button', { name: 'Apply' }).click()
      await w.pass(2500)
      const now = (await w.get(`/api/dashboards/${id}`)).panels[panel]
      must(
        now.viz === SPREAD.id &&
          Object.keys(now.config).length === 3 &&
          Object.entries({ ...set, measure: 'lines-added' }).every(([k, v]) => now.config[k] === v),
        `kept: ${JSON.stringify(now)}`,
      )
    },
  },
  {
    name: 'what was picked in a title bar is what its settings open with, and what is applied there is shown',
    covers: 'C10',
    now: true,
    async run(w) {
      const id = await w.board(2),
        panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1],
        must = (ok, what) => {
          if (!ok) throw new Error(what)
        }
      await w.send('PATCH', `/api/panels/${panel}`, {
        viz: SPREAD.id,
        config: { size: 'alike' },
        picks: { 'sized by': 'Runs at work, live' },
        memory: { turning: false },
      })
      await w.go({ board: 2 })
      await w.a.gear(w.page, 1).click()
      await w.pass(800)
      const d = w.a.dialog(w.page),
        text = await d.innerText()
      must(/runs at work, live/i.test(text), 'the settings say what was picked')
      await w.shot('settings')
      await d.getByRole('button', { name: 'Apply' }).click()
      await w.pass(2500)
      const now = (await w.get(`/api/dashboards/${id}`)).panels[panel]
      must(now.config?.size === 'agents' && now.config?.turning === 'off', `kept: ${JSON.stringify(now)}`)
      must(!now.picks && !now.memory, `still picked: ${JSON.stringify(now)}`)
    },
  },
  {
    name: 'every kind of control in the form worked by hand',
    covers: 'C10',
    async run(w) {
      const id = await w.board(2),
        panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1],
        seen = new Set(),
        kinds = ['choice', 'many', 'flag', 'color', 'side', 'amount', 'number', 'text']
      for (const v of SCENES.filter((x) => x.approved)) {
        const mine = v.options.filter((o) => o.key && !seen.has(kindOf(o)) && kinds.includes(kindOf(o)))
        if (!mine.length) continue
        const config = Object.assign(
          {},
          ...mine.map((o) => Object.fromEntries(Object.entries(o.when ?? {}).map(([k, x]) => [k, [x].flat()[0]]))),
        ) // what has to be chosen before it is offered
        await w.send('PATCH', `/api/panels/${panel}`, { viz: v.id, config })
        if (w.page) {
          await w.page.goto(w.url(`/d/${id}`))
          await w.settle(1500)
        } else await w.go({ board: 2 })
        await w.a.gear(w.page, 1).click()
        await w.pass(800)
        const d = w.a.dialog(w.page),
          conf = d.getByRole('tab', { name: 'Configure' })
        if (await conf.count()) await conf.click()
        await w.pass(500)
        for (const o of mine) {
          if (seen.has(kindOf(o))) continue
          const name = `${kindOf(o)} · ${v.id} ${o.key}`,
            group = d.getByRole('group', { name: o.title, exact: true }).first(),
            say = async (when) => {
              await w.pass(300)
              w.say(`${name}: ${when}`, await w.read(d))
              await w.shot(`${name}: ${when}`)
            }
          if (o.type === 'flag') {
            const box = d.getByRole('checkbox', { name: o.title }).first()
            await box.click()
            await say('pressed')
          } else if (o.type === 'choice') {
            const b = group.getByRole('button')
            await b.last().click()
            await say('pressed')
            await w.page
              .getByRole('button', { name: String(o.names?.at(-1) ?? o.values.at(-1)), exact: true })
              .last()
              .click()
            await say('picked')
          } else if (o.type === 'color') {
            const b = group.getByRole('button', { name: o.title })
            await b.click()
            await say('its palette')
            await w.page.keyboard.press('ArrowRight')
            await w.page.keyboard.press('Enter')
            await say('picked')
          } else if (o.type === 'side') {
            await group.getByRole('radiogroup').focus()
            for (const k of ['ArrowUp', 'ArrowLeft']) await w.page.keyboard.press(k)
            await say('by the arrows')
          } else {
            const box = d.getByRole(o.type === 'number' ? 'spinbutton' : 'textbox', { name: o.title }).first()
            if (!(await box.count())) continue
            await box.fill(o.type === 'number' ? '7' : 'nonsense')
            await say('typed')
          }
          seen.add(kindOf(o))
        }
        const hint = d.getByRole('note').first()
        if (await hint.count()) {
          await hint.hover()
          await w.pass(300)
          await w.shot(`${v.id}: a hint`)
        }
        if (await d.count()) await d.locator('[data-do=cancel]').first().click()
        await w.pass(400)
        if (seen.size === kinds.length) break
      }
      w.say('kinds worked', [...seen].sort())
      const left = kinds.filter(
        (k) => !seen.has(k) && SCENES.some((v) => v.approved && v.options.some((o) => o.key && kindOf(o) === k)),
      )
      if (left.length) throw new Error(`not worked: ${left.join(' ')}`)
    },
  },
  {
    name: 'settings left by Escape, by Cancel and by a press outside change nothing',
    covers: 'C9',
    async run(w) {
      await w.go({ board: 2 })
      for (const leave of [
        () => w.page.keyboard.press('Escape'),
        () => w.a.dialog(w.page).locator('[data-do=cancel]').first().click(),
        () => w.page.mouse.click(5, 990),
      ]) {
        await w.a.gear(w.page, 1).click()
        await w.pass(500)
        await w.a.dialog(w.page).getByRole('textbox').first().fill('Not kept')
        await leave()
        await w.pass(600)
        w.say('open', await w.a.dialog(w.page).count())
      }
      await w.look('as it was')
    },
  },
  {
    name: 'a width typed as pixels, as a share, and as nonsense',
    covers: 'C10',
    async run(w) {
      await w.go({ board: 2 })
      for (const [how, text] of [
        ['pixels', '700'],
        ['a share', '35%'],
        ['nonsense', 'wide'],
      ]) {
        await w.a.gear(w.page, 1).click()
        await w.pass(600)
        const box = w.a.dialog(w.page).getByRole('textbox').nth(1)
        await box.fill(text)
        await box.press('Enter')
        await w.settle()
        await w.look(how)
        if (await w.a.dialog(w.page).count()) {
          w.say('it says', await w.read(w.a.dialog(w.page).locator('.err')))
          await w.page.keyboard.press('Escape')
          await w.pass(400)
        }
      }
    },
  },
  {
    name: 'the settings dialog is dragged, and put back in the middle',
    covers: 'C9',
    async run(w) {
      await w.go({ board: 2 })
      await w.a.gear(w.page, 1).click()
      await w.pass(500)
      const d = w.a.dialog(w.page),
        box = async () => {
          const b = await d.boundingBox()
          return [Math.round(b.x), Math.round(b.y)]
        },
        from = await d.boundingBox()
      await w.drag([from.x + 300, from.y + 14], [from.x + 500, from.y + 90])
      w.say('moved', await box())
      await w.page.mouse.dblclick(from.x + 500, from.y + 90)
      await w.pass(300)
      w.say('back', await box())
    },
  },
  {
    name: 'a title bar on top, below and gone',
    covers: 'C19',
    async run(w) {
      const id = await w.board(2),
        panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1]
      await w.go({ board: 2 })
      for (const bar of ['bottom', 'none', 'top']) {
        await w.send('PATCH', `/api/panels/${panel}`, { bar })
        await w.page.reload()
        await w.settle()
        await w.look(bar)
        await w.shot(bar)
      }
    },
  },
  {
    name: 'choices in a title bar are kept by the panel and come back',
    covers: 'C19',
    async run(w) {
      for (const viz of ['20-trends', '10-radar', '17-tunnel', '02-river']) {
        const id = await w.board(2),
          panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[1]
        await w.send('PATCH', `/api/panels/${panel}`, { viz, config: {}, picks: null })
        if (w.page) {
          await w.page.goto(w.url(`/d/${id}`))
          await w.settle()
        } else await w.go({ board: 2 })
        const buttons = w.a.bar(w.page, 1).getByRole('button'),
          n = await buttons.count()
        w.say(`${viz} bar`, await w.read(w.a.bar(w.page, 1)))
        for (let i = 0; i < Math.min(n, 4); i++) {
          const b = buttons.nth(i)
          if (
            /settings|Live/.test(`${await b.getAttribute('aria-label')} ${await b.textContent()}`) ||
            !(await b.isVisible())
          )
            continue
          await b.click()
          await w.pass(300)
        }
        await w.page.keyboard.press('Escape')
        await w.pass(800)
        await w.look(`${viz} picked`)
        await w.page.reload()
        await w.settle()
        w.say(`${viz} after a reload`, await w.read(w.a.bar(w.page, 1)))
      }
    },
  },
  {
    name: 'what is under the pointer is told, in every view',
    covers: 'C18',
    async run(w) {
      const id = await w.board(1),
        panel = Object.keys((await w.get(`/api/dashboards/${id}`)).panels)[0]
      for (const v of SCENES.filter((x) => x.approved)) {
        await w.send('PATCH', `/api/panels/${panel}`, { viz: v.id, config: {}, picks: null })
        if (w.page) {
          await w.page.goto(w.url(`/d/${id}`))
          await w.settle()
        } else await w.go({ board: 1 })
        const b = await w.panels().nth(0).boundingBox()
        for (const [i, [x, y]] of [
          [0.12, 0.3],
          [0.5, 0.5],
          [0.82, 0.72],
        ].entries()) {
          await w.page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 3 })
          await w.pass(1000)
          await w.shot(`${v.id} ${i}`)
        }
      }
    },
  },
  ...options,
  ...inPlace,
]
