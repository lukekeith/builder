// What a view is called on each side. The pin has it by its folder, number and all (16-run), in what it saves and in
// its addresses. Now it is saved by an id and an address has its name. The scenarios speak as the pin does: what is
// asked of the other side is put in its words, and its answers back in the pin's. A later commit (--against) has
// today's ids itself: what either side is asked is put in them, and no answer is put back.
import { readFileSync } from 'node:fs'
import { VIEWS } from '../../app/views/index.js'
import { AGAINST } from './trees.mjs'

const MOVED = readFileSync(new URL('../../monitor/migrations/012-view-ids.sql', import.meta.url), 'utf8'),
  nameOf = Object.fromEntries(Object.values(VIEWS).map((v) => [v.id, v.name])),
  ALL = [...MOVED.matchAll(/\('(\d\d-[\w-]+)', '([\w-]+)'\)/g)].map(([, was, id]) => ({ was, id, name: nameOf[id] }))
const by = (from, to) => Object.fromEntries(ALL.map((v) => [v[from], v[to]])),
  any = (key) => ALL.map((v) => v[key]).join('|')
const swap = (text, before, from, to) => {
  const m = by(from, to)
  return text.replace(new RegExp(`${before}(${any(from)})(?![\\w-])`, 'g'), (_, x) => m[x])
}

/** the name of a view the pin calls this */
export const named = (was) => by('was', 'name')[was] ?? was
/** an address for the other side: ?viz= is what is saved, #… and ?m= are names */
export const address = (path) => swap(swap(path, '(?<=viz=)', 'was', 'id'), '(?<=#|[?&]m=)', 'was', 'name')
/** an address of its, as the pin has it */
export const addressed = (path) => swap(path, '(?<=#|[?&]m=)', 'name', 'was')
/** what is sent to it to be saved, as JSON */
export const sent = (text) => swap(text, '(?<=")', 'was', 'id')
/** what it saved, as JSON */
export const kept = (text) => (AGAINST ? text : swap(text, '(?<![\\w-])', 'id', 'was'))
