#!/usr/bin/env node
// The comparison compared with the truth: three mistakes put into a copy of the pin, one at a time, and each must be
// found by name.   node dev/parity/planted.mjs
// A mistake is found in the files by its text, so moving code about does not lose it.
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const PLANTS = [
  { name: 'a color', from: '#fbb315', to: '#fb8a15', by: ['index.mjs', '02-river'] },
  { name: 'a label', from: "'Duplicate'", to: "'Copy'", by: ['behavior/index.mjs', 'the menu'] },
  { name: 'a drag', from: 'SNAP = 8', to: 'SNAP = 0', by: ['behavior/index.mjs', 'lines:'] },
]
/**
 * put one in a copy of the files; a plant that finds nowhere to go is an error, or it would pass for a net with no
 * holes
 */
export function plant(name, at) {
  const p = PLANTS.find((x) => x.name === name),
    hit = []
  if (!p) throw new Error(`no such plant: ${name}`)
  for (const f of readdirSync(at, { recursive: true }).filter((x) => x.endsWith('.js') && !/vendor|\.test\./.test(x))) {
    const text = readFileSync(join(at, f), 'utf8')
    if (text.includes(p.from)) {
      writeFileSync(join(at, f), text.replaceAll(p.from, p.to))
      hit.push(f)
    }
  }
  if (!hit.length) throw new Error(`"${p.from}" is nowhere in the files: give the plant "${name}" another text`)
}
/** `--plant <name>` on either half's command line: the change to make to its copy, or null */
export const planted = (args) =>
  args.includes('--plant') ? (at) => plant(args[args.indexOf('--plant') + 1], at) : null

if (process.argv[1] === import.meta.filename) {
  let missed = 0
  const run = (...args) =>
    new Promise((yes) => {
      let out = ''
      const c = spawn(process.execPath, args, { cwd: import.meta.dirname })
      c.stdout.on('data', (d) => (out += d))
      c.stderr.on('data', (d) => (out += d))
      c.on('exit', (code) => yes({ code, out }))
    })
  for (const {
    name,
    by: [tool, only],
  } of PLANTS) {
    const { code, out } = await run(tool, '--only', only, '--plant', name),
      named = out.split('\n').filter((l) => l.startsWith('DIFFERS'))
    const found = code === 1 && named.length > 0
    if (!found) missed++
    console.log(
      `${found ? 'found ' : 'MISSED'}  ${name}: ${
        found
          ? named
              .slice(0, 2)
              .map((l) => l.slice(9).trim())
              .join(' | ')
          : out.slice(-600)
      }`,
    )
  }
  process.exit(missed ? 1 : 0)
}
