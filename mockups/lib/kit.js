// Shared stage for every mockup: renderer, bloom, orbit camera, HUD, projected labels, hover tips.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { SCENES } from './scenes.js'
export { THREE }

// Colour by job. cat = identity (fixed order), st = state (reserved), seq = magnitude (one hue).
export const C = {
  bg: '#06080c', text: '#e8ecf2', dim: '#8d97a8', faint: '#263043', line: '#3a4760',
  cat: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  st: { running: '#5cc8ff', queued: '#566176', waiting: '#fbb315', parked: '#f18a59', failed: '#dc3c3d', done: '#0aac23' },
  seq: ['#12305a', '#1757ac', '#257de0', '#6aabf1', '#cce3fd'],
}
export const ST_LABEL = { running: 'agent working', queued: 'queued', waiting: 'needs you', parked: 'parked', failed: 'failed', done: 'landed' }
export const col = (h) => new THREE.Color(h)
export const seq = (t) => {
  const x = Math.max(0, Math.min(0.9999, t)) * (C.seq.length - 1), i = Math.floor(x)
  return col(C.seq[i]).lerp(col(C.seq[i + 1]), x - i)
}
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const basic = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o })
export const add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
export function line(pts, c, o = 1) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o }))
}
export function ring(r, c, o = 0.4, seg = 128) {
  const pts = []
  for (let i = 0; i <= seg; i++) pts.push(V(Math.cos((i / seg) * Math.PI * 2) * r, 0, Math.sin((i / seg) * Math.PI * 2) * r))
  return line(pts, c, o)
}
export const tube = (pts, r, mat, seg = 64) => new THREE.Mesh(new THREE.TubeGeometry(pts instanceof THREE.Curve ? pts : new THREE.CatmullRomCurve3(pts), seg, r, 8), mat)

let sprite
function dotTexture() {
  if (sprite) return sprite
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64)
  return (sprite = new THREE.CanvasTexture(c))
}
/** n soft additive points; returns the Points (position attribute is yours to fill). */
export function dots(n, c, size = 0.25, o = 0.8) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  return new THREE.Points(g, new THREE.PointsMaterial({ color: c, size, map: dotTexture(), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }))
}
export function stars(scene, n = 1400, R = 320) {
  const p = dots(n, '#9fb4d8', 1.1, 0.5), a = p.geometry.attributes.position.array, r = rng(3)
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), d = R * (0.6 + r() * 0.4)
    a.set([s * Math.cos(th) * d, u * d, s * Math.sin(th) * d], i * 3)
  }
  scene.add(p)
  return p
}
export function floor(scene, size = 120, y = 0, div = 60) {
  const g = new THREE.GridHelper(size, div, C.line, C.faint)
  g.material.transparent = true; g.material.opacity = 0.35; g.position.y = y
  scene.add(g)
  return g
}

const IDLE_MS = +new URLSearchParams(location.search).get('idle') * 1000 || 10 * 60e3 // ?idle=<seconds> to try it

