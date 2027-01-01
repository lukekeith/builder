// Spread drawn as particles that run from one side of the land to the other, along the scale, and up over whatever peak
// is in their way: in streams, each with a head and a tail, or as one even sheet. They have the surface's color until
// they are on a peak, and take its color as they climb. What is high and where is worked out on the graphics card for
// each particle, from the peaks themselves, so nothing here is made again as they move.
// They all go at one speed over the land itself, uphill and down: a row that goes over a peak is a longer way, so where
// each part of the way is has been worked out for every row (ways).
// A peak that rises makes its rows longer, and everything along them has another place to be. They are brought there a
// little with each frame (EASE), or a peak that changes quickly would throw them about.
//
//   const f = flow({ peaks, high, mid, far, apart, tails, been, uniforms })
//     → { points, been, run(by), bend(next, now) }  run: they all go so far on · been: how much of its way each row has
//       gone, for the next to go on from · bend: the peaks are of another height; a third of the rows are told of it a
//       time. next: they stand elsewhere too, or are others · now: what flows is there at once, where nothing runs.
//       The particles are the same ones all along: to make them again takes long enough to be seen as a skip
//     peaks: as land.js has them · high: () the tallest · apart: from one row to the next
import * as THREE from '../../vendor/three.module.min.js'
import { LAND, part } from './land.js'

const TRAIN = 480, // from the head of one stream to the head of the next behind it, on the whole
  PARTS = 512, // that the way of a row is known in
  LONG = 0.92, // how much of that has particles in it
  EASE = 0.2, // how much faster or slower one may go, to come to where its row has it now
  EVEN = 0.7 // how bright one of an even sheet is, where the head of a stream is 1

const VERTEX = `
  attribute vec3 grain; // where along its row it began, 0 to 1 · how near the head of its stream · its row
  uniform float grown, px, far;
  uniform highp sampler2D ways, been; // for each row: how far across each part of its way is · how much it has gone
  varying vec3 c; varying float rise, left, bright, head;
${LAND}
  void main() {
    int row = int(grain.z + 0.5);
    float at = fract(grain.x + texelFetch(been, ivec2(0, row), 0).r) * ${PARTS - 1}.0;
    int i0 = min(int(at), ${PARTS - 2});
    float x = mix(texelFetch(ways, ivec2(i0, row), 0).r, texelFetch(ways, ivec2(i0 + 1, row), 0).r, at - float(i0));
    float z = position.z;
    land(x, z);
    c = hue; rise = up; bright = lit;
    head = grain.y;
    left = 1.0 - smoothstep(0.4, 1.0, length(vec2(x - mid, z)) / far);
    vec4 p = modelViewMatrix * vec4(x, (height + 2.0) * grown, z, 1.0);
    gl_Position = projectionMatrix * p;
    gl_PointSize = max(1.0, px * (0.85 + 0.6 * head) * (1.0 + 0.4 * up) / -p.z);
  }`,
  FRAGMENT = `
  uniform vec3 ground, sheet, ink;
  varying vec3 c; varying float rise, left, bright, head;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    // the surface's own color until it is on a peak, and more of the peak's the higher it gets
    float k = smoothstep(0.05, 0.45, rise);
    vec3 v = mix(sheet * 1.7, c, k);
    v = mix(v, ink, 0.3 * head * head * k) * (0.95 + 0.3 * k) + v * 0.4 * bright;
    gl_FragColor = vec4(mix(ground, v, left * mix(0.45 + 0.55 * head, 0.3 + 0.7 * head, k)), 1.0);
  }`

/** the same places each time: the streams are not to jump when the figures change a little */
const chance = (n) => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}

/**
 * the way of a row: where across the land each part of it is, all as long as each other → how long it is
 * @param {Float32Array} ys how high it is at PARTS places, as far apart as each other
 */
function wayOf(ys, { mid, far }, gone, out, from) {
  const step = (2 * far) / (PARTS - 1),
    x = (i) => mid - far + step * i
  for (let i = 1; i < PARTS; i++) gone[i] = gone[i - 1] + Math.sqrt(step * step + (ys[i] - ys[i - 1]) ** 2)
  const long = gone[PARTS - 1]
  for (let i = 0, k = 1; i < PARTS; i++) {
    const at = (long * i) / (PARTS - 1)
    while (k < PARTS - 1 && gone[k] < at) k++
    out[from + i] = x(k - 1) + step * Math.min(1, (at - gone[k - 1]) / (gone[k] - gone[k - 1]))
  }
  return long
}
const table = (data, w, h) => {
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType)
  t.needsUpdate = true
  return t
}

