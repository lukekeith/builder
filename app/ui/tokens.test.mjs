import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { C } from '../lib/colors.js'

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
