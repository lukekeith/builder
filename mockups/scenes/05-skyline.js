// Every plan as a tower: one block per task, four blocks to a floor, a gap between phases.
// Finished blocks are lit, the task being built pulses, blocks that needed a fix round are orange.
import { THREE, C, V, stage, floor, col, rng } from '../lib/kit.js'
import { PROJECTS, FEATURES, STAGES, featureTip } from '../lib/data.js'

const st = stage({
  n: '05', title: 'Plan skyline', question: 'How much of each plan is built, and where are the fix rounds?',
  source: 'PLAN.md task index · MANIFEST.md progress · review findings', encoding: 'block = task · gap = phase boundary · district = project',
  legend: [{ c: '#6aabf1', label: 'task done', shape: 'sq' }, { c: '#ffffff', label: 'building now', shape: 'sq' }, { c: C.st.parked, label: 'needed a fix round', shape: 'sq' }, { c: C.st.failed, label: 'failed review', shape: 'sq' }, { c: '#2a3447', label: 'not started', shape: 'sq' }],
  cam: [20, 18, 28], target: [0, 2, 0], autoRotate: 0.3, bloom: 0.55, threshold: 0.5,
})
const { scene } = st, R = rng(31)
floor(scene, 120, 0, 60)
const towers = FEATURES.filter((f) => f.stage >= 3 && f.stage < 8), blocks = []
PROJECTS.forEach((p, pi) => {
  const mine = towers.filter((f) => f.project === p.id).slice(0, 4), cx = ((pi % 3) - 1) * 12, cz = (Math.floor(pi / 3) - 0.5) * 12
  st.label(V(cx, 0, cz + 5.2), p.id, 'b c')
  mine.forEach((f, i) => {
    const x = cx + ((i % 2) - 0.5) * 4, z = cz + (Math.floor(i / 2) - 0.5) * 4, perPhase = 4 + Math.floor(R() * 5)
    let y = 0.5
    for (let k = 0; k < f.tasks; k++) {
      if (k && k % 4 === 0) y += 1.02
      if (k && k % perPhase === 0 && k % 4 === 0) y += 0.45
      const failed = f.status === 'failed' && k === f.done
      const state = failed ? 'failed' : k < f.done ? (R() < 0.14 ? 'fix' : 'done') : k === f.done && f.status === 'running' ? 'active' : 'todo'
      blocks.push({ f, k, state, pos: V(x + ((k % 2) - 0.5) * 1.06, y, z + ((Math.floor(k / 2) % 2) - 0.5) * 1.06) })
    }
    st.label(V(x, y + 1.2, z), `${f.name} <em>${f.done}/${f.tasks}</em>`, 's c' + (f.status === 'running' ? ' b' : ''))
  })
})
const COLORS = { done: col('#3f86d6'), fix: col(C.st.parked), failed: col(C.st.failed), todo: col('#1b2230'), active: col('#ffffff') }
const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.96, 0.96), new THREE.MeshLambertMaterial(), blocks.length), d = new THREE.Object3D()
blocks.forEach((b, i) => { d.position.copy(b.pos); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); mesh.setColorAt(i, COLORS[b.state]) })
scene.add(mesh)
st.tip(mesh, (hit) => {
  const b = blocks[hit.instanceId]
  return `<b>${b.f.name} · T${b.k + 1}</b><span>${b.f.project} · ${STAGES[b.f.stage]}</span><br>${{ done: 'done, review passed', fix: 'done after a fix round', failed: 'failed review', todo: 'not started', active: 'being built now' }[b.state]}`
})
const active = blocks.map((b, i) => (b.state === 'active' ? i : -1)).filter((i) => i >= 0), tmp = new THREE.Color()
st.onFrame((t) => {
  for (const i of active) mesh.setColorAt(i, tmp.copy(COLORS.done).lerp(COLORS.active, 0.5 + 0.5 * Math.sin(t * 4 + i)))
  mesh.instanceColor.needsUpdate = true
})
const n = (s) => blocks.filter((b) => b.state === s).length
st.panel('Plans in build', [
  ['plans', towers.length], ['tasks', blocks.length], ['done', n('done') + n('fix'), '#6aabf1'], ['building now', n('active')],
  ['needed a fix round', n('fix'), C.st.parked], ['failed review', n('failed'), C.st.failed],
])
