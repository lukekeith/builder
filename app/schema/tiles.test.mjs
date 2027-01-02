import test from 'node:test'
import assert from 'node:assert/strict'
import { fromSet, read, tilesOf, toggled, write } from './tiles.js'

test('the tiles of a panel: its own list, then what it is set to, then a ready-made one', () => {
  assert.equal(tilesOf({ kpis: 'spend' }, { kpis: 'commits:hero' }), 'commits:hero')
  assert.equal(tilesOf({ kpis: 'spend:hero' }, null), 'spend:hero')
  assert.equal(tilesOf({ set: 'usage' }, {}), write(fromSet('usage')))
  assert.equal(tilesOf({}, null), write(fromSet('overview')))
})
test('a KPI is ticked and taken off, and the others stay as they are', () => {
  const text = 'spend:hero:ns,commits'
  assert.equal(toggled(text, 'sessions'), 'spend:hero:ns,commits,sessions')
  assert.equal(toggled(text, 'spend'), 'commits')
  assert.equal(toggled('commits', 'spend', read(text)[0]), 'commits,spend:hero:ns')
})
