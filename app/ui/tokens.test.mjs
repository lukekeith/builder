import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { C, INK } from '../lib/palette.js'

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8'),
  token = (name) => css.match(new RegExp(`--${name}: ([^;]+);`))?.[1]
test('a canvas and a stylesheet have the same colors', () => {
  assert.deepEqual(['bg', 'text', 'dim', 'blue', 'good', 'warn', 'parked'].map(token), [
    C.bg,
    C.text,
    C.dim,
    C.cat[0],
    C.st.done,
    C.st.waiting,
    C.st.parked,
  ])
})

test('a color has the same value by its name in both', () => {
  const said = (name) => name.replace(/[A-Z]|\d+/g, (x) => `-${x.toLowerCase()}`)
  for (const [name, hex] of Object.entries(INK)) assert.equal(token(said(name)), hex, name)
})
