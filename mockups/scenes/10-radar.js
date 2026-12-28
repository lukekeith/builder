// Only what is waiting on a person. Each blip is one thing to do; the longer it has waited, the
// further out it has drifted. Shape says what kind of action, the pillar says how much is stuck behind it.
import { THREE, C, V, stage, basic, add, ring, line, rng } from '../lib/kit.js'
import { PROJECTS } from '../lib/data.js'

const KINDS = {
  walk: { c: C.st.waiting, label: 'walk it (human test)', shape: '', geo: new THREE.SphereGeometry(0.55, 20, 14) },
  ship: { c: C.st.done, label: 'ship it (sign-off done)', shape: 'sq', geo: new THREE.BoxGeometry(0.85, 0.85, 0.85) },
  decide: { c: C.st.running, label: 'decision needed', shape: 'dia', geo: new THREE.OctahedronGeometry(0.7) },
  parked: { c: C.st.parked, label: 'parked, needs a fix from you', shape: 'tri', geo: new THREE.ConeGeometry(0.6, 1.1, 4) },
  failed: { c: C.st.failed, label: 'failed', shape: 'ring', geo: new THREE.TorusGeometry(0.5, 0.16, 10, 24) },
}
const st = stage({
  n: '10', title: 'Needs-you radar', question: 'What is waiting on a human, and for how long?',
  source: 'fleet.json status + reason · MANIFEST.md blocked: · SPEC §Decisions OPEN rows', encoding: 'sector = project · distance = time waiting · pillar = features blocked behind it',
  legend: Object.values(KINDS).map((k) => ({ c: k.c, label: k.label, shape: k.shape })), cam: [0, 36, 30], bloom: 0.5, threshold: 0.3,
})
const { scene } = st, R = rng(8), rad = (h) => 3.5 + Math.log10(1 + h) * 7.2, MAX = rad(168)
;[[1, '1 h'], [6, '6 h'], [24, '1 day'], [72, '3 days'], [168, '7 days']].forEach(([h, l]) => {
  scene.add(ring(rad(h), h === 24 ? '#51648a' : C.line, h === 24 ? 0.9 : 0.55)); st.label(V(0, 0, rad(h)), l, 's c')
})
PROJECTS.forEach((p, i) => {
  const a = (i / 6) * Math.PI * 2
  scene.add(line([V(Math.cos(a) * 2, 0, Math.sin(a) * 2), V(Math.cos(a) * MAX, 0, Math.sin(a) * MAX)], C.faint, 0.9))
  st.label(V(Math.cos(a + Math.PI / 6) * (MAX + 2.5), 0, Math.sin(a + Math.PI / 6) * (MAX + 2.5)), p.id, 'b c')
})
const you = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 14), basic('#ffffff')); scene.add(you); st.label(you, 'you', 'b up c')
const ITEMS = [
  ['walk', 0, 'share-links', 3, 0], ['walk', 0, 'csv-import', 19, 1], ['ship', 0, 'team-roles', 0.6, 0], ['decide', 1, 'sso-login · session length', 41, 3],
  ['parked', 1, 'offline-sync · env-broken twice', 68, 1], ['walk', 1, 'pdf-reports', 7, 0], ['ship', 2, 'webhooks', 2, 0], ['failed', 2, 'geo-fences · no progress in 3 runs', 30, 0],
  ['walk', 2, 'batch-print', 96, 2], ['decide', 3, 'price-rules · rounding', 5, 1], ['parked', 3, 'job-scheduler · config change needed', 130, 4], ['walk', 3, 'role-audit', 1.5, 0],
  ['ship', 4, 'map-layers', 11, 0], ['walk', 4, 'photo-notes', 26, 0], ['decide', 5, 'plan-size · refuse once?', 22, 2], ['walk', 5, 'bench-effort', 50, 0],
]
const blips = ITEMS.map(([kind, p, name, h, blocked]) => {
  const k = KINDS[kind], a = ((p + 0.15 + R() * 0.7) / 6) * Math.PI * 2, pos = V(Math.cos(a) * rad(h), 0.8 + blocked * 0.9, Math.sin(a) * rad(h))
  const m = new THREE.Mesh(k.geo, basic(k.c)); m.position.copy(pos); scene.add(m)
  if (blocked) { const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, pos.y, 8), basic(k.c, 0.55)); pil.position.set(pos.x, pos.y / 2, pos.z); scene.add(pil) }
  const age = h < 1 ? Math.round(h * 60) + ' min' : h < 48 ? Math.round(h) + ' h' : (h / 24).toFixed(1) + ' days'
  st.tip(m, () => `<b>${name}</b><span>${PROJECTS[p].id} · ${k.label}</span><br>waiting ${age}${blocked ? `<br><span>${blocked} feature${blocked > 1 ? 's' : ''} blocked behind it</span>` : ''}`)
  if (h > 24 || blocked > 1) st.label(m, `${name.split(' · ')[0]} <em>${age}</em>`, h > 60 ? 'bad' : 'warn')
  return { m, a: Math.atan2(pos.z, pos.x), kind }
})
const sweep = new THREE.Mesh(new THREE.CircleGeometry(MAX, 48, 0, 0.55), add('#5cc8ff', 0.1))
sweep.rotation.x = -Math.PI / 2
const arm = new THREE.Group(); arm.add(sweep, line([V(), V(MAX, 0, 0)], '#5cc8ff', 0.9)); scene.add(arm)
st.onFrame((t) => {
  const ang = t * 0.7
  arm.rotation.y = -ang
  for (const b of blips) {
    const d = ((ang - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)
    b.m.scale.setScalar(1 + 0.7 * Math.exp(-d * 2.2))
    if (b.kind !== 'walk') b.m.rotation.y = t * 0.6
  }
})
const n = (k) => ITEMS.filter((i) => i[0] === k).length
st.panel('Waiting on you', [
  ['walks', n('walk'), KINDS.walk.c], ['ready to ship', n('ship'), KINDS.ship.c], ['decisions', n('decide'), KINDS.decide.c], ['parked', n('parked'), KINDS.parked.c],
  ['failed', n('failed'), KINDS.failed.c], ['oldest', 'job-scheduler · 5.4 days'], ['blocked behind these', ITEMS.reduce((a, i) => a + i[4], 0)],
])
