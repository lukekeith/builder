// There is no build step, so nothing but the browser would notice a name imported that its module does not have.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const HERE = import.meta.dirname, files = readdirSync(HERE, { recursive: true }).filter((f) => /\.m?js$/.test(f) && !/vendor|node_modules/.test(f)).map((f) => join(HERE, f))
const names = (list) => list.replace(/\/\/.*$/gm, '').split(',').map((x) => x.trim()).filter(Boolean)
const EXPORTS = new Map()
/** what a module gives by name, or null where that can't be told from its text */
function given(file) {
  if (EXPORTS.has(file)) return EXPORTS.get(file)
  const code = readFileSync(file, 'utf8'), out = new Set()
  EXPORTS.set(file, out)
  for (const m of code.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class)\s+([\w$]+)/gm)) out.add(m[1])
  for (const m of code.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const n of names(m[1])) out.add(n.split(/\s+as\s+/).at(-1))
  for (const m of code.matchAll(/^export\s+(?:const|let|var)\s+(.*)/gm)) for (const n of m[1].matchAll(/(?:^|[,{]\s*)([\w$]+)(?=\s*(?:=(?![=>])|[,}]))/g)) out.add(n[1])
  for (const m of code.matchAll(/^export\s*\*\s*from\s*'(\.[^']+)'/gm)) for (const n of given(join(dirname(file), m[1]))) out.add(n)
  return out
}
test('every name imported is one its module exports', () => {
  const wrong = []
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*'(\.[^'?]+)'/gm)) {
      const from = join(dirname(file), m[2])
      if (/vendor/.test(from)) continue
      if (!existsSync(from)) { wrong.push(`${relative(HERE, file)}: no ${m[2]}`); continue }
      for (const n of names(m[1])) { const name = n.split(/\s+as\s+/)[0]; if (name !== 'default' && !given(from).has(name)) wrong.push(`${relative(HERE, file)}: ${m[2]} has no ${name}`) }
    }
  }
  assert.deepEqual(wrong, [])
})