export function stage(o) {
  const app = document.getElementById('app'), embed = new URLSearchParams(location.search).has('embed')
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  app.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = col(C.bg)
  scene.fog = new THREE.FogExp2(C.bg, o.fog ?? 0.006)
  scene.add(new THREE.AmbientLight('#b8c8e8', 1.6))
  const sun = new THREE.DirectionalLight('#ffffff', 2.2)
  sun.position.set(30, 60, 20); scene.add(sun)
  const camera = new THREE.PerspectiveCamera(o.fov ?? 45, 1, 0.1, 3000)
  camera.position.set(...(o.cam ?? [0, 30, 60]))
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = false // the view follows the pointer exactly: no smoothing, no coasting
  controls.target.set(...(o.target ?? [0, 0, 0]))
  controls.autoRotate = !!o.autoRotate; controls.autoRotateSpeed = o.autoRotate || 0
  controls.maxDistance = o.maxD ?? 400; controls.minDistance = o.minD ?? 4
  renderer.domElement.addEventListener('pointerdown', () => (controls.autoRotate = false))
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), o.bloom ?? 0.75, 0.7, o.threshold ?? 0.22)
  composer.addPass(bloom); composer.addPass(new OutputPass())

  // HUD
  const i = SCENES.findIndex((s) => s.n === o.n), prev = SCENES[(i + SCENES.length - 1) % SCENES.length], next = SCENES[(i + 1) % SCENES.length]
  const hud = document.createElement('div')
  hud.className = 'hud'
  hud.innerHTML = `<header><span class=n>${o.n}</span><div><h1>${o.title}</h1><p>${o.question}</p></div></header>
    <aside></aside>
    <footer><ul class=legend>${(o.legend ?? []).map((l) => `<li><i class="${l.shape ?? ''}" style="--c:${l.c}"></i>${l.label}</li>`).join('')}</ul>
    <div class=src>${o.encoding ? `<span>${o.encoding}</span>` : ''}<span>reads <code>${o.source}</code> · ${o.real ?? 'sample data'}</span></div></footer>
    <div class=scrub><button tabindex=-1 title="play or pause (space) · R restarts"></button><button tabindex=-1 class=spd title="playback speed"></button><input tabindex=-1 type=range min=0 max=1000 value=0 aria-label="time"><output></output></div>
    ${embed ? '' : `<nav><a href="catalog">catalog</a><a href="?m=${prev.id}">← ${prev.n}</a><a href="?m=${next.id}">${next.n} →</a></nav>`}`
  app.appendChild(hud)
  const aside = hud.querySelector('aside'), labelBox = document.createElement('div'), tipEl = document.createElement('div')
  labelBox.className = 'labels'; tipEl.className = 'tip'
  app.append(labelBox, tipEl)
  document.title = `${o.n} ${o.title} — Builder viz`
  if (!embed) addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight') location.search = '?m=' + next.id; if (e.key === 'ArrowLeft') location.search = '?m=' + prev.id })

  const labels = [], tmp = new THREE.Vector3()
  function label(target, text, cls = '') {
    const el = document.createElement('div')
    el.className = 'lab ' + cls; el.innerHTML = text
    labelBox.appendChild(el); labels.push({ target, el })
    return el
  }
  let W = 1, H = 1
  function resize() {
    W = app.clientWidth; H = app.clientHeight
    renderer.setSize(W, H); composer.setSize(W, H); bloom.resolution.set(W, H)
    camera.aspect = W / H; camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize); resize()

  // hover tips
  const targets = [], ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9)
  let moved = false, mx = 0, my = 0
  ray.params.Line = { threshold: 0.4 }
  const tip = (obj, fn) => { obj.userData.tip = fn; targets.push(obj); return obj }
  renderer.domElement.addEventListener('pointermove', (e) => {
    const r = renderer.domElement.getBoundingClientRect()
    mx = e.clientX - r.left; my = e.clientY - r.top
    mouse.set((mx / W) * 2 - 1, -(my / H) * 2 + 1); moved = true
  })
  renderer.domElement.addEventListener('pointerleave', () => { tipEl.style.opacity = 0 })

  // Time. Every scene's animation is driven by t, which the scrubber owns: play, pause, drag either way.
  // time: { end, rate (t per second), loop, start, label(t) }. Frames get (t, dt, wall): dt is how far t moved
  // (negative when scrubbing back), wall is a clock that never stops, for motion that is not part of the story.
  const tm = { end: 60, rate: 1, loop: true, start: 0, label: (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`, ...(o.time ?? {}) }
  const frames = [], clock = new THREE.Clock(), scrub = hud.querySelector('.scrub'), btn = scrub.querySelector('button'), spd = scrub.querySelector('.spd'), bar = scrub.querySelector('input'), out = scrub.querySelector('output')
  let t = tm.start, playing = true, jump = 0, wall = 0, held = false, gear = tm.speed ?? 0
  // speeds: [1, 60, …] multiplies rate; 1 is real time when rate is one unit of t per real unit
  const mult = () => (tm.speeds ? tm.speeds[gear] : 1)
  spd.hidden = !tm.speeds
  spd.addEventListener('click', () => { gear = (gear + 1) % tm.speeds.length; spd.blur() })
  const seek = (x) => { x = Math.max(0, Math.min(tm.end, x)); jump += x - t; t = x }
  const toggle = () => { if (!playing && !tm.loop && t >= tm.end) seek(0); playing = !playing }
  btn.addEventListener('click', () => { toggle(); btn.blur() })
  bar.addEventListener('input', () => seek((bar.value / 1000) * tm.end))
  bar.addEventListener('pointerdown', () => (held = true))
  addEventListener('pointerup', () => { held = false; bar.blur() })
  addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); toggle() }
    if (e.key === 'r' || e.key === 'R') { seek(0); playing = true }
  })
  // A view left open does not draw all night: ten minutes with no pointer or key and it stops until the next one.
  let touched = performance.now(), asleep = false
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => (touched = performance.now()), { passive: true, capture: true })
  renderer.setAnimationLoop(() => {
    const idle = performance.now() - touched > IDLE_MS
    if (idle) { if (!asleep) { asleep = true; btn.textContent = '▶'; out.textContent = 'paused while idle · move the mouse' } return }
    asleep = false
    const real = Math.min(clock.getDelta(), 0.05)
    let dt = jump
    jump = 0; wall += real
    if (playing && !held) {
      t += real * tm.rate * mult(); dt += real * tm.rate * mult()
      if (t >= tm.end) { if (tm.loop) t -= tm.end; else { t = tm.end; playing = false } }
    }
    for (const f of frames) f(t, dt, wall)
    if (!held) bar.value = (t / tm.end) * 1000
    bar.style.setProperty('--p', (t / tm.end) * 100 + '%'); out.textContent = tm.label(t); btn.textContent = playing ? '❚❚' : '▶'
    if (tm.speeds) spd.textContent = mult() === 1 ? '1× real time' : mult() + '×'
    controls.update()
    composer.render()
    for (const l of labels) {
      if (l.target.isObject3D) l.target.getWorldPosition(tmp); else tmp.copy(l.target)
      tmp.project(camera)
      const on = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1
      l.el.style.display = on ? '' : 'none'
      if (on) l.el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-tmp.y * 0.5 + 0.5) * H).toFixed(1)}px)`
    }
    if (moved) {
      moved = false
      ray.setFromCamera(mouse, camera)
      const hit = ray.intersectObjects(targets, false)[0], html = hit && hit.object.userData.tip(hit)
      tipEl.style.opacity = html ? 1 : 0
      renderer.domElement.style.cursor = html ? 'pointer' : 'grab'
      if (html) { tipEl.innerHTML = html; tipEl.style.transform = `translate(${Math.min(mx + 16, W - 250)}px,${Math.min(my + 16, H - 120)}px)` }
    }
  })
  return {
    scene, camera, renderer, controls, label, tip,
    onFrame: (f) => frames.push(f), seek,
    /** rows: [[label, value, colour?], …] */
    panel: (title, rows) => { aside.innerHTML = `<h2>${title}</h2>` + rows.map(([k, v, c]) => `<div><span>${k}</span><b${c ? ` style="color:${c}"` : ''}>${v}</b></div>`).join('') },
  }
}
