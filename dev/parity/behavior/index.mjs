#!/usr/bin/env node
// Old and new driven by the same script: node dev/parity/behavior/index.mjs [--only <text>] [--self] [--show] (what was
// written down)
// Every scenario has a server of its own on each side, so what one saves is not there for the next. What it writes down
// — text on screen, the address, what was saved — must be the same on both, and so must its pictures.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { browser } from '../page.mjs'
import { diff } from '../diff.mjs'
import { address, addressed, kept, sent } from '../ids.mjs'
import { start, seed } from '../serve.mjs'
import { BASE, WORK, make } from '../trees.mjs'
import { planted } from '../planted.mjs'

const args = process.argv.slice(2),
  only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null,
  self = args.includes('--self')
const files = readdirSync(import.meta.dirname).filter((f) => f !== 'index.mjs' && f.endsWith('.mjs'))
const all = (
  await Promise.all(
    files.map(async (f) =>
      (await import(`./${f}`)).default.map((s) => ({ ...s, name: `${f.slice(0, -4)} · ${s.name}` })),
    ),
  )
)
  .flat()
  .filter((s) => (!only || s.name.includes(only)) && !(self && s.now))
  .sort((x, y) => !!y.dev - !!x.dev) // the longest first
const OUT = join(WORK, 'out-behavior')
mkdirSync(OUT, { recursive: true })
const plain = (t) => t.replace(/\s+/g, ' ').trim()

