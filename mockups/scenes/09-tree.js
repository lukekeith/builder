// A project's git history as a tree: main is the trunk and time runs upward. Each builder branch
// (one worktree per feature) leaves the trunk and curves back when it merges. Open branches stop
// in the air; parked ones are orange and say why.
import { THREE, C, V, stage, basic, add, tube, ring, stars, rng } from '../lib/kit.js'
import { statusLegend } from '../lib/data.js'

const st = stage({
  n: '09', title: 'Branch tree', question: 'Which branches are open, merged or stuck off main?',
  source: 'git worktree list · git log --graph · fleet.json branch/worktree', encoding: 'height = time · bead = commit · reach = days open',
  legend: statusLegend.filter((l) => l.label !== 'queued'), cam: [36, 30, 56], target: [0, 20, 0], autoRotate: 0.45, bloom: 0.5, threshold: 0.3,
})
const { scene } = st, R = rng(14), H = 40, sph = new THREE.SphereGeometry(1, 14, 10), tips = []
stars(scene, 900)
scene.add(tube([V(0, -2, 0), V(0, H + 2, 0)], 0.1, basic('#aebfe0'), 8))
st.label(V(0, H + 2, 0), 'main', 'b up c')
;[['6.4.0', 6], ['6.4.1', 15], ['6.4.2', 21], ['6.5.0', 30]].forEach(([v, y]) => {
  const r = ring(1.1, '#e6efff', 0.8); r.position.y = y; scene.add(r); st.label(V(1.3, y, 0), 'v' + v, 's')
})
const NAMES = ['team-roles', 'webhooks', 'search-v2', 'quick-add', 'share-links', 'csv-import', 'audit-trail', 'rate-limits', 'sso-login', 'offline-sync', 'pdf-reports', 'api-keys', 'bulk-tags', 'push-alerts', 'file-versions', 'usage-meter']
NAMES.forEach((name, i) => {
  const merged = i < 4 || i > 11, status = merged ? 'done' : i < 8 ? 'running' : i < 10 ? 'parked' : 'waiting'
  const y0 = merged ? 2 + R() * 26 : 28 + R() * 7, len = merged ? 3 + R() * 6 : H - y0 - R() * 2, reach = 4 + len * 0.9 + R() * 3, a = (i / NAMES.length) * Math.PI * 2 + R() * 0.3
  const out = (r, y) => V(Math.cos(a) * r, y, Math.sin(a) * r)
  const pts = merged ? [out(0, y0), out(reach * 0.75, y0 + len * 0.3), out(reach, y0 + len * 0.55), out(reach * 0.6, y0 + len * 0.85), out(0, y0 + len)]
    : [out(0, y0), out(reach * 0.55, y0 + len * 0.3), out(reach * 0.9, y0 + len * 0.7), out(reach, y0 + len)]
  const curve = new THREE.CatmullRomCurve3(pts), c = C.st[status], commits = 3 + Math.floor(R() * 9)
  scene.add(tube(curve, merged ? 0.05 : 0.08, basic(c, merged ? 0.55 : 1), 48))
  for (let k = 1; k <= commits; k++) {
    const b = new THREE.Mesh(sph, basic(c, merged ? 0.7 : 1)); b.scale.setScalar(merged ? 0.13 : 0.17); b.position.copy(curve.getPoint(k / (commits + 1))); scene.add(b)
  }
  const info = `<b>builder/${name}</b><span>${merged ? 'merged to main' : status === 'running' ? 'agent working in its worktree' : status === 'parked' ? 'parked' : 'built, waiting for your walk'}</span><br>${commits} commits · open ${(len / 4).toFixed(1)} days`
  if (!merged) {
    const tip = new THREE.Mesh(sph, basic(c)); tip.scale.setScalar(0.42); tip.position.copy(pts[pts.length - 1]); scene.add(tip)
    const halo = new THREE.Mesh(sph, add(c, 0.25)); tip.add(halo); tips.push({ halo, live: status === 'running', ph: i })
    st.label(tip, `${name}${status === 'parked' ? ' <em>parked</em>' : status === 'waiting' ? ' <em>walk it</em>' : ''}`, status === 'parked' ? 'bad' : status === 'waiting' ? 'warn' : 'b')
    st.tip(tip, () => info)
  } else {
    const hitbox = new THREE.Mesh(sph, basic(c, 0.9)); hitbox.scale.setScalar(0.3); hitbox.position.copy(pts[2]); scene.add(hitbox)
    st.tip(hitbox, () => info)
  }
})
st.onFrame((t) => { for (const o of tips) o.halo.scale.setScalar(o.live ? 1.8 + Math.sin(t * 3 + o.ph) * 0.5 : 1.5) })
st.panel('truesheet · branches', [
  ['merged this month', 8, C.st.done], ['agents working', 4, C.st.running], ['waiting for a walk', 2, C.st.waiting], ['parked', 2, C.st.parked],
  ['worktrees on disk', 8], ['oldest open branch', '3.1 days'],
])
