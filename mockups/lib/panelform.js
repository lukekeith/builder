// What a panel can be set to, as a form: its title, its size, its title bar, its Live button, and the options of the view
// in it (lib/scenes.js). A dashboard's panel settings (lib/dashboard.js) and the catalog's Configure
// (lib/catalog/configure.js) are both made of it, so what is tried in one is what is offered in the other.
//
// It is laid out as a design tool's side panel is: sections with a line between them, in each a grid two fields wide (four,
// where there is room), a field's name small over it. A choice that can be drawn is an icon, one that is shown or not is a
// checkbox, and what there is to say about a field is under its "i", not in the way.
//
//   panelSection(v, draft, on, size)   title, size, title bar, live button     draft: { title, bar: 'top'|'bottom'|'none', live }
//                                      size: the fields of its width and height, which each page has its own way with
//   optionSections(v, draft, on)       the view's options, by their `section`   draft: { config, timelines: the dashboard's other ones }
//     → elements for a .pform      on: { change(wait) — the draft was changed; show it, after so many ms · redraw() — the
//                                  form is another one now: what is offered depends on what was set }
//   section(title, fields) · field(label, control, { hint, full }) · choose({ … }) · boxed(input, mark) · input(type, value, on, placeholder)
import { select } from './select.js'
import { side } from './side.js'
import { swatch } from './swatch.js'
import { amount, offered } from './kpi.js'
import { timelineOf, spanName } from './timelines.js'

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
export const FORM_CSS = `
  .pform { --fill: #1d222b; --line: #2a303b; container-type: inline-size; color: #e8ecf2; font-size: 12px; line-height: 16px; }
  .ps { padding: 14px 16px 16px; } .ps + .ps { border-top: 1px solid var(--line); }
  .ps h4 { margin: 0 0 12px; font-size: 12px; font-weight: 600; line-height: 16px; }
  .ps-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 8px; align-items: start; }
  @container (min-width: 560px) { .ps-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .pf { display: block; min-width: 0; } .pf.full { grid-column: span 2; }
  .pf-n { display: flex; align-items: center; gap: 5px; margin: 0 0 5px; color: #8d97a8; font-size: 11px; line-height: 14px; white-space: nowrap; }
  .pf-i { flex: none; width: 12px; height: 12px; border-radius: 50%; color: #5f6a7d; cursor: help; outline: none; } .pf-i:hover, .pf-i:focus-visible { color: #e8ecf2; } .pf-i svg { display: block; }
  .pf .why { display: block; margin-top: 5px; color: #f2767a; font-size: 11px; line-height: 14px; } .pf .why:empty { display: none; }
  .pf .note { color: #8d97a8; } .pf-list { display: grid; gap: 4px; } .pf-list .pf-n { white-space: normal; }
  /* a box to type in, with a mark in it that says what it is */
  .pi { box-sizing: border-box; display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 8px; border: 1px solid transparent; border-radius: 6px; background: var(--fill); }
  .pi:hover { border-color: #3a4250; } .pi:focus-within { border-color: #338ced; } .pi.wrong { border-color: #e5484d; } .pi > span { flex: none; color: #8d97a8; }
  .pform .pi input[type] { flex: 1 1 0; min-width: 0; width: 0; height: 100%; padding: 0; border: 0; outline: 0; background: none; color: inherit; font: inherit; appearance: textfield; -moz-appearance: textfield; }
  .pform .pi input::-webkit-inner-spin-button { display: none; } .pform .pi input::placeholder { color: #6d778a; } .pform .pi input:disabled { color: #8d97a8; }
  /* a few choices side by side: one track, the chosen one set into it */
  .pform .sel { display: flex; box-sizing: border-box; width: 100%; height: 26px; border: 0; border-radius: 6px; background: var(--fill); font-size: 12px; line-height: 16px; }
  .pform .sel button { flex: 1 1 auto; min-width: 0; box-sizing: border-box; display: grid; place-content: center; padding: 0 7px; border: 1px solid transparent; border-radius: 6px; color: #8d97a8; text-align: center; }
  .pform .sel button:hover { color: #e8ecf2; } .pform .sel:not(.drop) button.on { border-color: #3f4857; background: #0b0f17; color: #fff; } .pform .sel svg { display: block; }
  /* one out of many: a box with an arrow, and the rest in a menu */
  .pform .sel.drop { border: 1px solid #333a47; background: none; } .pform .sel.drop:hover { border-color: #4a5364; } .pform .sel.drop.open { border-color: #338ced; }
  .pform .sel.drop button { display: flex; flex: 1; justify-content: space-between; border: 0; color: #e8ecf2; background: none; } .pform .sel.drop.open button { background: none; } .pform .sel.drop button span { overflow: hidden; text-overflow: ellipsis; }
  .sel-menu.fig { box-sizing: border-box; padding: 7px; border: 1px solid #2f3642; border-radius: 12px; background: #161a21; box-shadow: 0 10px 28px rgba(0, 0, 0, .55); font-size: 12px; line-height: 16px; }
  .sel-menu.fig button, .sel-menu.fig button.on { position: relative; padding: 4px 14px 4px 26px; border-radius: 6px; color: #e8ecf2; background: none; } .sel-menu.fig button:hover { background: #338ced; color: #fff; }
  .sel-menu.fig button.on::before { content: ''; position: absolute; left: 10px; top: 6px; width: 4px; height: 8px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  /* shown or not */
  .pf.tick { display: flex; align-items: center; gap: 8px; min-height: 26px; cursor: pointer; } .pf.tick .pf-n { margin: 0; color: #e8ecf2; font-size: 12px; line-height: 16px; }
  .pform input[type=checkbox] { appearance: none; -webkit-appearance: none; flex: none; position: relative; width: 16px; height: 16px; margin: 0; border: 1px solid #434c5b; border-radius: 4px; background: var(--fill); cursor: pointer; } .pform input[type=checkbox]:hover { border-color: #6d778a; } .pform input[type=checkbox]:focus-visible { outline: 2px solid #338ced; outline-offset: 1px; }
  .pform input[type=checkbox]:checked::after { content: ''; position: absolute; left: 4.5px; top: 1.5px; width: 4px; height: 7.5px; border: solid #fff; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  .pform .sw { display: flex; width: 100%; height: 26px; padding: 0 8px 0 5px; border: 1px solid transparent; border-radius: 6px; background: var(--fill); color: #e8ecf2; } .pform .sw:hover { border-color: #3a4250; } .pform .sw i { width: 16px; height: 16px; border-radius: 4px; }
  /* which side: the box, the thing in its middle, and the side it is on lit */
  .pform .side { width: 100%; height: 60px; border: 0; background: var(--fill); } .pform .side::before { content: ''; position: absolute; inset: 14px 18px; border: 1px solid #3a4250; border-radius: 5px; }
  .pform .side [data-side=top]::after, .pform .side [data-side=bottom]::after { left: calc(50% - 14px); right: auto; width: 28px; } .pform .side [data-side=left]::after, .pform .side [data-side=right]::after { top: 20px; bottom: 20px; }
  .pform .side [data-side=top]::after { top: 6px; } .pform .side [data-side=bottom]::after { bottom: 6px; } .pform .side [data-side=left]::after { left: 7px; } .pform .side [data-side=right]::after { right: 7px; }
  .pf-tip { position: fixed; z-index: 9200; box-sizing: border-box; max-width: 240px; padding: 7px 10px; border: 1px solid #333a47; border-radius: 8px; background: #161a21; color: #c3cad6; font: 11px/15px ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; pointer-events: none; }
`
const draw = (d, more = '') => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r=".9" fill="currentColor" stroke="none"/>`, slab = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="currentColor" stroke="none"/>`
/** the pictures a choice can have: named by an option's `icons` (lib/scenes.js) */
const ICONS = {
  'bar-top': draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z', slab(2.5, 2.5, 11, 3.5)), 'bar-bottom': draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z', slab(2.5, 10, 11, 3.5)), 'bar-none': draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z'),
  dots: draw('', [[3, 13], [3, 10], [6.300, 13], [6.300, 10], [6.300, 7], [9.600, 13], [9.600, 10], [13, 13], [13, 10], [13, 7], [13, 4]].map(([x, y]) => dot(x, y)).join('')), line: draw('M2 11.500l3.500-4 3 2.500L14 4'), bars: draw('', slab(2.5, 8, 2.6, 6) + slab(6.7, 4, 2.6, 10) + slab(10.9, 6, 2.6, 8)),
  grid: draw('M2.500 2.500h4v4h-4zM9.500 2.500h4v4h-4zM2.500 9.500h4v4h-4zM9.500 9.500h4v4h-4z'), row: draw('M1.500 5.500h3v5h-3zM6.500 5.500h3v5h-3zM11.500 5.500h3v5h-3z'), stack: draw('M3.500 1.500h9v3h-9zM3.500 6.500h9v3h-9zM3.500 11.500h9v3h-9z'),
  top: draw('M2 2.500h12', slab(4, 5, 2.6, 8) + slab(9.4, 5, 2.6, 5)), bottom: draw('M2 13.500h12', slab(4, 3, 2.6, 8) + slab(9.4, 6, 2.6, 5)), center: draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z', slab(5, 6.7, 6, 2.6)), corner: draw('M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z', slab(4.3, 4.3, 4, 1.8)),
}
const made = (tag, cls, ...inside) => { const el = document.createElement(tag); if (cls) el.className = cls; el.append(...inside.filter((x) => x != null)); return el }

