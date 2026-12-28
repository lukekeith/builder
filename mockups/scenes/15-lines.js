// Every spec in one project as a branch on a flat timeline: it leaves main when its branch is cut,
// runs in its own lane while it is open, and curves back into main when it merges.
// Above main = unattended (the fleet), below = attended (prompted directly in a session). Opaque = being worked, faded = sitting idle, faint = not built yet.
// No glow: state is carried by solid colour and how transparent it is.
import { THREE, C, V, stage } from '../lib/kit.js'
import { statusLegend } from '../lib/data.js'

const NOW = 14.14, FUT = 1.3, LANE = 2.5, ZOOM = 7 // days since Dec 13 00:00 · days of future shown · lane height · stretch during a fleet run
const RUNS = [{ n: 1, a: 1.92, b: 2.24 }, { n: 2, a: 4.9, b: 5.22 }, { n: 3, a: 7.92, b: 8.3 }, { n: 4, a: 10.9, b: 11.3 }, { n: 5, a: 14.05, b: NOW }]
// Time runs left to right, but a fleet run packs a day of branching into a few hours, so the hours
// around each run are drawn ZOOM times wider. The day ticks show the stretch honestly.
const HOT = [...RUNS.slice(0, 4).map((r) => [r.a - 0.03, r.b + 0.4]), [14.03, NOW + 0.5]]
const warp = (d) => d + (ZOOM - 1) * HOT.reduce((a, [p, q]) => a + Math.max(0, Math.min(d, q) - p), 0)
const SPAN = 100, X = (d) => (warp(d) / warp(NOW + FUT) - 0.5) * SPAN
// name, fleet run (0 = attended), size, branched, merged, status, idle from, note
const SPECS = [
  ['team-roles', 1, 1, 1.92, 2.08, 'done'], ['webhooks', 1, 2, 1.93, 2.45, 'done', 2.12], ['search-v2', 1, 2, 1.93, 2.62, 'done', 2.2],
  ['quick-add', 1, 0, 1.94, 2.02, 'done'], ['api-keys', 1, 1, 2.03, 2.4, 'done', 2.15], ['saved-filters', 1, 0, 2.09, 2.17, 'done'],
  ['bulk-tags', 2, 0, 4.9, 4.98, 'done'], ['invoice-export', 2, 1, 4.9, 5.45, 'done', 5.06], ['sso-login', 2, 2, 4.91, null, 'parked', 5.12, 'open decision: session length'],
  ['audit-trail', 2, 2, 4.91, 5.6, 'done', 5.2], ['email-digest', 2, 0, 4.99, 5.06, 'done'],
  ['pdf-reports', 3, 1, 7.92, 8.41, 'done', 8.07], ['usage-meter', 3, 1, 7.92, 8.05, 'done'], ['file-versions', 3, 2, 7.93, 8.7, 'done', 8.24],
  ['comment-threads', 3, 1, 7.93, 8.5, 'done', 8.1], ['onboarding', 3, 0, 8.06, 8.12, 'done'], ['job-scheduler', 3, 1, 8.08, null, 'waiting', 8.26, 'signed off · ship it'],
  ['geo-fences', 3, 2, 8.1, null, 'failed', 8.3, 'no progress in 3 runs'],
  ['activity-feed', 4, 1, 10.9, 11.42, 'done', 11.05], ['price-rules', 4, 1, 10.9, 11.02, 'done'], ['data-retention', 4, 2, 10.91, 11.75, 'done', 11.22],
  ['mobile-nav', 4, 0, 10.91, 10.97, 'done'], ['offline-sync', 4, 3, 10.98, null, 'parked', 11.3, 'env-broken twice: dev DB will not start'],
  ['role-audit', 4, 0, 11.03, 11.09, 'done'], ['sheet-compare', 4, 2, 11.0, null, 'waiting', 11.28, 'built · walk it'],
  ['share-links', 5, 1, 14.05, null, 'running', null, 'T5 of 8 · implementer', 0.42], ['csv-import', 5, 1, 14.05, null, 'running', null, 'agent walk · item 7 of 12', 0.07],
  ['rate-limits', 5, 2, 14.06, null, 'running', null, 'merge tier · 212 of 240 checks', 0.04], ['map-layers', 5, 1, 14.06, null, 'running', null, 'phase review · round 2', 0.36],
  ['billing-portal', 0, 3, 0.42, 3.6, 'done'], ['push-alerts', 0, 1, 2.38, 3.52, 'done'], ['sms-alerts', 0, 1, 4.4, 5.3, 'dropped', 4.75, 'branch deleted, never merged'],
  ['dark-mode', 0, 0, 5.4, 5.72, 'done'], ['tax-rates', 0, 1, 6.38, 8.6, 'done'], ['login-fix', 0, 0, 6.45, 6.6, 'done'], ['bulk-archive', 0, 1, 9.4, 10.62, 'done'],
  ['kiosk-mode', 0, 2, 11.45, null, 'waiting', 13.7, 'T4 of 9 · resume it'],
  // queued: the fleet can predict a path when it knows which lane frees up and how long that size takes
  ['export-queue', 5, 2, NOW + 0.04, NOW + 0.31, 'queued', null, 'takes the lane rate-limits frees'], ['sync-status', 5, 0, NOW + 0.07, NOW + 0.2, 'queued', null, 'takes the lane csv-import frees'],
  ['crew-calendar', 5, 1, NOW + 0.2, NOW + 0.46, 'queued', null, 'takes the lane sync-status frees'],
  // …and cannot when the start depends on something that has not happened yet: no path is drawn
  ['photo-notes', 5, 1, null, null, 'queued', null, 'waits on crew-calendar landing'], ['batch-print', 5, 1, null, null, 'queued', null, 'waits on sso-login, which is parked'],
].map(([name, run, size, start, end, status, idle, note, left]) => ({ name, run, size, start, end, status, idle, note, eta: left && NOW + left, open: end == null && status !== 'queued' }))
const UNKNOWN = SPECS.filter((s) => s.start == null), DRAWN = SPECS.filter((s) => s.start != null)

