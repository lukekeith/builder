import test from 'node:test'
import assert from 'node:assert/strict'
import { banner, cube } from './banner.mjs'

test("the mark is a cube of the same size at any turn, and the logo's view is the same left to right", () => {
  for (const turn of [0, 0.4, -2, Math.PI]) {
    const rows = cube(turn)
    assert.equal(rows.length, 8)
    assert.ok(rows.every((r) => [...r].length === 16))
  }
  const rows = cube(0),
    dots = (ch) => (ch === ' ' ? 0 : ch.charCodeAt(0) - 0x2800)
  assert.ok(rows.some((r) => r.trim()))
  // seen from a corner the cube is a hexagon with an upright through its middle: as much drawn left of it as right
  const side = (from, to) => rows.reduce((n, r) => n + [...r].slice(from, to).filter((ch) => dots(ch)).length, 0)
  assert.ok(Math.abs(side(0, 8) - side(8, 16)) <= 8) // the upright itself is in one half: a column of eight rows
})

test('to a pipe it is two plain lines with the address; to a terminal the mark with the address beside it', async () => {
  let got = ''
  await banner({
    url: 'http://localhost:4517/',
    db: '/tmp/x.db',
    out: {
      isTTY: false,
      write: (s) => {
        got += s
      },
    },
  })
  assert.equal(
    got,
    'builder dashboard → http://localhost:4517/   (catalog: http://localhost:4517/catalog · ctrl-c stops)\ndatabase: /tmp/x.db\n',
  )
  got = ''
  await banner({
    url: 'http://localhost:4517/',
    db: '/tmp/x.db',
    env: { NO_COLOR: '1' },
    still: true,
    out: {
      isTTY: true,
      write: (s) => {
        got += s
      },
    },
  })
  assert.ok(got.includes('http://localhost:4517/catalog') && got.includes('Builder') && !got.includes('\x1b['))
  assert.equal(got.split('\n').length, 11) // a line of air, the eight rows of the mark, a line of air
})
