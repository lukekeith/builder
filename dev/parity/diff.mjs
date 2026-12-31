// Two pictures, compared tile by tile. A pixel differs when its brightness is off by more than LEVEL of 255; a picture
// fails when one tile has more than MOST such pixels. By the tile and not the whole, so a changed word is found in a
// large picture while faint noise spread over all of it is not. Both numbers were set by comparing the pin with itself.
import { PNG } from 'pngjs'

export const LEVEL = 8
export const MOST = 40
export const TILE = 64

const light = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]

/**
 * → { worst, at: [x, y], tiles, failed } · worst: the most pixels that differ in one tile · tiles: how many are over
 * MOST
 */
export function diff(a, b) {
  const [p, q] = [a, b].map((x) => (Buffer.isBuffer(x) ? PNG.sync.read(x) : x))
  if (p.width !== q.width || p.height !== q.height)
    return { worst: Infinity, at: [0, 0], tiles: Infinity, failed: true }
  const across = Math.ceil(p.width / TILE),
    counts = new Uint32Array(across * Math.ceil(p.height / TILE))
  for (let y = 0, i = 0; y < p.height; y++) {
    const row = Math.floor(y / TILE) * across
    for (let x = 0; x < p.width; x++, i += 4)
      if (Math.abs(light(p.data, i) - light(q.data, i)) > LEVEL) counts[row + Math.floor(x / TILE)]++
  }
  let worst = 0,
    at = 0,
    tiles = 0
  counts.forEach((n, i) => {
    if (n > worst) {
      worst = n
      at = i
    }
    if (n > MOST) tiles++
  })
  return { worst, at: [(at % across) * TILE, Math.floor(at / across) * TILE], tiles, failed: tiles > 0 }
}