/** the "i" by a field's name: what there is to say of it, while it is pointed at or has the focus */
function info(text) {
  const el = made('span', 'pf-i'); let tip = null
  el.tabIndex = 0; el.setAttribute('role', 'note'); el.setAttribute('aria-label', text)
  el.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="6" r="5"/><path d="M6 5.600v2.800M6 3.500v.1"/></svg>'
  const off = () => { tip?.remove(); tip = null }, on = () => {
    if (tip) return
    tip = made('div', 'pf-tip', text); document.body.append(tip)
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2 - tip.offsetWidth / 2, y = r.top - tip.offsetHeight - 6
    tip.style.left = `${Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, x))}px`; tip.style.top = `${y < 6 ? r.bottom + 6 : y}px`
    const gone = () => { if (!tip) return; if (el.isConnected) requestAnimationFrame(gone); else off() }; gone() // the form drawn again under it
  }
  el.addEventListener('pointerenter', on); el.addEventListener('focus', on); el.addEventListener('pointerleave', off); el.addEventListener('blur', off)
  el.addEventListener('click', (e) => e.preventDefault()) // not a press on the field it is in
  return el
}
const named = (label, hint) => made('span', 'pf-n', label, hint ? info(hint) : null)
export function section(title, fields) { const h = made('h4', '', title), el = made('section', 'ps', h, made('div', 'ps-grid', ...fields)); return el }
export function field(label, control, { hint = '', full = false } = {}) {
  const typed = control.matches('.pi'), el = made(typed ? 'label' : 'div', `pf${full ? ' full' : ''}`, named(label, hint), control) // a label presses the first button in it: only a box to type in has one
  if (!typed) { el.setAttribute('role', 'group'); el.setAttribute('aria-label', label) }
  return el
}
function tick(label, on, hint, pick) {
  const box = made('input'), el = made('label', 'pf tick', box, named(label, hint))
  box.type = 'checkbox'; box.checked = on; box.addEventListener('change', () => pick(box.checked))
  return el
}
export const input = (type, value, on, placeholder = '') => { const i = document.createElement('input'); i.type = type; i.value = value ?? ''; i.placeholder = placeholder; i.spellcheck = false; i.addEventListener('input', () => on(i.value)); return i }
export const boxed = (i, mark = null) => made('div', 'pi', mark ? made('span', '', mark) : null, i)
/** one out of a few, as a field: side by side where they are few and short, or else in a menu. options: [{ id, name, icon }] */
export function choose({ label, options, value, hint, pick }) {
  const drawn = options.every((o) => o.icon), said = options.reduce((n, o) => n + o.name.length, 0), longest = Math.max(...options.map((o) => o.name.length)), row = drawn || (options.length <= 3 && said <= 32)
  return field(label, select({ mode: row ? 'buttons' : 'dropdown', look: 'fig', title: drawn ? '' : label, options, value, onPick: pick }).el, { hint, full: row ? !drawn && said > 12 : longest > 16 })
}

