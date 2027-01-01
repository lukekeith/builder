// The shape of Spread's land: how high it is at a place, from the peaks there are. It is worked out twice: on the
// graphics card for all that is drawn (LAND), so that peaks can rise and sink with nothing made again, and here for
// what is laid over it.
//
//   part(p, x, z)     how much of a peak's height there is at a place, 0 to 1
//   settle(peaks)     how much each is to be heaped up (p.up) for its summit to be as high as it says (p.tall)
//   uniformsOf()      what LAND reads · tell(uniforms, peaks)   the peaks, put there
//   LAND              void land(float x, float z): height, up (how high on its peak), hue, slant, lit
//     peaks: [{ at, z, l, r, deep, tall, up, warm, hue(x) }]  at, z: where · l, r, deep: how far it goes to each side
//     warm: how much of its color it has · hue: what that is along the scale, straight from one end to the other
import * as THREE from '../../vendor/three.module.min.js'

export const MOST = 8 // peaks, at the most

/** a round summit whose sides run out level, so it has no foot to see */
export function part(p, x, z) {
  const dx = x - p.at,
    a = dx / (dx < 0 ? p.l : p.r),
    b = (z - p.z) / p.deep,
    d = Math.sqrt(a * a + b * b) // not hypot: it is asked for some hundred thousand places a frame, and that is slow
  return d > 3.2 ? 0 : Math.exp(-(Math.sqrt(d * d * 9 + 0.55) - Math.sqrt(0.55)))
}
/** they are heaped on one another where they meet: a neighbor's side is taken off a summit's own */
export function settle(peaks) {
  const at = peaks.map((p) => peaks.map((q) => part(q, p.at, p.z)))
  for (const p of peaks) p.up = p.tall
  for (let n = 0; n < 30; n++)
    for (const [i, p] of peaks.entries()) {
      const high = at[i].reduce((sum, v, j) => sum + v * peaks[j].up, 0)
      p.up = Math.max(p.tall * 0.12, p.up + (p.tall - high) * 0.7)
    }
}

const each = (make) => ({ value: Array.from({ length: MOST }, make) })
export const uniformsOf = () => ({
  high: { value: 300 },
  mid: { value: 0 },
  on: { value: -9 },
  place: each(() => new THREE.Vector4()),
  shape: each(() => new THREE.Vector4()),
  from: each(() => new THREE.Vector3()),
  to: each(() => new THREE.Vector3()),
})
export function tell(uniforms, peaks) {
  for (let i = 0; i < MOST; i++) {
    const p = peaks[i]
    uniforms.place.value[i].set(p?.at ?? 0, p?.z ?? 0, p?.up ?? 0, p?.warm ?? 0)
    uniforms.shape.value[i].set(p?.l ?? 1, p?.r ?? 1, p?.deep ?? 0, 0)
    if (!p) continue
    uniforms.from.value[i].set(...p.hue(0))
    uniforms.to.value[i].set(...p.hue(1))
  }
}

export const LAND = `
  uniform float high, mid, on;
  uniform vec4 place[${MOST}], shape[${MOST}]; // at, z, how much it is heaped up, warm · left, right, deep
  uniform vec3 from[${MOST}], to[${MOST}]; // the color of each at either end of the scale
  float height, up, lit; vec3 hue, slant;
  void land(float x, float z) {
    float all = 1e-6, along = clamp((x + 500.0) / 1000.0, 0.0, 1.0);
    vec2 lean = vec2(0.0);
    height = 0.0; up = 0.0; lit = 0.0; hue = vec3(0.0);
    for (int i = 0; i < ${MOST}; i++) {
      if (shape[i].z <= 0.0) continue;
      vec2 d = vec2(x, z) - place[i].xy, wide = vec2(d.x < 0.0 ? shape[i].x : shape[i].y, shape[i].z), a = d / wide;
      float r = sqrt(dot(a, a) * 9.0 + 0.55), v = exp(-(r - sqrt(0.55)));
      height += v * place[i].z;
      lean -= v * place[i].z * 9.0 * a / wide / r;
      up = max(up, v * place[i].w);
      // two that run into each other share the color, by how far up each it is
      hue += mix(from[i], to[i], along) * v * v;
      all += v * v;
      if (abs(float(i) - on) < 0.5) lit = v;
    }
    hue /= all;
    height *= high;
    slant = normalize(vec3(-lean.x * high, 1.0, -lean.y * high));
  }`
