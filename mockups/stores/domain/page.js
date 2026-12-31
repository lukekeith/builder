// The domain of each set of records on this page, made when it is first wanted.
import { Domain } from './index.js'

const all = new Map(), socket = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`
export function domainOf(sample = false) {
  if (!all.has(sample)) all.set(sample, new Domain({ sample, socket }))
  return all.get(sample)
}
