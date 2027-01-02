// What the monitor prints when it starts (monitor/serve.mjs): in a box, a small stack of blocks, each of them the
// Builder mark — a cube from a corner, drawn as its edges — dropped into place one after another, and beside it the
// name, the version, its author and where to open the dashboard. As the last one lands a glint crosses the box from
// left to right. A terminal too narrow for the box gets the same without it.
//
//   await banner({ url, db, out? })   prints it; resolves when the stack is built and the glint has gone
//   stack(ms) → [line…]               the blocks as braille, ms after the first set out; by default, in place
//
// The fall is only for a terminal, and only the first time: under `node --watch` (dev:all) a restart after an edit
// prints the stack still, so saving a file is not answered with an animation. NO_COLOR and a pipe get plain text.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'

const COLS = 19,
  ROWS = 11,
  W = COLS * 2,
  H = ROWS * 4 // braille: 2 × 4 dots to a character
const DOT = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] // the bit of each dot of a braille character, by row then column

// a block seen from a corner, as the logo has it, in dots from its middle: six corners round it and one in the middle
const A = 9, // half as wide as it is
  B = 5, // what an edge going back falls by
  S = 10 // an upright
const CORNERS = [
  [0, -S],
  [A, -B],
  [A, B],
  [0, S],
  [-A, B],
  [-A, -B],
  [0, 0],
]
const EDGES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 0],
  [6, 1],
  [6, 3],
  [6, 5],
]
// where each of them stands, in the order they fall, from the back to the front: three on the floor, one on top
const BLOCKS = [
  [18, 24],
  [18 - A, 24 + B],
  [18 + A, 24 + B],
  [18, 24 - S],
]
const EVERY = 150, // ms from one block to the next
  FALL = 260, // how long one falls
  HOP = 110, // and how long it bounces, this many dots high
  HIGH = 2
const LANDED = EVERY * (BLOCKS.length - 1) + FALL + HOP

/** how far over its place a block is, ms after it set out */
const above = (ms, y) => {
  if (ms < FALL) return Math.round((y + S + 1) * (1 - (ms / FALL) ** 2)) // from out of sight, faster and faster
  const t = (ms - FALL) / HOP
  return t < 1 ? Math.round(HIGH * 4 * t * (1 - t)) : 0
}

/** the stack, ms after the first block set out: [{ ch, shade: only the dark side of one is here }] a row at a time */
function cells(ms) {
  const line = new Uint8Array(W * H),
    shade = new Uint8Array(W * H)
  const put = (to, x, y, v) => {
    if (x >= 0 && x < W && y >= 0 && y < H) to[y * W + x] = v
  }
  BLOCKS.forEach(([cx, place], i) => {
    const t = ms - i * EVERY
    if (t < 0) return
    const cy = place - above(t, place)
    // it hides what is behind it, and its right side is dark
    for (let x = -A; x <= A; x++) {
      const reach = Math.round(S - (Math.abs(x) * B) / A)
      for (let y = -reach; y <= reach; y++) {
        put(line, cx + x, cy + y, 0)
        put(shade, cx + x, cy + y, x > 0 && y > (-x * B) / A && (x + y * 2) % 4 === 0 ? 1 : 0)
      }
    }
    for (const [p, q] of EDGES) {
      const [x0, y0] = CORNERS[p],
        [x1, y1] = CORNERS[q],
        n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
      for (let k = 0; k <= n; k++)
        put(line, cx + Math.round(x0 + ((x1 - x0) * k) / n), cy + Math.round(y0 + ((y1 - y0) * k) / n), 1)
    }
  })
  return Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) => {
      const of = (from) => {
        let bits = 0
        for (let dy = 0; dy < 4; dy++)
          for (let dx = 0; dx < 2; dx++) if (from[(r * 4 + dy) * W + c * 2 + dx]) bits |= DOT[dy][dx]
        return bits
      }
      const edge = of(line),
        dark = edge ? 0 : of(shade)
      return { ch: edge | dark ? String.fromCharCode(0x2800 + (edge | dark)) : ' ', shade: !!dark }
    }),
  )
}
export const stack = (ms = LANDED) => cells(ms).map((row) => row.map((c) => c.ch).join(''))

