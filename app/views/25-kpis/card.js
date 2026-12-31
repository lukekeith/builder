// The editor of one KPI on the panel: how big it is and which layout it has, or every lever of it, with the tile itself
// showing each choice as it is made.
//   card(panel, anchor, k, { change, swap, remove, cancel, closed, preview, css, range }) → close()
//     k the tile, changed in place, and change() told · swap(), remove() and cancel() — put it back as it was — are the
//     panel's
//     closed(true) it was cancelled · preview(tile) → its HTML, and css() what it is drawn with ·
//                    range(k) → the period's { lo, avg, hi }
import { entered, ENTRY, fmt } from '../../lib/kpi.js'
import { byId } from '../../schema/kpi.js'
import { FIRST, palette, steer } from '../../lib/palette.js'
import { goodOf } from '../../schema/tiles.js'
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { tabs } from '../../ui/primitive/tabs/tabs.js'
import { FOR, LAYOUTS, layoutOf, offered, SIZES } from './layouts.js'
import { GRIP, mark, motion } from './marks.js'
import { open } from './over.js'

const ICON = (d) =>
  `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const TRASH = ICON('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.500 7M10 11v5M14 11v5"/>'),
  SWAP = ICON('<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>')
// how a tile's chart is drawn: the line with a solid wash under it, the line alone, the line over a field of dots, bars
// — or no chart
const CHARTS = [
  ['area', 'Solid'],
  ['line', 'Line'],
  ['dots', 'Dots'],
  ['bars', 'Bars'],
  ['none', 'None'],
]
const BASES = [
  ['none', 'None', 'no line across the chart'],
  ['avg', 'Average', 'a dotted line at the average of the period shown'],
  ['prev', 'Previous', 'a dotted line at the average of the period before'],
  ['target', 'Target', 'a dotted line at a figure of your own: what the KPI is meant to reach'],
]
const TINTS = [
  ['change', 'By change', 'one colour: how the figure changed against the period before'],
  ['split', 'By baseline', 'two colours about its dotted line: green on the good side, amber or red on the other'],
  ['neutral', 'Neutral', 'grey, whatever the figure does'],
  ['custom', 'Custom', 'a colour of your own'],
]
const POLES = [
  ['none', 'None', 'more or less of it is neither good nor bad: never green or red'],
  ['up', 'Higher is better', 'up is green, down is amber or red'],
  ['down', 'Lower is better', 'down is green, up is amber or red'],
]
const tintOf = (k) =>
  goodOf(k) === 'none' && (k.split || !k.tint)
    ? 'neutral'
    : k.split
      ? 'split'
      : k.tint === 'neutral'
        ? 'neutral'
        : k.tint
          ? 'custom'
          : 'change'
const AXES = [
  ['none', 'None', 'the chart alone'],
  ['time', 'Time', 'when the chart starts, its middle and its end'],
  ['both', 'Time + values', 'the same, with its highest and lowest values'],
]

export function card(panel, anchor, k, { change, swap, remove, cancel, closed, preview, css, range }) {
  const c = byId[k.id],
    unit = c.plain ? 'ratio' : c.unit,
    entry = ENTRY[unit] ?? ENTRY.ratio,
    el = h('div', { class: 'ke card', role: 'dialog', 'aria-label': `${c.title}: how it is shown` })
  const near = (v) => (v == null ? null : (entered(unit, String(+v.toFixed(ENTRY[unit]?.dp ?? 2))).v ?? null))
  // Custom again is the colour it was
  const last = { accent: k.accent ?? FIRST, tint: k.tint && k.tint !== 'neutral' ? k.tint : FIRST }
  let tab = 'layout',
    // which side of it is open: the layouts to pick from, or every lever · what is wrong with the target as typed
    bad = ''
  const did = (set) => {
    set()
    change()
    draw()
    place()
  } // the tile first: the pictures are drawn at the size it now is

  const picture = (props, ...inside) =>
    h('button', { type: 'button', ...props, class: `ke-choice${props.on ? ' on' : ''}`, on: null }, ...inside)
  const pick = (items, value, set, more) =>
    tabs(null, { look: 'row', items, value, onPick: (v) => did(() => set(v)), ...more })
  const shown = (key) =>
    pick(
      [
        ['1', 'Show'],
        ['0', 'Hide'],
      ],
      k[key] !== false ? '1' : '0',
      (v) => {
        k[key] = v === '1'
      },
    )
  const row = (name, says, ...how) =>
    h(
      'div',
      { class: 'row' },
      h('div', { class: 'what' }, h('h5', {}, name), h('p', {}, says)),
      h('div', { class: 'how' }, ...how.map((x) => x?.el ?? x)),
    )
  /** the colours of `key`, one of them picked: drawn again, the keyboard is where it was */
  const colours = (key) => {
    const at = h('div', { html: palette(key, k[key]) }).firstChild
    at.addEventListener('click', (e) => {
      const col = e.target.closest('button')?.dataset.col
      if (!col) return
      did(() => {
        k[key] = last[key] = col
      })
      el.querySelector(`[data-pal=${key}][data-col=${col}]`)?.focus({ preventScroll: true })
    })
    return at
  }
  /**
   * a target of the user's own: three to start from — the period's lowest, its average, its highest — or any figure the
   * KPI's unit allows, held to it as it is typed
   */
  function target() {
    const r = range?.(k) ?? {},
      picks = /** @type {[string, number][]} */ ([
        ['Low', near(r.lo)],
        ['Average', near(r.avg)],
        ['High', near(r.hi)],
      ]).filter(([, v]) => v != null)
    const from = pick(
      picks.map(([name, v]) => [String(v), name, `the period's ${name.toLowerCase()}`]),
      k.target == null ? null : String(k.target),
      (v) => {
        k.target = +v
        bad = ''
      },
      { counts: Object.fromEntries(picks.map(([, v]) => [String(v), c.plain ? String(v) : fmt(c.unit, v)])) },
    )
    const says = h('span', { id: 'ke-tgt-says', class: bad ? 'err' : '' }, bad || entry.says),
      own = h('input', {
        inputmode: 'decimal',
        autocomplete: 'off',
        value: String(k.target ?? ''),
        'aria-invalid': String(!!bad),
        'aria-describedby': 'ke-tgt-says',
      })
    // only what its unit allows is taken — anything else is refused where it is typed, and the target stays what it was
    own.addEventListener('input', () => {
      const got = entered(unit, own.value)
      bad = got.ok ? '' : got.why
      own.setAttribute('aria-invalid', String(!got.ok))
      says.textContent = bad || entry.says
      says.classList.toggle('err', !got.ok)
      if (got.ok) {
        k.target = got.v
        change()
        from.set({ value: String(got.v) })
      }
    })
    own.addEventListener('focusout', () => {
      if (bad) {
        bad = ''
        draw()
        place()
      }
    }) // left wrong, it goes back to the target in force
    return h(
      'div',
      { class: 'tgt' },
      h('h5', {}, `Target${c.how === 'sum' && !c.motion ? ', a day' : ''}`),
      from.el,
      h('label', { class: 'own' }, 'Custom', own, says),
    )
  }
  // each of what a lever sets, where it is more than the one thing
  const SET = {
    chart(v) {
      k.spark = v !== 'none'
      if (k.spark) k.chart = v
    },
    base(v) {
      k.base = v
      if (v === 'none') k.split = false
      bad = ''
      if (v === 'target' && k.target == null) {
        const r = range?.(k)
        k.target = (r && near(r.avg)) ?? 0
      }
    }, // a target starts at the average
    good(v) {
      k.good = v === c.good ? null : v
      if (goodOf(k) === 'none') k.split = false
      else if (k.tint === 'neutral') k.tint = null
    }, // given a good side, it shows it
    tint(v) {
      k.split = v === 'split'
      k.tint = v === 'neutral' ? v : v === 'custom' ? last.tint : null
      if (k.split && (k.base ?? 'none') === 'none') k.base = 'avg'
    }, // two colours need a line to be either side of
    layout(l) {
      Object.assign(k, l.set)
      if (k.split) k.tint = null
    }, // a layout of two colours is in those
    size(v) {
      k.as = v
      if (!layoutOf(k)) Object.assign(k, offered(k)[0].set)
    }, // a layout this size does not offer gives way to the size's usual one
  }
  /** every lever, a row each: what it is and does on the left, its choices on the right */
  function levers() {
    const small = k.as === 'compact',
      charts = small ? CHARTS.filter(([v]) => v === 'none' || v === 'line' || v === 'bars') : CHARTS,
      chart = k.spark === false || (small && k.chart !== 'line' && k.chart !== 'bars') ? 'none' : (k.chart ?? 'area'),
      drawn = chart !== 'none',
      tint = tintOf(k),
      plain = goodOf(k) === 'none'
    return h(
      'div',
      { class: 'cust' },
      row(
        'Accent',
        'A line along the top of the KPI, and the colour of its name',
        pick(
          [
            ['neutral', 'Neutral', 'no accent'],
            ['custom', 'Custom', 'a colour of your own'],
          ],
          k.accent ? 'custom' : 'neutral',
          (v) => {
            k.accent = v === 'custom' ? last.accent : null
          },
        ),
        k.accent ? colours('accent') : null,
      ),
      row(
        'Polarity',
        'Whether more of it is good, bad or neither',
        pick(
          POLES.map(([v, t, says]) => [v, t, `${says}${v === c.good ? ' (usual for this KPI)' : ''}`]),
          goodOf(k),
          SET.good,
        ),
      ),
      row(
        'Chart style',
        'How the period is drawn under the figure',
        h(
          'div',
          { class: 'charts' },
          ...charts.map(([v, t]) =>
            picture(
              { on: chart === v, onclick: () => did(() => SET.chart(v)) },
              h('span', { class: 'pc', 'data-pc': v === 'none' ? null : v }, v === 'none' ? h('i') : null),
              t,
            ),
          ),
        ),
      ),
      drawn
        ? row(
            'Chart colour',
            plain ? 'What colours the chart. With a polarity it can also show good and bad' : 'What colours the chart',
            pick(
              TINTS.filter(([v]) => (plain ? v === 'neutral' || v === 'custom' : !small || v !== 'split')),
              tint,
              SET.tint,
            ),
            tint === 'custom' ? colours('tint') : null,
          )
        : null,
      drawn && !small
        ? row(
            'Baseline',
            'A dotted line across the chart to compare with',
            pick(BASES, k.base ?? 'none', SET.base),
            k.base === 'target' ? target() : null,
          )
        : null,
      drawn && !small
        ? row(
            'Axis labels',
            'Dates under the chart, and its highest and lowest values',
            pick(AXES, k.axis ?? 'none', (v) => {
              k.axis = v
            }),
          )
        : null,
      small
        ? null
        : row(
            'KPI details',
            'What it measures and what it was before, written in the KPI',
            pick(
              [
                ['0', 'Hide'],
                ['1', 'Show'],
              ],
              k.details ? '1' : '0',
              (v) => {
                k.details = v === '1'
              },
            ),
          ),
      row('Change', 'How much it moved against the period before', shown('change')),
      small ? null : row('Subtitle', 'The line of small text under the figure', shown('sub')),
    )
  }
  /** how big it is — the sizes pictured in a row of the grid — and how it is drawn */
  const styles = () => [
    h(
      'div',
      {},
      h('h5', {}, 'Size'),
      h(
        'div',
        { class: 'size' },
        ...SIZES.map(([v, name, says, share]) =>
          picture(
            { on: k.as === v, title: says, onclick: () => did(() => SET.size(v)) },
            mark(`<svg viewBox="0 0 64 48" aria-hidden="true">${share}</svg>`),
            h('span', {}, name),
          ),
        ),
      ),
    ),
    h(
      'div',
      {},
      h('h5', {}, 'Layout'),
      h(
        'div',
        { class: 'lay', style: `--cols:${FOR[k.as].cols}` },
        ...offered(k).map((l) =>
          picture(
            {
              on: l.id === layoutOf(k),
              title: `${l.name}: ${l.says}`,
              'aria-label': l.name,
              onclick: () => did(() => SET.layout(l)),
            },
            preview ? h('span', { class: 'pv', 'data-pv': l.id }) : h('span', {}, l.name),
          ),
        ),
      ),
    ),
  ]
  const act = (more) => button(null, { look: 'card', ...more }).el
  const away = (then) => () => {
    close()
    then()
  }
  function draw() {
    const list = () => el.querySelector('.lay, .cust'),
      was = list()?.className,
      at = list()?.scrollTop ?? 0
    const kept = [
      el.querySelector('.grab') ??
        h(
          'div',
          { class: 'grab', title: 'drag to move this editor' },
          h('h4', { html: GRIP }, c.title),
          h('p', {}, c.about),
        ),
    ]
    if (c.motion && !kept[0].querySelector('.badge')) kept[0].firstChild.append(motion())
    el.replaceChildren(
      ...kept,
      tabs(null, {
        look: 'line',
        paged: true,
        items: [
          ['layout', 'Style'],
          ['custom', 'Customize'],
        ],
        value: tab,
        onPick: (v) => {
          tab = v
          draw()
          place()
        },
      }).el,
      ...(tab === 'layout' ? styles() : [levers()]),
      h(
        'div',
        { class: 'foot' },
        h(
          'span',
          { class: 'ke-icons' },
          act({
            icon: TRASH,
            tone: 'danger',
            title: 'take this KPI off the panel',
            label: 'remove this KPI',
            onPress: away(remove),
          }),
          act({
            icon: SWAP,
            title: 'swap it for another KPI, drawn the same way',
            label: 'swap for another KPI',
            onPress: away(swap),
          }),
        ),
        h('i'),
        act({ text: 'Cancel', title: 'put it back as it was (Esc)', onPress: () => undo() }),
        act({ text: 'Done', tone: 'go', title: 'keep the changes (or click anywhere off it)', onPress: () => close() }),
      ),
    )
    if (el.isConnected) pictures()
    const l = list()
    if (l && l.className === was) l.scrollTop = at // the list stays where it was scrolled to
  }

  // ── the pictures: each is the KPI's own tile, drawn at a readable size and shown small (zoom), in a shadow root, so
  // the view's styles for a tile come with it and nothing of the page's reaches it ──
  const inside = (host, styles, html) => {
    host.attachShadow({ mode: 'open' }).innerHTML =
      `<style>${css()} ${styles}</style><div class="fit v-25-kpis">${html}</div>`
  }
  /** a chart style's: that chart of the KPI's own figures, with nothing else of the tile */
  function charts() {
    for (const host of el.querySelectorAll('.pc[data-pc]')) {
      const z = 0.34
      inside(
        host,
        `:host { display: block; } .fit { zoom: ${z}; width: ${host.clientWidth / z}px; height: ${host.clientHeight / z}px; pointer-events: none; } .fit .kt { width: 100%; height: 100%; box-shadow: none; background: none; } .fit .kt .in { padding: 10px; } .fit .kt .in > :not(.sparkline) { display: none; } .fit .kt .sparkline { display: flex; margin: 0; } .fit .sparkline path[stroke] { stroke-width: 4px; } .fit .sparkline .dots { background: radial-gradient(circle, currentColor 0 2.6px, transparent 3.2px) 0 100% / 12px 12px; opacity: 1; }`,
        preview({
          ...k,
          as: 'standard',
          spark: true,
          chart: host.dataset.pc,
          base: 'none',
          axis: 'none',
          details: false,
          split: false,
          accent: null,
        }),
      )
    }
  }
  function pictures() {
    if (!preview) return
    charts()
    const lay = el.querySelector('.lay')
    if (!lay) return
    // at the tile's own size on the panel, so each picture is exactly what picking it gives — the same wrapping, the
    // same room for its chart — only smaller. Every size's are one height, so md and lg read as tiles of the same row:
    // the scale comes from the height, and each is drawn as wide as its cell comes to at that scale. The one-line size
    // is shown larger than life, two across, so it can be read
    const at = anchor()?.getBoundingClientRect(),
      whole = at?.width > 8 && at.height > 8 ? at.height : FOR[k.as].h,
      TH = 96,
      small = k.as === 'compact',
      z = small ? 1.5 : Math.min(1, TH / whole),
      high = small ? TH / z : whole
    for (const host of el.querySelectorAll('.pv')) {
      inside(
        host,
        `:host { display: block; overflow: hidden; pointer-events: none; text-align: left; text-transform: none; letter-spacing: normal; font: 12px/16px system-ui, sans-serif; } .fit { zoom: ${z}; width: ${host.clientWidth / z}px; height: ${high}px; } .fit .kt { width: 100%; height: 100%; box-shadow: none; }`,
        preview({ ...k, ...LAYOUTS.find((x) => x.id === host.dataset.pv).set }),
      )
    }
  }

  draw()
  let undone = false
  const undo = () => {
    undone = true
    close()
    cancel?.()
  }
  const { close, place } = open(panel, anchor, el, () => closed?.(undone), true, true, undo)
  pictures()
  el.querySelector('.lay .on')?.scrollIntoView({ block: 'nearest' })
  el.addEventListener('keydown', steer)
  return close
}
