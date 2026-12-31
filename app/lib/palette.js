// Every color a script draws in. A stylesheet has the same ones, by the same names, in ui/tokens.css.
//
//   INK   a color by its name: INK.text · fade(INK.text, .3), that much of it let through
//   C     the colors views are drawn in, by the job each does: cat tells things apart (always in this order), st is a
//         state (kept for that), seq is how much of something (one hue, darker to lighter)
//
// The colours a person can pick from: the ones the charts here are drawn in (THEME), to match one to another, and
// families, each from its lightest step to its darkest, as Tailwind CSS has them
// (its default palette, MIT). A colour is kept by its name, 'blue-500', or 'green' for one of the theme's, so it can be
// read in a saved setting.
//
//   colorOf(name) → '#3b82f6', or null for a name there is none of
//   palette(key, name) → the html of the picker: the theme's in a row, then a column a family, a row a step; each
//   button has data-pal=key, data-col
//   steer(e)   on keydown: the arrows go about the picker, so it is one stop for Tab
// name: [colour, where it is used]. As many as there are families, so the rows of the picker line up
export const INK = {
  bg: '#06080c',
  bright: '#fff',
  text: '#e8ecf2',
  dim: '#8d97a8',
  faint: '#6d778a',
  edge: '#333945',
  blue: '#338ced',
  blueSoft: '#6aabf1',
  running: '#5cc8ff',
  sky: '#81c9fa',
  green: '#3fb950',
  greenLit: '#4cc75f',
  teal: '#00a888',
  amber: '#d28e05',
  amberSoft: '#f2b24c',
  orange: '#e76624',
  pink: '#e24d8b',
  purple: '#9887ef',
  violet: '#b58cf2',
  red: '#e5484d',
  redHot: '#ff4d5a',
  silver: '#aab3c2',
  queued: '#566176',
  plate: '#181e2b',
  grey81: '#c3cbd8',
  grey80: '#c3cad6',
  grey77: '#b4c2d6',
  grey76: '#aebcd6',
  grey71: '#a9b2c1',
  grey63: '#9a9ea6',
  grey54: '#77819a',
  grey52: '#6b7f9e',
  grey34: '#4a5364',
  grey30: '#3a4760',
}
const PARTS = new Map()
/** a color (#rgb or #rrggbb), as much of it as said: 0…1 */
export function fade(hex, a) {
  let rgb = PARTS.get(hex)
  if (!rgb) {
    const h =
      hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]
    PARTS.set(hex, (rgb = h.map((c) => parseInt(c, 16)).join()))
  }
  return `rgba(${rgb},${a})`
}
/** a color for a name: the same one every time, whatever else there is */
export const hue = (name) => {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `hsl(${h % 360} 45% 62%)`
}

export const C = {
  bg: '#06080c',
  text: '#e8ecf2',
  dim: '#8d97a8',
  faint: '#263043',
  line: '#3a4760',
  cat: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  st: {
    running: '#5cc8ff',
    queued: '#566176',
    waiting: '#fbb315',
    parked: '#f18a59',
    failed: '#dc3c3d',
    done: '#0aac23',
  },
  seq: ['#12305a', '#1757ac', '#257de0', '#6aabf1', '#cce3fd'],
}

