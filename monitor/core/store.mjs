// The monitor's database: one SQLite file, <Claude config dir>/builder/monitor.db. This is the only file that touches
// node:sqlite (Node still calls it experimental): everything else asks for rows through what is exported here.
//
//   const db = open()            the database, made or brought up to date (migrations/NNN-*.sql, in order)
//   db.put(table, row)           write a row if it is new or differs; one line goes in the change log with it
//   db.changesSince(seq, topics) the change log after a number — what the socket sends a page that was away
//   db.all / db.get / db.run     plain SQL, for the readers and the API
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'

const HERE = import.meta.dirname
export const configDir = () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
export const dbPath = () => join(configDir(), 'builder', 'monitor.db')

let sqlite = null
function engine() {
  if (sqlite) return sqlite
  const warn = process.emitWarning
  process.emitWarning = (w, ...rest) =>
    // said once, below, not on every start
    String(w?.message ?? w).includes('SQLite') ? undefined : warn.call(process, w, ...rest)
  try {
    sqlite = createRequire(import.meta.url)('node:sqlite')
  } catch {
    throw new Error(
      `the monitor needs Node 22.5 or later (this is ${process.version}): its database is the SQLite built into Node`,
    )
  } finally {
    process.emitWarning = warn
  }
  return sqlite
}

export const MIGRATIONS = () =>
  readdirSync(join(HERE, '..', 'migrations'))
    .filter((f) => /^\d+-.*\.sql$/.test(f))
    .sort()
    .map((f) => ({ n: parseInt(f, 10), sql: readFileSync(join(HERE, '..', 'migrations', f), 'utf8') }))

const flat = (v) =>
  v === undefined ? null : typeof v === 'boolean' ? +v : v !== null && typeof v === 'object' ? JSON.stringify(v) : v
/** what kind of row sets off which listeners: a project's work, or a dashboard */
const topicOf = (table, row) =>
  table === 'dashboard'
    ? `dashboard:${row.id}`
    : table === 'panel'
      ? `dashboard:${row.dashboard_id}`
      : `project:${table === 'project' ? row.id : row.project_id}`

