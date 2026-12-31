// The bar over the stage. On the left, what is shown and how: the view's name, Full screen, Grid or Configure. On the right, what
// can be done with it: the meter, its docs, its own page, and Approve, the one button in the primary colour. Under
// it, its examples and what can be set on it — the same options a panel's settings have (lib/scenes.js).
//   topBar({ meter, onSet, onApprove }) → { el, show(state, docs, { sample }), actions(list) }
//     onSet(change)            something was chosen: { mode, docs, params, size }
import { h } from '../../ui/el.js'
import { select } from '../../ui/primitive/select/select.js'
import { side } from '../../ui/primitive/side/side.js'
import { swatch } from '../../ui/primitive/swatch/swatch.js'
import { tabs } from '../../ui/primitive/tabs/tabs.js'
import { amount, offered } from '../kpi.js'
import { SCENES } from '../scenes.js'
import { GRIDS } from '../grids.js'
import { domainOf } from '../../stores/root.js'
import { exampleOf, panelOf, withParam } from './state.js'
import { shutOutside } from './ui.js'

const approvals = domainOf(window).approvals

/** Approve, or Approved: taking it back says where the view is in use first */
function approval(onChange) {
  const el = h('div', { class: 'top-ok' }), btn = h('button', { class: 'btn' })
  let scene = null, off = null
  const shut = () => { off?.(); off = null; el.querySelector('.pop')?.remove() }
  const pop = (text, ...buttons) => { shut(); el.append(h('div', { class: 'pop', role: 'dialog', 'aria-label': 'approval' }, h('p', {}, text), h('div', {}, ...buttons, h('button', { class: 'btn', onclick: shut }, buttons.length ? 'Cancel' : 'Close')))); off = shutOutside(el, shut) }
  const draw = () => { btn.textContent = scene.approved ? '✓ Approved' : 'Approve'; btn.classList.toggle('on', !!scene.approved); btn.classList.toggle('primary', !scene.approved); btn.title = scene.approved ? 'dashboards can use this view · press to take it back' : 'let dashboards use this view' }
  async function set(to) {
    btn.disabled = true
    const r = await approvals.set(scene.id, to), said = r.body
    btn.disabled = false
    if (!r.ok) return pop(r.status === 404 ? 'Approving a view needs the monitor started for development: npm run dev:all.' : `Not saved: ${said?.error ?? 'the monitor did not answer'}.`)
    scene.approved = to; shut(); draw(); onChange()
  }
  btn.addEventListener('click', async () => {
    if (el.querySelector('.pop')) return shut()
    if (!scene.approved) return set(true)
    const mine = scene, r = await approvals.of(scene.id), d = r.ok ? r.body : null
    if (mine !== scene) return
    if (!d) return pop(r.status === 404 ? 'Changing an approval needs the monitor started for development: npm run dev:all.' : 'The monitor did not answer.')
    if (!d.panels) return set(false)
    const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
    pop(`${scene.title} is on ${n(d.panels, 'panel')} across ${n(d.dashboards, 'dashboard')}. ${d.panels === 1 ? 'It stays as it is' : 'They stay as they are'}, but no new panel can use it.`, h('button', { class: 'btn go', onclick: () => set(false) }, 'Take approval back'))
  })
  el.append(btn)
  return { el, show(s) { if (s !== scene) shut(); scene = s; draw() } }
}

