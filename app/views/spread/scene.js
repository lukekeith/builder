// The land of Spread in three dimensions (Three.js): one sheet, with a peak rising from it for each kind of run and
// running out into it again. It has no edge: it fades out on every side.
//
//   const s = scene(el)            el: the canvas it draws on. Throws where the browser has no WebGL
//   s.show(peaks, { drawn, density, grain, tails, sheet, ticks })
//                                  peaks: [{ id, x, left, right, tall, warm, most, hue(x) }], from the back
//                                  x: where along the scale it stands, 0 to 1 · left, right: how far it goes either way
//                                  tall: 1 for the tallest · most: the tallest it may get while it is shown, which
//                                  is what it is framed for · warm: how much of its color it has, 0 to 1
//                                  hue: its color at a place along the scale
//                                  drawn: 'particles', 'surface' or 'flow' · sheet: the color of what they rise from
//                                  tails: 'flow' is in streams, not one even sheet
//                                  density, grain: how many particles and how large, 1 to 5
//                                  ticks: places along the scale with a line over the surface
//   s.heights([{ tall, warm }])    the same peaks, on their way to other heights
//   s.move(ms)                     so much further on that way → are they still on it? Infinity: they are there
//   s.fit({ w, h, head, foot })    the size, and what is left for words over and under it. It is framed so that
//                                  every peak is in view from any side, at its tallest, and turning it changes nothing
//                                  of that. As they rise and sink they are kept in the middle, summits to surface
//   s.zoom(k, at once?)            how much larger than that it is drawn, 1 for as it fits. It glides there (move)
//   s.start()                      the side it is first seen from, in front: left or right, as spreads them more
//   s.turn(yaw)                    the side it is seen from, in radians. It turns on the spot, and is never tilted
//   s.slow                         there is no graphics card: it has fewer particles, and is best left still
//   s.lit(i)                       the peak that is brighter, or -1
//   s.run(by)                      what flows goes so far on, all of it at one speed
//   s.rise(k)                      how much of their height they have: 0 to 1
//   s.top(i) · s.on(i, x) · s.scale(x)   where a summit is on the screen, a place on the land by a peak, on the scale
//                                  scale: { x, y, k } k: 1 on the side facing us, 0 for one that is behind or edge on
//   s.pick(x, y)                   what is there on the screen: { i, x }: a peak, and where along the scale; or null
//   s.draw() · s.dispose()
import * as THREE from '../../vendor/three.module.min.js'
import { INK } from '../../lib/palette.js'
import { flow } from './flow.js'
import { LAND, part, settle, tell, uniformsOf } from './land.js'

const TILT = 0.64, // how far down it is looked at: nearly as an isometric drawing is
  SIDE = 0.72, // and from how far to a side, at first
  W = 1000, // how wide the scale is, in the land's own units
  GAP = 165, // from one peak to the next, front to back
  SIDES = 24, // it is looked at from, to see how much room it takes in a turn
  STEP = 7, // from one place on the surface that is worked out to the next
  APART = [18, 12.5, 8.5, 6.8, 5.6], // and from one particle to the next, fewest first
  GRAIN = [1.5, 2, 2.7, 3.7, 5], // how large a particle is, in the land's units, smallest first
  FAR = 1500 // how far it goes from the middle before it has gone
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
  smooth = (v) => {
    const t = Math.min(1, Math.max(0, v))
    return t * t * (3 - 2 * t)
  }

