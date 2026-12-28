// A program's children laid out by what they depend on, left to right. Edges are "must land
// before". The longest remaining chain is drawn bright, with pulses, because it sets the finish.
import { THREE, C, V, stage, basic, add, tube, line, stars, rng } from '../lib/kit.js'
import { statusLegend, SIZES } from '../lib/data.js'

const st = stage({
  n: '12', title: 'Program map', question: 'What unblocks what, and which chain decides the finish date?',
  source: 'PROGRAM.md §Children (Depends on) · fleet.json groups / waitsOn', encoding: 'column = dependency depth · size = sm–xl · bright path = longest remaining chain',
  legend: statusLegend, cam: [-4, 14, 46], target: [0, 0, 0], autoRotate: 0.25, bloom: 0.5, threshold: 0.3,
})
const { scene } = st, R = rng(19), sph = new THREE.SphereGeometry(1, 24, 16)
stars(scene, 900)
// [name, layer, status, size, depends-on indexes]
const N = [
  ['accounts-core', 0, 'done', 2, []], ['audit-log', 0, 'done', 1, []], ['file-store', 0, 'done', 2, []],
  ['team-roles', 1, 'done', 1, [0]], ['api-keys', 1, 'running', 1, [0, 1]], ['uploads', 1, 'done', 2, [2]], ['usage-meter', 1, 'waiting', 0, [1]],
  ['sso-login', 2, 'parked', 2, [3]], ['share-links', 2, 'running', 2, [3, 5]], ['webhooks', 2, 'running', 1, [4]], ['file-versions', 2, 'waiting', 1, [5]],
  ['billing-portal', 3, 'queued', 3, [6, 9]], ['guest-access', 3, 'queued', 1, [7, 8]], ['activity-feed', 3, 'queued', 1, [8, 9]], ['retention', 3, 'queued', 1, [10]],
  ['admin-console', 4, 'queued', 3, [11, 12]], ['public-api', 4, 'queued', 2, [11, 13]], ['launch', 5, 'queued', 0, [14, 15, 16]],
]
const CRIT = new Set(['4>9', '9>11', '11>15', '15>17']), perLayer = {}, nodes = []
N.forEach(([name, layer]) => (perLayer[layer] = (perLayer[layer] ?? 0) + 1))
const seen = {}
N.forEach(([name, layer, status, size, deps], i) => {
  const k = (seen[layer] = (seen[layer] ?? -1) + 1), n = perLayer[layer]
  const pos = V((layer - 2.5) * 11, (k - (n - 1) / 2) * 6.2, (R() - 0.5) * 9)
  const m = new THREE.Mesh(sph, basic(C.st[status])); m.position.copy(pos); m.scale.setScalar(0.55 + size * 0.2); scene.add(m)
  const o = { m, pos, status }
  if (status === 'running') { o.halo = new THREE.Mesh(sph, add(C.st.running, 0.22)); m.add(o.halo) }
  st.label(m, name + (status === 'parked' ? ' <em>parked</em>' : status === 'waiting' ? ' <em>walk it</em>' : ''), status === 'queued' ? 's' : status === 'parked' ? 'bad' : 'b')
  st.tip(m, () => `<b>${name}</b><span>${SIZES[size]} · ${status}</span><br>depends on: ${deps.length ? deps.map((d) => N[d][0]).join(', ') : 'nothing'}<br><span>unblocks: ${N.filter((x) => x[4].includes(i)).map((x) => x[0]).join(', ') || 'nothing'}</span>`)
  nodes.push(o)
})
const pulses = []
N.forEach(([, , , , deps], i) => deps.forEach((d) => {
  const a = nodes[d].pos, b = nodes[i].pos, mid = a.clone().lerp(b, 0.5), crit = CRIT.has(`${d}>${i}`)
  const curve = new THREE.CatmullRomCurve3([a, mid.clone().setX(mid.x - 2).setY(a.y), mid.clone().setX(mid.x + 2).setY(b.y), b])
  const landed = nodes[d].status === 'done'
  scene.add(crit ? tube(curve, 0.045, basic('#dfe9ff'), 40) : line(curve.getPoints(40), landed ? C.st.done : C.line, landed ? 0.5 : 0.8))
  if (crit) for (const off of [0, 0.5]) { const p = new THREE.Mesh(sph, add('#ffffff', 1)); p.scale.setScalar(0.22); scene.add(p); pulses.push({ p, curve, off }) }
}))
for (let l = 0; l <= 5; l++) st.label(V((l - 2.5) * 11, -15, 0), l === 5 ? 'finish' : `depth ${l}`, 's c')
st.onFrame((t) => {
  for (const o of nodes) if (o.halo) o.halo.scale.setScalar(1.7 + Math.sin(t * 3) * 0.35)
  for (const { p, curve, off } of pulses) p.position.copy(curve.getPoint((t * 0.25 + off) % 1))
})
const c = (s) => N.filter((x) => x[2] === s).length
st.panel('Program · workspace-v2', [
  ['children', N.length], ['landed', c('done'), C.st.done], ['agents working', c('running'), C.st.running], ['need you', c('waiting'), C.st.waiting],
  ['parked', c('parked'), C.st.parked], ['longest chain left', 'api-keys → launch'], ['blocked by sso-login', 'guest-access, admin-console'],
])
