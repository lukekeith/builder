// The Claude sessions open on this machine now, and whether each is at work. Claude Code keeps a file for every open
// session (<config>/sessions/<pid>.json) with what it is doing; it is read when asked for, never stored. Only the
// session's id, its status and the time of that status are taken.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// idle: waiting for its next message · shell: the same, with a command it left running in the background (a dev server,
// a
// watcher), which can go on for days without the session doing anything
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
 * { sessions: { [id]: { busy, since } } }, or null where Claude Code keeps no such files (an older one): then nothing
 * is known
 */
export function openSessions(configDir, { isAlive = alive } = {}) {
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
      sessions[s.sessionId] = { busy: !RESTING.has(s.status), since: s.statusUpdatedAt ?? s.updatedAt ?? 0 }
  }
  return told ? { sessions } : null
}
