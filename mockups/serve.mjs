#!/usr/bin/env node
// Static server for the mockups (ES modules don't load from file://).
//   /          where the monitoring dashboard will load (a placeholder until it is built)
//   /catalog   every visualization, one at a time — for building and polishing them; never shown to an end user
//   /live/work.json   all the agent work on this machine, kept current: asking for it re-reads the Claude transcripts
//              that have grown since last time (tools/export-work.mjs), so a view left open follows work as it happens
//   npm run dev:all   (or: node mockups/serve.mjs [port])   start it, or say it is already running
//   npm run dev:stop  (or: node mockups/serve.mjs --stop)   stop the one that is running
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, normalize, extname } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const root = import.meta.dirname, args = process.argv.slice(2), port = +args.find((a) => /^\d+$/.test(a)) || 4517, url = `http://localhost:${port}/`
const holder = () => { try { return execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).map(Number) } catch { return [] } }
if (args.includes('--stop')) {
  const pids = holder()
  for (const pid of pids) process.kill(pid)
  console.log(pids.length ? `stopped the mockup server on port ${port}` : `nothing is running on port ${port}`)
  process.exit(0)
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' }
// The export is run in a process of its own, one at a time and at most every 20 seconds. A reader gets the export
// that is on disk straight away and the fresh one next time; only the very first read waits for it.
const WORK = join(root, 'data/real/work.json')
let reading = null, read = 0
const refresh = () => (reading ??= new Promise((done) => {
  const end = () => { reading = null; read = Date.now(); done() }
  spawn(process.execPath, [join(root, 'tools/export-work.mjs')], { stdio: 'ignore' }).on('exit', end).on('error', end)
}))
const handle = async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  if (path === '/live/work.json') {
    if (!existsSync(WORK)) await refresh(); else if (Date.now() - read > 20000) refresh()
    try { return res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' }).end(await readFile(WORK)) } catch { return res.writeHead(503).end('no work exported') }
  }
  const file = join(root, path === '/' || path === '\\' ? 'index.html' : /^[/\\]catalog[/\\]?$/.test(path) ? 'catalog.html' : path)
  if (!file.startsWith(root)) return res.writeHead(403).end()
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
}

// Both loopback addresses, so localhost works whichever one the browser tries first — and nothing off this machine.
let up = 0, taken = false
for (const host of ['127.0.0.1', '::1']) {
  const server = createServer(handle)
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') { if (!taken) console.log(`builder mockups are already running → ${url}catalog   (npm run dev:stop stops them)`); taken = true; return }
    if (e.code !== 'EADDRNOTAVAIL') throw e // a machine without IPv6 still serves on the other
  })
  server.listen(port, host, () => { if (!up++) console.log(`builder mockups → ${url}catalog   (ctrl-c stops)`) })
}
