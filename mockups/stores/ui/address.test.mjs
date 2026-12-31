import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Address, withQuery } from './address.js'

test('a view loaded again stays the page it is, whoever sets it off', () => {
  const to = withQuery(new URLSearchParams('m=11-equalizer&embed&s=3'), { pathname: '/view.html' })
  assert.equal(to, '/view.html?m=11-equalizer&embed&s=3')
  assert.equal(new URL(to, 'http://x/d/1').pathname, '/view.html')
})
test('only a view shares the store of the page around it', () => {
  assert.equal(new Address({ location: { pathname: '/view.html' } }).isView, true)
  for (const pathname of ['/', '/d/1', '/index.html', '/catalog']) assert.equal(new Address({ location: { pathname } }).isView, false)
})
test('no page is sent to a relative address', () => {
  const at = join(import.meta.dirname, '../..'), bad = []
  for (const f of readdirSync(at, { recursive: true }).filter((x) => /\.(js|html)$/.test(x) && !x.startsWith('vendor'))) if (/location\.(replace|assign)\(\s*['"`]\?|location(\.href)?\s*=\s*['"`]\?/.test(readFileSync(join(at, f), 'utf8'))) bad.push(f)
  assert.deepEqual(bad, [])
})