const COL = { ...C.st, dropped: '#6f7b91' }, WORD = { done: 'landed', running: 'agent working', waiting: 'needs you', parked: 'parked', failed: 'failed', queued: 'queued', dropped: 'dropped' }
const base = new Date(2026, 11, 13).getTime(), at = (d) => new Date(base + d * 864e5)
const day = (d) => at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const clock = (d) => at(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const span = (d) => (d < 2 ? `${Math.floor(d * 24)} h ${String(Math.round((d * 24 * 60) % 60)).padStart(2, '0')} m` : `${d.toFixed(1)} d`)

// lanes: nearest free lane to main, with room kept for the name
const pack = (list) => {
  const free = []
  for (const s of [...list].sort((a, b) => a.start - b.start)) {
    const room = s.name.length * 0.52 + 1.4, x = X(s.start), from = s.open ? x - room : x
    let l = free.findIndex((f) => f <= from)
    if (l < 0) l = free.length
    free[l] = s.open ? Infinity : Math.max(X(s.end), x + room) + 0.4
    s.lane = l + 1
  }
  return free.length
}
const UP = pack(DRAWN.filter((s) => s.run)), DOWN = pack(DRAWN.filter((s) => !s.run))
const TOP = UP * LANE + 3.4, BOT = -DOWN * LANE - 3.2

const st = stage({
  n: '15', title: 'Branch lines', question: 'When did every spec branch off main, how long was it out, and when did it merge back?',
  source: 'git branches and merge commits, MANIFEST.md (state, branch), fleet.json (runs, timing)',
  encoding: 'above main = unattended · below = attended · thickness = size · opaque = worked · faded = idle · faint = predicted, fills in as it is built · hours around a fleet run are drawn 7× wider',
  time: { end: NOW, rate: NOW / 8, loop: false, label: (d) => `${day(d)} · ${clock(d)}` },
  legend: [...statusLegend, { c: COL.dropped, label: 'dropped' }, { c: '#1757ac', shape: 'sq', label: 'fleet run' }], bloom: 0, fog: 0, maxD: 260,
})
const { scene, camera, controls, renderer } = st
document.head.insertAdjacentHTML('beforeend', '<style>.legend i{box-shadow:none}</style>')
// flat: drag pans, wheel zooms toward the pointer, nothing rotates
controls.enableRotate = false; controls.zoomToCursor = true
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }
const cy = (TOP + BOT) / 2, k = 2 * Math.tan((camera.fov * Math.PI) / 360)
camera.position.set(0, cy, Math.max((SPAN + 10) / (camera.aspect * k), (TOP - BOT + 15) / k)); controls.target.set(0, cy, 0)