export function open(path = dbPath(), { migrations = MIGRATIONS() } = {}) {
  const { DatabaseSync } = engine()
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const sql = new DatabaseSync(path)
  sql.exec(
    'pragma journal_mode = wal; pragma synchronous = normal; pragma foreign_keys = on; pragma busy_timeout = 4000',
  )
  const stmts = new Map(),
    prep = (text) => {
      let s = stmts.get(text)
      if (!s) stmts.set(text, (s = sql.prepare(text)))
      return s
    }
  const db = {
    path,
    sql,
    all: (text, ...args) =>
      prep(text)
        .all(...args)
        .map((r) => ({ ...r })), // plain objects, not the engine's own
    get: (text, ...args) => {
      const r = prep(text).get(...args)
      return r && { ...r }
    },
    run: (text, ...args) => prep(text).run(...args),
    exec: (text) => sql.exec(text),
    close: () => {
      stmts.clear()
      sql.close()
    },
    /** everything fn does, or none of it */
    tx(fn) {
      if (db.inTx) return fn()
      sql.exec('begin immediate')
      db.inTx = true
      try {
        const out = fn()
        sql.exec('commit')
        return out
      } catch (e) {
        sql.exec('rollback')
        throw e
      } finally {
        db.inTx = false
      }
    },
    meta: (key, value) =>
      value === undefined
        ? (db.get('select value from meta where key = ?', key)?.value ?? null)
        : (db.run(
            'insert into meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value',
            key,
            String(value),
          ),
          value),
    lastSeq: () => db.get('select coalesce(max(seq), 0) n from change').n,
    listeners: new Set(),
  }

  // brought up to date: each migration after the one it is on, all or none
  const have = sql.prepare("select name from sqlite_master where type = 'table' and name = 'meta'").get()
    ? +(db.meta('schema') ?? 0)
    : 0
  const latest = migrations.at(-1)?.n ?? 0
  if (have > latest) {
    sql.close()
    throw new Error(
      `monitor.db is newer than this code (schema ${have} > ${latest}): update builder, it is not opened by guess`,
    )
  }
  if (have < latest)
    db.tx(() => {
      for (const m of migrations) if (m.n > have) sql.exec(m.sql)
      db.meta('schema', latest)
    })
  db.schema = latest

  const cols = new Map()
  const columns = (table) => {
    let c = cols.get(table)
    if (!c)
      cols.set(
        table,
        (c = sql
          .prepare(`pragma table_info(${table})`)
          .all()
          .map((r) => r.name)),
      )
    return c
  }

  /** note a change in the log, and tell whoever is listening once it is safely written */
  const pending = []
  db.log = (table, row, op = 'put', data = row) => {
    const topic = topicOf(table, row),
      at = Date.now(),
      text = data == null ? null : JSON.stringify(data)
    const { lastInsertRowid } = db.run(
      'insert into change (at, project_id, topic, entity, id, op, data) values (?, ?, ?, ?, ?, ?, ?)',
      at,
      topic.startsWith('project:') ? topic.slice(8) : null,
      topic,
      table,
      String(row.id),
      op,
      text,
    )
    pending.push({ seq: Number(lastInsertRowid), at, topic, entity: table, id: String(row.id), op, data: data ?? null })
    if (!db.inTx) db.flush()
  }
  db.flush = () => {
    const out = pending.splice(0)
    if (out.length)
      for (const fn of db.listeners) {
        try {
          fn(out)
        } catch {
          /* a listener's trouble is its own */
        }
      }
  }
  const tx = db.tx
  db.tx = (fn) => {
    if (db.inTx) return fn()
    try {
      const out = tx(fn)
      db.flush()
      return out
    } catch (e) {
      pending.length = 0
      throw e
    }
  }

  /**
   * Write a row of a table keyed by `id`, if it is new or any field given differs. Returns true if it wrote.
   * One line goes in the change log with it (log: false for the bulk tables, whose parent row says they moved).
   */
  db.put = (table, row, { log = true } = {}) =>
    db.tx(() => {
      const keys = Object.keys(row).filter((k) => columns(table).includes(k)),
        vals = keys.map((k) => flat(row[k]))
      const had = db.get(`select * from ${table} where id = ?`, row.id)
      if (
        had &&
        keys.every(
          (k, i) =>
            had[k] === vals[i] ||
            (typeof vals[i] === 'number' && typeof had[k] === 'number' && Math.abs(had[k] - vals[i]) < 1e-9),
        )
      )
        return false
      if (had) db.run(`update ${table} set ${keys.map((k) => `${k} = ?`).join(', ')} where id = ?`, ...vals, row.id)
      else db.run(`insert into ${table} (${keys.join(', ')}) values (${keys.map(() => '?').join(', ')})`, ...vals)
      if (log) db.log(table, { ...had, ...Object.fromEntries(keys.map((k, i) => [k, vals[i]])) })
      return true
    })
  db.del = (table, row, { log = true } = {}) =>
    db.tx(() => {
      const n = db.run(`delete from ${table} where id = ?`, row.id).changes
      if (n && log) db.log(table, row, 'del', null)
      return n > 0
    })

  /**
   * the change log after `seq`, oldest first; topics: only those (a project's, a dashboard's) — 'work' is every
   * project's
   */
  db.changesSince = (seq, topics = null, limit = 5000) => {
    const rows = db.all(
      'select seq, at, topic, entity, id, op, data from change where seq > ? order by seq limit ?',
      seq,
      limit + 1,
    )
    return rows.filter((r) => wants(topics, r.topic)).map((r) => ({ ...r, data: r.data ? JSON.parse(r.data) : null }))
  }
  /** is the log cut off after `seq`: were there changes since that it no longer has? (collect/index.mjs tidy) */
  db.cutOff = (seq) => seq < (db.get('select min(seq) n from change').n ?? 1) - 1
  return db
}
/** does a listener on these topics want a change on that one? */
export const wants = (topics, topic) =>
  !topics || topics.includes(topic) || (topics.includes('work') && topic.startsWith('project:'))
