// What holds for every component: where it stands, what its classes are called, and that a page has its styles before
// it is drawn.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..'),
  read = (f) => readFileSync(f, 'utf8'),
  under = (at) => readdirSync(join(ROOT, at), { recursive: true }).map((f) => join(ROOT, at, f))
const parts = under('ui').filter((f) => f.endsWith('.js') && basename(dirname(f)) === basename(f, '.js')),
  name = (f) => basename(f, '.js')
const imports = (f) =>
  [...read(f).matchAll(/(?:^\s*(?:import|export)\b[^'"\n]*?|\bimport\()['"](\.{1,2}\/[^'"`$]+)['"]/gm)].map((m) =>
    resolve(dirname(f), m[1]),
  )
/** the classes a stylesheet gives looks to */
const classes = (css) =>
  new Set(
    [
      ...css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\{[^{}]*\}/g, '{}')
        .matchAll(/\.(-?[a-z_][\w-]*)/gi),
    ].map((m) => m[1]),
  )
const importsOutside = (at, allowed) =>
  under(at)
    .filter((f) => /\.js$/.test(f))
    .flatMap((f) =>
      imports(f)
        .filter((to) => !allowed.includes(relative(ROOT, to).split('/')[0]))
        .map((to) => `${relative(ROOT, f)} → ${relative(ROOT, to)}`),
    )

test('a component imports nothing above it', () => {
  assert.ok(parts.length >= 9)
  assert.deepEqual(importsOutside('ui', ['ui', 'lib', 'schema']), [])
})
test('each has a stylesheet beside it, whose rules begin with its name', () => {
  const wrong = []
  for (const f of parts) {
    const css = f.replace(/\.js$/, '.css')
    if (!existsSync(css)) {
      wrong.push(`${name(f)} has none`)
      continue
    }
    for (const rule of read(css)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@keyframes [^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '')
      .matchAll(/(?:^|\})\s*([^{}@]+)\{/g))
      for (const one of rule[1].split(','))
        if (!new RegExp(`^\\s*\\.${name(f)}(?![a-z])`).test(one)) wrong.push(`${name(f)}: ${one.trim()}`)
  }
  assert.deepEqual(wrong, [])
})
test('a page links the styles of every component it can draw, and no others', () => {
  const walk = (f, seen) => {
    if (seen.has(f) || !existsSync(f) || /vendor/.test(f)) return seen
    seen.add(f)
    for (const to of imports(f)) walk(to, seen)
    return seen
  }
  // a page that shows views draws, over itself, what they open
  const views = under('views').filter((f) => f.endsWith('.js'))
  for (const page of ['index.html', 'catalog.html', 'grid.html', 'view.html']) {
    const html = read(join(ROOT, page)),
      seen = new Set()
    for (const f of [
      ...views,
      ...[...html.matchAll(/(?:from |import\()'(\.?\/[^'`$]+)'/g)].map((m) => join(ROOT, m[1])),
    ])
      walk(f, seen)
    const linked = [...html.matchAll(/stylesheet" href="\/(ui\/[^"]+\/[^"]+)"/g)].map((m) => m[1]),
      needs = parts.filter((f) => seen.has(f)).map((f) => relative(ROOT, f).replace(/\.js$/, '.css'))
    assert.deepEqual(linked.sort(), needs.sort(), page)
  }
})
test('no view has a class a component has, unless it is that component it places', () => {
  const taken = new Set(parts.map(name)),
    clash = []
  const placed = (f) =>
    readdirSync(dirname(f))
      .map((x) => join(dirname(f), x))
      .filter((x) => x.endsWith('.js'))
      .flatMap(imports)
      .map(name)
  const sheets = [
    ...under('views')
      .filter((x) => x.endsWith('.css'))
      .map((f) => [f, read(f)]),
    ...under('views')
      .filter((x) => x.endsWith('.js'))
      .flatMap((f) =>
        [...read(f).matchAll(/const \w*CSS = `([\s\S]*?)`\n/g)].map((m) => [f, m[1].replace(/\$\{[^}]*\}/g, 'x')]),
      ),
  ]
  for (const [f, css] of sheets)
    for (const c of classes(css)) if (taken.has(c) && !placed(f).includes(c)) clash.push(`${relative(ROOT, f)}: .${c}`)
  assert.deepEqual(clash, [])
})
