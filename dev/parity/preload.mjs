// Loaded before a side's own code (node --import): the time, ids and names it sees are the same on every run, and it
// can start no process. The time moves only when the tool that started it says so: process.send({ at }).
import { registerHooks, syncBuiltinESMExports } from 'node:module'
import crypto from 'node:crypto'
import os from 'node:os'
import child from 'node:child_process'
import net from 'node:net'
import { writeFileSync } from 'node:fs'
import { held } from './hold.mjs'

// Asked for the processor time it used, user and system together, it writes it in ms as it ends
const usedTo = process.env.PARITY_USED
if (usedTo)
  process.on('exit', () => {
    const { user, system } = process.cpuUsage()
    writeFileSync(usedTo, String((user + system) / 1000))
  })

const Real = Date
let at = +process.env.PARITY_AT
globalThis.Date = class Date extends Real {
  constructor(...a) {
    a.length ? super(...a) : super(at)
  }
  static now() {
    return at
  }
}
// What it does every few seconds or minutes, it does when its time has moved on by so much, and not by a real clock
const every = new Set(),
  Interval = globalThis.setInterval,
  clear = globalThis.clearInterval
globalThis.setInterval = (fn, ms, ...a) => {
  if (!(ms >= 1000)) return Interval(fn, ms, ...a)
  const one = {
    fn: () => fn(...a),
    ms,
    next: at + ms,
    ref: () => one,
    unref: () => one,
    hasRef: () => false,
    close: () => every.delete(one),
  }
  every.add(one)
  return one
}
globalThis.clearInterval = (t) => (every.has(t) ? every.delete(t) : clear(t))
const due = () => {
  for (const one of every)
    if (one.next <= at) {
      one.next = at + one.ms
      one.fn()
    }
}

// A record can be added while a side runs, the way the collectors add one: the database it opened is kept hold of
registerHooks({
  load(url, context, next) {
    const r = next(url, context)
    if (!/\/monitor\/(core\/)?store\.mjs$/.test(url)) return r
    return { ...r, source: held(url, String(r.source)) }
  },
})
process.on('message', (m) => {
  if (m?.at) {
    at = m.at
    due()
  }
  if (m?.put)
    globalThis.parityDb.tx(() => {
      for (const [table, row] of m.put) globalThis.parityDb.put(table, row)
    })
  process.send?.({ at })
})
process.on('disconnect', () => process.exit()) // whoever started it is gone
process.channel?.unref() // listening for the time does not keep it alive

// The monitor lets a port that is in use go by. Here that would leave the tool talking to somebody else's server: it
// ends.
const listen = net.Server.prototype.listen
// Whoever started it is told when its first pass is done: its database then says when the last pass was, which a pass
// writes after everything else, and which no seed holds
const telling = () => {
  const look = Interval(() => {
    if (globalThis.parityDb?.meta('last_pass') == null) return
    clear(look)
    process.send({ passed: true })
  }, 10)
  look.unref()
}
net.Server.prototype.listen = function (...a) {
  this.prependListener('error', (e) => {
    if (e.code === 'EADDRINUSE') process.exit(98)
  })
  this.once('listening', () => {
    if (!process.send) return
    process.send({ listening: true })
    telling()
  })
  return listen.apply(this, a)
}

let ids = +(process.env.PARITY_IDS ?? 0) // a server's begin after the seed's, so the two never meet
crypto.randomUUID = () => `${(++ids).toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`
os.homedir = () => process.env.HOME
os.hostname = () => 'parity'
os.userInfo = () => ({ username: 'parity', uid: 1, gid: 1, shell: null, homedir: process.env.HOME })

// `git` alone may run, and only where it is asked for: the records tests give the collectors a repository to read
const allowed = (cmd) => process.env.PARITY_GIT === '1' && cmd === 'git'
for (const name of ['exec', 'execSync', 'execFile', 'execFileSync', 'spawn', 'spawnSync', 'fork']) {
  const was = child[name]
  child[name] = (cmd, ...rest) => {
    if (allowed(cmd)) return was(cmd, ...rest)
    throw Object.assign(new Error(`a compared monitor starts no process: ${cmd}`), { code: 'EPERM' })
  }
}
syncBuiltinESMExports()