/** a scenario run on one side → { said: [[name, value]], shots: [[name, png]], errors } */
async function play(b, side, s) {
  const { adapter: a } = await import(`../adapters/${side.adapter}.mjs`),
    said = [],
    shots = [],
    now = side.side === 'next'
  const send = async (method, path, body) => {
    const r = await fetch(w.url(path), {
        method,
        headers: { 'content-type': 'application/json', origin: side.url },
        body: now && body ? sent(JSON.stringify(body)) : JSON.stringify(body),
      }),
      t = now ? kept(await r.text()) : await r.text()
    let v
    try {
      v = JSON.parse(t)
    } catch {
      v = t
    }
    return { status: r.status, body: v }
  }
  const ids = new Map(),
    named = (v) => {
      let t = JSON.stringify(v ?? null)
      for (const [id, n] of ids) t = t.replaceAll(id, n)
      return JSON.parse(t)
    }
  const w = {
    a,
    side,
    page: null,
    p: null,
    on: 0,
    get: side.get,
    send: async (...x) => named(await send(...x)),
    url: (path) => side.url + (now ? address(path) : path),
    board: async (n) => (await side.get('/api/dashboards'))[n].id,
    async go({ board = null, path = null, size = [1600, 1000] }) {
      if (board != null) {
        w.on = board
        path = `/d/${await w.board(board)}`
      }
      await w.saved()
      await w.p?.close()
      w.p = await b.open(side, path, { size })
      w.page = w.p.page
      if (board != null && !(await a.bar(w.page, 0).count()))
        throw new Error('the first panel has no title bar: the adapter does not fit this page')
    },
    pass: (ms) => w.p.pass(ms),
    async settle(ms = 2500) {
      await w.page.waitForLoadState('load').catch(() => {})
      await w.p.pass(ms)
      for (let i = 0; i < 6 && (await w.p.waiting()); i++) await w.p.pass(1500)
    },
    /**
     * until something is on the page: for what is reached by an animation or a page that loads, whose time is their own
     */
    async until(loc) {
      for (let i = 0; !(await loc.count().catch(() => 0)); i++) {
        if (i > 40) throw new Error(`never came: ${loc}`)
        await new Promise((yes) => setTimeout(yes, 100))
        await w.p.pass(200)
      }
      await w.settle(1000)
    },
    async drag(from, to, { up = true, wait = 700 } = {}) {
      const m = w.page.mouse
      await m.move(...from)
      await m.down()
      for (let i = 1; i <= 8; i++) {
        await m.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8)
        await w.p.page.clock.runFor(20)
      }
      if (up) await m.up()
      if (wait) await w.pass(wait)
    },
    /**
     * what is written there, but for what a picture of a view has in it: nobody can select it, find it or hear it read
     */
    read: async (loc) => {
      const hide = (on) =>
        loc.evaluate(
          (el, on) => {
            for (const p of el.querySelectorAll('.preview-view, .list-rows > a > span'))
              p.style.visibility = on ? 'hidden' : ''
          },
          on,
          { timeout: 4000 },
        )
      await hide(true)
      const text = await loc.innerText({ timeout: 4000 })
      await hide(false)
      return plain(text)
    },
    panels: () => a.panels(w.page),
    text: async (n) => w.read(await a.view(w.page, n)),
    where: async () => {
      const u = new URL(w.page.url())
      return named((now ? addressed : String)(u.pathname + u.search + u.hash))
    },
    /**
     * what is kept: the dashboards in order, each with its layout, and its panels in reading order; an id is its place
     */
    async saved() {
      const list = await side.get('/api/dashboards'),
        dashboards = []
      for (const [i, { id }] of list.entries()) {
        const d = await side.get(`/api/dashboards/${id}`),
          order = []
        ;(function walk(n) {
          if (n?.split) n.parts.forEach(walk)
          else if (n?.panel) order.push(d.panels[n.panel])
        })(d.layout)
        ids.set(id, `d${i}`)
        order.forEach((p, k) => ids.set(p.id, `d${i}p${k}`))
        dashboards.push({ title: d.title, focus: d.focus, layout: d.layout, order })
      }
      return named({ dashboards })
    },
    say: (name, value) =>
      said.push([name, now && value !== undefined ? JSON.parse(kept(JSON.stringify(value))) : value]),
    /** the page as a person and the database have it: where it is, its tabs, its title bars, what was saved */
    async look(name) {
      const tabs = await a.tabs(w.page).allInnerTexts(),
        bars = []
      for (let i = 0, n = await w.panels().count(); i < n; i++)
        bars.push((await a.bar(w.page, i).count()) ? await w.read(a.bar(w.page, i)) : null)
      said.push([
        name,
        { at: await w.where(), title: await w.page.title(), tabs: tabs.map(plain), bars, saved: await w.saved() },
      ])
    },
    async shot(name, n = null) {
      const clip = n == null ? undefined : await (typeof n === 'number' ? a.panels(w.page).nth(n) : n).boundingBox()
      // hidden for the picture alone: out of sight, it could not be pressed
      const hide = s.now ? null : await w.page.addStyleTag({ content: `${a.unlike} { visibility: hidden !important }` })
      shots.push([name, await w.p.shot(clip)])
      await hide?.evaluate((el) => el.remove())
    },
  }
  let failed = null
  try {
    await Promise.race([
      s.run(w),
      new Promise((_, no) => setTimeout(() => no(new Error('took longer than four minutes')), 240000).unref()),
    ])
  } catch (e) {
    await w.page
      ?.screenshot({ path: join(OUT, `stopped ${side.adapter} ${s.name}`.replace(/[^\w-]+/g, '_') + '.png') })
      .catch(() => {})
    failed = e.message.split('\n').slice(0, 3).join(' · ')
  }
  const errors = w.p?.errors ?? []
  await w.p?.close()
  return { said, shots, errors, failed }
}

const began = Date.now(),
  LANES = Math.max(2, Math.min(5, Math.floor(cpus().length / 2)))
const mark = createHash('sha256')
  .update(
    BASE +
      ['../page.mjs', '../preload.mjs', '../seed.mjs', '../serve.mjs', '../adapters/pin.mjs', './index.mjs']
        .map((f) => readFileSync(join(import.meta.dirname, f)))
        .join(''),
  )
  .digest('hex')
  .slice(0, 12)
