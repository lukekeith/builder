// What a panel can be set to, as a form: its title, its size, its title bar, its Live button, and the options of the
// view in it (lib/views.js). A dashboard's panel settings (../dashboard/settings.js) and the catalog's Configure
// (pages/catalog/configure.js) are both made of it, so what is tried in one is what is offered in the other.
//
// It is laid out as a design tool's side panel is: sections with a line between them, in each a grid two fields wide
// (four, where there is room), a field's name small over it. A choice that can be drawn is an icon, one that is shown
// or not is a checkbox, and what there is to say about a field is under its "i", not in the way.
//
//   panelSection(v, draft, on, size) title, size, title bar, live button draft: { title, bar: 'top'|'bottom'|'none',
//   live }
//                                      size: the fields of its width and height, which each page has its own way with
//   optionSections(v, draft, on) the view's options, by their `section`, but for on.without, a key:
//   draft: { config, timelines: the dashboard's other ones }
//     → elements for a .pform on: { change(wait) — the draft was changed; show it, after so many ms · redraw() — the
//                                  form is another one now: what is offered depends on what was set }
//   section(title, fields) · choose({ … })
import { check, field as fieldOf, textBox } from '../../ui/primitive/field/field.js'
import { select } from '../../ui/primitive/select/select.js'
import { side } from '../../ui/primitive/side/side.js'
import { slider } from '../../ui/primitive/slider/slider.js'
import { swatch } from '../../ui/primitive/swatch/swatch.js'
import { amount, offered } from '../../lib/kpi.js'
import { valueOf } from '../../schema/options.js'
import { timelineOf, spanName } from '../../lib/timelines.js'

