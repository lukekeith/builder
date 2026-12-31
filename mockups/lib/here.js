// The stores this page's views draw from. A view in a frame of a dashboard or a grid has those of the page around it, and so
// one clock, one selection and one copy of every record with all the others; a page of its own has its own, which only then
// are loaded.
import { Address } from '../stores/ui/address.js'

export const address = new Address(window)
const around = (() => { try { return (window.parent !== window && address.isView && window.parent.BUILDER) || null } catch { return null } })() // a frame from elsewhere: no reaching in
if (!around) window.BUILDER = (await import('../stores/root.js')).root(window, { sample: address.has('sample') }) // ?sample: the catalog's made-up records (monitor/sample.mjs)
export const { session, domain } = around ?? window.BUILDER