const flat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })
/** A flat strip along [x, y] points. dash = [period, on]. userData.segX = right edge of each drawn piece, for the replay. */
function ribbon(pts, w, mat, dash) {
  const pos = [], segX = []
  const nrm = (i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(-(b[1] - a[1]) / l) * w * 0.5, ((b[0] - a[0]) / l) * w * 0.5]
  }
  let len = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), on = !dash || (len + L / 2) % dash[0] < dash[1]
    len += L
    if (!on) continue
    const m = nrm(i), n = nrm(i + 1)
    pos.push(p[0] + m[0], p[1] + m[1], 0, p[0] - m[0], p[1] - m[1], 0, q[0] + n[0], q[1] + n[1], 0, q[0] + n[0], q[1] + n[1], 0, p[0] - m[0], p[1] - m[1], 0, q[0] - n[0], q[1] - n[1], 0)
    segX.push(q[0])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const m = new THREE.Mesh(g, mat)
  m.userData.segX = segX; m.frustumCulled = false
  scene.add(m)
  return m
}
const shape = (geo, c, x, y, s, o = 1) => { const m = new THREE.Mesh(geo, flat(c, o)); m.position.set(x, y, 0.05); m.scale.setScalar(s); scene.add(m); return m }
const DISC = new THREE.CircleGeometry(1, 28), RING = new THREE.RingGeometry(0.62, 1, 28), SQ = new THREE.PlaneGeometry(1.7, 1.7)

// time axis, fleet runs, main
for (let d = 0; d <= Math.floor(NOW + FUT); d++) {
  ribbon([[X(d), BOT + 1.6], [X(d), TOP - 1]], 0.04, flat(C.line, d <= NOW ? 0.35 : 0.15))
  st.label(V(X(d), BOT + 0.6, 0), day(d), 's c')
}
const bands = RUNS.map((r) => {
  const mine = SPECS.filter((s) => s.run === r.n && s.status !== 'queued'), w = Math.max(X(r.b) - X(r.a), 0.5)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, TOP - 2.2), flat('#1757ac', 0.2))
  m.position.set(X(r.a) + w / 2, (TOP - 2.2) / 2 + 0.6, -0.05); scene.add(m)
  const lab = st.label(V(X(r.a), TOP - 1.2, 0), `fleet run ${r.n} <em>${mine.length} specs · ${r.n === 5 ? 'running now' : mine.filter((s) => s.status === 'done').length + ' landed'}</em>`, 'b')
  lab.style.marginLeft = '0'
  return { r, m, lab }
})
const between = (a, b, n) => Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / (n - 1), 0])
const main = ribbon(between(X(0), X(NOW), 240), 0.3, flat('#aebcd6'))
ribbon(between(X(0), X(NOW + FUT), 300), 0.3, flat('#aebcd6', 0.22))
st.label(V(X(0) - 0.4, 0, 0), 'main', 'b').style.translate = '-100% 0'
st.label(V(X(0) + 0.6, TOP - 3.4, 0), 'Unattended', 's'); st.label(V(X(0) + 0.6, BOT + 2.6, 0), 'Attended', 's')
ribbon([[X(NOW), BOT + 1.6], [X(NOW), TOP - 0.4]], 0.07, flat('#e8ecf2', 0.35))
const playhead = ribbon([[0, BOT + 1.6], [0, TOP - 0.4]], 0.07, flat('#e8ecf2', 0.9))
st.label(V(X(NOW), TOP + 0.4, 0), `now <em>${day(NOW)} · ${clock(NOW)}</em>`, 'b c')

