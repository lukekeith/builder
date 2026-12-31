import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleDb } from '../sample.mjs'
import { selectionView, activityView } from './views.mjs'
import { projectOf } from '../repo/work.mjs'

test('what is picked, and only that, in the shapes of a fleet and its agents', () => {
  const now = Date.now(),
    db = sampleDb(now)
  try {
    const [live, past] = [1, 0].map((open) =>
        db.get('select * from fleet_run where open = ? order by a desc limit 1', open),
      ),
      ses = db.get("select * from agent where kind = 'session' order by b desc limit 1")
    const names = (d) => [...new Set(d.activity.sessions[0].map((a) => a.feature))].sort(),
      feats = (d) => d.fleet.sessions[0].features
    const one = selectionView(db, [{ kind: 'fleet', id: live.id }], now)
    assert.deepEqual(
      [
        feats(one)
          .map((f) => f.name)
          .sort(),
        one.fleet.sessions[0].open,
      ],
      [JSON.parse(live.feats).sort(), true],
    )
    assert.deepEqual(
      names(one),
      feats(one)
        .map((f) => f.name)
        .sort(),
    )
    assert.ok(one.activity.sessions[0].every((a) => a.b >= live.a))
    // an agent of it is as the project's own view has it
    const all = Object.values(activityView(db, projectOf(db, live.project_id), now).sessions).flat(),
      a = one.activity.sessions[0][3]
    assert.deepEqual(
      a,
      all.find((x) => x.id === a.id && x.parent === a.parent),
    )
    // two fleets of two projects and a session, together: every row has a name of its own, and its agents carry it
    const three = selectionView(
        db,
        [
          { kind: 'fleet', id: live.id },
          { kind: 'fleet', id: past.id },
          { kind: 'agents', ids: [ses.id] },
        ],
        now,
      ),
      rows = feats(three).map((f) => f.name)
    assert.equal(new Set(rows).size, rows.length)
    assert.deepEqual(names(three), [...rows].sort())
    assert.ok(rows.length > feats(one).length + 1)
    const mine = feats(three).find((f) => f.alone)
    assert.equal(
      three.activity.sessions[0].filter((x) => x.feature === mine.name).length,
      1 + db.get('select count(*) n from agent where parent_id = ?', ses.id).n,
    )
    // the same picked twice counts once, and what is not on record is nothing
    assert.equal(
      selectionView(
        db,
        [
          { kind: 'fleet', id: live.id },
          { kind: 'fleet', id: live.id },
        ],
        now,
      ).activity.sessions[0].length,
      one.activity.sessions[0].length,
    )
    assert.equal(
      selectionView(
        db,
        [
          { kind: 'fleet', id: 'gone' },
          { kind: 'agents', ids: ['gone'] },
        ],
        now,
      ),
      null,
    )
  } finally {
    db.close()
  }
})
