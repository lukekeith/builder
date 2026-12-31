#!/usr/bin/env node
// Old against new:   node dev/parity/index.mjs [--only <text in a name>] [--self] [--keep-going]
//   --self   the pin against itself: what this machine's own noise is
// The pin's pictures are kept between runs, for as long as the tools that take them are the same.
// What differs is written to .builder/parity/out/ as three pictures: pin, next, and where.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { browser } from './page.mjs'
import { diff, LEVEL } from './diff.mjs'
import { shots } from './pictures.mjs'
import { start } from './serve.mjs'
import { BASE, WORK } from './trees.mjs'
import { planted } from './planted.mjs'

const args = process.argv.slice(2),
  only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null,
  self = args.includes('--self')
const ALLOWED = JSON.parse(readFileSync(join(import.meta.dirname, 'allowed.json'), 'utf8')),
  OUT = join(WORK, 'out')
const LANES = Math.max(2, Math.min(8, Math.floor(cpus().length / 2)))

const list = (await shots()).filter((s) => !only || s.name.includes(only)),
  began = Date.now()
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const pin = await start('pin'),
  next = self ? pin : await start('next', { change: planted(process.argv) }),
  b = await browser()
const boards = await pin.get('/api/dashboards'),
  url = (p) => (typeof p === 'string' ? p : `/d/${boards[p.dashboard].id}`)
const found = [],
  noise = []
const made = createHash('sha256')
    .update(
      BASE +
        ['page.mjs', 'preload.mjs', 'seed.mjs', 'serve.mjs', '../package-lock.json']
          .map((f) => readFileSync(join(import.meta.dirname, f)))
          .join(''),
    )
    .digest('hex')
    .slice(0, 12),
  KEPT = join(WORK, 'pin-pictures', made)
mkdirSync(KEPT, { recursive: true })
const old = async (s, again = false) => {
  const f = join(KEPT, createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 20))
  if (!self && !again && existsSync(`${f}.png`))
    return { png: readFileSync(`${f}.png`), ...JSON.parse(readFileSync(`${f}.json`, 'utf8')) }
  const { png, ...rest } = await take(pin, s)
  if (!self) {
    writeFileSync(`${f}.json`, JSON.stringify(rest))
    writeFileSync(`${f}.png`, png)
  }
  return { png, ...rest }
}
// what the pin says is wrong depends on the moment: its own messages are known, whatever number is in them
const plain = (e) => e.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, 'N')
const KNOWN = join(KEPT, 'console.json'),
  known = new Set(existsSync(KNOWN) ? JSON.parse(readFileSync(KNOWN, 'utf8')) : [])
let served = 0
const take = async (at, s) => {
  // a dashboard saves what is looked at on it, and other pages of it hear: each picture of one has a server of its own
  if (typeof s.path === 'string' && !s.path.startsWith('/d/')) return photo(at, s)
  const side = await start(at.side, { own: `${at.side}-shot-${++served}` })
  try {
    return await photo(side, s)
  } finally {
    await side.stop()
  }
}
const photo = async (side, s) => {
  const p = await b.open(side, url(s.path), { size: s.size })
  try {
    return { png: await p.shot(), errors: p.errors, waiting: await p.waiting() }
  } finally {
    await p.close()
  }
}
const where = (a, c) => {
  const [p, q] = [a, c].map((x) => PNG.sync.read(x))
  if (p.width !== q.width || p.height !== q.height) return c
  for (let i = 0; i < p.data.length; i += 4) {
    const far =
      Math.abs(p.data[i] - q.data[i]) +
        Math.abs(p.data[i + 1] - q.data[i + 1]) +
        Math.abs(p.data[i + 2] - q.data[i + 2]) >
      LEVEL * 3
    p.data[i] = far ? 255 : p.data[i] >> 2
    p.data[i + 1] = far ? 40 : p.data[i + 1] >> 2
    p.data[i + 2] = far ? 160 : p.data[i + 2] >> 2
  }
  return PNG.sync.write(p)
}
let done = 0,
  retaken = 0
const heard = []
await Promise.all(
  Array.from({ length: LANES }, async () => {
    for (let s; (s = list[done++]);) {
      try {
        let a, c, r
        // different: taken again, both of them, twice at most. What is really different is different every time.
        for (let i = 0; i < 3; i++) {
          try {
            ;[a, c] = await Promise.all([old(s, i > 0), take(next, s)])
          } catch (e) {
            if (i === 2) throw e
            continue
          }
          r = diff(a.png, c.png)
          if (!r.failed && a.waiting === c.waiting) {
            if (i) retaken++
            break
          }
        }
        const said = c.errors
        for (const e of a.errors) known.add(plain(e))
        noise.push(r.worst)
        if (said.length) heard.push({ name: s.name, said })
        if (!r.failed && a.waiting === c.waiting) continue
        const file = s.name.replace(/[^\w-]+/g, '_')
        writeFileSync(join(OUT, `${file}.pin.png`), a.png)
        writeFileSync(join(OUT, `${file}.next.png`), c.png)
        writeFileSync(join(OUT, `${file}.where.png`), where(a.png, c.png))
        found.push({
          name: s.name,
          why: r.failed ? `${r.tiles} tiles, worst ${r.worst} at ${r.at}` : 'one is still loading',
          allowed: ALLOWED.find((x) => s.name.includes(x.name))?.why,
        })
      } catch (e) {
        found.push({ name: s.name, why: e.message.split('\n')[0] })
      }
    }
  }),
)
for (const { name, said } of heard) {
  const e = said.find((x) => !known.has(plain(x)))
  if (e && !self) found.push({ name, why: `console: ${e.slice(0, 160)}` })
}
writeFileSync(KNOWN, JSON.stringify([...known]))
await b.close()
await pin.stop()
if (!self) await next.stop()
for (const f of found.sort((x, y) => x.name.localeCompare(y.name)))
  console.log(`${f.allowed ? 'allowed ' : 'DIFFERS '} ${f.name}   ${f.why}${f.allowed ? `   (${f.allowed})` : ''}`)
const bad = found.filter((f) => !f.allowed).length
noise.sort((x, y) => x - y)
console.log(
  `${list.length} pictures, ${bad} differ, ${found.length - bad} allowed, ${retaken} the same only when taken again · most pixels off in a tile, of those that passed or not: median ${noise[noise.length >> 1]}, highest ${noise.at(-1)} · ${Math.round((Date.now() - began) / 1000)} s`,
)
process.exit(bad ? 1 : 0)