// branches
const smooth = (u) => u * u * (3 - 2 * u), WIDTH = [0.1, 0.17, 0.26, 0.38]
for (const s of DRAWN) {
  const y = (s.run ? 1 : -1) * s.lane * LANE, x0 = X(s.start), q = s.status === 'queued'
  const live = s.status === 'running', merges = s.status === 'done' || live || q, x1 = X(s.end ?? s.eta ?? NOW), r = Math.min(0.8 + Math.abs(y) * 0.2, (x1 - x0) * (merges ? 0.36 : 0.5)), pts = []
  for (let i = 0; i <= 24; i++) pts.push([x0 + (r * i) / 24, y * smooth(i / 24)])
  const xe = merges ? x1 - r : x1
  for (let x = x0 + r + 0.25; x < xe; x += 0.25) pts.push([x, y])
  pts.push([xe, y])
  if (merges) for (let i = 1; i <= 24; i++) pts.push([xe + (r * i) / 24, y * (1 - smooth(i / 24))])
  const c = COL[s.status], o = s.status === 'done' || s.status === 'dropped' ? 0.72 : 1, w = WIDTH[s.size], xi = live ? X(NOW) : s.idle == null ? Infinity : X(s.idle)
  const cut = pts.findIndex((p) => p[0] > xi), solid = q ? [] : cut < 0 ? pts : pts.slice(0, cut + 1), rest = q || live || cut < 0 ? [] : pts.slice(cut)
  s.c = c; s.o = o; s.x0 = x0; s.x1 = x1; s.hx = Math.min(x1, X(NOW)); s.pts = pts; s.marks = []
  // what happened fills in as time passes; the predicted path is there, faint, from the moment it is known
  s.parts = [solid.length > 1 && ribbon(solid, w, flat(c, o)), rest.length > 1 && ribbon(rest, w, flat(c, o * 0.36))].filter(Boolean)
  s.track = (q || live) && ribbon(pts, w, flat(c, q ? 0.34 : 0.26))
  s.known = q ? RUNS[4].a : s.start
  ;[...s.parts, s.track].forEach((m) => m && (m.userData.o = m.material.opacity))
  if (!q) s.marks.push([x0, shape(DISC, '#aebcd6', x0, 0, 0.2)])
  if (s.status === 'done') s.marks.push([x1, shape(DISC, C.st.done, x1, 0, 0.3)])
  if (live || q) s.marks.push([X(s.known), shape(RING, c, x1, 0, 0.3)]) // where it is expected to merge
  if (s.status === 'dropped') s.marks.push([x1, shape(SQ, c, x1, y, 0.3)])
  if (s.open) {
    // the head is barely wider than its line; work shows as the line filling in behind it
    s.head = shape(live ? DISC : s.status === 'waiting' ? RING : SQ, c, s.hx, y, live ? Math.max(w * 0.85, 0.15) : s.status === 'waiting' ? 0.34 : 0.22)
    if (s.status === 'failed') s.head.rotation.z = Math.PI / 4
  }
  s.at = s.open ? V(s.hx, y, 0) : V(x0 + r, y, 0)
  s.lab = st.label(s.at, s.open ? `${s.name} <em>${s.note}</em>` : s.name, (s.open ? 'b' : 's') + ' up')
  if (s.open) { s.lab.style.translate = '-100% 0'; s.lab.style.marginLeft = '-9px'; s.lab.style.color = c }
  const hit = ribbon(pts, Math.max(w, 1.1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
  hit.userData.spec = s
  const size = ['sm', 'md', 'lg', 'xl'][s.size], life = (s.end ?? NOW) - s.start, pct = live && Math.round(((NOW - s.start) / (s.eta - s.start)) * 100), idle = s.idle == null ? 0 : (s.end ?? NOW) - s.idle
  st.tip(hit, () => q
    ? `<b>${s.name}</b><span>queued in fleet run 5 · ${size}</span><br>predicted: branch ${clock(s.start)}, merge ${clock(s.end)}<br><span>${s.note}</span>`
    : `<b>${s.name}</b><span>${s.run ? 'unattended · fleet run ' + s.run : 'attended'} · ${size} · ${WORD[s.status]}</span><br>branched ${day(s.start)} ${clock(s.start)}<br>${s.status === 'done' ? `merged ${day(s.end)} ${clock(s.end)}` : s.status === 'dropped' ? `dropped ${day(s.end)}` : live ? `${pct}% of the way · merge expected ${clock(s.eta)}` : 'still open'} <span>· out ${span(life)}</span>${idle ? `<br><span>idle ${span(idle)} of that (${Math.round((idle / life) * 100)}%)</span>` : ''}${s.note ? `<br>${s.note}` : ''}`)
}
// queued with no predictable start: a marker waiting beside main, no path
UNKNOWN.forEach((s, i) => {
  const x = X(NOW + 0.56), y = -1.6 - i * 1.5, m = shape(SQ, COL.queued, x, y, 0.3, 0.5)
  s.known = RUNS[4].a; s.parts = []; s.marks = [[X(s.known), m]]; s.x0 = X(s.known)
  s.lab = st.label(V(x, y, 0), `${s.name} <em>start not known</em>`, 's')
  m.userData.spec = s
  st.tip(m, () => `<b>${s.name}</b><span>queued in fleet run 5 · no path yet</span><br>${s.note}`)
})
const yAt = (s, x) => { const i = s.pts.findIndex((p) => p[0] >= x); return i < 0 ? s.pts.at(-1)[1] : s.pts[i][1] }

// hover: the branch under the pointer stays lit, the rest step back
const ray = new THREE.Raycaster(), hits = scene.children.filter((m) => m.userData.spec && m.userData.segX)
let hot = null
renderer.domElement.addEventListener('pointermove', (e) => {
  const b = renderer.domElement.getBoundingClientRect()
  ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), camera)
  hot = ray.intersectObjects(hits, false)[0]?.object.userData.spec ?? null
})
renderer.domElement.addEventListener('pointerleave', () => (hot = null))

