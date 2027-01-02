#!/usr/bin/env node
// What a view offers in its title bar is kept by a panel in words: the name of the choice, and the text of the one that
// was made (picks). Reworded, what a person chose is lost. Here every view is drawn as each of its settings has it, and
// as each choice an address makes for it (Run's ?kind=), and what it offers is held to the list of what it always
// offered, bars.json.
//   node dev/parity/bars.mjs [--write]     --write: the list is made again. Only for a choice that is new
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { LISTED } from '../../app/lib/views.js'
import { seed, start } from './serve.mjs'
import { make } from './trees.mjs'

const LIST = join(import.meta.dirname, 'bars.json')
seed()
make('next')
const side = await start('next'),
  b = await chromium.launch()

/** in the page: each way a view can be set → the choices it offers, [{ name, options }] */
const offered = async ({ id, ways }) => {
  const [{ loaded, makePanel }, { VIEWS }, { cellHost }, { domainOf }, { Session }] = await Promise.all(
    ['/lib/panel.js', '/views/index.js', '/lib/cell.js', '/stores/root.js', '/stores/session/index.js'].map(
      (p) => import(p),
    ),
  )
  const view = await loaded(VIEWS[id]),
    out = {}
  for (const set of ways) {
    const box = document.createElement('div')
    box.className = 'box'
    document.body.append(box)
    const bar = {
      title: '',
      live: null,
      scope() {},
      set(v) {
        for (const [i, x] of (v?.controls ?? []).entries()) {
          const all = (out[x.label || x.title || `#${i}`] ??= [])
          for (const o of x.options) if (!all.includes(o)) all.push(o)
        }
      },
    }
    const host = cellHost(box, { domain: domainOf(window, true), session: new Session(), bar }),
      panel = makePanel(view, host, set)
    await panel.mount()
    await new Promise((yes) => setTimeout(yes, 150))
    panel.dispose()
    box.remove()
  }
  return out
}
const now = {},
  jobs = LISTED.map((v) => ({
    id: v.name,
    ways: [{}, ...[...v.options, ...v.addressing].flatMap((o) => (o.values ?? []).map((x) => ({ [o.key]: x })))],
  }))
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let j; (j = jobs.shift());) {
      const page = await b.newPage({ viewport: { width: 1240, height: 640 } })
      await page.route('**/blank.html*', (r) =>
        r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><link rel="stylesheet" href="/ui/tokens.css"><style>.box{position:fixed;inset:0}</style><body></body>',
        }),
      )
      await page.goto(`${side.url}/blank.html`)
      now[j.id] = await page.evaluate(offered, j)
      await page.close()
    }
  }),
)
await b.close()
await side.stop()
const said = Object.fromEntries(Object.entries(now).sort())
if (process.argv.includes('--write')) writeFileSync(LIST, JSON.stringify(said, null, 1) + '\n')
const was = JSON.parse(readFileSync(LIST, 'utf8')),
  lost = []
for (const [id, controls] of Object.entries(was))
  for (const [name, options] of Object.entries(controls))
    for (const o of options) if (!said[id]?.[name]?.includes(o)) lost.push(`${id} · ${name}: "${o}" is no longer there`)
for (const [id, controls] of Object.entries(said))
  for (const [name, options] of Object.entries(controls))
    for (const o of options) if (!was[id]?.[name]?.includes(o)) lost.push(`${id} · ${name}: "${o}" is new: --write`)
console.log(lost.join('\n'))
console.log(`what a title bar offers, in ${LISTED.length} views: ${lost.length} changed`)
process.exit(lost.length ? 1 : 0)
