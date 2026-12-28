#!/usr/bin/env node
// Read-only export of all the agent work on this machine into the shape the Time tunnel reads.
//   node mockups/tools/export-work.mjs [days]        (35 days unless told otherwise)
// Reads every Claude transcript under ~/.claude/projects that changed in that time (tools/work.mjs) and writes
// mockups/data/real/work.json: when each session, headless run and agent was working, and how many tool calls
// it made in each half minute — no text. The first run reads everything, which takes a while on a busy machine;
// what it read is kept beside the export (.work-cache.json), so the next run only reads what has grown since.
// The mockup server runs this itself when the tunnel is being watched live (serve.mjs, /live/work.json).
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import { collectWork, BIN } from './work.mjs'

const days = +process.argv[2] > 0 ? +process.argv[2] : 35, dir = join(dirname(fileURLToPath(import.meta.url)), '../data/real')
const out = join(dir, 'work.json'), kept = join(dir, '.work-cache.json'), began = Date.now()
mkdirSync(dir, { recursive: true })
let cache = new Map()
try { cache = new Map(Object.entries(JSON.parse(readFileSync(kept, 'utf8')))) } catch { /* nothing kept yet */ }
const { projects, units } = collectWork(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), began - days * 86400000, cache)
// written whole and then moved into place, so a reader never sees half a file
const put = (file, data) => { writeFileSync(file + '.tmp', JSON.stringify(data)); renameSync(file + '.tmp', file) }
put(out, { exported: new Date(began).toISOString(), days, bin: BIN, projects, units })
put(kept, Object.fromEntries(cache))
console.log(`${units.length} stretches of work in ${projects.length} projects over ${days} days → ${out}   (${((Date.now() - began) / 1000).toFixed(1)} s)`)
