// The database a side opens is kept hold of (globalThis.parityDb), so that a record can be added while it runs. The
// store is a function, open(), or a class, Store, in monitor/store.mjs or monitor/core/store.mjs.

/** a store module's address and text → the text that sets globalThis.parityDb */
export function held(url, text) {
  const made = /^export class Store\b/m
  if (made.test(text))
    return `${text.replace(made, 'class Unheld')}
export class Store extends Unheld {
  constructor(...a) {
    super(...a)
    if (this.path !== ':memory:') globalThis.parityDb = this
  }
}
`
  const last = text.lastIndexOf('  return db\n}', text.indexOf('does a listener on these topics'))
  if (!/^export function open\b/m.test(text) || last < 0)
    throw new Error(
      `${url.slice(url.lastIndexOf('/monitor/') + 1)}: open() does not end as it did, so no record can be added`,
    )
  return `${text.slice(0, last)}  if (path !== ':memory:') globalThis.parityDb = db\n${text.slice(last)}`
}
