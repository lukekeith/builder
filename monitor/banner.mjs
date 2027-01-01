// What the monitor prints when it starts (monitor/serve.mjs): in a box, the Builder mark — a cube drawn as its edges —
// turning once into the corner-on view the logo has, and beside it the name, the version and where to open the
// dashboard. As it settles a glint crosses the box from left to right. A terminal too narrow for the box gets the same
// without it.
//
//   await banner({ url, db, out? })   prints it; resolves when the cube has settled
//   cube(turn) → [line…]              the mark at an angle (radians; 0 is the logo's view), as braille
//
// The turn is only for a terminal, and only the first time: under `node --watch` (dev:all) a restart after an edit
// prints the mark still, so saving a file is not answered with an animation. NO_COLOR and a pipe get plain text.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'

const COLS = 16,
  ROWS = 8,
  W = COLS * 2,
  H = ROWS * 4,
  HALF = 8.4 // braille: 2 × 4 dots to a character
const TILT = Math.atan(Math.SQRT1_2),
  CORNER = Math.PI / 4 // seen from a corner: a quarter turn halved, then tipped forward
const EDGES = [
  [0, 1],
  [1, 3],
  [3, 2],
  [2, 0],
  [4, 5],
  [5, 7],
  [7, 6],
  [6, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
]
const DOT = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] // the bit of each dot of a braille character, by row then column

/** the cube at a turn about its upright: [{ text, back: true where only the far edges pass }] a row at a time */
function cells(turn) {
  const a = CORNER + turn,
    pts = []
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? 1 : -1,
      y = i & 2 ? 1 : -1,
      z = i & 4 ? 1 : -1
    const rx = x * Math.cos(a) + z * Math.sin(a),
      rz = -x * Math.sin(a) + z * Math.cos(a)
    pts.push({ x: rx, y: y * Math.cos(TILT) - rz * Math.sin(TILT), z: y * Math.sin(TILT) + rz * Math.cos(TILT) })
  }
  // the corner behind the others: its three edges are the faint ones
  const far = pts.reduce((m, p, i) => (p.z > pts[m].z ? i : m), 0)
  const near = new Uint8Array(W * H),
    back = new Uint8Array(W * H)
  for (const [p, q] of EDGES) {
    const to = p === far || q === far ? back : near,
      A = pts[p],
      B = pts[q]
    const x0 = W / 2 + A.x * HALF,
      y0 = H / 2 - A.y * HALF,
      x1 = W / 2 + B.x * HALF,
      y1 = H / 2 - B.y * HALF,
      n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2)
    for (let s = 0; s <= n; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / n),
        y = Math.round(y0 + ((y1 - y0) * s) / n)
      if (x >= 0 && x < W && y >= 0 && y < H) to[y * W + x] = 1
    }
  }
  const rows = []
  for (let r = 0; r < ROWS; r++) {
    const row = []
    for (let c = 0; c < COLS; c++) {
      let f = 0,
        b = 0
      for (let dy = 0; dy < 4; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const i = (r * 4 + dy) * W + c * 2 + dx
          if (near[i]) f |= DOT[dy][dx]
          else if (back[i]) b |= DOT[dy][dx]
        }
      row.push({ ch: f | b ? String.fromCharCode(0x2800 + (f | b)) : ' ', back: !f && !!b })
    }
    rows.push(row)
  }
  return rows
}
export const cube = (turn = 0) => cells(turn).map((row) => row.map((c) => c.ch).join(''))

const home = (p) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p)
// the 256-colour palette, which every terminal draws; [] is the terminal's own
const LOOK = {
  box: '38;5;99',
  near: '38;5;141',
  back: '38;5;61',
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
/** the builder this monitor is part of; nothing, where its manifest cannot be read */
const release = () => {
  try {
    return ` v${JSON.parse(readFileSync(join(import.meta.dirname, '../.claude-plugin/plugin.json'), 'utf8')).version}`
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
const blank = () => Array(COLS).fill({ ch: ' ', back: false })
const lengthOf = (line) => line.reduce((n, [t]) => n + [...t].length, 0)

/** one frame as characters with their looks: a row of [character, look] for each line, all as wide as each other */
function frame(turn, text, width, boxed) {
  const inner = width - (boxed ? 2 : 0)
  const mark = cells(turn),
    over = Math.floor((text.length - ROWS) / 2) // the words are higher than the mark, which is in the middle of them
  const rows = text.map((said, i) => {
    const row = mark[i - over] ?? blank()
    const line = [
      ...Array(PAD).fill([' ']),
      ...row.map((k) => [k.ch, k.back ? 'back' : 'near']),
      ...Array(GAP).fill([' ']),
      ...said.flatMap(([t, look]) => [...t].map((ch) => [ch, look])),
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
    /* then it turns each time */
  }
  out.write('\n')
  if (!again) {
    // by the clock, not by frames: on a busy machine it drops frames and is over as soon
    const TURN = 900, // ms it turns for
      FROM = 650, // when the glint sets out, as the cube slows
      ACROSS = 550, // how long it takes to cross
      far = width + text.length + 4 + SHINE,
      ease = (t) => 1 - (1 - t) ** 3,
      began = performance.now()
    let drawn = 0
    out.write('\x1b[?25l')
    try {
      for (let done = false; !done;) {
        const ms = performance.now() - began,
          t = Math.min(1, ms / TURN),
          glint = (ms - FROM) / ACROSS,
          shown = Math.ceil(ease(Math.min(1, t * 1.6)) * text.length), // the lines come in as it turns
          rows = frame(
            (1 - ease(t)) * -Math.PI * 1.5,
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
  } else out.write(paint(frame(0, text, width, boxed), plain).join('\n') + '\n')
  out.write('\n')
}
