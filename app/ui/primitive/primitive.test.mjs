import test from 'node:test'
import assert from 'node:assert/strict'

// as much of a page as these are made of
class El extends EventTarget {
  children = []
  attributes = {}
  style = {}
  className = ''
  parent = null
  constructor(tag) {
    super()
    this.tag = tag
  }
  get dataset() {
    return Object.fromEntries(
      Object.entries(this.attributes)
        .filter(([k]) => k.startsWith('data-'))
        .map(([k, v]) => [k.slice(5), v]),
    )
  }
  get classList() {
    const all = () => this.className.split(' ').filter(Boolean),
      put = (l) => {
        this.className = [...new Set(l)].join(' ')
      }
    return {
      contains: (c) => all().includes(c),
      toggle: (c, on) => put(on ? [...all(), c] : all().filter((x) => x !== c)),
    }
  }
  setAttribute(k, v) {
    if (k === 'class') this.className = v
    else this.attributes[k] = v
  }
  removeAttribute(k) {
    delete this.attributes[k]
  }
  toggleAttribute(k, on) {
    if (on) this.attributes[k] = ''
    else delete this.attributes[k]
  }
  append(...x) {
    for (const c of x) {
      this.children.push(c)
      if (c instanceof El) c.parent = this
    }
  }
  replaceChildren(...x) {
    this.children = []
    this.append(...x)
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this)
    this.parent = null
  }
  get lastChild() {
    return this.children.at(-1)
  }
  get textContent() {
    return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('')
  }
  set textContent(v) {
    this.children = v ? [v] : []
  }
  matches(s) {
    return s.startsWith('.') ? this.classList.contains(s.slice(1)) : this.tag === s
  }
  querySelector(s) {
    for (const c of this.children)
      if (c instanceof El) {
        const got = c.matches(s) ? c : c.querySelector(s)
        if (got) return got
      }
    return null
  }
  closest(s) {
    return this.matches(s) ? this : (this.parent?.closest(s) ?? null)
  }
  press() {
    for (let to = this; to; to = to.parent) {
      const e = new Event('click')
      Object.defineProperty(e, 'target', { value: this })
      to.dispatchEvent(e)
    }
  }
}
globalThis.document = { createElement: (tag) => new El(tag) }
const { button, LOOKS } = await import('./button/button.js'),
  { badge } = await import('./badge/badge.js'),
  { tabs } = await import('./tabs/tabs.js'),
  { menu } = await import('./menu/menu.js'),
  { field, check, textBox } = await import('./field/field.js')

test('each is put where it is told, changes when set, and goes when disposed', () => {
  const at = new El('div'),
    box = textBox(null)
  for (const made of [
    () => button(at, { text: 'Save' }),
    () => badge(at, { text: 'live' }),
    () => tabs(at, { items: [['a', 'A']] }),
    () => menu(at, { items: ['line'] }),
    () => field(at, { label: 'Title', control: box.el }),
    () => check(at, { label: 'Shown' }),
  ]) {
    const c = made()
    assert.equal(at.children.at(-1), c.el)
    c.set({})
    c.dispose()
    assert.equal(at.children.length, 0)
  }
})
test('a button is in one of its looks, and hears a press', () => {
  let n = 0
  for (const look of Object.keys(LOOKS))
    assert.equal(button(null, { look }).el.className, ['button', LOOKS[look]].filter(Boolean).join(' '))
  const b = button(null, { text: 'Go', look: 'dialog', tone: 'go', onPress: () => n++ })
  b.el.press()
  b.set({ on: true, disabled: true })
  assert.deepEqual(
    [n, b.el.className, b.el.disabled, b.el.textContent],
    [1, 'button button-dialog button-go button-on', true, 'Go'],
  )
  assert.throws(() => button(null, { look: 'none such' }), /no look/)
  assert.throws(() => button(null, { tone: 'none such' }), /no tone/)
})
test('tabs: a press picks and tells; set only shows', () => {
  const told = [],
    t = tabs(null, {
      items: [
        ['a', 'A'],
        ['b', 'B'],
      ],
      value: 'a',
      onPick: (id) => told.push(id),
    }),
    on = () => t.el.children.map((c) => c.attributes['aria-pressed']).join()
  t.set({ value: 'b', counts: { a: 3 } })
  assert.deepEqual([on(), told.length, t.el.textContent], ['false,true', 0, 'A 3B'])
  t.el.children[0].press()
  assert.deepEqual([on(), told], ['true,false', ['a']])
})
test('a menu tells what was picked, and asks with its answers in a row', () => {
  const told = [],
    m = menu(null, {
      items: [
        { id: 'copy', name: 'Duplicate' },
        'line',
        {
          ask: 'Delete it?',
          items: [
            { id: 'no', name: 'Keep' },
            { id: 'yes', name: 'Delete', danger: true },
          ],
        },
      ],
      at: { left: 4, top: 36 },
      onPick: (id) => told.push(id),
    })
  m.el.children[0].press()
  m.el.querySelector('.menu-danger').press()
  assert.deepEqual([told, m.el.style], [['copy', 'yes'], { left: '4px', top: '36px' }])
})
test('a field says what is wrong with what was typed', () => {
  const box = textBox(null, { value: 'x' }),
    f = field(null, { label: 'Target', control: box.el })
  f.set({ wrong: 'a number' })
  assert.deepEqual(
    [f.el.tag, f.el.textContent, box.el.className, 'aria-invalid' in box.input.attributes],
    ['label', 'Targeta number', 'field-box field-box-wrong', true],
  )
  f.set({ wrong: '' })
  assert.deepEqual([f.el.textContent, box.el.className], ['Target', 'field-box'])
})