const draw = (d, more = '') =>
  `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r=".9" fill="currentColor" stroke="none"/>`,
  slab = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="currentColor" stroke="none"/>`
/** the pictures a choice can have: named by an option's `icons` (lib/views.js) */
const ICONS = {
  'bar-top': draw(
    'M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z',
    slab(2.5, 2.5, 11, 3.5),
  ),
  'bar-bottom': draw(
    'M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z',
    slab(2.5, 10, 11, 3.5),
  ),
  'bar-none': draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z'),
  dots: draw(
    '',
    [
      [3, 13],
      [3, 10],
      [6.3, 13],
      [6.3, 10],
      [6.3, 7],
      [9.6, 13],
      [9.6, 10],
      [13, 13],
      [13, 10],
      [13, 7],
      [13, 4],
    ]
      .map(([x, y]) => dot(x, y))
      .join(''),
  ),
  line: draw('M2 11.500l3.500-4 3 2.500L14 4'),
  bars: draw('', slab(2.5, 8, 2.6, 6) + slab(6.7, 4, 2.6, 10) + slab(10.9, 6, 2.6, 8)),
  grid: draw('M2.500 2.500h4v4h-4zM9.500 2.500h4v4h-4zM2.500 9.500h4v4h-4zM9.500 9.500h4v4h-4z'),
  row: draw('M1.500 5.500h3v5h-3zM6.500 5.500h3v5h-3zM11.500 5.500h3v5h-3z'),
  stack: draw('M3.500 1.500h9v3h-9zM3.500 6.500h9v3h-9zM3.500 11.500h9v3h-9z'),
  top: draw('M2 2.500h12', slab(4, 5, 2.6, 8) + slab(9.4, 5, 2.6, 5)),
  bottom: draw('M2 13.500h12', slab(4, 3, 2.6, 8) + slab(9.4, 6, 2.6, 5)),
  center: draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z', slab(5, 6.7, 6, 2.6)),
  corner: draw(
    'M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z',
    slab(4.3, 4.3, 4, 1.8),
  ),
}
const made = (tag, cls, ...inside) => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  el.append(...inside.filter((x) => x != null))
  return el
}

export function section(title, fields) {
  const h = made('h4', '', title),
    el = made('section', 'ps', h, made('div', 'ps-grid', ...fields))
  return el
}
const field = (label, control, more) => fieldOf(null, { label, control, ...more }).el,
  tick = (label, on, hint, onPick) => check(null, { label, on, hint, onPick }).el
/**
 * one out of a few, as a field: side by side where they are few and short, or else in a menu. options: [{ id, name,
 * icon }]
 */
export function choose({ label, options, value, hint, pick }) {
  const drawn = options.every((o) => o.icon),
    said = options.reduce((n, o) => n + o.name.length, 0),
    longest = Math.max(...options.map((o) => o.name.length)),
    row = drawn || (options.length <= 3 && said <= 32)
  return field(
    label,
    select(null, {
      mode: row ? 'buttons' : 'dropdown',
      look: 'form',
      title: drawn ? '' : label,
      options,
      value,
      onPick: pick,
    }).el,
    { hint, full: row ? !drawn && said > 12 : longest > 16 },
  )
}

export function panelSection(v, draft, { change, redraw }, size = []) {
  return section('Panel', [
    field(
      'Title',
      textBox(null, {
        value: draft.title,
        placeholder: v.title ?? '',
        onInput: (t) => {
          draft.title = t
          change(400)
        },
      }).el,
      { full: true },
    ),
    ...size,
    choose({
      label: 'Title bar',
      options: [
        ['top', 'top'],
        ['bottom', 'bottom'],
        ['none', 'none'],
      ].map(([id, name]) => ({ id, name, icon: ICONS[`bar-${id}`] })),
      value: draft.bar,
      pick: (to) => {
        draft.bar = to
        redraw()
      },
      hint:
        draft.bar === 'none'
          ? 'None: there is no settings button on the panel either. Double-click the panel to open these settings again.'
          : 'In a strip of its own at the top or the bottom of the panel, or none, for a thin strip such as the timeline.',
    }),
    ...(draft.bar !== 'none' || v.live
      ? [
          field(
            'Live button',
            tick('Shown', draft.live, '', (on) => {
              draft.live = on
              change()
            }),
            { hint: 'Lit while the panel shows what is happening now; pressing it goes back to now.' },
          ),
        ]
      : []),
  ])
}

/** a choice of shown or hidden, on or off */
const yesNo = (o) => o.type === 'flag'
export function optionSections(v, draft, { change, redraw, without = null }) {
  const all = (v.options ?? []).filter((o) => o.key !== without),
    leads = new Set(all.flatMap((o) => [...Object.keys(o.when ?? {}), ...(o.of ? [o.of] : [])])),
    groups = new Map() // leads: options others depend on: the form is drawn again when one is set
  const set = (o, to, wait) => {
    draft.config[o.key] = to
    if (leads.has(o.key) && !wait) redraw()
    else change(wait)
  }
  const one = (o) => {
    const now = String(draft.config[o.key] ?? o.default ?? ''),
      hint = o.hint
    // chosen on the panel itself, not here
    if (o.type === 'note') return field(o.title, made('div', 'ps-note', o.says), { full: true })
    if (o.type === 'timelines') return others(o, now)
    if (yesNo(o)) return tick(o.title, now === String(o.values[0]), hint, (on) => set(o, o.values[on ? 0 : 1]))
    if (o.type === 'choice')
      return choose({
        label: o.title,
        options: o.values.map((id, i) => ({ id, name: o.names?.[i] ?? id, icon: ICONS[o.icons?.[i]] })),
        value: now,
        hint,
        pick: (to) => set(o, to),
      })
    if (o.type === 'color')
      return field(o.title, swatch(null, { look: 'form', value: now, title: o.title, onPick: (to) => set(o, to) }).el, {
        hint,
      })
    if (o.type === 'side')
      return field(o.title, side(null, { look: 'form', value: now, title: o.title, onPick: (to) => set(o, to) }).el, {
        hint,
      })
    if (o.type === 'amount') {
      // held to what it can be: anything else is said to be wrong and not taken
      const box = textBox(null, {
          value: now,
          placeholder: 'such as 3M',
          onInput: (t) => {
            const got = amount(t)
            f.set({ wrong: got.ok ? '' : (got.why ?? '') })
            if (got.ok) set(o, t.trim(), 500)
          },
        }),
        f = fieldOf(null, { label: o.title, control: box.el, hint, full: true })
      return f.el
    }
    if (o.slider)
      return field(
        o.title,
        slider(null, {
          look: 'form',
          value: valueOf(o, now),
          min: o.min,
          max: o.max,
          title: o.title,
          said: (n) => o.said?.[n - o.min] ?? String(n),
          onInput: (n) => set(o, String(n), 16),
        }).el,
        { hint, full: true },
      )
    const number = o.type === 'number'
    return field(
      o.title,
      textBox(null, {
        type: number ? 'number' : 'text',
        value: now,
        placeholder: number ? String(o.default ?? '') : (/such as (\S+)/.exec(hint ?? '')?.[0].replace(/,$/, '') ?? ''),
        onInput: (t) => set(o, t.trim(), 500),
      }).el,
      { hint, full: o.title.length > 24 },
    )
  }
  /**
   * the other timelines of the dashboard: a shorter one can be shown on this one; of a longer one it is said that this
   * is shown there
   */
  const others = (o, now) => {
    const self = timelineOf('', { params: draft.config }),
      left = now.split(',').filter(Boolean),
      list = [...(draft.timelines ?? [])].sort((a, b) => b.home - a.home),
      rows = made('div', 'ps-list')
    const say = (t) => (t.title ? `${t.title} · ${spanName(t.home)}` : `The last ${spanName(t.home)}`)
    for (const t of list)
      rows.append(
        t.home < self.home
          ? tick(say(t), !left.includes(t.id), '', (on) =>
              set(
                o,
                [...left.filter((x) => x !== t.id && list.some((y) => y.id === x)), ...(on ? [] : [t.id])].join(','),
              ),
            )
          : made(
              'div',
              'ps-note',
              `${say(t)}: ${t.home > self.home ? 'longer than this one, so this can be shown there' : 'as long as this one'}`,
            ),
      )
    if (!list.length)
      rows.append(
        made(
          'div',
          'ps-note',
          draft.timelines
            ? 'This is the only timeline on the dashboard. Add another that shows less time and it can be shown, and moved, on this one.'
            : 'On a dashboard, the shorter timelines beside this one are listed here.',
        ),
      )
    return field(o.title, rows, { full: true })
  }
  for (const o of all)
    if (offered(o, draft.config, all)) {
      const k = o.section ?? 'Options'
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push(one(o))
    }
  return [...groups].map(([title, fields]) => section(title, fields))
}
