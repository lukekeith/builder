// The code a view is used with, made from what is on show in the catalog — so it is what you see, and never out of date.
//   codeFor(scene, params, feeds) → [{ name, about, text }]
import { FEEDS } from '../../lib/feeds.js'

const quote = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
export const literal = (o) => { const all = Object.entries(o); return all.length ? `{ ${all.map(([k, v]) => `${/^[a-z_]\w*$/i.test(k) ? k : quote(k)}: ${quote(v)}`).join(', ')} }` : '{}' }

export function codeFor(scene, params, feeds = []) {
  const query = new URLSearchParams({ m: scene.id, ...params }), out = []
  if (scene.options) out.push({ name: 'In a ready-made dashboard', about: 'a cell of a layout in lib/grids.js', text: `{ m: ${quote(scene.id)}, params: ${literal(params)} }` })
  out.push({ name: 'In a page of its own', about: 'the view alone, filling the frame', text: `<iframe src="/view.html?${String(query).replace(/&/g, '&amp;')}&amp;embed&amp;widget"\n  title="${scene.title}" width="800" height="450"></iframe>` })
  if (feeds.length) {
    const from = feeds.map((id) => FEEDS[id].code), uses = [...new Set(from.flatMap((c) => c.match(/\b(data|records|waits)(?=\.)/g) ?? []))]
    const lines = [uses.filter((u) => u !== 'waits').length ? `import { ${uses.filter((u) => u !== 'waits').join(', ')} } from '../lib/api.js'` : '', uses.includes('waits') ? "import { waits } from '../lib/waits.js'" : ''].filter(Boolean)
    out.push({ name: 'Its data, in a view of your own', about: 'from a file in scenes/', text: `${lines.join('\n')}\n\n${feeds.map((id) => (FEEDS[id].code.startsWith('await') ? `const ${id} = ${FEEDS[id].code}` : FEEDS[id].code)).join('\n')}` })
  }
  return out
}
