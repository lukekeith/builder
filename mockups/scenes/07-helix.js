// Time wound on a helix: one turn is one day, so the same hour of every day lines up vertically.
// Each session is an arc; overnight fleet runs stack into a column, daytime work into another.
import { THREE, C, V, stage, basic, line, stars, rng } from '../lib/kit.js'
import { PROJECTS, projectLegend } from '../lib/data.js'

const st = stage({
  n: '07', title: 'Session helix', question: 'When does work happen, and do the nights line up?',
  source: '~/.claude/projects/*/*.jsonl timestamps · fleet timing', encoding: 'one turn = 24 h · arc length = duration · thickness = cost',
  time: { end: 10 * 24 - 5.5, rate: 20, loop: false, label: (h) => `Dec ${16 + Math.floor(h / 24)} · ${String(Math.floor(h % 24)).padStart(2, '0')}:00` },
  legend: projectLegend, cam: [30, 30, 34], target: [0, 15, 0], autoRotate: 0.4, bloom: 0.45, threshold: 0.35,
})
const { scene } = st, R = rng(101), DAYS = 10, RAD = 12, PITCH = 3
const at = (h, r = RAD) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2; return V(Math.cos(a) * r, (h / 24) * PITCH, Math.sin(a) * r) }
const arc = (h0, h1, r) => { const p = []; for (let h = h0; h <= h1 + 1e-6; h += Math.max(0.05, (h1 - h0) / 40)) p.push(at(h, r)); return p }
stars(scene, 800)
scene.add(line(arc(0, DAYS * 24), C.line, 0.6))
for (let h = 0; h < 24; h += 3) {
  scene.add(line([at(h).setY(-1), at(h + DAYS * 24).setY(DAYS * PITCH + 1)], h === 0 ? '#51648a' : C.faint, 0.6))
  st.label(at(h, RAD + 2).setY(-1), String(h).padStart(2, '0') + ':00', 'c s')
}
for (let d = 0; d < DAYS; d++) st.label(V(0, d * PITCH + 1.5, 0), `Dec ${16 + d}`, 's c')
scene.add(line([V(0, -1, 0), V(0, DAYS * PITCH + 1, 0)], C.faint, 0.8))

const sessions = []
for (let d = 0; d < DAYS; d++) {
  const fleetNight = [0, 1, 3, 4, 7, 8].includes(d), day = d * 24
  if (fleetNight) for (let k = 0; k < 4; k++) sessions.push({ p: (d + (k > 1 ? 1 : 0)) % 2 ? 1 : 2, h0: day + 1 + R() * 0.6 + k * 0.1, len: 2.2 + R() * 2.4, cost: 6 + R() * 9, kind: 'fleet lane', lane: k })
  for (let k = 0, n = 3 + Math.floor(R() * 5); k < n; k++) sessions.push({ p: Math.floor(R() * 6), h0: day + 9 + R() * 9, len: 0.3 + R() * 1.6, cost: 0.6 + R() * 4, kind: 'interactive', lane: Math.floor(R() * 3) })
}
let cost = 0, night = 0
for (const s of sessions) {
  const r = RAD + (s.kind === 'fleet lane' ? 0.5 + s.lane * 0.55 : -0.5 - s.lane * 0.55), pts = arc(s.h0, s.h0 + s.len, r)
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.06 + s.cost * 0.014, 8), basic(PROJECTS[s.p].c))
  scene.add(m); s.m = m; s.n = m.geometry.index.count; cost += s.cost; if (s.kind === 'fleet lane') night += s.cost
  const hh = (h) => `${String(Math.floor(h % 24)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`
  st.tip(m, () => `<b>${PROJECTS[s.p].id}</b><span>${s.kind}</span><br>Dec ${16 + Math.floor(s.h0 / 24)}, ${hh(s.h0)} → ${hh(s.h0 + s.len)}<br><span>${(s.len * 60).toFixed(0)} min · $${s.cost.toFixed(2)}</span>`)
}
st.label(at(3, RAD + 4).setY(DAYS * PITCH + 2), 'overnight fleet runs', 'b c')
st.label(at(13.5, RAD + 4).setY(DAYS * PITCH + 2), 'daytime sessions', 'b c')
const now = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), basic('#ffffff'))
scene.add(now); const nowLab = st.label(now, 'now', 'b')
st.onFrame((h) => {
  now.position.copy(at(h)); nowLab.textContent = h >= DAYS * 24 - 5.5 ? 'now' : ''
  for (const s of sessions) { const k = Math.max(0, Math.min(1, (h - s.h0) / s.len)); s.m.visible = k > 0; s.m.geometry.setDrawRange(0, Math.floor((k * s.n) / 48) * 48) }
})
st.panel('Last 10 days', [
  ['sessions', sessions.length], ['fleet nights', 6], ['spend', '$' + cost.toFixed(0)], ['spent overnight', Math.round((night / cost) * 100) + '%'],
  ['outer arcs', 'fleet lanes'], ['inner arcs', 'interactive'],
])
