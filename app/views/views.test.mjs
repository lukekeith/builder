import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { classOf } from '../lib/style.js'
import { VIEWS } from './index.js'

const HERE = import.meta.dirname,
  folders = readdirSync(HERE).filter((f) => /^\d/.test(f)),
  css = (id) => readFileSync(join(HERE, id, 'view.css'), 'utf8')

test('each view is a folder that says what it is, and how it is drawn', async () => {
  assert.deepEqual(Object.keys(VIEWS).sort(), folders.sort())
  for (const id of folders) {
    assert.ok(existsSync(join(HERE, id, 'draw.js')), id)
    assert.equal(typeof VIEWS[id].load, 'function', id)
  }
})
test('a view’s styles reach only the panels that show it', () => {
  const frames = []
  for (const id of folders) {
    let text = css(id)
    text = text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@keyframes ([\w-]+) \{[\s\S]*?\n\}\n/g, (_, name) => {
        frames.push(name)
        return ''
      })
      .trim()
    if (!text) continue
    assert.ok(text.startsWith(`:where(.${classOf(id)}) {`), id)
    let depth = 0,
      tops = 0
    for (const c of text)
      if (c === '{') {
        if (!depth++) tops++
      } else if (c === '}') depth--
    assert.deepEqual([depth, tops], [0, 1], `${id}: one rule holds all the others`)
  }
  // what floats over the page is not in the panel: it is held by classes nothing else has
  const over = ['over', 'pick', 'waits']
    .map((f) => readFileSync(join(HERE, `25-kpis/${f}.css`), 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, selectors] of over.matchAll(/([^{}]+)\{/g))
    if (!/^\s*(@|from|to|\d)/.test(selectors))
      for (const s of selectors.split(/,(?![^(]*\))/)) assert.match(s.trim(), /^\.(ke|waits)\b/, s)
  assert.equal(new Set(frames).size, frames.length, 'and what it animates is named as nothing else is')
})
