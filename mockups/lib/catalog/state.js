// What the catalog is showing, and where that is kept. In the address: the view, how it is shown, whether its docs are
// open, and what is set on it — so a link opens the same thing, and a page that loads again comes back as it was. In
// the browser: what belongs to the person and not to the view — the list's form and width, the filters, whose records.
//
//   #25-kpis   ·   #25-kpis?mode=grid&docs&o.period=30   ·   #grid:fleet-watch
import { SCENES } from '../scenes.js'
import { GRIDS } from '../grids.js'

export function read(hash) {
  const text = hash.replace(/^#/, ''), cut = text.indexOf('?'), name = decodeURIComponent(cut < 0 ? text : text.slice(0, cut)), q = new URLSearchParams(cut < 0 ? '' : text.slice(cut + 1))
  if (name.startsWith('grid:')) return { tab: 'grids', id: (GRIDS.find((g) => 'grid:' + g.id === name) ?? GRIDS[0]).id, mode: 'full', size: null, docs: false, params: {} }
  return {
    tab: 'viz', id: SCENES.some((s) => s.id === name) ? name : SCENES[0].id, mode: q.get('mode') === 'grid' ? 'grid' : 'full', size: q.get('size') || null, docs: q.has('docs'),
    params: Object.fromEntries([...q].filter(([k, v]) => /^o\.\w+$/.test(k) && v !== '').map(([k, v]) => [k.slice(2), v])),
  }
}
export function write(s) {
  if (s.tab === 'grids') return `#grid:${s.id}`
  const q = new URLSearchParams()
  if (s.mode === 'grid') q.set('mode', 'grid')
  if (s.mode === 'grid' && s.size) q.set('size', s.size)
  if (s.docs) q.set('docs', '')
  for (const [k, v] of Object.entries(s.params)) if (v !== '' && v != null) q.set('o.' + k, v)
  const text = String(q).replace(/docs=(&|$)/, 'docs$1')
  return `#${s.id}${text ? '?' + text : ''}`
}
/** params with one changed: what is the view's own default is left out */
export function withParam(scene, params, key, value) {
  const o = scene.options?.find((x) => x.key === key), next = { ...params }
  if (value === '' || value == null || String(value) === String(o?.default ?? '')) delete next[key]; else next[key] = String(value)
  return next
}
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
/** which of a view's examples is on show: its place in the list, or -1 where what is set is none of them */
export const exampleOf = (examples, params) => examples.findIndex((e) => same(e.params, params))

/** what is kept in the browser: kept('width', 340).get() · .set(v) */
export const kept = (key, first) => ({
  get() { try { const v = localStorage.getItem('builder.catalog.' + key); return v == null ? first : typeof first === 'number' ? +v || first : v } catch { return first } },
  set(v) { try { localStorage.setItem('builder.catalog.' + key, v) } catch { /* no storage: it lasts as long as the page */ } },
})