seed()
make('pin')
if (!self) make('next', { change: planted(args) })
const one = async (which, s, b) => {
  const side = await start(which === 'self' ? 'pin' : which, { own: `${which}-${all.indexOf(s)}`, dev: s.dev })
  side.adapter = which === 'next' ? 'next' : 'pin'
  try {
    return await play(b, side, s)
  } finally {
    await side.stop()
  }
}
/** the pin's own answers never change while the script does not: they are kept */
const old = async (s, b, afresh = false) => {
  const f = join(
    WORK,
    'pin-behavior',
    mark,
    createHash('sha256')
      .update(s.name + s.run)
      .digest('hex')
      .slice(0, 20),
  )
  if (!self && !afresh && existsSync(`${f}.json`)) {
    const k = JSON.parse(readFileSync(`${f}.json`, 'utf8'))
    return { ...k, shots: k.shots.map(([n, x]) => [n, Buffer.from(x, 'base64')]) }
  }
  const r = await one('pin', s, b)
  if (!self) {
    mkdirSync(join(WORK, 'pin-behavior', mark), { recursive: true })
    writeFileSync(`${f}.json`, JSON.stringify({ ...r, shots: r.shots.map(([n, x]) => [n, x.toString('base64')]) }))
  }
  return r
}
const first = (x, y, at = '') => {
  if (JSON.stringify(x) === JSON.stringify(y)) return null
  if (x && y && typeof x === 'object' && typeof y === 'object') {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const d = first(x[k], y[k], `${at}.${k}`)
      if (d) return d
    }
  }
  const cut = (v) => {
    const t = JSON.stringify(v) ?? 'nothing',
      o = JSON.stringify(v === x ? y : x) ?? ''
    let i = 0
    while (i < t.length && t[i] === o[i]) i++
    return (i > 40 ? '…' : '') + t.slice(Math.max(0, i - 40), i + 90)
  }
  return `${at}: was ${cut(x)} — is ${cut(y)}`
}
const compare = (s, p, n) => {
  const why = []
  if (p.failed) why.push(`the script does not work on the pin: ${p.failed}`)
  if (p.failed !== n.failed) why.push(`stopped: ${n.failed}`)
  p.said.forEach(([name, v], i) => {
    if (why.length < 4) {
      const d = first(v, n.said[i]?.[1])
      if (d) why.push(`${name}${d}`)
    }
  })
  p.shots.forEach(([name, png], i) => {
    const m = n.shots[i]?.[1],
      d = m && diff(png, m)
    if (d?.failed || !m) {
      const f = join(OUT, `${s.name} ${name}`.replace(/[^\w-]+/g, '_'))
      writeFileSync(`${f}.pin.png`, png)
      if (m) writeFileSync(`${f}.next.png`, m)
      why.push(`picture "${name}": ${m ? `worst ${d.worst} at ${d.at}` : 'not taken'}`)
    }
  })
  return why
}
const again = [],
  took = []
let bad = 0,
  next = 0,
  steps = 0
const lines = []
await Promise.all(
  Array.from({ length: LANES }, async () => {
    const b = await browser() // one for each lane: a page drawing hard does not hold up the others
    for (let s; (s = all[next++]);) {
      let p, n, why
      const from = Date.now()
      for (let i = 0; i < 3; i++) {
        // different: played again on both, twice at most, before it counts
        ;[p, n] = await Promise.all([s.now ? null : old(s, b, i > 0), one(self ? 'self' : 'next', s, b)])
        // what the pin never did is held to what the scenario itself says
        if (s.now) p = { ...n, failed: null }
        why = compare(s, p, n)
        if (!why.length) {
          if (i) again.push(s.name)
          break
        }
        if (p.failed && p.failed === n.failed) break
      }
      took.push([Math.round((Date.now() - from) / 1000), s.name])
      steps += p.said.length + p.shots.length
      if (args.includes('--show'))
        console.log(`${s.name}\n${n.said.map(([k, v]) => `    ${k}: ${JSON.stringify(v)}`).join('\n')}`)
      if (why.length) {
        bad++
        lines.push(`DIFFERS  ${s.name}\n${why.map((x) => `    ${x}`).join('\n')}`)
      }
    }
    await b.close()
  }),
)
console.log(lines.sort().join('\n'))
console.log(
  `${all.length} scenarios, ${steps} things compared, ${bad} differ${again.length ? `, ${again.length} the same only when played again (${again.join('; ')})` : ''} · ${Math.round((Date.now() - began) / 1000)} s`,
)
console.log(
  `longest: ${took
    .sort((x, y) => y[0] - x[0])
    .slice(0, 8)
    .map(([t, n]) => `${t} s ${n}`)
    .join(' · ')}`,
)
process.exit(bad ? 1 : 0)
