import test from 'node:test'
import assert from 'node:assert/strict'
import { banner, stack } from './banner.mjs'

const dots = (rows) =>
  rows.join('').replace(/./gu, (ch) => (ch === ' ' ? '' : (ch.charCodeAt(0) - 0x2800).toString(2).replaceAll('0', '')))
    .length

test('the blocks fall one after another into a stack, which then stays as it is', () => {
  for (const ms of [0, 90, 300, 550, 700, 5000]) {
    const rows = stack(ms)
    assert.equal(rows.length, 11)
    assert.ok(rows.every((r) => [...r].length === 19))
  }
  assert.equal(dots(stack(0)), 0) // the first is still out of sight
  const one = stack(260),
    two = stack(410),
    three = stack(560)
  assert.ok(dots(one) > 0 && dots(two) > dots(one) && dots(three) > dots(two) && dots(stack()) > dots(three))
  assert.deepEqual(stack(5000), stack())
  // in the end there is a row of air over it and under it, and no block sinks below the floor on its way
  assert.deepEqual([stack()[0].trim(), stack()[10].trim()], ['', ''])
  assert.ok(stack()[1].trim() && stack()[9].trim())
  for (let ms = 0; ms < 900; ms += 10) assert.equal(stack(ms)[10].trim(), '')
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
  assert.ok(
    got.includes('http://localhost:4517/catalog') &&
      /Monitor v\d+\.\d+\.\d+ · by \S/.test(got) &&
      got.includes('█') &&
      !got.includes('\x1b['),
  )
  assert.equal(got.split('\n').length, 18) // a line of air, the box round the eleven rows of words, a line of air
})

/** what a terminal this wide is sent: a write each */
async function sent(columns, o = {}) {
  const got = []
  await banner({
    url: 'http://localhost:4517/',
    db: '/tmp/x.db',
    env: {},
    still: true,
    out: { isTTY: true, columns, write: (s) => got.push(s) },
    ...o,
  })
  return got
}
const ESC = new RegExp(`${String.fromCharCode(27)}\\[[\\d;?]*[a-zA-Z]`, 'g')
const bare = (s) => s.replace(ESC, '')
const linesOf = (s) => bare(s).split('\n').filter(Boolean)

test('it is in a box whose sides line up, and without it in a terminal too narrow for one', async () => {
  const box = linesOf((await sent(100)).join(''))
  assert.equal(box.length, 15)
  assert.ok(box[0].startsWith('┏') && box[0].endsWith('┓') && box[14].startsWith('┗') && box[14].endsWith('┛'))
  assert.ok(box.slice(1, -1).every((l) => l.startsWith('┃') && l.endsWith('┃')))
  const wide = [...box[0]].length
  assert.ok(box.every((l) => [...l].length === wide))
  assert.equal(linesOf((await sent(wide)).join(''))[0][0], '┏') // as wide as the box is wide enough
  const narrow = linesOf((await sent(wide - 1)).join(''))
  assert.ok(!/[┏┃┗]/.test(narrow.join('')) && narrow.join('').includes('http://localhost:4517/catalog'))
})

test('a glint crosses it once as the last block lands, and it ends as it is when it is printed still', async () => {
  const GLINT = '\x1b[1;38;5;231m',
    moving = await sent(100, { still: false }),
    frames = moving.filter((s) => s.includes('\x1b[2K')),
    lit = frames.map((s) => s.includes(GLINT))
  assert.ok(lit.includes(true) && !lit[0] && !lit.at(-1))
  assert.ok(!lit.slice(lit.indexOf(true), lit.lastIndexOf(true)).includes(false))
  assert.equal(frames.at(-1).replaceAll('\x1b[2K', ''), (await sent(100))[1])
  assert.equal(moving.at(-2), '\x1b[?25h') // the cursor is back
})