export function panelSection(v, draft, { change, redraw }, size = []) {
  return section('Panel', [
    field('Title', boxed(input('text', draft.title, (t) => { draft.title = t; change(400) }, v.title ?? '')), { full: true }),
    ...size,
    choose({ label: 'Title bar', options: [['top', 'top'], ['bottom', 'bottom'], ['none', 'none']].map(([id, name]) => ({ id, name, icon: ICONS[`bar-${id}`] })), value: draft.bar, pick: (to) => { draft.bar = to; redraw() },
      hint: draft.bar === 'none' ? 'None: there is no settings button on the panel either. Double-click the panel to open these settings again.' : 'In a strip of its own at the top or the bottom of the panel, or none, for a thin strip such as the timeline.' }),
    ...(draft.bar !== 'none' || v.live ? [field('Live button', tick('Shown', draft.live, '', (on) => { draft.live = on; change() }), { hint: 'Lit while the panel shows what is happening now; pressing it goes back to now.' })] : []),
  ])
}

/** a choice of shown or hidden, on or off */
const yesNo = (o) => o.type === 'choice' && o.values.length === 2 && ['shown/hidden', 'on/off'].includes((o.names ?? o.values).join('/'))
export function optionSections(v, draft, { change, redraw }) {
  const all = v.options ?? [], leads = new Set(all.flatMap((o) => [...Object.keys(o.when ?? {}), ...(o.of ? [o.of] : [])])), groups = new Map() // leads: options others depend on: the form is drawn again when one is set
  const set = (o, to, wait) => { draft.config[o.key] = to; if (leads.has(o.key) && !wait) redraw(); else change(wait) }
  const one = (o) => {
    const now = String(draft.config[o.key] ?? o.default ?? ''), hint = o.hint
    if (o.type === 'note') return field(o.title, made('div', 'note', o.says), { full: true }) // chosen on the panel itself, not here
    if (o.type === 'timelines') return others(o, now)
    if (yesNo(o)) return tick(o.title, now === String(o.values[0]), hint, (on) => set(o, o.values[on ? 0 : 1]))
    if (o.type === 'choice') return choose({ label: o.title, options: o.values.map((id, i) => ({ id, name: o.names?.[i] ?? id, icon: ICONS[o.icons?.[i]] })), value: now, hint, pick: (to) => set(o, to) })
    if (o.type === 'color') return field(o.title, swatch({ value: now, title: o.title, onPick: (to) => set(o, to) }).el, { hint })
    if (o.type === 'side') return field(o.title, side({ value: now, title: o.title, onPick: (to) => set(o, to) }).el, { hint })
    if (o.type === 'amount') { // held to what it can be: anything else is said to be wrong and not taken
      const why = made('span', 'why'), box = boxed(input('text', now, (t) => { const got = amount(t); box.classList.toggle('wrong', !got.ok); box.querySelector('input').toggleAttribute('aria-invalid', !got.ok); why.textContent = got.why ?? ''; if (got.ok) set(o, t.trim(), 500) }, 'such as 3M')), f = field(o.title, box, { hint, full: true })
      f.append(why); return f
    }
    const number = o.type === 'number'
    return field(o.title, boxed(input(number ? 'number' : 'text', now, (t) => set(o, t.trim(), 500), number ? String(o.default ?? '') : (/such as (\S+)/.exec(hint ?? '')?.[0].replace(/,$/, '') ?? ''))), { hint, full: o.title.length > 24 })
  }
  /** the other timelines of the dashboard: a shorter one can be shown on this one; of a longer one it is said that this is shown there */
  const others = (o, now) => {
    const self = timelineOf('', { params: draft.config }), left = now.split(',').filter(Boolean), list = [...(draft.timelines ?? [])].sort((a, b) => b.home - a.home), rows = made('div', 'pf-list')
    const say = (t) => (t.title ? `${t.title} · ${spanName(t.home)}` : `The last ${spanName(t.home)}`)
    for (const t of list) rows.append(t.home < self.home ? tick(say(t), !left.includes(t.id), '', (on) => set(o, [...left.filter((x) => x !== t.id && list.some((y) => y.id === x)), ...(on ? [] : [t.id])].join(',')))
      : made('div', 'note', `${say(t)}: ${t.home > self.home ? 'longer than this one, so this can be shown there' : 'as long as this one'}`))
    if (!list.length) rows.append(made('div', 'note', draft.timelines ? 'This is the only timeline on the dashboard. Add another that shows less time and it can be shown, and moved, on this one.' : 'On a dashboard, the shorter timelines beside this one are listed here.'))
    return field(o.title, rows, { full: true })
  }
  for (const o of all) if (offered(o, draft.config, all)) { const k = o.section ?? 'Options'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(one(o)) }
  return [...groups].map(([title, fields]) => section(title, fields))
}
