#!/usr/bin/env node
// Every view on one page, two of each and every component beside them, looks as it does with that page to itself: no
// name or style of one reaches another. Each has a session of its own: what they do share, they share on purpose.
//   node dev/parity/together.mjs [--only <text>] [--keep]     --keep: the pictures too
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { diff } from './diff.mjs'
import { browser } from './page.mjs'
import { seed, start } from './serve.mjs'
import { tree, WORK } from './trees.mjs'
import { LISTED } from '../../app/lib/views.js'

const args = process.argv.slice(2),
  only = args.includes('--only') ? args[args.indexOf('--only') + 1] : ''
const ALL = LISTED.map((v) => v.name),
  W = 400,
  H = 260,
  ACROSS = 6,
  size = [W * ACROSS, H * Math.ceil((ALL.length * 2) / ACROSS)]
const CELLS = [...ALL, ...ALL].map((id, i) => ({
  id,
  i,
  clip: { x: (i % ACROSS) * W, y: Math.floor(i / ACROSS) * H, width: W, height: H },
}))
seed()
const side = await start('next'),
  b = await browser()
const styles = [
  'chart/canvas',
  'chart/legend',
  'chart/sparkline',
  'layout/dialog',
  'layout/panelframe',
  'layout/scrollview',
  'layout/titlebar',
  'primitive/badge',
  'primitive/button',
  'primitive/field',
  'primitive/menu',
  'primitive/select',
  'primitive/side',
  'primitive/slider',
  'primitive/swatch',
  'primitive/tabs',
  'primitive/tip',
].map((p) => `/ui/${p}/${p.split('/')[1]}.css`)
writeFileSync(
  join(tree('next'), 'app', 'together.html'),
  `<!doctype html><meta charset="utf-8"><link rel="icon" href="/logo.svg">${['/ui/tokens.css', '/lib/kit.css', '/lib/flat.css', ...styles].map((h) => `<link rel="stylesheet" href="${h}">`).join('')}
<style>.box { position: fixed; width: ${W}px; height: ${H}px } #parts { position: fixed; left: ${size[0]}px; top: 0; width: 600px }</style><body><div id="parts"></div>
<script type="module">
  import { cellHost } from '/lib/cell.js'
  import { domain } from '/lib/here.js'
  import { Session } from '/stores/session/index.js'
  import { loaded, makePanel } from '/lib/panel.js'
  import { VIEWS } from '/views/index.js'
  import { states } from '/pages/catalog/components.js'
  import { SHOWCASE } from '/ui/showcase.js'
  const which = new URLSearchParams(location.search).get('cells').split(',').map(Number), CELLS = ${JSON.stringify(CELLS)}
  if (which.length > 1) for (const id of Object.keys(SHOWCASE)) { const s = states(); document.getElementById('parts').append(s.el); s.show(id); for (const e of s.el.querySelectorAll('[aria-busy]')) e.removeAttribute('aria-busy') } // nothing here is waited for
  for (const { id, clip } of which.map((n) => CELLS[n])) {
    const box = Object.assign(document.createElement('div'), { className: 'box' })
    box.style.left = clip.x + 'px'; box.style.top = clip.y + 'px'; document.body.append(box)
    makePanel(await loaded(VIEWS[id]), cellHost(box, { domain, session: new Session() })).mount()
  }
</script></body>`,
)
/** the pictures of some of the cells, drawn on one page */
async function draw(cells) {
  const p = await b.open(side, `/together.html?cells=${cells.map((c) => c.i).join(',')}`, { size })
  await p.pass(4000)
  for (let i = 0; i < 6 && (await p.waiting()); i++) await p.pass(1000)
  const out = new Map()
  for (const c of cells) out.set(c.i, await p.shot(c.clip))
  if (p.errors.length) {
    bad++
    console.log(`FAILED  ${cells.length > 1 ? 'together' : cells[0].id}: ${p.errors[0]}`)
  }
  if ((await p.page.locator('.panel > *').count()) < cells.length)
    throw new Error('nothing was drawn: this proves nothing')
  await p.close()
  return out
}
let bad = 0
const cells = CELLS.filter((c) => c.id.includes(only)),
  apart = new Map(),
  rest = [...cells],
  together = await draw(cells)
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let c; (c = rest.shift());) for (const [i, shot] of await draw([c])) apart.set(i, shot)
  }),
)
for (const c of cells) {
  const d = diff(apart.get(c.i), together.get(c.i))
  if (d.failed) {
    bad++
    console.log(`DIFFERS  ${c.id}${c.i >= ALL.length ? ', the second of it' : ''}: worst ${d.worst} at ${d.at}`)
    for (const [n, m] of [
      ['apart', apart],
      ['together', together],
    ])
      writeFileSync(join(WORK, `${c.id}-${c.i}-${n}.png`), m.get(c.i))
  }
}
if (args.includes('--keep')) for (const [i, shot] of together) writeFileSync(join(WORK, `kept-${i}.png`), shot)
console.log(`${cells.length} views on one page: ${bad} of them other than alone`)
await b.close()
await side.stop()
process.exit(bad ? 1 : 0)