const VERTEX = `
  uniform float grown, px; uniform vec2 ends; // where it begins to fade, and where it has gone
  varying vec3 c, n, eye; varying float rise, left, bright, along;
${LAND}
  void main() {
    float x = position.x + mid;
    land(x, position.z);
    vec4 p = modelViewMatrix * vec4(x, height * grown, position.z, 1.0);
    c = hue; rise = up; bright = lit; along = x / ${W}.0 + 0.5;
    left = 1.0 - smoothstep(ends.x, ends.y, length(position.xz) / ${FAR}.0);
    n = normalMatrix * vec3(slant.x * grown, slant.y, slant.z * grown); eye = -p.xyz;
    gl_Position = projectionMatrix * p;
    gl_PointSize = max(1.0, px * (1.0 + 0.5 * up) / -p.z);
  }`,
  SHARED = `
  uniform vec3 ground, sheet, ink; uniform float ticks[12];
  varying vec3 c, n, eye; varying float rise, left, bright, along;
  vec3 body(float face, float edge) {
    // the sheet's color at the foot, its own as it rises, and paler at the summit
    vec3 v = mix(sheet, c, smoothstep(0.04, 0.4, rise));
    v = mix(v, ink, 0.3 * smoothstep(0.55, 1.0, rise));
    v *= mix(1.0, 0.45 + 0.75 * face, 0.35 + 0.65 * smoothstep(0.0, 0.3, rise));
    return v + v * 0.4 * edge + v * 0.45 * bright;
  }`,
  FRAGMENT = {
    particles: `${SHARED}
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    vec3 k = normalize(n);
    vec3 v = body(0.75 + 0.25 * k.y, 0.0) * mix(1.6, 1.3, smoothstep(0.0, 0.5, rise));
    gl_FragColor = vec4(mix(ground, v, left), 1.0);
  }`,
    surface: `${SHARED}
  void main() {
    vec3 k = normalize(n), e = normalize(eye);
    float face = clamp(dot(k, normalize(vec3(-0.45, 0.8, 0.5))), 0.0, 1.0);
    float edge = pow(1.0 - clamp(dot(k, e), 0.0, 1.0), 3.0) * smoothstep(0.02, 0.4, rise);
    vec3 v = body(face, edge);
    float line = 0.0;
    float wide = max(fwidth(along), 1e-5);
    for (int i = 0; i < 12; i++)
      line = max(line, 1.0 - smoothstep(0.6, 1.6, abs(along - ticks[i]) / wide));
    gl_FragColor = vec4(mix(ground, v + 0.07 * line, left), 1.0);
  }`,
  }

/** is there no graphics card to draw with? Then the processor does it all, and there is little it can draw in time */
function unaided() {
  const gl = document.createElement('canvas').getContext('webgl2'),
    info = gl?.getExtension('WEBGL_debug_renderer_info'),
    name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
}

