// The humps of Spread in three dimensions (Three.js): sheets of glass standing on a plate, one behind another.
//
//   const s = scene(el)            el: the canvas it draws on. Throws where the browser has no WebGL
//   s.show(humps, { ticks, drawn, depth })   humps: [{ curve, hues, tall, end }] the first at the back
//                                  hues: a color for each place along it · end: the place past which it is fainter
//                                  ticks: places along the bottom that have a line across the plate
//   s.fit({ w, h, foot })          the size, and how much of it at the bottom is left for words. All of it is in view
//   s.turn(yaw, pitch)             from where it is seen, held to where the order front to back stays as it is
//   s.lit(i)                       the hump that is brighter, or -1
//   s.rise(k)                      how much of their height they have: 0 to 1
//   s.at(i, x, y) · s.plate(x, z)  where a place on a hump, or on the plate (z: 0 the back, 1 the front), is on screen
//   s.draw() · s.dispose()
import * as THREE from '../../vendor/three.module.min.js'
import { INK } from '../../lib/palette.js'

const W = 1000, // the plate, in its own units: how wide it is
  FOV = 20,
  // how far apart they stand, how thick each is, and from how high they are seen
  DEPTH = { none: [0.6, 0.4, 0], some: [58, 13, 0.2], deep: [120, 24, 0.36] },
  // how much is let through at the foot, and at the very top
  FILL = { glass: [0.62, 0.16], solid: [1, 0.94], lines: [0.1, 0] }
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
  toward = (c, to, k) => c.map((v, i) => v + (to[i] - v) * k)

/** a strip between two rows of points, each with a color and how much of it: [x, y, z, r, g, b, a] */
function strip(low, high) {
  const n = low.length,
    points = new Float32Array(n * 6),
    colors = new Float32Array(n * 8),
    index = []
  for (let i = 0; i < n; i++) {
    points.set(low[i].slice(0, 3), i * 6)
    points.set(high[i].slice(0, 3), i * 6 + 3)
    colors.set(low[i].slice(3), i * 8)
    colors.set(high[i].slice(3), i * 8 + 4)
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(points, 3))
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  g.setIndex(index)
  return g
}

