// The monitor's database: one SQLite file, <Claude config dir>/builder/monitor.db. This is the only file that touches
// node:sqlite (Node still calls it experimental): everything else asks for rows through what is exported here.
//
//   const db = new Store()       the database, made or brought up to date (migrations/NNN-*.sql, in order)
//   db.put(table, row)           write a row if it is new or differs; one line goes in the change log with it
//   db.changesSince(seq, topics) the change log after a number — what the socket sends a page that was away
//   db.all / db.get / db.run     plain SQL: the owners write with it, anyone reads
//   db.seen / db.saw             what has been read so far of each file; forget, pathOf
//   db.signal                    aborted as the database closes, for what is still under way then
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

export class Store {
  #stmts = new Map()
  #cols = new Map()
  /** changes logged and not yet told */
  #pending = []
  #closing = new AbortController()
  #commitsFrom
  #commits

  /**
   * tests, commits: what the sample records have in place of the test service's files and of git (commits: a function
   * of the store)
   */
  constructor(
    path = dbPath(),
    /** @type {{ migrations?: { n: number, sql: string }[], tests?: Function, commits?: (db: Store) => any }} */ {
      migrations = MIGRATIONS(),
      tests,
      commits,
    } = {},
  ) {
    const { DatabaseSync } = engine()
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.path = path
    this.sql = new DatabaseSync(path)
    this.sql.exec(
      'pragma journal_mode = wal; pragma synchronous = normal; pragma foreign_keys = on; pragma busy_timeout = 4000',
    )
    this.inTx = false
    this.listeners = new Set()
    this.tests = tests
    this.#commitsFrom = commits

    // brought up to date: each migration after the one it is on, all or none
    const have = this.get("select name from sqlite_master where type = 'table' and name = 'meta'")
      ? +(this.meta('schema') ?? 0)
      : 0
    const latest = migrations.at(-1)?.n ?? 0
    if (have > latest) {
      this.sql.close()
      throw new Error(
        `monitor.db is newer than this code (schema ${have} > ${latest}): update builder, it is not opened by guess`,
      )
    }
    if (have < latest)
      this.tx(() => {
        for (const m of migrations) if (m.n > have) this.sql.exec(m.sql)
        this.meta('schema', latest)
      })
    this.schema = latest
  }

  get signal() {
    return this.#closing.signal
  }
  get commits() {
    return (this.#commits ??= this.#commitsFrom?.(this))
  }

  #prep(text) {
    let s = this.#stmts.get(text)
    if (!s) this.#stmts.set(text, (s = this.sql.prepare(text)))
    return s
  }
  /** plain objects, not the engine's own */
  all(text, ...args) {
    return this.#prep(text)
      .all(...args)
      .map((r) => ({ ...r }))
  }
  get(text, ...args) {
    const r = this.#prep(text).get(...args)
    return r && { ...r }
  }
  run(text, ...args) {
    return this.#prep(text).run(...args)
  }
  exec(text) {
    return this.sql.exec(text)
  }
  /** says so to what is under way, while it can still ask, and closes; safe to call again */
  close() {
    if (this.signal.aborted) return
    this.#closing.abort()
    this.#stmts.clear()
    this.sql.close()
  }

  /** everything fn does, or none of it; listeners are told once it is written. One inside another joins it. */
  tx(fn) {
    if (this.inTx) return fn()
    this.sql.exec('begin immediate')
    this.inTx = true
    let out
    try {
      out = fn()
      this.sql.exec('commit')
    } catch (e) {
      this.#pending.length = 0
      this.sql.exec('rollback')
      throw e
    } finally {
      this.inTx = false
    }
    this.flush()
    return out
  }

  meta(key, value) {
    if (value === undefined) return this.get('select value from meta where key = ?', key)?.value ?? null
    this.run(
      'insert into meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value',
      key,
      String(value),
    )
    return value
  }

