// The app as ground that only ever grows. Each code area is a plot; every shipped feature leaves
// a permanent slab on each area it changed, so nothing is ever removed from the picture. Height is
// how much was built there, brightness is how recently, and arcs join the slabs one feature laid.
// Work still in flight sits on top as a wireframe. Scrub or press R to replay the growth from the start.
import { THREE, C, V, stage, basic, add, line, floor, seq, rng } from '../lib/kit.js'
import { SIZES } from '../lib/data.js'

const st = stage({
  n: '13', title: 'Growth strata', question: 'Where is the app growing, how fast, and which areas grow together?',
  source: '<registry>/_archive/*/SPEC.md §Apps · git log --numstat per merged feature', encoding: 'slab = one shipped feature on one area · thickness = lines changed · arcs = same feature',
  time: { end: 14, loop: false, label: (t) => `month ${Math.min(14, Math.floor(t) + 1)} of 14` },
  legend: [{ c: C.seq[1], label: 'shipped long ago', shape: 'sq' }, { c: C.seq[3], label: 'shipped recently', shape: 'sq' }, { c: '#ffffff', label: 'newest', shape: 'sq' }, { c: C.st.running, label: 'being built now', shape: 'ring' }, { c: '#ffffff', label: 'areas one feature touched', shape: 'bar' }],
  cam: [24, 24, 34], target: [0, 4, 0], autoRotate: 0.3, bloom: 0.5, threshold: 0.55,
})
const { scene } = st, R = rng(2026)
floor(scene, 120, 0, 60)
// [app, area, x, z, width, depth, how often features land here]
const AREAS = [
  ['api', 'auth', -20, -12, 6, 6, 3], ['api', 'sheets', -13, -12, 7, 6, 9], ['api', 'billing', -20, -5, 6, 6, 4], ['api', 'jobs', -13, -5, 7, 6, 5],
  ['web', 'dashboard', -2, -12, 8, 6, 8], ['web', 'editor', 7, -12, 8, 6, 10], ['web', 'settings', -2, -5, 8, 6, 3], ['web', 'sharing', 7, -5, 8, 6, 6],
  ['mobile', 'capture', -20, 6, 6, 6, 5], ['mobile', 'sync', -13, 6, 7, 6, 6], ['shared', 'schema', -2, 6, 8, 6, 7], ['shared', 'design system', 7, 6, 8, 6, 4],
].map(([app, name, x, z, w, d, heat]) => ({ app, name, x: x + 3, z, w, d, heat, h: 0, lines: 0, slabs: 0 }))
const APPS = [...new Set(AREAS.map((a) => a.app))], heat = AREAS.reduce((s, a) => s + a.heat, 0)
const pickArea = () => { let x = R() * heat; return AREAS.find((a) => (x -= a.heat) < 0) }
const NAMES = ['accounts', 'sheet-grid', 'login', 'invite', 'cell-edit', 'formulas', 'plans', 'checkout', 'photo-capture', 'offline-queue', 'share-links', 'roles', 'comments', 'export', 'import', 'search', 'webhooks', 'audit', 'themes', 'filters']
const MONTHS = 14, FEATS = []
for (let i = 0; i < 64; i++) {
  const size = Math.min(3, Math.floor(R() * R() * 5)), touched = new Set([pickArea()])
  for (let k = 0; k < size + (R() < 0.5 ? 1 : 0); k++) touched.add(pickArea())
  // work speeds up over the year: later months hold more features
  FEATS.push({ id: i, name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? '-v' + (1 + Math.floor(i / NAMES.length)) : ''}`, size, t: Math.pow(i / 63, 0.62), areas: [...touched], slabs: [] })
}
const slabs = []
for (const f of FEATS) for (const a of f.areas) {
  const lines = Math.round((120 + R() * 380) * (1 + f.size * 0.9)), th = lines / 1500
  const s = { f, a, lines, th, y: a.h + th / 2, pos: V(a.x, a.h + th / 2, a.z) }
  a.h += th + 0.05; a.lines += lines; a.slabs++; f.slabs.push(s); slabs.push(s)
}
const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), slabs.length), d = new THREE.Object3D()
slabs.forEach((s, i) => mesh.setColorAt(i, s.f.id === 63 ? new THREE.Color('#cce3fd') : seq(0.12 + 0.7 * s.f.t)))
scene.add(mesh)
AREAS.forEach((a) => {
  const base = new THREE.Mesh(new THREE.PlaneGeometry(a.w - 0.4, a.d - 0.4), basic('#141b29')); base.rotation.x = -Math.PI / 2; base.position.set(a.x, 0.01, a.z); scene.add(base)
  st.label(V(a.x, 0, a.z + a.d / 2 + 0.3), `${a.name} <em>${(a.lines / 1000).toFixed(1)}k</em>`, 's c')
})
APPS.forEach((app) => { const m = AREAS.filter((a) => a.app === app), x = m.reduce((s, a) => s + a.x, 0) / m.length, z = Math.min(...m.map((a) => a.z)); st.label(V(x, 0, z - 5), app, 'b c') })

// arcs: the areas one feature changed, shown for the feature under the pointer (the newest by default)
const arcs = new THREE.Group(); scene.add(arcs)
function showArcs(f) {
  arcs.clear()
  for (let i = 0; i < f.slabs.length; i++) for (let j = i + 1; j < f.slabs.length; j++) {
    const a = f.slabs[i].pos, b = f.slabs[j].pos, mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + 2 + a.distanceTo(b) * 0.2)
    arcs.add(line(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(40), '#ffffff', 0.95))
  }
}
const multi = FEATS.filter((f) => f.slabs.length > 1)
showArcs(multi[multi.length - 1])
st.tip(mesh, (hit) => {
  const s = slabs[hit.instanceId], f = s.f
  if (f.slabs.length > 1) showArcs(f)
  return `<b>${f.name}</b><span>${SIZES[f.size]} · shipped month ${1 + Math.floor(f.t * (MONTHS - 1))} of ${MONTHS}</span><br>${s.lines.toLocaleString()} lines in ${s.a.app}/${s.a.name}<br><span>also changed: ${f.slabs.filter((x) => x !== s).map((x) => x.a.name).join(', ') || 'nothing else'}</span>`
})
// work in flight: scaffolding on top of the areas it will change
const ghosts = [['bulk-tags', [1, 5, 10], 0.7], ['sso-login', [0, 6], 0.5], ['push-alerts', [8, 9], 0.4]].flatMap(([name, idx, th], g) => idx.map((k, n) => {
  const a = AREAS[k], w = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(a.w - 1, th, a.d - 1)), new THREE.LineBasicMaterial({ color: C.st.running, transparent: true }))
  w.position.set(a.x, a.h + th / 2 + 0.3, a.z); scene.add(w)
  if (!n) st.label(V(a.x, a.h + th + 0.9, a.z), `${name} <em>building</em>`, 'b c')
  return { w, g }
}))
let shown = -1
st.onFrame((t, dt, wall) => {
  const p = Math.min(1, t / 14) // the scrubber runs over the 14 months
  slabs.forEach((s, i) => {
    const k = Math.max(0, Math.min(1, (p - s.f.t * 0.97) * 30))
    d.position.set(s.a.x, s.y, s.a.z); d.scale.set((s.a.w - 0.9) * k + 1e-4, s.th * k + 1e-4, (s.a.d - 0.9) * k + 1e-4); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  arcs.visible = p >= 1
  for (const { w, g } of ghosts) { w.visible = p >= 1; w.material.opacity = 0.55 + 0.4 * Math.sin(wall * 2.5 + g * 2) }
  const month = Math.floor(p * (MONTHS - 1)) + 1
  if (month === shown) return
  shown = month
  const live = slabs.filter((s) => s.f.t <= p), by = (fn) => AREAS.map((a) => [a, live.filter((s) => s.a === a).reduce(fn, 0)]).sort((x, y) => y[1] - x[1])[0]
  const top = by((n, s) => n + s.lines), hot = by((n, s) => n + (s.f.t > p - 0.2 ? s.lines : 0))
  st.panel(`truesheet · month ${month} of ${MONTHS}`, [
    ['features shipped', new Set(live.map((s) => s.f)).size], ['lines built', (live.reduce((n, s) => n + s.lines, 0) / 1000).toFixed(1) + 'k'],
    ['largest area', `${top[0].app}/${top[0].name}`], ['growing fastest', `${hot[0].app}/${hot[0].name}`, C.seq[3]], ['being built now', p >= 1 ? '3 features' : '—', C.st.running],
  ])
})
