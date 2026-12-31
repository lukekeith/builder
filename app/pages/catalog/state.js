// What the catalog is showing, and where that is kept. In the address: the view, how it is shown, whether its docs are
// open, and what is set on it — so a link opens the same thing, and a page that loads again comes back as it was. In
// the browser: what belongs to the person and not to the view — the list's form and width, the filters, whose records.
//
//   #kpis · #kpis?mode=configure&size=900x420&p.bar=bottom · #kpis?mode=grid&docs&o.period=30 ·
//   #grid:fleet-watch · #components:button
import { LISTED } from '../../lib/views.js'
import { GRIDS } from '../../lib/grids.js'
import { usualBar } from '../../lib/setup.js'
import { SHOWCASE } from '../../ui/showcase.js'
import { BARS } from '../../ui/layout/titlebar/titlebar.js'

/** what an address opens that names no view there is */
const FIRST = 'river'

/** a title bar can only be where one can be: anything else is the view's usual */
const panelIn = (/** @type {any} */ { bar, ...rest }) => ({ ...rest, ...(BARS.includes(bar) ? { bar } : null) })
export function read(hash) {
  const text = hash.replace(/^#/, ''),
    cut = text.indexOf('?'),
    name = decodeURIComponent(cut < 0 ? text : text.slice(0, cut)),
    q = new URLSearchParams(cut < 0 ? '' : text.slice(cut + 1))
  const whole = (tab, id) => ({
    tab,
    id,
    mode: 'full',
    size: null,
    docs: false,
    amount: null,
    preset: null,
    params: {},
    panel: {},
  })
  if (name.startsWith('grid:')) return whole('grids', (GRIDS.find((g) => 'grid:' + g.id === name) ?? GRIDS[0]).id)
  if (name.startsWith('components:'))
    return whole('components', name.slice(11) in SHOWCASE ? name.slice(11) : Object.keys(SHOWCASE)[0])
  const those = (of) =>
    Object.fromEntries([...q].filter(([k, v]) => of.test(k) && v !== '').map(([k, v]) => [k.slice(2), v]))
  return {
    tab: 'viz',
    id: LISTED.some((s) => s.name === name) ? name : FIRST,
    mode: ['grid', 'configure'].includes(q.get('mode')) ? q.get('mode') : 'full',
    size: q.get('size') || null,
    docs: q.has('docs'),
    amount: /^\d{1,4}$/.test(q.get('n') ?? '') ? +q.get('n') : null, // how many there are of what it shows (amount.js)
    // preset: the one of the person's own being worked on
    preset: /^\w+$/.test(q.get('preset') ?? '') ? q.get('preset') : null,
    params: those(/^o\.\w+$/),
    panel: panelIn(those(/^p\.(title|bar|live)$/)), // p.: the panel around the view, in Configure
  }
}
/** what a thing of the list is called in the address */
export const addressOf = (tab, id) => ({ viz: '', grids: 'grid:', components: 'components:' })[tab] + id
export function write(s) {
  if (s.tab !== 'viz') return '#' + addressOf(s.tab, s.id)
  const q = new URLSearchParams()
  if (s.mode !== 'full') q.set('mode', s.mode)
  if (s.mode !== 'full' && s.size) q.set('size', s.size)
  if (s.docs) q.set('docs', '')
  if (s.amount != null) q.set('n', s.amount)
  if (s.preset) q.set('preset', s.preset)
  for (const [k, v] of Object.entries(s.params)) if (v !== '' && v != null) q.set('o.' + k, v)
  for (const [k, v] of Object.entries(s.panel ?? {})) if (v !== '' && v != null) q.set('p.' + k, v)
  const text = String(q).replace(/docs=(&|$)/, 'docs$1')
  return `#${s.id}${text ? '?' + text : ''}`
}
/** params with one changed: what is the view's own default is left out */
export function withParam(scene, params, key, value) {
  const o = scene.options?.find((x) => x.key === key),
    next = { ...params }
  if (value === '' || value == null || String(value) === String(o?.default ?? '')) delete next[key]
  else next[key] = String(value)
  return next
}
/** the title bar and Live button of a preset, as the address has them: only what is not the view's usual */
export const panelOf = (scene, look) => ({
  ...(look?.bar && look.bar !== usualBar(scene) ? { bar: look.bar } : null),
  ...(look?.live === false ? { live: 'off' } : null),
})
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
/** which of a view's examples is on show: its place in the list, or -1 where what is set is none of them */
export const exampleOf = (examples, params) => examples.findIndex((e) => same(e.params, params))

/** what is kept in the browser: kept('width', 340).get() · .set(v) */
export const kept = (key, first) => ({
  get() {
    try {
      const v = localStorage.getItem('builder.catalog.' + key)
      return v == null ? first : typeof first === 'number' ? +v || first : v
    } catch {
      return first
    }
  },
  set(v) {
    try {
      localStorage.setItem('builder.catalog.' + key, v)
    } catch {
      /* no storage: it lasts as long as the page */
    }
  },
})
