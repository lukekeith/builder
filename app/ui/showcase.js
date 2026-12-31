// Every component, in every state it can be in: what the catalog's Components tab shows (pages/catalog/components.js).
//   SHOWCASE   { <component>: { group, about, states: [{ name, note, high, wide, draw(into, panel) }] } }
//     name where a component has LOOKS, a state is named after the look it is in: '<look>', or '<look> · <what else>'
//     high     it floats over a page, or fills one: its box is one · wide: it has a row to itself
//     draw     puts it in its box and gives back what it made, to be disposed · panel: as much of one as a tip asks for
import { INK } from '../lib/palette.js'
import { h } from './el.js'
import { GEAR, RESET } from './icons.js'
import { canvas } from './chart/canvas/canvas.js'
import { legend } from './chart/legend/legend.js'
import { sparkline } from './chart/sparkline/sparkline.js'
import { tag } from './chart/tag.js'
import { dialog } from './layout/dialog/dialog.js'
import { floatbar } from './layout/floatbar/floatbar.js'
import { outline } from './layout/outline/outline.js'
import { panelframe } from './layout/panelframe/panelframe.js'
import { scrollView } from './layout/scrollview/scrollview.js'
import { split } from './layout/split/split.js'
import { titlebar } from './layout/titlebar/titlebar.js'
import { badge } from './primitive/badge/badge.js'
import { button } from './primitive/button/button.js'
import { check, field, textBox } from './primitive/field/field.js'
import { menu } from './primitive/menu/menu.js'
import { select } from './primitive/select/select.js'
import { side } from './primitive/side/side.js'
import { swatch } from './primitive/swatch/swatch.js'
import { tabs } from './primitive/tabs/tabs.js'
import { hoverTip, tipNote } from './primitive/tip/tip.js'
import { bucketsOf } from '../lib/buckets.js'

const pad = (text) =>
  h('div', { style: 'position:absolute;inset:0;display:grid;place-content:center;color:var(--dim)' }, text)
const buttons = (into, look, more) =>
  [{ text: 'Plain' }, { text: 'On', on: true }, { text: 'Disabled', disabled: true }, ...more].map((p) =>
    button(into, { look, ...p }),
  )
const ONE = [
    ['day', 'Day'],
    ['week', 'Week'],
    ['month', 'Month'],
  ],
  NAMES = ONE.map(([id, name]) => ({ id, name }))
const ITEMS = [
  { id: 'open', name: 'Open', on: true },
  { id: 'copy', name: 'Duplicate' },
  { id: 'move', name: 'Move', disabled: true },
  'line',
  { id: 'gone', name: 'Delete…', danger: true },
]
const WEEK = [3, 5, 4, 8, 6, 9, 7],
  BASE = { v: 5, name: 'average' },
  days = { ...bucketsOf(7), show: String }
/** a chart in a box of its own: it is as big as what it is in */
const spark = (props) => (into) => {
  const box = h('div', { style: 'display:grid;width:100%;height:96px;color:var(--blue)' })
  into.append(box)
  return sparkline(box, { xs: WEEK, f: days, show: String, ...props })
}
const inBox = (into, name, control, more = {}) => {
  const f = field(into, { label: name, control: control.el, ...more })
  f.el.style.width = '100%'
  return [f, control]
}
const barred = (props, set) => (into) => {
  const b = titlebar(into, { title: 'Tokens', ...props })
  b.el.style.cssText = 'position:relative;width:100%'
  if (set) b.set(set)
  return b
}
const FIGURES = [
  ['Now', '12.4k', INK.running, 'tokens a second, over the last minute', ['now', '12k']],
  ['Today', '3.1M', null, null, ['day', '3M']],
]
const CHOICE = { title: 'period', options: ['Day', 'Week', 'Month'], on: 1, pick() {} }
/** a line and a word on it, drawn again each time its box has another size */
const drawnOn = (look) => (into) => {
  const c = canvas(into, { look }),
    draw = () => {
      const { g, w, h: tall } = c.clear()
      g.strokeStyle = INK.running
      g.beginPath()
      WEEK.forEach((v, i) => g.lineTo((i / 6) * w, tall - (v / 10) * tall))
      g.stroke()
      g.font = '11px system-ui'
      tag(g, 'a tag', 12, 20, { color: INK.text })
    },
    seen = new ResizeObserver(draw)
  seen.observe(into)
  draw()
  return [c, { dispose: () => seen.disconnect() }]
}

