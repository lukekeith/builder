// What is photographed: every view that stays, as each of its docs' examples and as it comes, at three sizes; the views
// as pages of their own; the ready-made dashboards; and the catalog. The list is made from the pinned code, so a view
// or an example that goes missing from the new code is a difference and not one picture fewer.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { make } from './trees.mjs'

export const GONE = ['01-orbit', '04-constellation', '05-skyline', '08-sphere', '09-tree', '12-program', '13-strata', '14-blocks', '15-lines']
export const SIZES = [[1200, 700], [480, 320], [1600, 120]]

/** the size, narrowed to a shape the view reads well in where it is wider than that */
const fitted = ([w, h], fit) => (fit && w / h > fit[1] ? [Math.max(240, Math.round(h * fit[1])), h] : [w, h])

export async function shots() {
  const from = (p) => import(pathToFileURL(join(make('pin'), 'mockups', p)).href)
  const { SCENES } = await from('lib/scenes.js'), out = [], docs = new Set(readdirSync(join(make('pin'), 'mockups', 'docs')))
  for (const v of SCENES.filter((s) => !GONE.includes(s.id))) {
    const examples = docs.has(`${v.id}.js`) ? ((await from(`docs/${v.id}.js`)).default.examples ?? []) : [], seen = new Set()
    for (const [name, params] of [['as it comes', {}], ...examples.map((e) => [e.name, e.params])]) {
      const q = String(new URLSearchParams({ m: v.id, ...params }))
      if (seen.has(q)) continue
      seen.add(q)
      for (const s of SIZES) out.push({ name: `${v.id} · ${name} · ${s.join('×')}`, view: v.id, path: `/view.html?${q}&embed&widget&sample`, size: fitted(s, v.fit) })
    }
    out.push({ name: `${v.id} · a page of its own`, view: v.id, path: `/view.html?m=${v.id}&sample`, size: SIZES[0] })
    out.push({ name: `${v.id} · embedded, this machine's records`, view: v.id, path: `/view.html?m=${v.id}&embed`, size: SIZES[0] })
  }
  const page = (name, path, size = [1600, 1000]) => out.push({ name, view: null, path, size })
  for (const i of [0, 1, 2]) page(`dashboard ${i + 1}`, { dashboard: i })
  page('dashboard 1, small', { dashboard: 0 }, [1100, 700])
  page('a draft dashboard', '/d/new')
  page('grid page', '/grid.html?g=fleet-watch&sample')
  page('catalog · dashboard', '/catalog#grid:fleet-watch')
  for (const id of ['02-river', '18-timeline', '25-kpis']) for (const how of ['', '?docs', '?mode=grid', '?mode=configure']) page(`catalog · ${id}${how}`, `/catalog#${id}${how}`)
  return out
}
