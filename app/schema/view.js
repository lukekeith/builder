// What a view is, apart from how it is drawn: views/<name>/view.js, one for each. The monitor reads them as well as the
// pages, so nothing here or there may need a page.
//
//   id        what it is saved as on every panel and preset that has it: a UUID, never changed
//   name      what the code and the catalog's addresses call it, which is its folder: it can be changed
//   title     what it is called on a panel until the panel is given a title of its own
//   question  what it answers, in one line
//   scope     whose records: machine · project · fleet · feature
//   options   what can be set on it (schema/options.js), in the order the form has them. More on each:
//             section  the heading it is under in the form (Options, unless it says) · hint  a line that explains it
//             icons    its choices drawn, by name (pages/settings/form.js)
//             when     { base: ['target'] }: offered only while another is set to one of those. It is read all the same
//             top      in the catalog it is always on the bar, where the rest are behind a button if they don't fit
//             bar, memory  where it is picked on the panel itself, for its settings to open with that (schema/picks.js)
//             A title, and the words for a choice, are kept with a panel that has it chosen in its title bar: rewording
//             one loses that. names.json holds them to what they are
//   addressing  what an address can say to it that is not a setting: read and checked the same way, never in the form
//   upgrade(raw)  settings as they were once kept → as they are now
//   fit       [narrowest, widest]: the panel shapes (width ÷ height) it reads well in; the picker of views sorts by it
//   bare      a strip that has no title bar unless the panel's settings say otherwise
//   live      it has a Live button of its own, for when there is no title bar to carry one
//   latest    it shows the latest there is, whatever moment the dashboard's clock is on: its title bar says so
//   provides  ['project', 'run']: what can be picked in it, for every other panel to show (panel.selection.set). A
//             dashboard none of whose views provide anything shows all projects together (lib/context.js)
//   sheets    stylesheets of its own beside view.css, by name: the looks of what it puts over the page (lib/style.js)
//   load      () => import('./draw.js'): its mount(panel) draws it. Only a page asks (lib/panel.js)
import { TYPES } from './options.js'

const SCOPES = ['machine', 'project', 'fleet', 'feature']
const KNOWN = new Set([
  'id',
  'name',
  'title',
  'question',
  'scope',
  'options',
  'addressing',
  'upgrade',
  'fit',
  'bare',
  'live',
  'latest',
  'provides',
  'sheets',
  'load',
])
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const freeze = (x) => {
  if (x && typeof x === 'object' && !(x instanceof RegExp)) for (const v of Object.values(Object.freeze(x))) freeze(v)
  return x
}

/** a view's definition, frozen — or an error that says what is wrong with it */
export function defineView(def) {
  const wrong = (why) => {
    throw new Error(`view ${def?.name ?? '?'}: ${why}`)
  }
  for (const k of ['id', 'name', 'title', 'question'])
    if (typeof def?.[k] !== 'string' || !def[k]) wrong(`${k} is missing`)
  for (const k of Object.keys(def)) if (!KNOWN.has(k)) wrong(`${k} is not part of a view`)
  if (!UUID.test(def.id)) wrong('its id is a UUID (randomUUID)')
  if (!/^[a-z][a-z-]*$/.test(def.name)) wrong('its name is its folder’s: letters and dashes')
  if (!SCOPES.includes(def.scope)) wrong(`scope is one of ${SCOPES.join(', ')}`)
  if (def.load !== undefined && typeof def.load !== 'function') wrong('load gives what draws it')
  const view = { addressing: [], ...def },
    seen = new Set()
  if (!Array.isArray(view.options)) wrong('options is a list')
  for (const o of [...view.options, ...view.addressing]) {
    if (!TYPES.includes(o.type)) wrong(`${o.key}: there is no type ${o.type}`)
    if (o.type === 'note') continue
    if (!o.key || seen.has(o.key)) wrong(`${o.key ?? 'an option'}: ${o.key ? 'twice' : 'no key'}`)
    seen.add(o.key)
    if (['choice', 'flag', 'side'].includes(o.type) && !(o.values?.length > 1 && o.values.includes(o.default)))
      wrong(`${o.key}: its default is not one of its values`)
    if (o.names && o.names.length !== o.values.length) wrong(`${o.key}: a name for each value, or none`)
    if (o.type === 'span' && o.fallback === undefined) wrong(`${o.key}: what it is when nothing is kept`)
    for (const k of Object.keys(o.when ?? {}))
      if (!view.options.some((x) => x.key === k)) wrong(`${o.key}: it waits for ${k}, which there is none of`)
  }
  return freeze(view)
}

// what more than one view reads
export const LENGTH = /^\s*(\d+(?:\.\d+)?)\s*(h|d|w|mo)[a-z]*\s*$/i,
  HOURS = { h: 1, d: 24, w: 168, mo: 720 } // 3h · 2 days · 1w: a length, in hours
/** one of the values, however its number is written */
export const asNumber = (values) => (t) => (t.trim() === '' ? undefined : values.find((v) => +v === +t))
/** any number, for a choice that offers a few of them */
export const someNumber = (t) => (+t ? String(+t) : undefined)
/** so many rows: a whole number, one at least */
export const someRows = (t) => (Math.round(+t) ? String(Math.max(1, Math.round(+t))) : undefined)
