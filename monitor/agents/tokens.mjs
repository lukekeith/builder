// The tokens each transcript says its replies took, by the minute they landed in. Only times, models and counts are
// read. A reply is written on several lines, one for each part of it, all with the same id and count: it counts once.
//
//   tokenReader()                 a transcript, given a line at a time → take(o) · cells(from) · fresh()
//   writeTokens(db, id, r, all)   keep what it says; all: from its start, in place of what was kept
//   keepTokens(db, { ms }) those read before tokens were kept, the latest first, while their transcripts are there
//   foldTokens(db, now)           minutes more than two days old become tens of minutes
import { openSync, readSync, closeSync, existsSync } from 'node:fs'
import { join, sep } from 'node:path'
import { MINUTE } from '../../app/schema/units.js'

const FINE = 2 * 1440,
  PIECE = 8 << 20 // minutes kept one by one · bytes read at a time
export const modelOf = (m) =>
  String(m ?? '')
    .replace(/^claude-/, '')
    .replace(/\[.*\]$/, '')
    .replace(/-20\d{6}$/, '')

export function tokenReader() {
  const replies = new Map()
  let least = Infinity // the first minute that has changed since it was last asked
  return {
    take(o) {
      const m = o.message,
        u = m?.usage,
        at = Date.parse(o.timestamp)
      if (o.type !== 'assistant' || !u || !m.model || !Number.isFinite(at)) return
      const now = [
          u.output_tokens ?? 0,
          u.input_tokens ?? 0,
          u.cache_creation_input_tokens ?? 0,
          u.cache_read_input_tokens ?? 0,
        ],
        id = m.id ?? at,
        had = replies.get(id)
      if (!now.some(Boolean)) return
      if (had && now.every((n, i) => n <= had.n[i])) return
      const minute = had?.minute ?? Math.floor(at / MINUTE)
      replies.set(id, { minute, model: modelOf(m.model), n: had ? now.map((n, i) => Math.max(n, had.n[i])) : now })
      least = Math.min(least, minute)
    },
    /** [minute, model, out, input, written, read] from a minute on */
    cells(from = 0) {
      const all = new Map()
      for (const r of replies.values()) {
        if (r.minute < from) continue
        const k = `${r.minute}|${r.model}`,
          c = all.get(k) ?? all.set(k, [r.minute, r.model, 0, 0, 0, 0]).get(k)
        r.n.forEach((n, i) => {
          c[i + 2] += n
        })
      }
      return [...all.values()]
    },
    fresh() {
      const from = least
      least = Infinity
      return from
    },
  }
}

const add = (db, id, c) =>
  db.run(
    'insert into tokens (agent_id, minute, model, out, input, written, read) values (?, ?, ?, ?, ?, ?, ?) on conflict (agent_id, minute, model) do update set out = out + excluded.out, input = input + excluded.input, written = written + excluded.written, read = read + excluded.read',
    id,
    ...c,
  )
export function writeTokens(db, id, r, all = false, now = Date.now()) {
  const from = all ? 0 : r.fresh(),
    old = Math.floor(now / MINUTE) - FINE
  if (all) r.fresh()
  if (from === Infinity) return
  // what is that old is kept by tens, so a change there is written again from the start of its ten
  const start = from < old ? from - (from % 10) : from
  db.run('delete from tokens where agent_id = ? and minute >= ?', id, start)
  for (const [minute, ...c] of r.cells(start)) add(db, id, [minute < old ? minute - (minute % 10) : minute, ...c])
  db.run('update agent set counted = 1 where id = ?', id)
}

/** a transcript's tokens alone: only the lines that have any are parsed, so a large one takes a moment */
export function readTokens(path) {
  const r = tokenReader(),
    fd = openSync(path, 'r')
  let part = Buffer.alloc(0)
  const lines = (buf) => {
    for (const l of buf.toString('utf8').split('\n'))
      if (l.includes('"usage"')) {
        try {
          r.take(JSON.parse(l))
        } catch {
          /* a line still being written */
        }
      }
  }
  try {
    for (;;) {
      const buf = Buffer.allocUnsafe(PIECE),
        n = readSync(fd, buf, 0, PIECE, null)
      if (!n) break
      const all = Buffer.concat([part, buf.subarray(0, n)]),
        to = all.lastIndexOf(10)
      part = Buffer.from(all.subarray(to + 1))
      if (to >= 0) lines(all.subarray(0, to + 1))
    }
  } finally {
    closeSync(fd)
  }
  if (part.length) lines(part)
  return r
}
/** as many as fit in ms; returns how many are still to do */
export function keepTokens(db, { ms = 200, now = Date.now() } = {}) {
  const began = Date.now(),
    todo = db.all('select id from agent where counted is null order by b desc')
  if (!todo.length) return 0
  const tops = new Map(
    db.all('select path from source_pos').map((r) => [r.path.slice(r.path.lastIndexOf(sep) + 1, -6), r.path]),
  )
  let n = 0
  for (const { id } of todo) {
    const [sid, sub] = id.split('/'),
      top = tops.get(sid),
      path = top && (sub ? join(top.slice(0, -6), 'subagents', `${sub}.jsonl`) : top)
    let r = null
    try {
      if (path && existsSync(path)) r = readTokens(path)
    } catch {
      /* not to be read: as if it were gone */
    }
    db.tx(() => {
      if (r) writeTokens(db, id, r, true, now)
      db.run('update agent set counted = coalesce(counted, 0) where id = ?', id)
    })
    n++
    if (Date.now() - began > ms) break
  }
  return todo.length - n
}
export function foldTokens(db, now = Date.now()) {
  const old = Math.floor(now / MINUTE) - FINE,
    before = old - (old % 10)
  db.tx(() => {
    const rows = db.all(
      'select agent_id id, minute - minute % 10 ten, model, sum(out) out, sum(input) input, sum(written) written, sum(read) read from tokens where minute < ? group by 1, 2, 3 having count(*) > 1 or min(minute) % 10 > 0',
      before,
    )
    for (const r of rows) {
      db.run(
        'delete from tokens where agent_id = ? and minute >= ? and minute < ? and model = ?',
        r.id,
        r.ten,
        r.ten + 10,
        r.model,
      )
      add(db, r.id, [r.ten, r.model, r.out, r.input, r.written, r.read])
    }
  })
}
