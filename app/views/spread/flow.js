// Spread drawn as particles that run from one side of the land to the other, along the scale, and up over whatever peak
// is in their way: in streams, each with a head and a tail, or as one even sheet. They have the surface's color until
// they are on a peak, and take its color as they climb. What is high and where is worked out on the graphics card for
// each particle, from the peaks themselves, so nothing here is made again as they move.
//
//   const f = flow({ peaks, high, mid, far, apart, tails, uniforms })   → its Points
//     peaks: [{ at, z, l, r, deep, tall, up, hue(x) }] as scene.js has them · apart: from one row to the next
//     uniforms: scene.js's, `time` among them: how far the streams have run
import * as THREE from '../../vendor/three.module.min.js'

const MOST = 8, // peaks, at the most
  TRAIN = 480, // from the head of one stream to the head of the next behind it, on the whole
  LONG = 0.92, // how much of that has particles in it
  EVEN = 0.7 // how bright one of an even sheet is, where the head of a stream is 1

const VERTEX = `
  attribute vec3 grain; // where along its row it began · how fast it runs · how near the head of its stream
  uniform float grown, px, on, time, high, mid, far;
  uniform vec4 place[${MOST}], shape[${MOST}]; // at, z, tall as heaped · left, right, deep
  uniform vec3 from[${MOST}], to[${MOST}]; // the color of each peak at either end of the scale
  varying vec3 c; varying float up, left, lit, head;
  void main() {
    float x = mid - far + mod(grain.x + time * grain.y, 2.0 * far), z = position.z, y = 0.0;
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
    head = grain.z;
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

export function flow({ peaks, high, mid, far, apart, tails, uniforms }) {
  const z = [],
    grain = [],
    // as an even sheet they are as far apart one way as the other, and go round without a gap
    wide = tails ? apart * 1.2 : apart,
    rows = Math.floor((2 * far) / wide),
    step = tails ? apart * 0.85 : (2 * far) / Math.round((2 * far) / apart)
  for (let j = 0; j <= rows; j++) {
    const at = -far + j * wide,
      pace = 0.75 + 0.5 * chance(j),
      begun = chance(j * 7 + 3) * 2 * far,
      trains = Math.max(1, Math.round((2 * far) / TRAIN)),
      long = (2 * far) / trains,
      add = (x, pace, head) => {
        z.push(0, 0, at)
        grain.push(x, pace, head)
      }
    if (!tails) {
      for (let i = 0; i < Math.round((2 * far) / step); i++) add((i + (j % 2) / 2) * step, 1, EVEN)
      continue
    }
    for (let t = 0; t < trains; t++) {
      const size = LONG * long * (0.55 + 0.45 * chance(j * 31 + t)),
        head = begun + t * long + chance(j * 17 + t * 7) * (long - size) + size
      for (let d = 0; d < size; d += step) add(head - d, pace, 1 - d / size)
    }
  }
  const g = new THREE.BufferGeometry(),
    tints = (x) => Array.from({ length: MOST }, (_, i) => new THREE.Vector3(...(peaks[i]?.hue(x) ?? [0, 0, 0]))),
    four = (of) =>
      Array.from({ length: MOST }, (_, i) => new THREE.Vector4(...(peaks[i] ? of(peaks[i]) : [0, 0, 0, 0])))
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(z), 3))
  g.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(grain), 3))
  return new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: {
        ...uniforms,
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
}
