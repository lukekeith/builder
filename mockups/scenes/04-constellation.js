// One build as a graph of sessions: the orchestrator at the centre, one implementer per plan task,
// a reviewer behind each, and fix rounds further out. Pulses travel along the edges in use.
import { THREE, C, V, stage, basic, add, line, stars, rng } from '../lib/kit.js'
import { ROLES, roleLegend } from '../lib/data.js'

const st = stage({
  n: '04', title: 'Dispatch constellation', question: 'Which agents did this build start, and who is talking to whom?',
  source: 'dispatch files · session transcripts (usage, model)', encoding: 'size = tokens used · halo = working now · distance = fix rounds',
  legend: roleLegend, cam: [0, 26, 44], autoRotate: 0.5, bloom: 0.55, threshold: 0.35,
})
const { scene } = st, R = rng(21), sph = new THREE.SphereGeometry(1, 24, 16), nodes = [], edges = []
stars(scene, 900)
function node(role, name, pos, tokens, state, parent) {
  const m = new THREE.Mesh(sph, basic(ROLES[role].c, state === 'todo' ? 0.25 : 1))
  m.position.copy(pos); m.scale.setScalar(0.3 + Math.sqrt(tokens) / 520); scene.add(m)
  const n = { m, role, name, tokens, state }
  if (state === 'active') { n.halo = new THREE.Mesh(sph, add(ROLES[role].c, 0.22)); m.add(n.halo) }
  if (parent) { scene.add(line([parent.m.position, pos], state === 'todo' ? C.faint : C.line, state === 'active' ? 1 : 0.7)); edges.push({ a: parent.m.position, b: pos, on: state === 'active' }) }
  st.tip(m, () => `<b>${name}</b><span>${role} · ${ROLES[role].model}</span><br>${state === 'todo' ? 'not started' : state === 'active' ? 'working now' : 'finished'}<br><span>${Math.round(tokens / 1000)}k tokens · $${(tokens / 90000).toFixed(2)}</span>`)
  if (state !== 'todo') st.label(m, `${name}${state === 'active' ? ' <em>working</em>' : ''}`, state === 'active' ? 'b' : 's')
  nodes.push(n)
  return n
}
const root = node('orchestrator', 'build · share-links', V(), 260000, 'active')
node('planner', 'plan', V(-4, 6, 0), 180000, 'done', root)
node('verifier', 'phase 1 close', V(4, 6.5, -2), 60000, 'done', root)
const TASKS = 9
for (let i = 0; i < TASKS; i++) {
  const a = (i / TASKS) * Math.PI * 2, state = i < 5 ? 'done' : i === 5 ? 'active' : 'todo', y = (R() - 0.5) * 5
  const dir = V(Math.cos(a), 0, Math.sin(a))
  const imp = node('implementer', `T${i + 1}`, dir.clone().multiplyScalar(11).setY(y), 40000 + R() * 110000, state, root)
  if (state === 'todo') continue
  const rev = node('reviewer', `review T${i + 1}`, dir.clone().multiplyScalar(17).setY(y + 1.5), 20000 + R() * 40000, i === 5 ? 'todo' : 'done', imp)
  if (i === 1 || i === 3) {
    const fix = node('implementer', `fix T${i + 1} · round 1`, dir.clone().multiplyScalar(22.5).setY(y - 1), 30000 + R() * 30000, i === 3 ? 'active' : 'done', rev)
    node('reviewer', `re-review T${i + 1}`, dir.clone().multiplyScalar(27).setY(y + 0.5), 15000, i === 3 ? 'todo' : 'done', fix)
  }
}
const pulses = edges.filter((e) => e.on).flatMap((e) => [0, 0.5].map((off) => {
  const p = new THREE.Mesh(sph, add('#ffffff', 0.95)); p.scale.setScalar(0.16); scene.add(p)
  return { p, e, off }
}))
st.onFrame((t) => {
  for (const n of nodes) if (n.halo) n.halo.scale.setScalar(1.6 + Math.sin(t * 3) * 0.3)
  for (const { p, e, off } of pulses) p.position.lerpVectors(e.a, e.b, (t * 0.5 + off) % 1)
})
const used = nodes.filter((n) => n.state !== 'todo'), tok = used.reduce((a, n) => a + n.tokens, 0)
st.panel('share-links · build', [
  ['sessions started', used.length], ['working now', nodes.filter((n) => n.state === 'active').length, C.st.running],
  ['tasks done', '5 of 9'], ['fix rounds', 2, C.st.parked], ['tokens', Math.round(tok / 1000) + 'k'], ['cost so far', '$' + (tok / 90000).toFixed(2)],
])