export function scene(el) {
  // colors are drawn as they are named, not lit
  THREE.ColorManagement.enabled = false
  const gl = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true })
  gl.outputColorSpace = THREE.LinearSRGBColorSpace
  gl.setClearAlpha(0)
  const world = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(FOV, 1, 10, 200000),
    seat = new THREE.Vector3()
  let humps = [],
    depth = DEPTH.some,
    deep = 0, // the plate, front to back
    high = 400, // the tallest hump
    size = { w: 1, h: 1, foot: 0 },
    yaw = 0,
    pitch = 0,
    grown = 1,
    first = 0,
    group = null,
    remake = () => {}
  const zOf = (i) => (humps.length > 1 ? (i - (humps.length - 1) / 2) * depth[0] : 0)

  function clear() {
    group?.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
    })
    if (group) world.remove(group)
  }
  const mesh = (geometry, order) => {
    const m = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      }),
    )
    m.renderOrder = order
    return m
  }
  /** a flat piece of one color: its corners, in order */
  const sheet = (a, b, c, d, color, alpha, order) =>
    mesh(
      strip(
        [a, b].map((p) => [...p, ...color, alpha]),
        [d, c].map((p) => [...p, ...color, alpha]),
      ),
      order,
    )

  function plate(ticks) {
    const all = new THREE.Group(),
      z = deep / 2,
      x = W / 2,
      thick = depth[0] < 1 ? 0 : 9,
      top = rgb(INK.plate),
      edge = rgb(INK.grey34)
    if (thick) {
      all.add(sheet([-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z], top, 0.75, 0))
      all.add(sheet([-x, -thick, z], [x, -thick, z], [x, 0, z], [-x, 0, z], toward(top, rgb(INK.bg), 0.45), 1, 0))
      for (const t of ticks) {
        const at = (t - 0.5) * W
        all.add(sheet([at - 0.7, 0, z], [at + 0.7, 0, z], [at + 0.7, 0, -z], [at - 0.7, 0, -z], edge, 0.7, 1))
      }
    }
    all.add(sheet([-x, -1, z], [x, -1, z], [x, 0.6, z], [-x, 0.6, z], edge, 1, 1))
    return all
  }
  function hump({ curve, hues, tall, end }, i, drawn) {
    const all = new THREE.Group(),
      z = zOf(i),
      half = depth[1] / 2,
      n = curve.length,
      order = 10 + i * 4,
      [foot, tip] = FILL[drawn],
      bright = [1, 1, 1],
      x = (k) => (k / (n - 1) - 0.5) * W,
      y = (k) => curve[k] * high,
      less = (k) => (k / (n - 1) > end && drawn !== 'solid' ? 0.55 : 1),
      filled = (k) => (foot + (tip - foot) * Math.min(1, curve[k] / (tall || 1)) ** 0.7) * less(k),
      color = hues.map(rgb),
      row = (f) => Array.from(curve, (_, k) => f(k))
    // the edge: as wide wherever it is, so it is set off from the curve by its slope there
    const width = 2.6,
      off = row((k) => {
        const a = Math.max(0, k - 1),
          b = Math.min(n - 1, k + 1),
          dx = x(b) - x(a),
          dy = y(b) - y(a),
          len = Math.hypot(dx, dy)
        return [(-dy / len) * width, (dx / len) * width]
      }),
      // it goes out where there is nothing
      seen = (k) => Math.min(1, (y(k) / high) * 160)
    const line = (at, alpha) =>
      strip(
        row((k) => [
          x(k) - off[k][0],
          Math.max(0, y(k) - off[k][1]),
          at,
          ...toward(color[k], bright, 0.45),
          alpha * seen(k),
        ]),
        row((k) => [x(k), y(k), at, ...toward(color[k], bright, 0.45), alpha * seen(k)]),
      )
    if (depth[0] > 1) {
      all.add(mesh(line(z - half, 0.35), order))
      all.add(
        mesh(
          strip(
            row((k) => [x(k), y(k), z - half, ...toward(color[k], bright, 0.2), 0.3 * seen(k)]),
            row((k) => [x(k), y(k), z + half, ...toward(color[k], bright, 0.2), 0.5 * seen(k)]),
          ),
          order + 1,
        ),
      )
    }
    all.add(
      mesh(
        strip(
          row((k) => [x(k), 0, z + half, ...color[k], foot * less(k) * seen(k)]),
          row((k) => [
            x(k),
            y(k),
            z + half,
            ...toward(color[k], rgb(INK.bg), drawn === 'solid' ? 0.25 : 0),
            filled(k) * seen(k),
          ]),
        ),
        order + 2,
      ),
    )
    all.add(mesh(line(z + half, 1), order + 3))
    return all
  }

  /** back far enough that all of it is in view, and in the middle of the room it has */
  function look() {
    const { w, h, foot } = size,
      z = deep / 2,
      corners = []
    for (const x of [-W / 2, W / 2]) for (const y of [-9, high]) for (const d of [-z, z]) corners.push([x, y, d])
    camera.aspect = w / h
    camera.clearViewOffset()
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)),
      mid = new THREE.Vector3(0, high / 2, 0)
    const bounds = (far) => {
      camera.position.copy(mid).addScaledVector(dir, far)
      camera.lookAt(mid)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const xs = [],
        ys = []
      for (const c of corners) {
        seat.set(...c).project(camera)
        xs.push(((seat.x + 1) / 2) * w)
        ys.push(((1 - seat.y) / 2) * h)
      }
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    }
    const room = { w: Math.max(20, w - 40), h: Math.max(20, h - foot - 18) }
    let near = deep / 2 + 700,
      far = 120000
    for (let i = 0; i < 34; i++) {
      const at = (near + far) / 2,
        [a, b, c, d] = bounds(at)
      if (b - a > room.w || d - c > room.h) near = at
      else far = at
    }
    const [a, b, c, d] = bounds(far)
    camera.setViewOffset(w, h, (a + b) / 2 - w / 2, (c + d) / 2 - (18 + room.h / 2), w, h)
    camera.updateMatrixWorld()
  }
  /** as tall as the room it has allows, for the width it has, seen from where it is at first */
  function sized() {
    const by = W / Math.max(60, size.w - 40),
      room = Math.max(60, size.h - size.foot - 30) * by - deep * Math.sin(first) * 0.8,
      tall = Math.max(150, Math.min(900, room))
    if (Math.abs(tall - high) > 1) {
      high = tall
      remake()
    }
    look()
  }
  const seen = (x, y, z) => {
    seat.set(x, y, z).project(camera)
    return { x: ((seat.x + 1) / 2) * size.w, y: ((1 - seat.y) / 2) * size.h }
  }

  return {
    show(list, { ticks, drawn, depth: name }) {
      remake = () => {
        clear()
        humps = list
        depth = DEPTH[name]
        first = depth[2]
        deep = Math.max(1, list.length * depth[0] + depth[0] * 0.5)
        group = new THREE.Group()
        group.add(plate(ticks))
        list.forEach((g, i) => group.add(hump(g, i, drawn)))
        world.add(group)
        for (const g of group.children.slice(1)) g.scale.y = Math.max(0.001, grown)
      }
      remake()
      sized()
    },
    fit(to) {
      size = to
      gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
      gl.setSize(to.w, to.h, false)
      sized()
    },
    turn(y, p) {
      yaw = Math.max(-0.7, Math.min(0.7, y))
      pitch = Math.max(0, Math.min(0.75, p))
      look()
      return [yaw, pitch]
    },
    lit(i) {
      group?.children.slice(1).forEach((g, k) => {
        for (const m of g.children) m.material.color.setScalar(k === i ? 1.35 : 1)
      })
    },
    rise(k) {
      grown = k
      for (const g of group?.children.slice(1) ?? []) g.scale.y = Math.max(0.001, k)
    },
    at: (i, x, y) => seen((x - 0.5) * W, y * high * grown, zOf(i) + depth[1] / 2),
    plate: (x, z) => seen((x - 0.5) * W, 0, (z - 0.5) * deep),
    start: (name) => DEPTH[name][2],
    draw: () => gl.render(world, camera),
    dispose() {
      clear()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
