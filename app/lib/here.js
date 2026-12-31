// The stores of this page, for the page itself: whatever it draws is handed what it needs of them.
import { root } from '../stores/root.js'
import { Address } from '../stores/ui/address.js'

export const address = new Address(window)
// ?sample: the catalog's made-up records (monitor/sample.mjs)
window.BUILDER = root(window, { sample: address.has('sample') })
export const { session, domain } = window.BUILDER
