// There is no build step, so nothing but the browser would notice a name imported that its module does not have.
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const HERE = import.meta.dirname,
  files = readdirSync(HERE, { recursive: true })
    .filter((f) => /\.m?js$/.test(f) && !/vendor|node_modules/.test(f))
    .map((f) => join(HERE, f))
const names = (list) =>
  list
    .replace(/\/\/.*$/gm, '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
const EXPORTS = new Map()
/** what a module gives by name, or null where that can't be told from its text */
function given(file) {
  if (EXPORTS.has(file)) return EXPORTS.get(file)
  const code = readFileSync(file, 'utf8'),
    out = new Set()
  EXPORTS.set(file, out)
  for (const m of code.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class)\s+([\w$]+)/gm)) out.add(m[1])
  for (const m of code.matchAll(/^export\s*\{([^}]*)\}/gm))
    for (const n of names(m[1])) out.add(n.split(/\s+as\s+/).at(-1))
  for (const m of code.matchAll(/^export\s+(?:const|let|var)\s+(.*(?:\n(?![\w/]).*)*)/gm))
    for (const n of m[1].matchAll(/(?:^|[,{]\s*)([\w$]+)(?=\s*(?:=(?![=>])|[,}]))/g)) out.add(n[1])
  for (const m of code.matchAll(/^export\s*\*\s*from\s*'(\.[^']+)'/gm))
    for (const n of given(join(dirname(file), m[1]))) out.add(n)
  return out
}
test('every name imported is one its module exports', () => {
  const wrong = []
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(
      /^(?:import|export)\s+(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*'(\.[^'?]+)'/gm,
    )) {
      const from = join(dirname(file), m[2])
      if (/vendor/.test(from)) continue
      if (!existsSync(from)) {
        wrong.push(`${relative(HERE, file)}: no ${m[2]}`)
        continue
      }
      for (const n of names(m[1])) {
        const name = n.split(/\s+as\s+/)[0]
        if (name !== 'default' && !given(from).has(name)) wrong.push(`${relative(HERE, file)}: ${m[2]} has no ${name}`)
      }
    }
  }
  assert.deepEqual(wrong, [])
})
test('a view loads its own definition, not everybody’s: ten panels would load all of them ten times', () => {
  const walk = (f, seen = new Set()) => {
    if (seen.has(f)) return seen
    seen.add(f)
    for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"\n]*?['"](\.[^'"]+)['"]/gm))
      walk(resolve(dirname(f), m[1]), seen)
    return seen
  }
  const at = join(import.meta.dirname, 'views')
  for (const f of readdirSync(at).filter((n) => /^\d/.test(n))) {
    const all = [...walk(join(at, f, 'draw.js'))]
    assert.ok(all.length > 3, f)
    assert.ok(!all.some((x) => x.endsWith('views/index.js')), f)
  }
})
test('every view is drawn in the page: nothing here makes a frame, or looks for one', () => {
  const pages = readdirSync(HERE)
      .filter((f) => /\.html$/.test(f))
      .map((f) => join(HERE, f)),
    css = readdirSync(HERE, { recursive: true })
      .filter((f) => f.endsWith('.css'))
      .map((f) => join(HERE, f))
  const found = [...files, ...pages, ...css]
    .filter(
      (f) =>
        !f.endsWith('.test.mjs') && /iframe|frameElement|contentWindow|contentDocument/i.test(readFileSync(f, 'utf8')),
    )
    .map((f) => relative(HERE, f))
  assert.deepEqual(found, ['pages/catalog/code.js']) // an example of someone else's page with a view in it
})
test('only the domain stores speak to the monitor', () => {
  const pages = readdirSync(HERE)
      .filter((f) => f.endsWith('.html'))
      .map((f) => join(HERE, f)),
    speaks = /(?<![.\w])(?:fetch\(|new (?:WebSocket|EventSource)\b)|sendBeacon/
  const found = [...files, ...pages]
    .filter((f) => !f.endsWith('.test.mjs') && speaks.test(readFileSync(f, 'utf8')))
    .map((f) => relative(HERE, f))
  // hot.js: for development, told of saved files
  assert.deepEqual(found.sort(), ['lib/hot.js', 'stores/domain/server.js'])
})
test('a page asks at once for all it is made of: a file found inside another waits for it, and no panel is drawn until the last', () => {
  const walk = (f, seen) => {
    if (seen.has(f)) return seen
    seen.add(f)
    for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"\n]*?['"](\.[^'"]+)['"]/gm))
      walk(resolve(dirname(f), m[1]), seen)
    return seen
  }
  for (const [page, roots] of [
    ['index.html', ['pages/dashboard/index.js']],
    ['view.html', ['lib/pagehost.js', 'lib/panel.js']],
  ]) {
    const seen = new Set()
    for (const r of roots) walk(join(HERE, r), seen)
    const said = [...readFileSync(join(HERE, page), 'utf8').matchAll(/modulepreload" href="\/([^"]+)"/g)].map(
      (m) => m[1],
    )
    assert.deepEqual(said.sort(), [...seen].map((f) => relative(HERE, f)).sort(), page)
  }
})
test('nothing names the folders as they were: but for a dashboard kept there once, and the comparison with that time', () => {
  const root = join(HERE, '..'),
    named = execFileSync(
      'git',
      [
        '-C',
        root,
        'grep',
        '-lE',
        'mockups|scenes/',
        '--',
        'monitor',
        'app',
        'dev',
        'scripts',
        '.github',
        '.claude',
        'package.json',
      ],
      { encoding: 'utf8' },
    )
      .trim()
      .split('\n')
  assert.deepEqual(
    named.filter((f) => !/^dev\/parity\//.test(f)),
    ['app/imports.test.mjs', 'monitor/serve.mjs'],
  )
})