export const THEME = {
  green: ['#3fb950', 'good'],
  done: ['#0aac23', 'fleet: done'],
  amber: ['#d28e05', 'a little worse'],
  waiting: ['#fbb315', 'fleet: waiting'],
  red: ['#e5484d', 'bad'],
  failed: ['#dc3c3d', 'fleet: failed'],
  orange: ['#e76624', 'audit'],
  parked: ['#f18a59', 'fleet: parked'],
  grey: ['#8d97a8', 'neutral'],
  silver: ['#aab3c2', 'neutral, on the KPI chart'],
  queued: ['#566176', 'fleet: queued'],
  white: ['#e8ecf2', 'figures'],
  blue: ['#338ced', 'first colour of a chart'],
  sky: ['#81c9fa', 'sixth colour of a chart'],
  running: ['#5cc8ff', 'fleet: running'],
  teal: ['#00a888', 'second colour of a chart'],
  purple: ['#9887ef', 'third colour of a chart'],
  pink: ['#e24d8b', 'fifth colour of a chart'],
}
export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
export const FAMILIES = Object.fromEntries(
  Object.entries({
    slate: 'f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 334155 1e293b 0f172a 020617',
    red: 'fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d 450a0a',
    orange: 'fff7ed ffedd5 fed7aa fdba74 fb923c f97316 ea580c c2410c 9a3412 7c2d12 431407',
    amber: 'fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 b45309 92400e 78350f 451a03',
    yellow: 'fefce8 fef9c3 fef08a fde047 facc15 eab308 ca8a04 a16207 854d0e 713f12 422006',
    lime: 'f7fee7 ecfccb d9f99d bef264 a3e635 84cc16 65a30d 4d7c0f 3f6212 365314 1a2e05',
    green: 'f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 15803d 166534 14532d 052e16',
    emerald: 'ecfdf5 d1fae5 a7f3d0 6ee7b7 34d399 10b981 059669 047857 065f46 064e3b 022c22',
    teal: 'f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a 042f2e',
    cyan: 'ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0891b2 0e7490 155e75 164e63 083344',
    sky: 'f0f9ff e0f2fe bae6fd 7dd3fc 38bdf8 0ea5e9 0284c7 0369a1 075985 0c4a6e 082f49',
    blue: 'eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a 172554',
    indigo: 'eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 4338ca 3730a3 312e81 1e1b4b',
    violet: 'f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95 2e1065',
    purple: 'faf5ff f3e8ff e9d5ff d8b4fe c084fc a855f7 9333ea 7e22ce 6b21a8 581c87 3b0764',
    fuchsia: 'fdf4ff fae8ff f5d0fe f0abfc e879f9 d946ef c026d3 a21caf 86198f 701a75 4a044e',
    pink: 'fdf2f8 fce7f3 fbcfe8 f9a8d4 f472b6 ec4899 db2777 be185d 9d174d 831843 500724',
    rose: 'fff1f2 ffe4e6 fecdd3 fda4af fb7185 f43f5e e11d48 be123c 9f1239 881337 4c0519',
  }).map(([name, hexes]) => [name, hexes.split(' ').map((h) => `#${h}`)]),
)
export const FIRST = 'blue'

export function colorOf(name) {
  if (Object.hasOwn(THEME, String(name))) return THEME[name][0]
  const [family, step] = String(name ?? '').split('-'),
    i = STEPS.findIndex((s) => String(s) === step)
  return Object.hasOwn(FAMILIES, family) && i >= 0 ? FAMILIES[family][i] : null
}
export function palette(key, name) {
  const at = colorOf(name) ? name : FIRST,
    swatch = (n, hex, says) =>
      `<button data-pal=${key} data-col=${n}${n === name ? ' class=on aria-pressed=true' : ''} tabindex=${n === at ? 0 : -1} style="--c:${hex}" title="${says}" aria-label="${says}"></button>`
  return (
    `<div class=pal role=group aria-label="colours"><small class=th>Theme</small>${Object.entries(THEME)
      .map(([n, [hex, says]]) => swatch(n, hex, `${n} — ${says}`))
      .join('')}` +
    `${STEPS.map(
      (s, i) =>
        `<small>${s}</small>${Object.keys(FAMILIES)
          .map((f) => swatch(`${f}-${s}`, FAMILIES[f][i], `${f} ${s}`))
          .join('')}`,
    ).join('')}</div>`
  )
}
export function steer(e) {
  const b = e.target.closest?.('.pal button'),
    wide = Object.keys(FAMILIES).length
  const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wide, ArrowDown: wide }[e.key]
  if (!b || !by) return
  e.preventDefault()
  const all = [...b.parentElement.querySelectorAll('button')],
    to = all[all.indexOf(b) + by]
  if (to) {
    b.tabIndex = -1
    to.tabIndex = 0
    to.focus()
  }
}
