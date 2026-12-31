// What the monitor prints when it starts (monitor/serve.mjs): the Builder mark — a cube drawn as its edges — turning
// once into the corner-on view the logo has, and beside it where to open the dashboard.
//
//   await banner({ url, db, out? })   prints it; resolves when the cube has settled
//   cube(turn) → [line…]              the mark at an angle (radians; 0 is the logo's view), as braille
//
// The turn is only for a terminal, and only the first time: under `node --watch` (dev:all) a restart after an edit
// prints the mark still, so saving a file is not answered with an animation. NO_COLOR and a pipe get plain text.
import { existsSync, writeFileSync } from 'node:fs'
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
/** the lines beside the mark */
const says = ({ url, db }, c) => [
  '',
  `${c.b}Builder${c.x} ${c.d}monitor${c.x}`,
  '',
  `${c.d}dashboard${c.x}  ${c.u}${url}${c.x}`,
  `${c.d}catalog${c.x}    ${c.u}${url}catalog${c.x}`,
  '',
  `${c.d}database   ${home(db)}${c.x}`,
  `${c.d}ctrl-c stops it · npm run dev:stop from anywhere${c.x}`,
]
const paint = (turn, text, c) =>
  cells(turn).map(
    (row, i) =>
      `  ${row.map((k) => (k.back ? `${c.d}${k.ch}${c.x}` : k.ch === ' ' ? ' ' : `${c.w}${k.ch}${c.x}`)).join('')}   ${text[i] ?? ''}`,
  )

export async function banner({ url, db, out = process.stdout, env = process.env, still = null }) {
  if (!out.isTTY) {
    out.write(`builder dashboard → ${url}   (catalog: ${url}catalog · ctrl-c stops)\ndatabase: ${db}\n`)
    return
  }
  const plain = 'NO_COLOR' in env || env.TERM === 'dumb'
  const c = plain
    ? { b: '', d: '', u: '', w: '', x: '' }
    : { b: '\x1b[1m', d: '\x1b[2m', u: '\x1b[4;36m', w: '\x1b[97m', x: '\x1b[0m' }
  const text = says({ url, db }, c)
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
    const FRAMES = 34,
      ease = (t) => 1 - (1 - t) ** 3
    out.write('\x1b[?25l')
    try {
      for (let f = 0; f <= FRAMES; f++) {
        if (f) out.write(`\x1b[${ROWS}A`)
        const t = f / FRAMES,
          shown = Math.ceil(ease(Math.min(1, t * 1.6)) * text.length) // the lines come in as it turns
        out.write(
          paint(
            (1 - ease(t)) * -Math.PI * 1.5,
            text.map((l, i) => (i < shown ? l : '')),
            c,
          )
            .map((l) => `\x1b[2K${l}\n`)
            .join(''),
        )
        await new Promise((r) => setTimeout(r, 26))
      }
    } finally {
      out.write('\x1b[?25h')
    }
  } else out.write(paint(0, text, c).join('\n') + '\n')
  out.write('\n')
}
