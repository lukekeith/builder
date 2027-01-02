import test from 'node:test'
import assert from 'node:assert/strict'
import { dataFor } from './api.js'
import { Domain } from '../stores/domain/index.js'

test('a panel reads a feed it opened', async () => {
  globalThis.fetch = /** @type {any} */ (async () => ({ ok: true, status: 200, json: async () => ({ units: [1] }) }))
  const gone = [],
    panel = { still: (p) => Promise.resolve(p), cleanup: (off) => gone.push(off), bar: { scope() {} } },
    session = { shared: false, selection: { context: { project: null } } },
    domain = new Domain({ sample: true }),
    work = dataFor(panel, { domain, session }).open('work')
  await work.first
  assert.deepEqual([work.value, work.loading, work.error], [{ units: [1] }, false, null])
  for (const off of gone) off()
})