export function flow({ peaks, high, mid, far, apart, tails, been = null, uniforms }) {
  const z = [],
    grain = [],
    // as an even sheet they are as far apart one way as the other
    wide = tails ? apart * 1.2 : apart,
    rows = Math.floor((2 * far) / wide) + 1,
    ways = new Float32Array(rows * PARTS), // as they are drawn
    aims = new Float32Array(rows * PARTS), // and as the peaks have them now
    longs = [],
    toward = [], // how long each row is to be
    easing = new Set(), // the rows that are not there yet
    over = [], // for each row, the peaks it goes over, and how much of each there is along it
    ys = new Float32Array(PARTS),
    sofar = new Float32Array(PARTS)
  /** a row's way, as high as the peaks are now */
  const lay = (j) => {
    ys.fill(0)
    for (const { p, v } of over[j]) for (let i = 0, up = p.up * high(); i < PARTS; i++) ys[i] += v[i] * up
    toward[j] = wayOf(ys, { mid, far }, sofar, aims, j * PARTS)
    easing.add(j)
  }
  /** a row's way, by so much nearer to what it is to be. All keep their order, however different the two are */
  const ease = (j, by) => {
    const near = (from, to) => (Math.abs(to - from) <= by ? to : from + Math.sign(to - from) * by)
    let there = true
    for (let i = j * PARTS; i < (j + 1) * PARTS; i++) {
      ways[i] = near(ways[i], aims[i])
      if (ways[i] !== aims[i]) there = false
    }
    longs[j] = near(longs[j], toward[j])
    if (there && longs[j] === toward[j]) easing.delete(j)
  }
  /** which peaks a row goes over, where they stand now */
  const cross = (j, peaks) => {
    const at = -far + j * wide,
      had = over[j] ?? []
    over[j] = peaks
      .filter((p) => Math.abs(at - p.z) < p.deep * 3.2)
      .map((p, n) => {
        const v = had[n]?.v ?? new Float32Array(PARTS)
        for (let i = 0; i < PARTS; i++) v[i] = part(p, mid - far + (2 * far * i) / (PARTS - 1), at)
        return { p, v }
      })
  }
  for (let j = 0; j < rows; j++) {
    const at = -far + j * wide
    cross(j, peaks)
    lay(j)
    longs[j] = toward[j]
    ease(j, Infinity)
    const long = longs[j],
      add = (x, head) => {
        z.push(0, 0, at)
        grain.push((x / long) % 1, head, j)
      }
    if (!tails) {
      // they go round without a gap
      const n = Math.round(long / apart)
      for (let i = 0; i < n; i++) add(((i + (j % 2) / 2) * long) / n, EVEN)
      continue
    }
    const begun = chance(j * 7 + 3) * long,
      trains = Math.max(1, Math.round(long / TRAIN)),
      each = long / trains
    for (let t = 0; t < trains; t++) {
      const size = LONG * each * (0.55 + 0.45 * chance(j * 31 + t)),
        head = begun + t * each + chance(j * 17 + t * 7) * (each - size) + size
      for (let d = 0; d < size; d += apart * 0.85) add(head - d, 1 - d / size)
    }
  }
  // kept here, not on the card: its numbers are too coarse for how far they have run in a day
  const gone = been?.length === rows ? been : new Array(rows).fill(0),
    shown = new Float32Array(gone),
    run = table(shown, 1, rows),
    way = table(ways, PARTS, rows)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(z), 3))
  g.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(grain), 3))
  g.addEventListener('dispose', () => {
    run.dispose()
    way.dispose()
  })
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: {
        ...uniforms,
        ways: { value: way },
        been: { value: run },
        far: { value: far },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }),
  )
  let turn = 0
  return {
    points,
    been: gone,
    run(by) {
      for (let j = 0; j < rows; j++) shown[j] = gone[j] = (gone[j] + by / longs[j]) % 1
      run.needsUpdate = true
      if (!easing.size || !by) return
      for (const j of easing) ease(j, by * EASE)
      way.needsUpdate = true
    },
    bend(next = null, now = false) {
      turn = (turn + 1) % 3
      for (let j = turn; j < rows; j += 3) {
        const had = over[j].length
        if (next) cross(j, next)
        if (had || over[j].length) lay(j)
        if (now) ease(j, Infinity)
      }
      way.needsUpdate = true
    },
  }
}