// the playhead: everything left of it has happened, predictions appear when they were first known
const reveal = (m, x) => { const sx = m.userData.segX; let n = 0; while (n < sx.length && sx[n] <= x) n++; m.geometry.setDrawRange(0, n * 6) }
st.onFrame((T) => {
  const x = X(T)
  reveal(main, x); playhead.position.x = x; playhead.visible = T < NOW
  for (const b of bands) { b.m.visible = T >= b.r.a; b.lab.style.opacity = T >= b.r.a ? 1 : 0 }
  for (const s of SPECS) {
    const f = hot && hot !== s ? 0.2 : 1, on = T >= s.known
    s.parts.forEach((m) => { reveal(m, x); m.material.opacity = m.userData.o * f })
    if (s.track) { s.track.visible = on; s.track.material.opacity = s.track.userData.o * f }
    for (const [mx, m] of s.marks) { m.visible = x >= mx; m.material.opacity = (m.userData.spec ? 0.5 : 1) * f }
    s.lab.style.opacity = on ? (f < 1 ? 0.25 : 1) : 0
    if (s.head) {
      const hx = Math.min(x, s.hx)
      s.head.visible = on; s.head.position.set(hx, yAt(s, hx), 0.05); s.head.material.opacity = f; s.at.copy(s.head.position)
    }
  }
})

const done = SPECS.filter((s) => s.status === 'done'), med = (a) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)]
const out = (fleet) => med(done.filter((s) => !!s.run === fleet).map((s) => s.end - s.start))
const fl = done.filter((s) => s.run), oldest = SPECS.filter((s) => s.open).sort((a, b) => a.start - b.start)[0]
const n = (k) => SPECS.filter((s) => s.status === k).length
st.panel('truesheet · last 14 days', [
  ['specs branched', SPECS.length - n('queued')], ['landed on main', done.length, C.st.done], ['agents working', n('running'), C.st.running],
  ['need you', n('waiting'), C.st.waiting], ['parked or failed', n('parked') + n('failed'), C.st.parked], ['queued, path predicted', n('queued') - UNKNOWN.length], ['queued, start not known', UNKNOWN.length],
  ['out for, unattended', span(out(true)) + ' median'], ['out for, attended', span(out(false)) + ' median'],
  ['unattended time idle', Math.round((fl.reduce((a, s) => a + (s.idle ? s.end - s.idle : 0), 0) / fl.reduce((a, s) => a + s.end - s.start, 0)) * 100) + '%'],
  ['open longest', `${oldest.name} · ${span(NOW - oldest.start)}`, COL[oldest.status]],
])