  /** what had been read of a file: its size and time as they were then, or null if it never was */
  seen(path) {
    return this.get('select sig from source_pos where path = ?', path)?.sig ?? null
  }
  saw(path, sig) {
    this.run('insert or replace into source_pos (path, sig) values (?, ?)', path, sig)
  }
  forget(path) {
    this.run('delete from source_pos where path = ?', path)
  }
  /** where a session's transcript was read from, or null */
  pathOf(id) {
    const like = `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`
    return this.get("select path from source_pos where path like ? escape '\\'", like)?.path ?? null
  }

  lastSeq() {
    return this.get('select coalesce(max(seq), 0) n from change').n
  }
  /** note a change in the log, and tell whoever is listening once it is safely written */
  log(table, row, op = 'put', data = row) {
    const topic = topicOf(table, row),
      at = Date.now(),
      text = data == null ? null : JSON.stringify(data)
    const { lastInsertRowid } = this.run(
      'insert into change (at, project_id, topic, entity, id, op, data) values (?, ?, ?, ?, ?, ?, ?)',
      at,
      topic.startsWith('project:') ? topic.slice(8) : null,
      topic,
      table,
      String(row.id),
      op,
      text,
    )
    this.#pending.push({
      seq: Number(lastInsertRowid),
      at,
      topic,
      entity: table,
      id: String(row.id),
      op,
      data: data ?? null,
    })
    if (!this.inTx) this.flush()
  }
  flush() {
    const out = this.#pending.splice(0)
    if (out.length)
      for (const fn of this.listeners) {
        try {
          fn(out)
        } catch {
          /* a listener's trouble is its own */
        }
      }
  }

  #columns(table) {
    let c = this.#cols.get(table)
    if (!c)
      this.#cols.set(
        table,
        (c = this.sql
          .prepare(`pragma table_info(${table})`)
          .all()
          .map((r) => r.name)),
      )
    return c
  }

  /**
   * Write a row of a table keyed by `id`, if it is new or any field given differs. Returns true if it wrote.
   * One line goes in the change log with it (log: false for the bulk tables, whose parent row says they moved).
   */
  put(table, row, { log = true } = {}) {
    return this.tx(() => {
      const keys = Object.keys(row).filter((k) => this.#columns(table).includes(k)),
        vals = keys.map((k) => flat(row[k]))
      const had = this.get(`select * from ${table} where id = ?`, row.id)
      if (
        had &&
        keys.every(
          (k, i) =>
            had[k] === vals[i] ||
            (typeof vals[i] === 'number' && typeof had[k] === 'number' && Math.abs(had[k] - vals[i]) < 1e-9),
        )
      )
        return false
      if (had) this.run(`update ${table} set ${keys.map((k) => `${k} = ?`).join(', ')} where id = ?`, ...vals, row.id)
      else this.run(`insert into ${table} (${keys.join(', ')}) values (${keys.map(() => '?').join(', ')})`, ...vals)
      if (log) this.log(table, { ...had, ...Object.fromEntries(keys.map((k, i) => [k, vals[i]])) })
      return true
    })
  }
  del(table, row, { log = true } = {}) {
    return this.tx(() => {
      const n = this.run(`delete from ${table} where id = ?`, row.id).changes
      if (n && log) this.log(table, row, 'del', null)
      return n > 0
    })
  }

  /**
   * the change log after `seq`, oldest first; topics: only those (a project's, a dashboard's) — 'work' is every
   * project's
   */
  changesSince(seq, topics = null, limit = 5000) {
    const rows = this.all(
      'select seq, at, topic, entity, id, op, data from change where seq > ? order by seq limit ?',
      seq,
      limit + 1,
    )
    return rows.filter((r) => wants(topics, r.topic)).map((r) => ({ ...r, data: r.data ? JSON.parse(r.data) : null }))
  }
  /** is the log cut off after `seq`: were there changes since that it no longer has? (trimLog) */
  cutOff(seq) {
    return seq < (this.get('select min(seq) n from change').n ?? 1) - 1
  }
  /** let go of the log's lines from before a time; the last one is kept: its number is where the log is at */
  trimLog(before) {
    this.run('delete from change where at < ? and seq < (select max(seq) from change)', before)
  }
}
/** does a listener on these topics want a change on that one? */
export const wants = (topics, topic) =>
  !topics || topics.includes(topic) || (topics.includes('work') && topic.startsWith('project:'))
