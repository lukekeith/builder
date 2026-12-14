#!/usr/bin/env node
/**
 * markers — every emphasis marker in the plugin's skill files: the glyphs 🔴 and ⛔, and the capitalised
 * words MUST, NEVER, CRITICAL, IMPORTANT and STOP.
 *
 *   node <builder>/scripts/markers.mjs --list     file:line<TAB>glyph<TAB>code|prose<TAB>text, one per glyph
 *   node <builder>/scripts/markers.mjs --counts   🔴 <n>  ⛔ <n>  capitals <n>
 *
 * Scans skills/**\/*.md, commands/**\/*.md and PROJECT.template.md. The capitals skip
 * skills/receiving-code-review/. Read-only.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const GLYPHS = ['🔴', '⛔']
const CAPITALS = /\b(MUST|NEVER|CRITICAL|IMPORTANT|STOP)\b/g

function mdFiles(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    return e.isDirectory() ? mdFiles(p) : e.name.endsWith('.md') ? [p] : []
  })
}

/** Repo-relative paths (forward slashes) of the files scanned, sorted. */
function files(root) {
  const all = [...mdFiles(join(root, 'skills')), ...mdFiles(join(root, 'commands')), join(root, 'PROJECT.template.md')]
  return all.filter((p) => existsSync(p)).map((p) => relative(root, p).split(sep).join('/')).sort()
}

const byPlace = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line)

export function listMarkers(root) {
  const out = []
  for (const file of files(root)) {
    let fenced = false
    readFileSync(join(root, file), 'utf8').split('\n').forEach((text, i) => {
      if (/^\s*```/.test(text)) fenced = !fenced
      for (const ch of text) if (GLYPHS.includes(ch)) out.push({ file, line: i + 1, glyph: ch, text, inCodeBlock: fenced })
    })
  }
  return out.sort(byPlace)
}

export function listCapitals(root) {
  const out = []
  for (const file of files(root)) {
    if (file.startsWith('skills/receiving-code-review/')) continue
    readFileSync(join(root, file), 'utf8').split('\n').forEach((text, i) => {
      for (const m of text.matchAll(CAPITALS)) out.push({ file, line: i + 1, word: m[1], text })
    })
  }
  return out.sort(byPlace)
}

function main(argv) {
  const root = join(fileURLToPath(import.meta.url), '..', '..')
  if (argv.includes('--list')) {
    for (const m of listMarkers(root)) console.log(`${m.file}:${m.line}\t${m.glyph}\t${m.inCodeBlock ? 'code' : 'prose'}\t${m.text}`)
    return 0
  }
  if (argv.includes('--counts')) {
    const m = listMarkers(root)
    const n = (g) => m.filter((x) => x.glyph === g).length
    console.log(`🔴 ${n('🔴')}  ⛔ ${n('⛔')}  capitals ${listCapitals(root).length}`)
    return 0
  }
  console.error('usage: markers.mjs --list | --counts')
  return 2
}

if ((() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })()) process.exitCode = main(process.argv.slice(2))