export function topBar({ meter, onSet, onApprove }) {
  const el = h('header', { class: 'top' }), name = h('h2'), ok = approval(onApprove), acts = h('div', { style: 'display:flex;gap:8px;flex:none' })
  const mode = tabs(null, { items: [['full', 'Full screen'], ['grid', 'Grid'], ['configure', 'Configure']], value: 'full', label: 'how it is shown', onPick: (to) => onSet({ mode: to, size: null }) })
  const docsBtn = h('button', { class: 'btn', title: 'what it is for, examples, code and the data it needs', onclick: () => onSet({ docs: !state.docs }) }, 'Docs'), open = h('a', { class: 'btn', target: '_blank', title: 'open the view in a page of its own' }, '↗')
  const sets = h('div', { class: 'top-row' }), row = h('div', { class: 'top-sets' }), opts = h('div', { class: 'top-opts' }), more = h('div', { class: 'top-more', hidden: true }), moreBtn = h('button', { class: 'btn' }, 'Options'), reset = h('button', { class: 'btn', title: 'back to the view\'s own defaults', onclick: () => onSet({ params: {}, panel: {}, preset: null }) }, 'Reset')
  el.append(h('div', { class: 'top-row' }, name, mode.el, h('span', { class: 'sp' }), meter.el, docsBtn, open, ok.el), sets)
  sets.append(row, acts)
  let state = null, drawn = '', need = 0, off = null
  const shutMore = () => { off?.(); off = null; opts.hidden = !more.hidden; moreBtn.classList.remove('on') }
  moreBtn.addEventListener('click', () => { if (off) return shutMore(); opts.hidden = false; moreBtn.classList.add('on'); off = shutOutside(more, shutMore) })
  // with no room for them side by side, the options go behind one button
  const fold = () => {
    const tight = need > row.clientWidth
    if (tight === !more.hidden) return
    if (off) shutMore()
    more.hidden = !tight; opts.hidden = tight
    if (tight) more.append(opts); else row.insertBefore(opts, more)
  }
  new ResizeObserver(fold).observe(row)
  const labelled = (text, control, title) => h('label', { title }, text, control)
  function control(scene, o) {
    const now = String(state.params[o.key] ?? o.default ?? ''), set = (v) => onSet({ params: withParam(scene, state.params, o.key, v) })
    if (o.type === 'choice' || o.type === 'flag') return labelled(o.title, select(null, { mode: o.values.length > 3 ? 'dropdown' : 'buttons', title: o.title, options: o.values.map((id, i) => ({ id, name: o.names?.[i] ?? id })), value: now, onPick: set }).el, o.hint)
    if (o.type === 'side') {
      const box = side(null, { value: now, title: o.title, onPick: set }).el
      box.dataset.key = o.key
      return labelled(o.title, box, o.hint)
    }
    if (o.type === 'color') return labelled(o.title, swatch(null, { value: now, title: o.title, onPick: set }).el, o.hint)
    const i = h('input', { type: o.type === 'number' ? 'number' : 'text', value: now, placeholder: 'default' })
    const wrong = () => (o.type === 'amount' ? amount(i.value).why ?? '' : '')
    i.addEventListener('input', () => { i.toggleAttribute('aria-invalid', !!wrong()); i.title = wrong() })
    i.addEventListener('change', () => { if (!wrong()) set(i.value.trim()) })
    return labelled(o.title, i, o.hint)
  }
  return {
    el,
    actions(list) { acts.replaceChildren(...list.map((a) => h('button', { class: `btn${a.on ? ' on' : ''}`, title: a.title, onclick: a.run }, a.name))) },
    show(s, docs, { sample, own = [] }) {
      state = s
      const viz = s.tab === 'viz', scene = viz ? SCENES.find((x) => x.id === s.id) : null
      name.textContent = viz ? scene.title : GRIDS.find((g) => g.id === s.id).title
      for (const x of [ok.el, mode.el, docsBtn]) x.hidden = !viz
      open.href = (viz ? `view.html?${new URLSearchParams({ m: s.id, ...s.params })}` : `grid.html?g=${s.id}`) + (sample ? '&sample' : '')
      if (!viz) { sets.hidden = true; return }
      ok.show(scene); mode.set({ value: s.mode }); docsBtn.classList.toggle('on', s.docs)
      const mine = s.mode === 'configure', set = mine ? [] : (scene.options ?? []).filter((o) => !['note', 'timelines'].includes(o.type) && offered(o, s.params, scene.options)), ready = mine ? [] : [...docs.examples.map((e) => ({ name: e.name, params: e.params })), ...own.map((p) => ({ name: p.name, params: p.config, look: p.look, preset: p.id }))], some = mine || ready.length > 0 || set.length > 0 // Configure has the options in a panel of its own
      sets.hidden = !some
      const key = JSON.stringify([s.id, s.params, mine, s.panel, s.preset, ready]); if (key === drawn) return
      drawn = key
      const from = ready.findIndex((e) => e.preset && e.preset === s.preset), at = from >= 0 && exampleOf([ready[from]], s.params) === 0 ? from : exampleOf(ready, s.params), was = !!off
      shutMore(); more.hidden = true; opts.hidden = false; more.replaceChildren(moreBtn); reset.disabled = !Object.keys({ ...s.params, ...s.panel }).length
      const held = opts.contains(document.activeElement) ? document.activeElement.dataset.key : null // drawn again under the one in use: it stays in use
      opts.replaceChildren(...set.map((o) => control(scene, o)))
      row.replaceChildren(...(ready.length ? [labelled('Preset', select(null, { mode: 'dropdown', title: at < 0 ? 'Your own settings' : 'preset', options: ready.map((e, i) => ({ id: i, name: e.name })), value: at < 0 ? null : at, onPick: (i) => onSet({ params: ready[i].params, preset: ready[i].preset ?? null, panel: panelOf(scene, ready[i].look) }) }).el)] : []), opts, more, reset)
      need = [...row.children].filter((x) => x !== more).reduce((w, x) => w + x.offsetWidth + 14, 0)
      fold()
      if (held) opts.querySelector(`[data-key="${held}"]`)?.focus()
      if (was && !more.hidden) moreBtn.click() // something in it was just changed: it stays open
    },
  }
}
