// The stores of a page.
//   root(page, { sample }) → { session, domain, ui } page: its window · sample: the made-up records, not this machine's
//     session   made anew each time: whoever holds views has one of its own (stores/session)
//     domain    what the monitor has: one for the page and each set of records (stores/domain)
//     ui        what only the page itself knows: { address }
//   domainOf(page, sample)   the domain by itself
// Only a page asks for these: a view or a component is handed what it needs.
import { Domain } from './domain/index.js'
import { Session } from './session/index.js'
import { Address } from './ui/address.js'

const kept = new WeakMap() // page → sample? → its domain
export function domainOf(page, sample = false) {
  const { protocol, host } = page.location,
    of = kept.get(page) ?? kept.set(page, new Map()).get(page)
  if (!of.has(sample))
    of.set(sample, new Domain({ sample, socket: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/live` }))
  return of.get(sample)
}
export const root = (page, { sample = false } = {}) => ({
  session: new Session(),
  domain: domainOf(page, sample),
  ui: { address: new Address(page) },
})