export const SHOWCASE = {
  badge: {
    group: 'primitive',
    about: 'A word or two about the thing it is on.',
    states: [
      { name: 'topic', draw: (into) => badge(into, { text: 'Spend' }) },
      { name: 'live', draw: (into) => badge(into, { text: 'Motion', look: 'live' }) },
    ],
  },
  button: {
    group: 'primitive',
    about: 'Something to press.',
    states: [
      {
        name: 'page',
        draw: (into) =>
          buttons(into, 'page', [
            { text: 'Go', tone: 'go' },
            { text: 'Primary', tone: 'primary' },
          ]),
      },
      { name: 'dialog', draw: (into) => buttons(into, 'dialog', [{ text: 'Go', tone: 'go' }]) },
      {
        name: 'card',
        draw: (into) =>
          buttons(into, 'card', [
            { text: 'Go', tone: 'go' },
            { text: 'Danger', tone: 'danger' },
          ]),
      },
      {
        name: 'bar',
        draw: (into) =>
          buttons(into, 'bar', [
            { icon: GEAR, text: 'With an icon' },
            { text: 'Go', tone: 'go' },
          ]),
      },
      {
        name: 'tool',
        draw: (into) => {
          const row = h('div', { style: 'display:flex' })
          into.append(row)
          return [
            { icon: RESET, title: 'reset' },
            { icon: GEAR, title: 'disabled', disabled: true },
            { text: 'Delete', tone: 'danger' },
          ].map((p) => button(row, { look: 'tool', ...p }))
        },
      },
      {
        name: 'small',
        draw: (into) =>
          buttons(into, 'small', [
            { text: 'Primary', tone: 'primary' },
            { text: 'Danger', tone: 'danger' },
          ]),
      },
      {
        name: 'page · a link',
        note: 'in a tab of its own',
        draw: (into) => button(into, { text: '↗', href: '/', title: 'the dashboard' }),
      },
    ],
  },
  field: {
    group: 'primitive',
    about: 'A name, and under it what it is set with.',
    states: [
      {
        name: 'a box to type in',
        draw: (into) => inBox(into, 'Title', textBox(null, { placeholder: 'as the view has it' })),
      },
      {
        name: 'with a mark, and something to say of it',
        draw: (into) =>
          inBox(into, 'Width', textBox(null, { type: 'number', value: '640', mark: 'W' }), { hint: 'Pixels.' }),
      },
      {
        name: 'wrong',
        draw: (into) => {
          const made = inBox(into, 'Target', textBox(null, { value: 'lots' }))
          made[0].set({ wrong: 'A number, like 3M or 40%.' })
          return made
        },
      },
      {
        name: 'round a choice',
        draw: (into) => inBox(into, 'Period', select(null, { options: NAMES, value: 'week', look: 'form' })),
      },
      {
        name: 'a check',
        draw: (into) => [
          check(into, { label: 'Shown', on: true }),
          check(into, { label: 'Not shown', hint: 'Until it is ticked.' }),
        ],
      },
    ],
  },
  menu: {
    group: 'primitive',
    about: 'What can be done with a thing, under the button that opens it.',
    states: [
      { name: 'bar', high: true, draw: (into) => menu(into, { items: ITEMS, at: { left: 16, top: 16 } }) },
      {
        name: 'card',
        high: true,
        draw: (into) =>
          menu(into, { items: ITEMS.filter((x) => x !== 'line'), look: 'card', at: { left: 16, top: 16 } }),
      },
      {
        name: 'bar · a question',
        high: true,
        draw: (into) =>
          menu(into, {
            items: [
              {
                ask: 'Delete this dashboard?',
                items: [
                  { id: 'no', name: 'Keep' },
                  { id: 'yes', name: 'Delete', danger: true },
                ],
              },
            ],
            at: { left: 16, top: 16 },
          }),
      },
    ],
  },
  select: {
    group: 'primitive',
    about: 'One choice out of a few: buttons in a row, or a dropdown and its menu.',
    states: ['page', 'bar', 'form'].flatMap((look) => [
      { name: look, draw: (into) => select(into, { options: NAMES, value: 'week', look }) },
      {
        name: `${look} · a dropdown`,
        draw: (into) => [
          select(into, { options: NAMES, value: 'week', look, mode: 'dropdown', title: 'period' }),
          select(into, { options: NAMES, look, mode: 'dropdown', title: 'Nothing chosen' }),
        ],
      },
    ]),
  },
  side: {
    group: 'primitive',
    about: 'Which side of a box something goes on, chosen on a drawing of it.',
    states: ['page', 'form'].map((look) => ({
      name: look,
      draw: (into) => ['top', 'left'].map((value) => side(into, { value, look, title: 'side' })),
    })),
  },
  swatch: {
    group: 'primitive',
    about: 'A color, chosen from the palette.',
    states: ['page', 'form'].map((look) => ({
      name: look,
      draw: (into) => ['blue', 'amber-500'].map((value) => swatch(into, { value, look, title: 'Color' })),
    })),
  },
  tabs: {
    group: 'primitive',
    about: 'A few choices side by side, one of them on.',
    states: [
      ...['track', 'line', 'row', 'pill'].map((look) => ({
        name: look,
        draw: (into) => tabs(into, { items: ONE, value: 'week', look, label: 'period' }),
      })),
      {
        name: 'track · with counts',
        draw: (into) =>
          tabs(into, { items: ONE, value: 'day', counts: { day: 4, week: 18, month: 73 }, label: 'period' }),
      },
    ],
  },
  tip: {
    group: 'primitive',
    about: 'What is said of a thing pointed at.',
    states: [
      {
        name: 'goes with the pointer',
        note: 'point at the box',
        high: true,
        draw(into, panel) {
          const tip = hoverTip(panel),
            at = pad('three things to say'),
            said = [
              '<b>The first</b><span>and more of it</span>',
              'The second',
              '<div class=tip-rows><b>3 PM</b><p><span>Tokens</span><em>12.4k</em></p><p><span>Cost</span><em>$1.20</em></p></div>',
            ]
          at.addEventListener('pointermove', (e) => {
            const b = at.getBoundingClientRect()
            tip.over(said[Math.min(2, Math.floor(((e.clientX - b.left) / b.width) * 3))], e)
          })
          at.addEventListener('pointerleave', () => tip.out())
          into.append(at)
          return { dispose: () => tip.off() }
        },
      },
      {
        name: 'over an “i”',
        note: 'point at it',
        draw: (into) => tipNote(into, { text: 'A sentence that says more than the name beside it does.' }),
      },
    ],
  },
  dialog: {
    group: 'layout',
    about: 'A box over the page, what is under it dimmed.',
    states: [
      {
        name: 'open',
        note: 'taken by its bar',
        high: true,
        draw(into) {
          const d = dialog(into, { label: 'an example' }),
            bar = h('header', { style: 'padding:10px 14px;border-bottom:1px solid var(--rule);cursor:grab' }, 'Its bar')
          d.el.style.cssText = 'left:40px;top:28px;width:220px;height:130px'
          d.el.append(bar, h('p', { style: 'margin:12px 14px;color:var(--dim)' }, 'What is in it.'))
          d.moved(bar)
          d.open()
          return d
        },
      },
      {
        name: 'shut',
        note: 'it is there, and out of sight',
        high: true,
        draw(into) {
          into.append(pad('the page'))
          const d = dialog(into, { label: 'an example' })
          d.shut()
          return d
        },
      },
    ],
  },
  floatbar: {
    group: 'layout',
    about: 'A toolbar that floats over something, dragged by its grip.',
    states: [
      {
        name: 'in use',
        high: true,
        draw(into) {
          const b = floatbar(into, {
            key: 'builder.catalog.floatbar',
            items: [
              { act: 'layout', icon: GEAR, text: 'Layout', on: true },
              'line',
              'says',
              { act: 'undo', text: 'Undo', disabled: true },
              { act: 'done', text: 'Save', tone: 'go' },
            ],
          })
          b.says('3 panels')
          return b
        },
      },
      {
        name: 'put away',
        high: true,
        draw(into) {
          into.append(pad('out of sight, its place kept'))
          const b = floatbar(into, { key: 'builder.catalog.floatbar', items: [{ act: 'layout', text: 'Layout' }] })
          b.set({ off: true })
          return b
        },
      },
    ],
  },
  outline: {
    group: 'layout',
    about: 'What is being edited: a blue line round it, everything else dark. A press on the dark leaves.',
    states: ['panel', 'page'].map((look) => ({
      name: look,
      note: look === 'page' ? 'round a dashboard, under its dialogs' : 'round one panel, over everything',
      high: true,
      draw(into) {
        const around = h('div', { style: 'position:absolute;inset:36px 40px 40px' }, pad('being edited'))
        into.append(around)
        const actions =
          look === 'page'
            ? [{ text: 'Cancel', quiet: true }, { text: 'Save' }]
            : [{ text: 'Add a KPI', title: 'add a KPI from the catalog' }]
        return outline(into, { around, look, actions })
      },
    })),
  },
  panelframe: {
    group: 'layout',
    about: 'Where one view is, on a dashboard or a grid.',
    states: [
      {
        name: 'a view under its bar',
        high: true,
        draw: (into) => framed(into, { bar: titlebar(null, { title: 'Tokens' }) }),
      },
      {
        name: 'its bar at the foot',
        high: true,
        draw: (into) => framed(into, { bar: titlebar(null, { title: 'Tokens' }), at: 'bottom' }),
      },
      { name: 'loading', high: true, draw: (into) => framed(into, {}, true) },
      { name: 'empty', high: true, draw: (into) => tall(panelframe(into, { empty: true, onChoose() {} })) },
      {
        name: 'a view there is none of',
        high: true,
        draw: (into) => tall(panelframe(into, { unknown: '99-nothing' })),
      },
    ],
  },
  scrollview: {
    group: 'layout',
    about: 'A scroll area with a scrollbar of our own.',
    states: [
      {
        name: 'more than fits',
        high: true,
        draw(into) {
          const s = scrollView(into)
          s.content.append(
            ...Array.from({ length: 24 }, (_, i) => h('p', { style: 'margin:0;padding:6px 16px' }, `line ${i + 1}`)),
          )
          return s
        },
      },
      {
        name: 'all of it fits',
        high: true,
        draw(into) {
          const s = scrollView(into)
          s.content.append(h('p', { style: 'margin:0;padding:6px 16px' }, 'one line'))
          return s
        },
      },
    ],
  },
  split: {
    group: 'layout',
    about: 'Rows and columns, with a line between each two to drag.',
    states: [
      {
        name: 'shares',
        high: true,
        draw: (into) =>
          splitUp(into, {
            split: 'row',
            sizes: [1, 2],
            parts: [{ n: 'one' }, { split: 'col', sizes: [1, 1], parts: [{ n: 'two' }, { n: 'three' }] }],
          }),
      },
      {
        name: 'one of so many pixels',
        high: true,
        draw: (into) =>
          splitUp(into, { split: 'row', sizes: [0, 1], parts: [{ n: '80 px', fixed: 80 }, { n: 'the rest' }] }),
      },
    ],
  },
  titlebar: {
    group: 'layout',
    about: 'The bar of a panel: its title, what its view can be set to, and its figures.',
    states: [
      { name: 'a title alone', wide: true, draw: barred({}) },
      {
        name: 'live, with choices, figures and settings',
        wide: true,
        draw: barred(
          { clock: 'now', gear() {} },
          { controls: [CHOICE], stats: FIGURES, tools: [{ icon: RESET, title: 'reset', run() {} }] },
        ),
      },
      { name: 'made-up data', wide: true, draw: barred({ clock: 'now' }, { sample: true }) },
      { name: 'its tags, where a view offers nothing', wide: true, draw: barred({ tags: ['a tag', 'another'] }) },
      {
        name: 'too narrow for all of it',
        draw: barred({ clock: 'now', gear() {} }, { controls: [CHOICE], stats: FIGURES }),
      },
    ],
  },
  canvas: {
    group: 'chart',
    about: 'What a chart is drawn on: as big as its box, in the screen’s own pixels.',
    states: [
      { name: 'fill', high: true, draw: drawnOn('fill') },
      {
        name: 'over',
        note: 'what is in the box already',
        high: true,
        draw(into) {
          into.append(pad('something under it'))
          return drawnOn('over')(into)
        },
      },
    ],
  },
  legend: {
    group: 'chart',
    about: 'What the colors of a chart mean.',
    states: [
      {
        name: 'every shape',
        wide: true,
        draw: (into) =>
          legend(into, {
            items: ['', 'sq', 'bar', 'ring', 'tri', 'dia', 'soft'].map((shape, i) => ({
              c: [INK.running, INK.greenLit, INK.amberSoft, INK.red, INK.violet, INK.running, INK.greenLit][i],
              shape,
              label: shape || 'a dot',
            })),
          }),
      },
    ],
  },
  sparkline: {
    group: 'chart',
    about: 'A small chart of a figure over a period.',
    states: [
      ...['area', 'line', 'dots', 'bars'].map((as) => ({ name: as, draw: spark({ as }) })),
      { name: 'its last day not over', draw: spark({ as: 'line', counted: true }) },
      { name: 'against a line', draw: spark({ as: 'line', base: BASE }) },
      {
        name: 'its two sides in colors of their own',
        draw: spark({ as: 'bars', base: BASE, sides: { above: INK.greenLit, below: INK.red } }),
      },
      { name: 'when it is', draw: spark({ axis: 'time' }) },
      { name: 'when, and how much', draw: spark({ axis: 'both' }) },
    ],
  },
}
function tall(c) {
  c.el.style.height = '100%'
  return c
}
function framed(into, props, loading = false) {
  const c = tall(panelframe(into, { view: h('div', { style: 'position:absolute;inset:0' }, pad('a view')), ...props }))
  if (!loading) c.cover.done()
  return c
}
const splitUp = (into, layout) =>
  split(into, { layout, part: (n) => h('div', { style: 'position:relative' }, pad(n.n)) })