const home = (p) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p)
// the 256-colour palette, which every terminal draws; [] is the terminal's own
const LOOK = {
  box: '38;5;99',
  block: '38;5;141',
  shade: '38;5;61',
  title: '38;5;141',
  edge: '38;5;99',
  url: '4;38;5;141',
  dim: '38;5;245',
  glint: '1;38;5;231',
}
// the name in letters three rows high, with an edge down their right and along their foot, which stands them off
const TITLE = [
  '██▀▀█▄╗ ██╗ ██╗ ██╗ ██╗    ██▀▀█▄╗ ██▀▀▀╗ ██▀▀█▄╗',
  '██▀▀█▄╣ ██║ ██║ ██║ ██║    ██║ ██║ ██▀▀╔╝ ██▀██╔╝',
  '██▄▄█▀║ ▀█▄▄█▀║ ██║ ██▄▄▄╗ ██▄▄█▀║ ██▄▄▄╗ ██║ ██╗',
  '╚═════╝  ╚════╝ ╚═╝ ╚════╝ ╚═════╝ ╚════╝ ╚═╝ ╚═╝',
]
/** the builder this monitor is part of, and whose it is; nothing, where its manifest cannot be read */
const release = () => {
  try {
    const { version, author } = JSON.parse(
      readFileSync(join(import.meta.dirname, '../.claude-plugin/plugin.json'), 'utf8'),
    )
    return ` v${version}${author?.name ? ` · by ${author.name}` : ''}`
  } catch {
    return ''
  }
}
/** the lines beside the mark, each in pieces: [text, its look] */
const says = ({ url, db }) => [
  ...TITLE.map((t) => t.match(/[█▀▄]+|[^█▀▄]+/g).map((part) => [part, /[█▀▄]/.test(part) ? 'title' : 'edge'])),
  [[`Monitor${release()}`, 'dim']],
  [],
  [
    ['dashboard  ', 'dim'],
    [url, 'url'],
  ],
  [
    ['catalog    ', 'dim'],
    [`${url}catalog`, 'url'],
  ],
  [],
  [[`database   ${home(db)}`, 'dim']],
  [['ctrl-c stops it · npm run dev:stop from anywhere', 'dim']],
]
const PAD = 2,
  GAP = 3, // between the mark and the words
  SHINE = 4 // how wide the glint is, in characters
const lengthOf = (line) => line.reduce((n, [t]) => n + [...t].length, 0)

/** one frame as characters with their looks: a row of [character, look] for each line, all as wide as each other */
function frame(ms, text, width, boxed) {
  const inner = width - (boxed ? 2 : 0)
  const rows = cells(ms).map((row, i) => {
    const line = [
      ...Array(PAD).fill([' ']),
      ...row.map((k) => [k.ch, k.shade ? 'shade' : 'block']),
      ...Array(GAP).fill([' ']),
      ...text[i].flatMap(([t, look]) => [...t].map((ch) => [ch, look])),
    ]
    while (line.length < inner) line.push([' '])
    return line
  })
  if (!boxed) return rows
  const side = ['┃', 'box'],
    edge = (a, b) => [...`${a}${'━'.repeat(inner)}${b}`].map((ch) => [ch, 'box']),
    air = () => Array(inner).fill([' '])
  return [edge('┏', '┓'), ...[air(), ...rows, air()].map((r) => [side, ...r, side]), edge('┗', '┛')]
}
/** the rows in colour; at: how far along the glint is, on a slant (null: there is none) */
const paint = (rows, plain, at = null) =>
  rows.map((row, r) => {
    let out = '',
      on = ''
    row.forEach(([ch, look], x) => {
      const d = at == null ? -1 : at - (x + rows.length - r),
        want = plain || ch === ' ' || !look ? '' : d >= 0 && d < SHINE ? LOOK.glint : LOOK[look]
      if (want !== on) out += `${on ? '\x1b[0m' : ''}${want ? `\x1b[${want}m` : ''}`
      on = want
      out += ch
    })
    return (on ? `${out}\x1b[0m` : out).trimEnd()
  })

export async function banner({ url, db, out = process.stdout, env = process.env, still = null }) {
  if (!out.isTTY) {
    out.write(`builder dashboard → ${url}   (catalog: ${url}catalog · ctrl-c stops)\ndatabase: ${db}\n`)
    return
  }
  const plain = 'NO_COLOR' in env || env.TERM === 'dumb'
  const text = says({ url, db }),
    words = Math.max(...text.map(lengthOf)),
    need = 1 + PAD + COLS + GAP + words + PAD + 1,
    boxed = need <= (out.columns || 80),
    width = boxed ? need : need - 2
  // the same watcher starting it again (an edit saved) is not the first time
  const mark = join(tmpdir(), `builder-monitor-banner-${process.ppid}`)
  const again = still ?? (existsSync(mark) || plain || env.CI)
  try {
    writeFileSync(mark, '')
  } catch {
    /* then they fall each time */
  }
  out.write('\n')
  if (!again) {
    // by the clock, not by frames: on a busy machine it drops frames and is over as soon
    const FROM = LANDED - 100, // ms: when the glint sets out, as the last block lands
      ACROSS = 550, // how long it takes to cross
      far = width + text.length + 4 + SHINE,
      ease = (t) => 1 - (1 - t) ** 3,
      began = performance.now()
    let drawn = 0
    out.write('\x1b[?25l')
    try {
      for (let done = false; !done;) {
        const ms = performance.now() - began,
          glint = (ms - FROM) / ACROSS,
          shown = Math.ceil(ease(Math.min(1, ms / 560)) * text.length), // the lines come in as the blocks fall
          rows = frame(
            ms,
            text.map((l, i) => (i < shown ? l : [])),
            width,
            boxed,
          )
        done = glint >= 1
        if (drawn) out.write(`\x1b[${drawn}A`)
        out.write(
          paint(rows, plain, glint >= 0 && !done ? Math.round(glint * far) : null)
            .map((l) => `\x1b[2K${l}\n`)
            .join(''),
        )
        drawn = rows.length
        if (!done) await new Promise((r) => setTimeout(r, 20))
      }
    } finally {
      out.write('\x1b[?25h')
    }
  } else out.write(paint(frame(LANDED, text, width, boxed), plain).join('\n') + '\n')
  out.write('\n')
}
