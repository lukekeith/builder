#!/usr/bin/env node
/**
 * changeset — what has changed since the last release, written down change by change, and rolled into a release.
 *
 *   node scripts/changeset.mjs add <patch|minor|major> <added|changed|fixed> <slug>   a new entry to fill in
 *   node scripts/changeset.mjs status                                                 what is waiting, and the version it makes
 *   node scripts/changeset.mjs release                                                write the CHANGELOG section, bump plugin.json, clear the entries
 *
 * An entry is .changeset/<slug>.md: a `bump:` and a `kind:` between `---` lines, then the bullets the changelog
 * gets, as they will read there. The release is as big as its biggest entry (RELEASING.md says which is which).
 */
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const BUMPS = ['patch', 'minor', 'major'], KINDS = { added: 'Added', changed: 'Changed', fixed: 'Fixed' }

/** one entry's text → { bump, kind, body } — or throws, saying what is wrong with it */
export function parse(text, name = 'entry') {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(String(text).replace(/\r\n?/g, '\n'))
  if (!m) throw new Error(`${name}: starts with a --- block holding bump: and kind:`)
  const head = Object.fromEntries(m[1].split('\n').map((l) => l.split(':').map((s) => s.trim())).filter(([k]) => k))
  if (!BUMPS.includes(head.bump)) throw new Error(`${name}: bump is patch, minor or major`)
  if (!KINDS[head.kind]) throw new Error(`${name}: kind is added, changed or fixed`)
  const body = m[2].trim()
  if (!/^- \S/.test(body)) throw new Error(`${name}: its text is one or more "- " bullets`)
  return { bump: head.bump, kind: head.kind, body }
}

/** the version a release of these bumps makes */
export function next(version, bumps) {
  const [a, b, c] = String(version).split('.').map(Number), top = Math.max(-1, ...bumps.map((x) => BUMPS.indexOf(x)))
  return top === 2 ? `${a + 1}.0.0` : top === 1 ? `${a}.${b + 1}.0` : top === 0 ? `${a}.${b}.${c + 1}` : version
}

/** the changelog's section for a release: its entries under Added, Changed and Fixed */
export function section(version, entries) {
  const major = entries.some((e) => e.bump === 'major')
  const groups = Object.keys(KINDS).map((k) => [KINDS[k], entries.filter((e) => e.kind === k).map((e) => e.body)]).filter(([, b]) => b.length)
  return `## ${version}\n\n${major ? '**A consumer must act to keep working — see below.**' : 'Nothing to change in an existing `.claude/builder.md`.'}\n\n${groups.map(([name, b]) => `**${name}:**\n${b.join('\n')}`).join('\n\n')}\n`
}

/** a changelog with a release's section put first among its versions */
export function withSection(changelog, sec) {
  const text = String(changelog).replace(/\r\n?/g, '\n'), at = text.search(/^## \d/m)
  return at < 0 ? `${text.trimEnd()}\n\n${sec}` : `${text.slice(0, at)}${sec}\n${text.slice(at)}`
}

export function pending(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => ({ file: f, ...parse(readFileSync(join(dir, f), 'utf8'), f) }))
}

const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })()
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(root, '.changeset'), manifest = join(root, '.claude-plugin', 'plugin.json'), log = join(root, 'CHANGELOG.md')
  const [cmd, ...rest] = process.argv.slice(2)
  try {
    if (cmd === 'add') {
      const [bump, kind, slug] = rest
      if (!BUMPS.includes(bump) || !KINDS[kind] || !/^[a-z0-9][a-z0-9-]*$/.test(slug ?? '')) { console.error('usage: changeset.mjs add <patch|minor|major> <added|changed|fixed> <slug>'); process.exit(2) }
      const file = join(dir, `${slug}.md`)
      if (existsSync(file)) { console.error(`${file} is there already`); process.exit(1) }
      writeFileSync(file, `---\nbump: ${bump}\nkind: ${kind}\n---\n- \n`)
      console.log(file)
    } else if (cmd === 'status' || cmd === 'release') {
      const entries = pending(dir), version = JSON.parse(readFileSync(manifest, 'utf8')).version, to = next(version, entries.map((e) => e.bump))
      if (!entries.length) { console.log(`nothing waiting — ${version} is the release`); process.exit(cmd === 'release' ? 1 : 0) }
      if (cmd === 'status') { for (const e of entries) console.log(`${e.bump.padEnd(5)} ${e.kind.padEnd(7)} ${e.file}`); console.log(`\n${version} → ${to}`); process.exit(0) }
      writeFileSync(log, withSection(readFileSync(log, 'utf8'), section(to, entries)))
      writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(/("version":\s*")[^"]+(")/, `$1${to}$2`))
      for (const e of entries) rmSync(join(dir, e.file))
      console.log(`${version} → ${to}: CHANGELOG.md and plugin.json written, ${entries.length} entr${entries.length > 1 ? 'ies' : 'y'} cleared`)
    } else { console.error('usage: changeset.mjs add|status|release'); process.exit(2) }
  } catch (e) { console.error(e.message); process.exit(1) }
}
