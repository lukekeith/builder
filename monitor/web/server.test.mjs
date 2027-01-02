import test from 'node:test'
import assert from 'node:assert/strict'
import { Monitor } from '../monitor.mjs'
import { machine } from '../testing.mjs'

/** a started monitor over invented records, stopped when the test is over */
async function up(t, more = {}) {
  const monitor = new Monitor({ ...machine().options, ...more })
  t.after(() => monitor.stop())
  await monitor.start()
  return { monitor, at: monitor.url.slice(0, -1) }
}

test('each address is answered with the status it had', async (t) => {
  const { at } = await up(t)
  for (const [method, path, status] of [
    ['GET', '/', 200],
    ['GET', '/catalog', 200],
    ['GET', '/d/abc', 200],
    ['GET', '/nothing', 404],
    ['GET', '/data/x', 403],
    ['PUT', '/', 405],
    ['POST', '/sample/api/kpis', 405],
    ['GET', '/dev/changes', 404],
  ])
    assert.equal((await fetch(at + path, { method })).status, status, `${method} ${path}`)
})

test('both loopback addresses listen on one port', async (t) => {
  const { at } = await up(t),
    { port } = new URL(at)
  for (const host of ['127.0.0.1', '[::1]'])
    assert.equal((await fetch(`http://${host}:${port}/api/projects`)).status, 200, host)
})

test('for development a page hears of saved files, until the monitor stops', async (t) => {
  const { monitor, at } = await up(t, { dev: true }),
    heard = (await fetch(`${at}/dev/changes`)).body.getReader(),
    first = new TextDecoder().decode((await heard.read()).value)
  assert.match(first, /^retry: 400\nevent: boot\ndata: \d+(\.\d+)?\n\n$/)
  await monitor.stop()
  assert.equal((await heard.read()).done, true)
})
