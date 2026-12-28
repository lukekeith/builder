// One feature's verification as a sphere of tiles, one tile per check, banded by suite from the
// top down. A scan line moves down as the verifier runs; failures stay lit and are labelled.
import { THREE, C, V, stage, basic, ring, col, stars, rng } from '../lib/kit.js'

const st = stage({
  n: '08', title: 'Verification sphere', question: 'Is this feature green, and which checks are still running?',
  source: 'verifier verdict files · suite TAP output · merge tier', encoding: 'tile = one check · band = suite · scan line = verifier progress',
  time: { end: 1.15 / 0.045, label: (t) => `${Math.min(100, Math.round((t * 0.045) * 100))}% of checks run` },
  legend: [{ c: C.st.done, label: 'passed', shape: 'sq' }, { c: '#ffffff', label: 'running', shape: 'sq' }, { c: C.st.failed, label: 'failed', shape: 'sq' }, { c: '#2a3447', label: 'not run yet', shape: 'sq' }],
  cam: [0, 8, 40], autoRotate: 0.6, bloom: 0.8, threshold: 0.3,
})
const { scene } = st, R = rng(64), N = 1600, RAD = 12
stars(scene, 900)
const SUITES = [['unit · notes', 620], ['unit · api', 380], ['integration', 320], ['e2e walk', 160], ['merge tier', 120]]
const tiles = [], d = new THREE.Object3D(), mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.3, 6), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N)
let s = 0, used = 0
for (let i = 0; i < N; i++) {
  if (i - used >= SUITES[s][1]) { used += SUITES[s][1]; s++ }
  const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5))
  const p = V(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(RAD)
  d.position.copy(p); d.lookAt(p.clone().multiplyScalar(2)); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix)
  tiles.push({ suite: s, p, fail: R() < 0.004, ms: Math.round(4 + R() * R() * 900) })
}
tiles[700].fail = tiles[1105].fail = true
scene.add(mesh)
used = 0
SUITES.forEach(([name, n], k) => {
  const y = (1 - (2 * used) / N) * RAD, r = Math.sqrt(Math.max(0, RAD * RAD - y * y)) + 0.15
  if (k) { const l = ring(r, '#6aabf1', 0.5); l.position.y = y; scene.add(l) }
  const mid = (1 - (2 * (used + n / 2)) / N) * RAD
  st.label(V(Math.sqrt(RAD * RAD - mid * mid) + 2.5, mid, 0), `${name} <em>${n}</em>`, k === 4 ? 'b' : '')
  used += n
})
tiles.forEach((t, i) => { if (t.fail) st.label(t.p.clone().multiplyScalar(1.06), `✕ ${SUITES[t.suite][0]} #${i}`, 's bad') })
const scan = ring(1, '#ffffff', 0.9), core = new THREE.Mesh(new THREE.SphereGeometry(RAD * 0.93, 32, 20), basic('#05070b'))
scene.add(scan, core)
const PASS = col(C.st.done).multiplyScalar(0.55), FAIL = col(C.st.failed), TODO = col('#1b2230'), RUN = col('#ffffff'), tmp = new THREE.Color()
st.tip(mesh, (hit) => {
  const t = tiles[hit.instanceId], state = hit.instanceId > head ? 'not run yet' : t.fail ? 'failed' : 'passed'
  return `<b>${SUITES[t.suite][0]} · check ${hit.instanceId}</b><span>${state}${state === 'not run yet' ? '' : ' · ' + t.ms + ' ms'}</span>`
})
let head = 0, shown = -1
st.onFrame((t) => {
  head = Math.floor(((t * 0.045) % 1.15) * N) // the scrubber's loop is one verify run
  for (let i = 0; i < N; i++) {
    const gap = head - i
    mesh.setColorAt(i, gap < 0 ? TODO : gap < 40 ? tmp.copy(RUN).lerp(tiles[i].fail ? FAIL : PASS, gap / 40) : tiles[i].fail ? FAIL : PASS)
  }
  mesh.instanceColor.needsUpdate = true
  const y = (1 - (2 * Math.min(head, N)) / N) * RAD
  scan.position.y = y; scan.scale.setScalar(Math.sqrt(Math.max(0.01, RAD * RAD - y * y)) + 0.3); scan.visible = head < N
  const done = Math.min(head, N), sec = Math.floor(t)
  if (sec !== shown) {
    shown = sec
    const fails = tiles.filter((x, i) => x.fail && i < done).length
    st.panel('share-links · verify', [
      ['verdict', done < N ? 'running' : fails ? 'INCOMPLETE' : 'READY', done < N ? C.st.running : fails ? C.st.failed : C.st.done],
      ['checks run', `${done.toLocaleString()} of ${N.toLocaleString()}`], ['passed', (done - fails).toLocaleString(), C.st.done], ['failed', fails, fails ? C.st.failed : undefined],
      ['suite now', SUITES[tiles[Math.min(done, N - 1)].suite][0]], ['merged onto', 'main @ 2c6fec7'],
    ])
  }
})
