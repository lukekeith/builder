// Each project is a small solar system. A feature orbits on the ring for its stage and spirals
// inward as it advances; shipped features sit closest to the core. Running features carry one
// satellite per live agent.
import { THREE, C, V, stage, ring, basic, add, stars, line, rng } from '../lib/kit.js'
import { PROJECTS, FEATURES, STAGES, ROLES, statusLegend, count, featureTip } from '../lib/data.js'

const st = stage({
  n: '01', title: 'Machine orbit', question: 'What is every project on this machine doing right now?',
  source: '<registry>/*/MANIFEST.md · .builder/fleet/fleet.json', encoding: 'ring = stage (outer spec → inner shipped) · size = sm–xl · satellites = live agents',
  legend: statusLegend, cam: [0, 46, 58], autoRotate: 0.35, bloom: 0.55,
})
const { scene } = st, R = rng(11), sph = new THREE.SphereGeometry(1, 24, 16), movers = []
const orbitR = (k) => 2.2 + (8 - k) * 1.1
stars(scene)
const hub = new THREE.Mesh(sph, basic('#ffffff'))
hub.scale.setScalar(0.6); scene.add(hub); st.label(hub, 'this machine', 's')

PROJECTS.forEach((p, i) => {
  const a = (i / PROJECTS.length) * Math.PI * 2, g = new THREE.Group()
  g.position.set(Math.cos(a) * 27, 0, Math.sin(a) * 27)
  g.rotation.set((R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5)
  scene.add(g, line([V(), g.position], C.line, 0.5))
  const core = new THREE.Mesh(sph, basic('#b9cdf5')), halo = new THREE.Mesh(sph, add('#5cc8ff', 0.1))
  core.scale.setScalar(0.75); halo.scale.setScalar(1.7); g.add(core, halo)
  const mine = FEATURES.filter((f) => f.project === p.id)
  st.label(core, `${p.id} <em>${mine.filter((f) => f.status === 'running').length} running</em>`, 'b up c')
  STAGES.forEach((s, k) => g.add(ring(orbitR(k), k === 4 ? '#7d93bf' : '#4a5a7a', k === 4 ? 0.9 : 0.6)))
  mine.forEach((f) => {
    const m = new THREE.Mesh(sph, basic(C.st[f.status]))
    m.scale.setScalar(0.3 + f.size * 0.11); g.add(m)
    st.tip(m, () => featureTip(f))
    const sats = f.agents.map((role) => {
      const s = new THREE.Mesh(sph, basic(ROLES[role].c))
      s.scale.setScalar(0.11); g.add(s)
      return s
    })
    if (f.status === 'parked' || f.status === 'failed') st.label(m, f.name, f.status === 'parked' ? 's bad' : 's bad')
    movers.push({ m, sats, r: orbitR(f.stage), a0: R() * 6.28, w: 0.05 + 0.5 / orbitR(f.stage) * (f.status === 'running' ? 1 : 0.35) })
  })
})
st.onFrame((t) => {
  for (const o of movers) {
    const a = o.a0 + t * o.w
    o.m.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r)
    o.sats.forEach((s, j) => {
      const b = t * (2.2 + j * 0.5) + j * 2.1
      s.position.set(o.m.position.x + Math.cos(b) * 0.95, Math.sin(b * 0.7) * 0.5, o.m.position.z + Math.sin(b) * 0.95)
    })
  }
  hub.scale.setScalar(0.6 + Math.sin(t * 2) * 0.06)
})
st.panel('This machine', [
  ['projects', PROJECTS.length], ['features in flight', count((f) => f.stage < 8)],
  ['agents working', FEATURES.reduce((n, f) => n + f.agents.length, 0), C.st.running],
  ['need you', count((f) => f.status === 'waiting'), C.st.waiting],
  ['parked or failed', count((f) => f.status === 'parked' || f.status === 'failed'), C.st.parked],
  ['landed', count((f) => f.status === 'done'), C.st.done],
])
