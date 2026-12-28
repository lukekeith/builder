// What builder has built, in cubes. One cube = one plan task that landed, and it never moves.
// A net-new feature takes a new lot beside the features it relates to; later sessions that deepen,
// modify or fix that feature stack on top of it. A spec the fleet has accepted shows as framing:
// every task that will be built is a wireframe cube, which turns solid when its task lands.
// Scrub or press R to replay the build from the first cube.
import { THREE, C, V, stage, basic, add, line, floor, col, rng } from '../lib/kit.js'

const KIND = {
  new: { c: C.cat[0], label: 'net-new feature (new lot)' }, deepen: { c: C.cat[2], label: 'deepened: new capability on top' },
  modify: { c: C.cat[6], label: 'modified' }, fix: { c: C.cat[1], label: 'fix' },
}
const st = stage({
  n: '14', title: 'Build blocks', question: 'What has builder built, where, and what is framed up to be built next?',
  source: '_archive/*/SPEC.md + PLAN.md task index (built) · fleet.json + in-flight PLAN.md (framing)', encoding: 'cube = one landed task · beside = new feature · on top = later work on it',
  time: { end: 14, loop: false, label: (t) => `month ${Math.min(14, Math.floor(t) + 1)} of 14` },
  legend: [...Object.values(KIND).map((k) => ({ c: k.c, label: k.label, shape: 'sq' })), { c: '#ffffff', label: 'being built now', shape: 'sq' }, { c: '#9fb4d8', label: 'framed: accepted, not built yet', shape: 'ring' }],
  cam: [22, 21, 30], target: [0, 3, 0], autoRotate: 0.3, bloom: 0.55, threshold: 0.6,
})
const { scene } = st, R = rng(314), PITCH = 3.1, COLS = 4
floor(scene, 120, 0, 60)
const APPS = ['api', 'web', 'mobile', 'shared'].map((name, i) => ({ name, ox: (i % 2 ? 2.5 : -15), oz: (i < 2 ? -14 : 3), lots: 0 }))
APPS.forEach((a) => {
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(COLS * PITCH + 0.6, 3 * PITCH + 0.6), basic('#111826')); pad.rotation.x = -Math.PI / 2
  pad.position.set(a.ox + ((COLS - 1) * PITCH) / 2 + 0.5, 0.01, a.oz + PITCH + 0.5); scene.add(pad)
  st.label(V(a.ox + ((COLS - 1) * PITCH) / 2 + 0.5, 0, a.oz - 1.6), a.name, 'b c')
})
const NAMES = ['accounts', 'sheet-grid', 'login', 'invites', 'cell-edit', 'formulas', 'plans', 'checkout', 'capture', 'offline-queue', 'share-links', 'roles', 'comments', 'export', 'import', 'search', 'webhooks', 'audit', 'themes', 'filters', 'alerts', 'history', 'templates', 'api-keys']
const feats = [], cubes = []
function lot(app) { const k = app.lots++; return { app, x: app.ox + (k % COLS) * PITCH, z: app.oz + Math.floor(k / COLS) * PITCH, n: 0 } }
function newFeature(name, apps) { const f = { name, lots: apps.map(lot), sessions: 0, born: 0 }; feats.push(f); return f }
function lay(f, kind, n, t, state = 'built') {
  f.sessions++
  for (let i = 0; i < n; i++) {
    const l = f.lots[i % f.lots.length], k = l.n++
    cubes.push({ f, l, kind, t, state, pos: V(l.x + (k % 2), 0.5 + Math.floor(k / 4), l.z + ((k >> 1) % 2)) })
  }
}
// 14 months of history: the pace picks up, and most sessions build on something that exists
const EVENTS = 96
for (let e = 0; e < EVENTS; e++) {
  const t = Math.pow(e / EVENTS, 0.62) * 0.98, free = APPS.filter((a) => a.lots < 12)
  if (free.length && (feats.length < 4 || R() < 0.3) && feats.length < NAMES.length - 1) {
    const a = free[Math.floor(R() * free.length)], b = R() < 0.35 ? free.find((x) => x !== a) : null
    const f = newFeature(NAMES[feats.length], b ? [a, b] : [a]); f.born = t
    lay(f, 'new', 3 + Math.floor(R() * 7), t)
  } else {
    const f = feats[Math.floor(Math.pow(R(), 1.7) * feats.length)], r = R(), kind = r < 0.5 ? 'deepen' : r < 0.82 ? 'modify' : 'fix'
    lay(f, kind, kind === 'deepen' ? 2 + Math.floor(R() * 5) : kind === 'modify' ? 1 + Math.floor(R() * 3) : 1, t)
  }
}
// the fleet's accepted specs: partly built, the rest framed
const plans = []
function plan(f, kind, total, done, note) {
  const start = cubes.length
  lay(f, kind, done, 1, 'built'); if (done < total && note !== 'queued') lay(f, kind, 1, 1, 'building')
  lay(f, kind, total - (cubes.length - start), 1, 'planned')
  plans.push({ f, kind, total, done, note, cubes: cubes.slice(start) })
}
const tall = [...feats].sort((a, b) => b.lots[0].n - a.lots[0].n)
plan(newFeature('bulk-tags', [APPS[0], APPS[1]]), 'new', 10, 3, 'building')
plan(tall[0], 'deepen', 6, 1, 'building')
plan(tall[3], 'modify', 3, 0, 'queued')
plan(newFeature('push-alerts', [APPS[2]]), 'new', 7, 0, 'queued')