export function scene(el) {
  // colors are drawn as they are named
  THREE.ColorManagement.enabled = false
  const slow = unaided(),
    gl = new THREE.WebGLRenderer({ canvas: el, antialias: !slow, alpha: true }),
    ratio = () => (slow ? 1 : Math.min(devicePixelRatio || 1, 2))
  gl.outputColorSpace = THREE.LinearSRGBColorSpace
  gl.setClearAlpha(0)
  const world = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(20, 1, 50, 30000),
    vec = new THREE.Vector3(),
    uniforms = {
      ...uniformsOf(),
      grown: { value: 1 },
      ends: { value: new THREE.Vector2() },
      px: { value: 1 },
      ground: { value: new THREE.Vector3(...rgb(INK.bg)) },
      ink: { value: new THREE.Vector3(...rgb(INK.text)) },
      sheet: { value: new THREE.Vector3() },
      ticks: { value: new Array(12).fill(-9) },
    }
  let peaks = [],
    drawn = 'particles',
    trailing = true,
    stream = null, // what runs over it (flow.js)
    been = null, // and how much of its way each row has gone
    stale = 0, // how often it is still to be told of other heights
    moving = 0, // and how often of where the peaks stand
    made = '', // what the sheet was made for
    apart = APART[2], // from one particle to the next
    asked = apart, // as it was asked for: in a small panel they are further apart, or they run together
    grain = GRAIN[2],
    high = 300, // the tallest
    half = 0, // from the middle to the first peak and to the last
    size = { w: 1, h: 1, head: 0, foot: 0 },
    zoom = 1, // how much larger than what fits it is
    aim = 1, // and is to be
    yaw = SIDE,
    mid = 0, // the middle of the peaks, along the scale: what it turns on
    framed = null // how it is framed: { far }

  const heightAt = (x, z) => peaks.reduce((n, p) => n + part(p, x, z) * p.up, 0) * high

  /** the sheet, level: how high it is anywhere is for the graphics card to say */
  function geometry(step) {
    const nx = Math.ceil((2 * FAR) / step) + 1,
      position = new Float32Array(nx * nx * 3)
    for (let j = 0, k = 0; j < nx; j++)
      for (let i = 0; i < nx; i++, k += 3) {
        // every other row half a step along, so there are no lines of them
        position[k] = (i + (drawn === 'particles' && j % 2 ? 0.5 : 0)) * step - FAR
        position[k + 2] = j * step - FAR
      }
    const index = new Uint32Array((nx - 1) * (nx - 1) * 6)
    let at = 0
    for (let j = 1; j < nx; j++)
      for (let i = 1; i < nx; i++) {
        const d = j * nx + i,
          b = d - nx
        index.set([b - 1, d - 1, b, b, d - 1, d], at)
        at += 6
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    return g
  }
  function clear() {
    for (const o of [...world.children]) {
      o.geometry.dispose()
      o.material.dispose()
      world.remove(o)
    }
  }
  function make() {
    clear()
    stream = null
    const shape = geometry(drawn === 'particles' ? apart : slow ? 14 : STEP)
    if (drawn !== 'surface') {
      // the land itself is not seen, and hides the particles behind a peak
      const under = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERTEX,
        fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
        colorWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: 3,
        polygonOffsetUnits: 6,
      })
      if (drawn === 'flow') {
        stream = flow({ peaks, high: () => high, mid, far: FAR, apart, tails: trailing, been, uniforms })
        been = stream.been
      }
      world.add(new THREE.Mesh(shape, under))
      world.add(
        stream
          ? stream.points
          : new THREE.Points(
              shape.clone().setIndex(null),
              new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT.particles }),
            ),
      )
      world.children[1].renderOrder = 1
    } else
      world.add(
        new THREE.Mesh(
          shape,
          new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT.surface }),
        ),
      )
    // it goes on past what the camera is pointed at
    for (const o of world.children) o.frustumCulled = false
  }

  const edge = () => half + 210, // where the scale is, before them and behind
    seen = (x, y, z) => {
      vec.set(x, y, z).project(camera)
      return { x: ((vec.x + 1) / 2) * size.w, y: ((1 - vec.y) / 2) * size.h }
    }
  /** seen from one side, so far away */
  function stand(at, far) {
    camera.position.set(
      mid + Math.sin(at) * Math.cos(TILT) * far,
      high * 0.35 + Math.sin(TILT) * far,
      Math.cos(at) * Math.cos(TILT) * far,
    )
    camera.lookAt(mid, high * 0.35, 0)
    camera.updateMatrixWorld()
  }
  /** what the peaks take up on the screen: their summits, `high` of each up, and where their sides run out */
  const outline = (up) =>
    peaks.flatMap((peak) => {
      const p = up === 'most' ? peak.goal : peak // it is framed for where they are to stand
      return [
        [p.at, peak[up] * high, p.z],
        ...Array.from({ length: 8 }, (_, i) => {
          const c = Math.cos((i * Math.PI) / 4),
            s = Math.sin((i * Math.PI) / 4)
          return [p.at + c * (c < 0 ? p.l : p.r) * 0.6, 0, p.z + s * p.deep * 0.6]
        }),
      ]
    })
  /** how much an outline takes up in a whole turn, seen from so far, and where the middle of it is on the whole */
  function taken(shape, far) {
    let out = 0,
      up = Infinity,
      down = -Infinity,
      middle = 0
    for (let i = 0; i < SIDES; i++) {
      stand((i * 2 * Math.PI) / SIDES, far)
      const at = shape.map((c) => seen(c[0], c[1], c[2])),
        ys = at.map((p) => p.y),
        top = Math.min(...ys),
        low = Math.max(...ys)
      out = Math.max(out, ...at.map((p) => Math.abs(p.x - size.w / 2)))
      up = Math.min(up, top)
      down = Math.max(down, low)
      middle += (top + low) / 2 / SIDES
    }
    return { wide: out * 2, tall: 2 * Math.max(middle - up, down - middle), middle }
  }
  /** the peaks as high as they are now, in the middle of the panel */
  function center() {
    if (!framed || !peaks.length) return
    camera.clearViewOffset()
    const { middle } = taken(outline('tall'), framed.far)
    camera.setViewOffset(size.w, size.h, 0, middle - size.h / 2, size.w, size.h)
    look()
  }
  /**
   * as near as it can be with every peak in view all the way round, and all that is seen of them, from the summits to
   * where their sides run out, in the middle of the room there is
   */
  function frame() {
    const { w, h, head, foot } = size,
      shape = outline('most'),
      room = { w: Math.max(20, w - 40), h: Math.max(20, h - head - foot) }
    camera.aspect = w / h
    camera.zoom = 1
    camera.clearViewOffset()
    camera.updateProjectionMatrix()
    let near = 1200,
      far = 16000
    for (let i = 0; i < 14; i++) {
      const at = (near + far) / 2,
        { wide, tall } = taken(shape, at)
      if (wide > room.w || tall > room.h) near = at
      else far = at
    }
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    return { far }
  }
  function look() {
    stand(yaw, framed.far)
  }
  /** framed again: anew for another size; for other figures only where they no longer fit, or are lost in it */
  function reframe(anew) {
    const next = frame()
    if (anew || !framed || next.far > framed.far * 1.02 || next.far < framed.far * 0.85) framed = next
    center()
    dots()
    look()
  }
  /** as large as they are far apart, in the screen's own pixels */
  const dots = () => {
    uniforms.px.value = (grain * zoom * size.h * ratio()) / (2 * Math.tan((camera.fov * Math.PI) / 360))
  }

  /** how far apart they are to be, for each to be seen as one */
  function spaced() {
    const px = (aim * size.h) / (2 * Math.tan((camera.fov * Math.PI) / 360) * framed.far)
    return Math.max(asked, 2.9 / px)
  }
  /** what the sheet is made for: while that stays, other figures only move what there is */
  const key = () => `${drawn} ${apart} ${drawn === 'flow' ? `${trailing} ${mid}` : ''}`
  /** as many of them as there is room for now, where that is not what there is */
  function refill() {
    const wide = spaced()
    if (!made || drawn === 'surface' || Math.abs(wide / apart - 1) < 0.15) return
    apart = wide
    made = key()
    make()
  }
  /** they are of other heights */
  function raise() {
    settle(peaks)
    tell(uniforms, peaks)
    center()
    stale = 3
  }

  return {
    slow,
    show(list, { drawn: as, density, grain: size, tails, sheet, ticks }) {
      drawn = as
      trailing = tails
      asked = Math.max(slow ? 14 : 0, APART[density - 1])
      grain = GRAIN[size - 1]
      half = ((list.length - 1) / 2) * GAP
      const had = new Map(peaks.map((p) => [p.id, p]))
      peaks = list.map((p, i) => {
        const l = Math.max(130, p.left * W * 1.5),
          r = Math.max(130, p.right * W * 1.5)
        const goal = {
            at: (p.x - 0.5) * W,
            z: i * GAP - half,
            l,
            r,
            // as deep as it is wide, or it is a wall
            deep: Math.min(240, (l + r) / 2),
            tall: p.tall,
            warm: p.warm,
          },
          was = had.get(p.id)
        // one that was there goes on from the height it had, and from where it stood
        return {
          ...goal,
          ...(was && Object.fromEntries(Object.keys(goal).map((k) => [k, was[k]]))),
          id: p.id,
          most: p.most,
          goal,
          up: 0,
          hue: (x) => rgb(p.hue(x)),
        }
      })
      uniforms.sheet.value.set(...rgb(sheet))
      uniforms.ticks.value = Array.from({ length: 12 }, (_, i) => ticks[i] ?? -9)
      const ends = peaks.flatMap(({ goal: p }) => [p.at - p.l * 0.6, p.at + p.r * 0.6]),
        to = ends.length ? (Math.min(...ends) + Math.max(...ends)) / 2 : 0,
        moved = Math.abs(to - mid) > 25
      if (moved) uniforms.mid.value = mid = to
      if (drawn === 'surface') uniforms.ends.value.set(0.3, 0.98)
      else uniforms.ends.value.set(0.4, 1)
      raise()
      reframe(moved)
      apart = spaced()
      const now = key()
      if (now !== made) make()
      else moving = stale = 3
      made = now
    },
    heights(list) {
      for (const [i, p] of peaks.entries()) Object.assign(p.goal, list[i])
    },
    move(ms) {
      const k = 1 - Math.exp(-ms * 0.0018)
      let on = false
      for (const p of peaks)
        for (const key of Object.keys(p.goal)) {
          const by = p.goal[key] - p[key],
            stands = key !== 'tall' && key !== 'warm'
          if (!by) continue
          on = true
          if (stands) moving = 3
          p[key] = Math.abs(by) < (stands ? 0.05 : 0.001) ? p.goal[key] : p[key] + by * k
        }
      if (on) raise()
      if (zoom !== aim && framed) {
        zoom += (aim - zoom) * (1 - Math.exp(-ms * 0.012))
        if (Math.abs(aim - zoom) < 0.002) zoom = aim
        camera.zoom = zoom
        camera.updateProjectionMatrix()
        dots()
        center()
        if (zoom === aim) refill()
        on = true
      }
      if (stale && stream) {
        stream.bend(moving ? peaks : null, ms === Infinity)
        stale--
        if (moving) moving--
        on = true
      }
      return on
    },
    fit(to) {
      size = to
      gl.setPixelRatio(ratio())
      gl.setSize(to.w, to.h, false)
      const tall = Math.max(170, Math.min(520, (W * (to.h - to.head - to.foot) * 0.95) / Math.max(60, to.w)))
      if (Math.abs(tall - high) > 8) {
        uniforms.high.value = high = tall
        stale = 3
      }
      reframe(true)
      refill()
    },
    zoom(to, now = false) {
      aim = to
      if (now) zoom = to
    },
    start() {
      let k = 0
      for (const p of peaks) k += (p.at - mid) * p.z
      return k > 0 ? -SIDE : SIDE
    },
    turn(to) {
      yaw = to
      look()
    },
    lit(i) {
      uniforms.on.value = i < 0 ? -9 : i
    },
    run(by) {
      stream?.run(by)
    },
    rise(k) {
      uniforms.grown.value = Math.max(0.001, k)
    },
    top: (i) => seen(peaks[i].at, heightAt(peaks[i].at, peaks[i].z) * uniforms.grown.value, peaks[i].z),
    on(i, x) {
      const at = (x - 0.5) * W
      return seen(at, heightAt(at, peaks[i].z) * uniforms.grown.value, peaks[i].z)
    },
    scale(x) {
      const k = Math.cos(yaw)
      return { ...seen((x - 0.5) * W, 0, Math.sign(k) * edge()), k: smooth((Math.abs(k) - 0.25) / 0.35) }
    },
    pick(x, y) {
      vec.set((x / size.w) * 2 - 1, 1 - (y / size.h) * 2, 0.5).unproject(camera)
      const from = camera.position,
        dir = vec.clone().sub(from).normalize()
      if (dir.y >= 0) return null
      // along the line of sight, from where it is as low as the tallest, until it is in the land
      const start = Math.max(0, (high * 1.5 - from.y) / dir.y),
        end = -from.y / dir.y
      for (let i = 0; i <= 260; i++) {
        const t = start + ((end - start) * i) / 260,
          px = from.x + dir.x * t,
          pz = from.z + dir.z * t
        if (from.y + dir.y * t > heightAt(px, pz) + 0.5) continue
        const all = peaks.map((p) => part(p, px, pz)),
          most = Math.max(0, ...all)
        return most > 0.12 ? { i: all.indexOf(most), x: Math.min(1, Math.max(0, px / W + 0.5)) } : null
      }
      return null
    },
    draw: () => gl.render(world, camera),
    dispose() {
      clear()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
