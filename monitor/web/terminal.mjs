// Where a command a page chose is run: the command is worked out in fleets/waits.mjs (commandOf), from the records.
//
//   openTerminal({ root, line })  runs it where it can be seen and answered: a terminal window, in the project
import { writeFileSync, mkdtempSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { quoted } from '../fleets/waits.mjs'

/** a terminal window in the project, running the line (macOS: a .command file opens in the terminal the person uses) */
export function openTerminal({ root, line }) {
  if (process.platform !== 'darwin')
    return Promise.reject(new Error('opening a terminal works on macOS only — copy the command'))
  const file = join(mkdtempSync(join(tmpdir(), 'builder-wait-')), 'builder.command')
  writeFileSync(
    file,
    `#!/bin/zsh -l\nrm -f -- "$0"\ncd ${quoted(root)} || exit 1\necho ${quoted(`builder › ${line}`)}\n${line}\n`,
    { mode: 0o700 },
  )
  return new Promise((/** @type {(v?: any) => void} */ done, fail) =>
    execFile('open', [file], (e) => (e ? fail(e) : done())),
  )
}
