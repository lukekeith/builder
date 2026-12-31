// A view's settings, read one way. What is kept, and what an address holds, is text; a view gets values of the type
// each setting has, every one of them, whatever was kept: one that is missing or does not fit is the default.
//
//   read(view, raw)     { key: value } for every setting and address key of a view (view.js), or of a list of them
//   check(view, raw) what does not fit: [{ key, why }]; read() gives the default for each. Never a
//                       key it does not know
//   refused(view, was, raw) of those, the ones a change brings: not what is kept already
//                             (was), nor one asked only when
//                       another is set to something it is not
//   unknown(view, raw)  the keys it does not know, which are kept and passed over
//   text(option, value) a value back to the text it is kept as
//
// An option: { key, title, type, default (text; null: no value), … }. By type:
//   choice values: the texts offered, and names for them · also(text): the text meant by one that is not offered but
//              is read all the same, or undefined
//   flag true or false; kept as values[0] and values[1], 'on' and 'off' unless it says · also: other texts for false
//   number     min, max: held between these · zero: true where 0 is a number like any other, and not none
//              slider: it is dragged to, in whole numbers · said: each of them in words, from min on
//   amount     a large count typed as 3M (lib/kpi.js) → a number, or null for none
//   span a length: { words, units, pattern, only, fallback } → one of words, or a number (pattern's first group times
//              units[its second]), one of `only` where there is that; else fallback. Views count lengths each in a unit
//              of its own
//   color      a name of lib/palette.js
//   side       one of four
//   timelines · list   texts with commas between → a list
//   tiles      KPI tiles (tiles.js) → a list, or null for none
//   text       any text
//   note       a line of the form; it holds no value
import { amount } from '../lib/kpi.js'
import { colorOf } from '../lib/palette.js'
import * as tiles from './tiles.js'

const ON = ['on', 'off'],
  list = (t) => t.split(',').filter(Boolean)
/** by type: text → value, or undefined where it does not fit */
const FROM = {
  choice: (o, t) => (o.values.includes(t) ? t : o.also?.(t)),
  flag: (o, t) => {
    const [on, off] = o.values ?? ON
    return t === on ? true : t === off || o.also?.includes(t) ? false : undefined
  },
  number: (o, t) => {
    const n = t.trim() === '' ? NaN : +t
    return Number.isNaN(n) || (n === 0 && !o.zero)
      ? undefined
      : Math.min(o.max ?? Infinity, Math.max(o.min ?? -Infinity, n))
  },
  amount: (o, t) => {
    const got = amount(t)
    return got.ok ? got.v : undefined
  },
  span: (o, t) => {
    if (o.words?.includes(t)) return t
    const m = o.pattern?.exec(t),
      n = m && +m[1] > 0 ? +m[1] * o.units[m[2].toLowerCase()] : undefined
    return o.only && !o.only.includes(n) ? undefined : n
  },
  color: (o, t) => (colorOf(t) ? t : undefined),
  side: (o, t) => (o.values.includes(t) ? t : undefined),
  timelines: (o, t) => list(t),
  list: (o, t) => list(t),
  tiles: (o, t) => (t ? tiles.read(t) : null),
  text: (o, t) => t,
}
const TO = {
  flag: (o, v) => (o.values ?? ON)[v ? 0 : 1],
  span: (o, v) => {
    if (typeof v !== 'number' || !o.units) return String(v)
    const [u, k] =
      Object.entries(o.units)
        .filter(([, k]) => Number.isInteger(v / k))
        .sort((a, b) => b[1] - a[1])[0] ?? Object.entries(o.units)[0]
    return `${v / k}${u}`
  },
  timelines: (o, v) => v.join(','),
  list: (o, v) => v.join(','),
  tiles: (o, v) => tiles.write(v),
}
export const TYPES = [...Object.keys(FROM), 'note']

const all = (view) =>
  (Array.isArray(view) ? view : [...view.options, ...view.addressing]).filter((o) => o.type !== 'note')
const plain = (raw) => (raw && typeof raw === 'object' ? raw : {})
const upgraded = (view, raw) => (Array.isArray(view) || !view.upgrade ? plain(raw) : view.upgrade(plain(raw)))
/** what is kept under a key as text, or null: none, or nothing that could be text */
const kept = (raw, key) => {
  const v = Object.hasOwn(raw, key) ? raw[key] : null
  return ['string', 'number', 'boolean'].includes(typeof v) ? String(v) : null
}
const usual = (o) =>
  o.type === 'span' ? o.fallback : o.default === null ? null : FROM[o.type](o, String(o.default ?? ''))

export const valueOf = (o, t) => (t == null ? undefined : FROM[o.type](o, t)) ?? usual(o)
export function read(view, raw) {
  const from = upgraded(view, raw)
  return Object.fromEntries(all(view).map((o) => [o.key, valueOf(o, kept(from, o.key))]))
}
export function check(view, raw) {
  const from = upgraded(view, raw),
    out = []
  for (const o of all(view)) {
    if (from[o.key] == null || from[o.key] === '') continue
    const t = kept(from, o.key)
    if (t == null) out.push({ key: o.key, why: 'not a text or a number' })
    else if (FROM[o.type](o, t) === undefined)
      out.push({ key: o.key, why: `“${t.slice(0, 40)}” is not a ${o.type} it takes` })
  }
  return out
}
export function refused(view, was, raw) {
  const before = upgraded(view, was),
    now = upgraded(view, raw),
    values = read(view, raw),
    of = new Map(all(view).map((o) => [o.key, o]))
  const asked = (o) => Object.entries(o.when ?? {}).every(([k, any]) => any.includes(text(of.get(k), values[k])))
  const same = (key) =>
    kept(now, key) === null
      ? JSON.stringify(before[key]) === JSON.stringify(now[key])
      : kept(before, key) === kept(now, key)
  return check(view, raw).filter(({ key }) => !same(key) && asked(of.get(key)))
}
export const unknown = (view, raw) => {
  const from = upgraded(view, raw),
    keys = new Set((Array.isArray(view) ? view : [...view.options, ...view.addressing]).map((o) => o.key))
  return Object.keys(from).filter((k) => !keys.has(k))
}
export const text = (o, value) => (value == null ? '' : (TO[o.type] ?? ((_, v) => String(v)))(o, value))
