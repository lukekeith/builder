import test from 'node:test'
import assert from 'node:assert/strict'

// a box on a screen of three pixels to one, and what watches it
const watching = new Map()
globalThis.devicePixelRatio = 3
globalThis.ResizeObserver = class {
  constructor(fn) {
    this.fn = fn
  }
  observe(el) {
    watching.set(this, el)
  }
  disconnect() {
    watching.delete(this)
  }
}
const element = () => ({
  className: '',
  style: {},
  getContext() {
    return (this.g ??= {
      scaled: null,
      wiped: 0,
      setTransform(k) {
        this.scaled = k
      },
      reset() {
        this.wiped++
      },
    })
  },
  remove() {
    this.gone = true
  },
})
globalThis.document = { createElement: element }
// parts of a pixel and all
globalThis.getComputedStyle = (el) => ({ width: `${el.clientWidth + 0.4}px`, height: `${el.clientHeight}px` })
const box = (w, h) => ({
  clientWidth: w,
  clientHeight: h,
  append(el) {
    el.parentElement = this
  },
  resize(w, h) {
    this.clientWidth = w
    this.clientHeight = h
    for (const [o, el] of watching) if (el === this) o.fn()
  },
})
const { canvas } = await import('./canvas.js')

test('the canvas follows its box', () => {
  const b = box(200, 50),
    told = [],
    c = canvas(b, { onSize: (w, h) => told.push([w, h]) })
  assert.deepEqual([c.el.width, c.el.height], [400, 100])
  b.resize(300, 100)
  assert.deepEqual([c.el.width, c.el.height], [600, 200])
  assert.deepEqual(told, [
    [200, 50],
    [300, 100],
  ])
  assert.equal(c.g.scaled, 2)
  c.dispose()
  b.resize(10, 10)
  assert.equal(told.length, 2)
  assert.equal(watching.size, 0)
})
test('two pixels to one, unless every one of the screen’s is asked for', () => {
  const b = box(100, 10),
    c = canvas(b, { cap: Infinity, exact: true, onSize() {} })
  assert.deepEqual([c.el.width, c.el.height], [301, 30])
  c.dispose()
})
test('one that is drawn when asked is sized as it is cleared, and only wiped when it is the size already', () => {
  const b = box(100, 10),
    c = canvas(b),
    at = c.clear()
  assert.deepEqual([c.el.width, c.el.height, at.w, at.h, c.g.wiped, watching.size], [200, 20, 100, 10, 0, 0])
  c.clear()
  assert.equal(c.g.wiped, 1)
})
