#!/usr/bin/env node
// No rule of a page's own stylesheets (pages/) reaches into a view drawn on that page.
//   node dev/parity/reach.mjs
import { browser } from './page.mjs'
import { seed, start } from './serve.mjs'

seed()
const side = await start('next'),
  b = await browser(),
  found = new Set()
/** in the page: every rule of pages/ that something inside a panel answers to, and what */
const reaching = () => {
  const inside = [...document.querySelectorAll('.panel, .panel *')],
    out = []
  const walk = (rules, file) => {
    for (const r of rules) {
      if (r.selectorText && r.selectorText !== '*')
        for (const at of inside) {
          const bare = r.selectorText.replace(
            /::?(hover|focus-visible|focus|active|before|after|placeholder|-webkit-[\w-]+)/g,
            '',
          )
          let hit = false
          try {
            hit = at.matches(bare)
          } catch {
            /* nothing but a state */
          }
          if (hit) {
            out.push(
              `${file}: ${r.selectorText.slice(0, 80)} → ${at.tagName.toLowerCase()}.${at.getAttribute('class') ?? ''} in ${at.closest('.panel').className}`,
            )
            break
          }
        }
      if (r.cssRules && !r.selectorText) walk(r.cssRules, file)
    }
  }
  for (const s of document.styleSheets)
    if (s.href?.includes('/pages/') || !s.href) walk(s.cssRules, s.href ? new URL(s.href).pathname : 'in the page')
  return [inside.length, out]
}
async function look(path, act = null) {
  const p = await b.open(side, path)
  await p.pass(3000)
  if (act) await act(p)
  const [n, out] = await p.page.evaluate(reaching)
  if (!n) throw new Error(`${path}: no view is drawn, so this proves nothing`)
  for (const x of out) found.add(x)
  await p.close()
}
await look('/catalog#02-river')
await look('/catalog#25-kpis?mode=configure')
await look('/catalog#21-worklist?mode=grid')
await look('/catalog#grid:fleet-watch')
await look('/', async (p) => {
  await p.page
    .getByRole('button', { name: /^settings for/ })
    .first()
    .click()
  await p.pass(2500)
  await p.page.getByRole('button', { name: 'All views' }).click()
  await p.pass(2500)
})
for (const x of found) console.log(x)
console.log(`${found.size} rules of a page reach into a view`)
await b.close()
await side.stop()
process.exit(found.size ? 1 : 0)
