// Spread drawn as particles that run from one side of the land to the other, along the scale, and up over whatever peak
// is in their way: in streams, each with a head and a tail, or as one even sheet. They have the surface's color until
// they are on a peak, and take its color as they climb. What is high and where is worked out on the graphics card for
// each particle, from the peaks themselves, so nothing here is made again as they move.
// They all go at one speed over the land itself, uphill and down: a row that goes over a peak is a longer way, so where
// each part of the way is has been worked out for every row (ways).
//
//   const f = flow({ peaks, high, mid, far, apart, tails, heightAt, been, uniforms })
//     → { points, been, run(by) }   run: they all go so far on · been: how far each row has, for the next to go on from
//     peaks: [{ at, z, l, r, deep, up, hue(x) }] as scene.js has them · apart: from one row to the next
import * as THREE from '../../vendor/three.module.min.js'

const MOST = 8, // peaks, at the most
  TRAIN = 480, // from the head of one stream to the head of the next behind it, on the whole
  PARTS = 512, // that the way of a row is known in
  LONG = 0.92, // how much of that has particles in it
  EVEN = 0.7 // how bright one of an even sheet is, where the head of a stream is 1

const VERTEX = `
  attribute vec4 grain; // where along its row it began · how near the head of its stream · its row · how long that is
  uniform float grown, px, on, high, mid, far;
  uniform highp sampler2D ways, been; // for each row: how far across each part of its way is · how far it has run
  uniform vec4 place[${MOST}], shape[${MOST}]; // at, z, tall as heaped · left, right, deep
  uniform vec3 from[${MOST}], to[${MOST}]; // the color of each peak at either end of the scale
  varying vec3 c; varying float up, left, lit, head;
  void main() {
    int row = int(grain.z + 0.5);
    float part = fract((grain.x + texelFetch(been, ivec2(0, row), 0).r) / grain.w) * ${PARTS - 1}.0;
    int i0 = min(int(part), ${PARTS - 2});
    float x = mix(texelFetch(ways, ivec2(i0, row), 0).r, texelFetch(ways, ivec2(i0 + 1, row), 0).r, part - float(i0));
    float z = position.z, y = 0.0;
    up = 0.0; lit = 0.0; c = vec3(0.0);
    float all = 1e-6, along = clamp((x - mid) / 1000.0 + 0.5, 0.0, 1.0);
    for (int i = 0; i < ${MOST}; i++) {
      if (shape[i].z <= 0.0) continue;
      float dx = x - place[i].x;
      vec2 a = vec2(dx / (dx < 0.0 ? shape[i].x : shape[i].y), (z - place[i].y) / shape[i].z);
      float v = exp(-(sqrt(dot(a, a) * 9.0 + 0.55) - sqrt(0.55)));
      y += v * place[i].z;
      up = max(up, v);
      c += mix(from[i], to[i], along) * v * v;
      all += v * v;
      if (abs(float(i) - on) < 0.5) lit = v;
    }
    c /= all;
    head = grain.y;
    left = 1.0 - smoothstep(0.4, 1.0, length(vec2(x - mid, z)) / far);
    vec4 p = modelViewMatrix * vec4(x, (y * high + 2.0) * grown, z, 1.0);
    gl_Position = projectionMatrix * p;
    gl_PointSize = max(1.0, px * (0.85 + 0.6 * head) * (1.0 + 0.4 * up) / -p.z);
  }`,
  FRAGMENT = `
  uniform vec3 ground, sheet, ink;
  varying vec3 c; varying float up, left, lit, head;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    // the surface's own color until it is on a peak, and more of the peak's the higher it gets
    float k = smoothstep(0.05, 0.45, up);
    vec3 v = mix(sheet * 1.7, c, k);
    v = mix(v, ink, 0.3 * head * head * k) * (0.95 + 0.3 * k) + v * 0.4 * lit;
    gl_FragColor = vec4(mix(ground, v, left * mix(0.45 + 0.55 * head, 0.3 + 0.7 * head, k)), 1.0);
  }`

/** the same places each time: the streams are not to jump when the figures change a little */
const chance = (n) => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}

/** the way of a row: how long it is, and where across the land each part of it is, all as long as each other */
function wayOf(z, { mid, far, heightAt }, out, from) {
  const xs = Array.from({ length: PARTS }, (_, i) => mid - far + (2 * far * i) / (PARTS - 1)),
    ys = xs.map((x) => heightAt(x, z)),
    gone = [0]
  for (let i = 1; i < PARTS; i++) gone.push(gone[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]))
  const long = gone[PARTS - 1]
  for (let i = 0, k = 1; i < PARTS; i++) {
    const at = (long * i) / (PARTS - 1)
    while (k < PARTS - 1 && gone[k] < at) k++
    const t = Math.min(1, (at - gone[k - 1]) / (gone[k] - gone[k - 1]))
    out[from + i] = xs[k - 1] + (xs[k] - xs[k - 1]) * t
  }
  return long
}
const table = (data, w, h) => {
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType)
  t.needsUpdate = true
  return t
}

export function flow({ peaks, high, mid, far, apart, tails, heightAt, been = null, uniforms }) {
  const z = [],
    grain = [],
    // as an even sheet they are as far apart one way as the other
    wide = tails ? apart * 1.2 : apart,
    rows = Math.floor((2 * far) / wide) + 1,
    ways = new Float32Array(rows * PARTS),
    longs = []
  for (let j = 0; j < rows; j++) {
    const at = -far + j * wide,
      long = wayOf(at, { mid, far, heightAt }, ways, j * PARTS),
      add = (x, head) => {
        z.push(0, 0, at)
        grain.push(x, head, j, long)
      }
    longs.push(long)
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
  const g = new THREE.BufferGeometry(),
    tints = (x) => Array.from({ length: MOST }, (_, i) => new THREE.Vector3(...(peaks[i]?.hue(x) ?? [0, 0, 0]))),
    four = (of) =>
      Array.from({ length: MOST }, (_, i) => new THREE.Vector4(...(peaks[i] ? of(peaks[i]) : [0, 0, 0, 0])))
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(z), 3))
  g.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(grain), 4))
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
        high: { value: high },
        mid: { value: mid },
        far: { value: far },
        place: { value: four((p) => [p.at, p.z, p.up, 0]) },
        from: { value: tints(0) },
        to: { value: tints(1) },
        shape: { value: four((p) => [p.l, p.r, p.deep, 0]) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }),
  )
  return {
    points,
    been: gone,
    run(by) {
      for (let j = 0; j < rows; j++) shown[j] = gone[j] = (gone[j] + by) % longs[j]
      run.needsUpdate = true
    },
  }
}