const solid = cubes.filter((c) => c.state !== 'planned'), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), new THREE.MeshLambertMaterial(), solid.length), d = new THREE.Object3D()
const tint = (c) => col(KIND[c.kind].c).multiplyScalar(0.55 + 0.45 * c.t) // older work sits a little darker
solid.forEach((c, i) => mesh.setColorAt(i, tint(c)))
scene.add(mesh)
// framing: 12 edges per planned or in-progress cube
const E = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]], fp = []
for (const c of cubes.filter((c) => c.state !== 'built')) for (const [a, b] of E) for (const k of [a, b]) fp.push(c.pos.x + ((k & 1) - 0.5) * 0.96, c.pos.y + (((k >> 1) & 1) - 0.5) * 0.96, c.pos.z + (((k >> 2) & 1) - 0.5) * 0.96)
const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3))
const frames = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0.85 })); scene.add(frames)
// a faint fill so framing reads as a volume that is reserved, not as stray lines
const planned = cubes.filter((c) => c.state === 'planned'), ghost = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), add('#6aabf1', 0.1), planned.length)
planned.forEach((c, i) => { d.position.copy(c.pos); d.scale.setScalar(1); d.updateMatrix(); ghost.setMatrixAt(i, d.matrix) })
scene.add(ghost)
const planLabels = plans.map((p) => {
  const top = p.cubes.reduce((m, c) => (c.pos.y > m.pos.y ? c : m))
  return st.label(V(top.l.x + 0.5, top.pos.y + 1.3, top.l.z + 0.5), `${p.f.name} <em>${p.note === 'queued' ? `queued · ${p.total} tasks framed` : `${p.done} of ${p.total} built`}</em>`, 'b c')
})
// one feature in two apps: a bridge between its lots, shown for the feature under the pointer
const bridges = new THREE.Group(); scene.add(bridges)
function bridge(f) {
  bridges.clear()
  if (f.lots.length < 2) return
  const [a, b] = f.lots.map((l) => V(l.x + 0.5, Math.ceil(l.n / 4) + 0.2, l.z + 0.5)), mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + 5)
  bridges.add(line(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(40), '#ffffff', 0.9))
}
bridge(plans[0].f)
st.tip(mesh, (hit) => {
  const c = solid[hit.instanceId], f = c.f, mine = cubes.filter((x) => x.f === f)
  bridge(f)
  return `<b>${f.name}</b><span>${f.lots.map((l) => l.app.name).join(' + ')} · first built month ${1 + Math.floor(f.born * 13)}</span><br>this cube: ${c.state === 'building' ? 'being built now' : KIND[c.kind].label}<br><span>${mine.filter((x) => x.state === 'built').length} cubes laid over ${f.sessions} sessions${mine.some((x) => x.state === 'planned') ? ` · ${mine.filter((x) => x.state === 'planned').length} framed` : ''}</span>`
})
const building = solid.map((c, i) => (c.state === 'building' ? i : -1)).filter((i) => i >= 0), white = col('#ffffff'), tmp = new THREE.Color()
let shown = -1
st.onFrame((t, dt, wall) => {
  const p = Math.min(1, t / 14), live = p >= 1
  solid.forEach((c, i) => {
    const k = c.t >= 1 ? (live ? 1 : 0) : Math.max(0, Math.min(1, (p - c.t) * 40))
    d.position.set(c.pos.x, c.pos.y + (1 - k) * 3, c.pos.z); d.scale.setScalar(k + 1e-4); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  for (const i of building) mesh.setColorAt(i, tmp.copy(tint(solid[i])).lerp(white, 0.55 + 0.45 * Math.sin(wall * 4)))
  mesh.instanceColor.needsUpdate = true
  frames.visible = ghost.visible = bridges.visible = live
  frames.material.opacity = 0.6 + 0.25 * Math.sin(wall * 2)
  for (const l of planLabels) l.style.visibility = live ? '' : 'hidden'
  const month = Math.floor(p * 13) + 1, key = month + (live ? 100 : 0)
  if (key === shown) return
  shown = key
  const laid = cubes.filter((c) => c.state === 'built' && (c.t < 1 ? c.t <= p : live)), n = (k) => laid.filter((c) => c.kind === k).length
  st.panel(`truesheet · month ${month} of 14`, [
    ['cubes laid (tasks landed)', laid.length], ['features', new Set(laid.map((c) => c.f)).size],
    ['net-new', n('new'), KIND.new.c], ['deepened', n('deepen'), KIND.deepen.c], ['modified', n('modify'), KIND.modify.c], ['fixes', n('fix'), KIND.fix.c],
    ['framed, not built', live ? cubes.filter((c) => c.state === 'planned').length : '—', '#9fb4d8'], ['being built now', live ? building.length : '—'],
  ])
})
