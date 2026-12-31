// What is looked at: the work list, links to a run, KPIs, waits. CAPABILITIES C17, C20.
export default [
  { name: 'the work list: search, pick, pick several, arrows', covers: 'C17', async run(w) {
    await w.go({ board: 0 }); const v = w.a.view(w.page, 0), find = v.getByLabel('Search work'), row = (n) => w.a.row(v, n)
    w.say('list', await w.text(0)); await find.fill('checkout'); await w.pass(400); w.say('searched', await w.text(0))
    await find.press('ArrowDown'); await find.press('ArrowDown'); await find.press('Enter'); await w.settle(); await w.look('picked by the keys'); await w.shot('picked')
    await find.press('Escape'); await w.pass(500); w.say('search cleared', await w.text(0))
    await row(2).click(); await w.settle(); await w.look('picked by a click'); await row(3).click({ modifiers: ['Meta'] }); await w.settle(); await w.look('and one more'); await w.shot('two picked')
    await v.getByRole('button', { name: 'Filters' }).click(); await w.pass(500); await w.shot('filters'); await w.page.keyboard.press('Escape'); await w.pass(300)
  } },
  { name: 'a link opens on the run it names, and a dead one does not break the page', covers: 'C17', async run(w) {
    const work = await w.get('/api/work'), one = JSON.stringify(work).match(/"id":"([0-9a-f-]{20,})"/)?.[1]
    for (const run of [`fleet:${one}`, 'fleet:gone', 'nonsense']) { await w.go({ path: `/d/${await w.board(0)}?run=${run}` }); await w.look(run.startsWith('fleet:g') ? 'gone' : run === 'nonsense' ? run : 'named') }
  } },
  { name: 'KPIs: added, moved, edited, cancelled, removed', covers: 'C20', async run(w) {
    await w.go({ board: 1 }); const n = (await w.saved()).dashboards[1].order.findIndex((p) => p.viz === '25-kpis'), v = w.a.view(w.page, n), bar = w.a.bar(w.page, n)
    w.say('tiles', await w.text(n)); await bar.getByTitle(/^edit the KPIs/).click(); await w.pass(600); await w.shot('editing', n); w.say('editing', await w.text(n))
    await w.a.tile(v, 2).click(); await w.pass(500); await w.shot('a tile\'s settings'); await w.page.getByRole('button', { name: 'remove this KPI' }).click(); await w.pass(600); await w.look('one removed'); w.say('tiles left', await w.text(n))
    const mid = async (i) => { const b = await w.a.tile(v, i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    await w.drag(await mid(0), await mid(3)); await w.look('one moved'); w.say('in the new order', await w.text(n))
    const add = async () => { await w.page.getByRole('button', { name: 'Add a KPI' }).click(); await w.pass(500); return w.page.getByRole('dialog', { name: 'choose a KPI' }) }
    let d = await add(); await w.shot('adding'); await w.page.keyboard.press('Escape'); await w.pass(500); w.say('closed', await d.count()); await w.look('nothing added')
    d = await add(); await d.getByRole('textbox', { name: 'search the KPIs' }).fill('agent'); await w.pass(300); w.say('found', await w.read(d)); await w.page.keyboard.press('Enter'); await w.pass(600); await w.look('after Enter'); w.say('tiles then', await w.text(n)); await w.shot('after adding')
    await w.page.reload(); await w.settle(); w.say('after a reload', await w.text(n))
  } },
]
