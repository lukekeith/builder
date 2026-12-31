// Loaded before a side's own code (node --import): the time, ids and names it sees are the same on every run, and it
// can start no process. The time moves only when the tool that started it says so: process.send({ at }).
import { syncBuiltinESMExports } from 'node:module'
import crypto from 'node:crypto'
import os from 'node:os'
import child from 'node:child_process'

const Real = Date
let at = +process.env.PARITY_AT
globalThis.Date = class Date extends Real {
  constructor(...a) { a.length ? super(...a) : super(at) }
  static now() { return at }
}
process.on('message', (m) => {
  if (m?.at) at = m.at
  process.send?.({ at })
})
process.channel?.unref() // listening for the time does not keep it alive

let ids = 0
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
