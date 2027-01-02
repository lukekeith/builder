// The Claude sessions open on this machine now, and whether each is at work. Claude Code keeps a file for every open
// session (<config>/sessions/<pid>.json) with what it is doing; it is read when asked for, never stored. Only the
// session's id, its status and the time of that status are taken. A status of waiting is told as asks: it has stopped
// to ask something.
//
//   new OpenSessions(owners, { configDir }) · now() those open now · read() has their owner keep them ·
//   start() reads as Claude Code writes · stop()
import { readFileSync, readdirSync, watch as fsWatch } from 'node:fs'
import { join } from 'node:path'

// idle: waiting for its next message · shell: the same, with a command it left running in the background (a dev server,
// a watcher), which can go on for days without the session doing anything
const RESTING = new Set(['idle', 'shell'])
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

/**
 * { sessions: { [id]: { busy, since, asks? } } }, asks only where it has stopped to ask, or null where Claude Code
 * keeps no such files (an older one): then nothing is known
 */
function openSessions(configDir, isAlive) {
  let files
  try {
    files = readdirSync(join(configDir, 'sessions')).filter((f) => f.endsWith('.json'))
  } catch {
    return null
  }
  const sessions = {}
  let told = false
  for (const f of files) {
    let s
    try {
      s = JSON.parse(readFileSync(join(configDir, 'sessions', f), 'utf8'))
    } catch {
      continue
    } // being written, or gone
    if (!s?.sessionId || !s.status) continue
    told = true
    if (isAlive(s.pid))
      sessions[s.sessionId] = {
        busy: !RESTING.has(s.status),
        since: s.statusUpdatedAt ?? s.updatedAt ?? 0,
        ...(s.status === 'waiting' && { asks: true }),
      }
  }
  return told ? { sessions } : null
}

export class OpenSessions {
  #watcher = null

  /** @param {ReturnType<typeof import('../web/owners.mjs').ownersOf>} owners */
  constructor(owners, { configDir, isAlive = alive }) {
    this.agents = owners.agents
    this.configDir = configDir
    this.isAlive = isAlive
  }

  now() {
    return openSessions(this.configDir, this.isAlive)
  }

  read() {
    this.agents.open(this.now())
  }

  start() {
    if (this.#watcher) return
    const heard = () => {
      try {
        this.read()
      } catch {
        /* the next pass */
      }
    }
    try {
      this.#watcher = fsWatch(join(this.configDir, 'sessions'), { recursive: false }, heard)
      this.#watcher.on('error', () => {})
    } catch {
      /* cannot be watched: the timed pass covers it */
    }
  }

  stop() {
    this.#watcher?.close()
    this.#watcher = null
  }
}
