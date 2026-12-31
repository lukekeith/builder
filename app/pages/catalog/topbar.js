// The bar over the stage. On the left, what is shown and how: the view's name, Full screen, Grid or Configure. On the
// right, what can be done with it: the meter, its docs, its own page, and Approve, the one button in the primary
// colour. Under it, its examples and what can be set on it — the same options a panel's settings have (lib/views.js).
//   topBar({ meter, amount, approvals, onSet, onApprove }) → { el, show(state, docs, { sample }), actions(list) }
//     amount                   the slider of how many there are (amount.js)
//     onSet(change)            something was chosen: { mode, docs, params, size }
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { select } from '../../ui/primitive/select/select.js'
import { side } from '../../ui/primitive/side/side.js'
import { slider } from '../../ui/primitive/slider/slider.js'
import { swatch } from '../../ui/primitive/swatch/swatch.js'
import { tabs } from '../../ui/primitive/tabs/tabs.js'
import { amount, offered } from '../../lib/kpi.js'
import { LISTED } from '../../lib/views.js'
import { GRIDS } from '../../lib/grids.js'
import { valueOf } from '../../schema/options.js'
import { exampleOf, panelOf, withParam } from './state.js'
import { approval } from './approval.js'
import { shutOutside } from './outside.js'

export function topBar({ meter, amount: many, approvals, onSet, onApprove }) {
  const el = h('header', { class: 'top' }),
    name = h('h2'),
    ok = approval({ approvals, onChange: onApprove }),
    acts = h('div', { style: 'display:flex;gap:8px;flex:none' })
  const mode = tabs(null, {
    items: [
      ['full', 'Full screen'],
      ['grid', 'Grid'],
      ['configure', 'Configure'],
    ],
    value: 'full',
    label: 'how it is shown',
    onPick: (to) => onSet({ mode: to, size: null }),
  })
  const docsBtn = button(null, {
      text: 'Docs',
      title: 'what it is for, examples, code and the data it needs',
      onPress: () => onSet({ docs: !state.docs }),
    }),
    open = button(null, { text: '↗', href: '#', title: 'open the view in a page of its own' })
  const sets = h('div', { class: 'top-row' }),
    row = h('div', { class: 'top-sets' }),
    opts = h('div', { class: 'top-opts' }),
    always = h('div', { class: 'top-always' }), // those a view wants on the bar whatever else fits
    more = h('div', { class: 'top-more', hidden: true }),
    moreBtn = button(null, { text: 'Options', onPress: () => (off ? shutMore() : openMore()) }),
    reset = button(null, {
      text: 'Reset',
      title: "back to the view's own defaults",
      onPress: () => onSet({ params: {}, panel: {}, preset: null, amount: null }),
    })
  el.append(
    h('div', { class: 'top-row' }, name, mode.el, h('span', { class: 'sp' }), meter.el, docsBtn.el, open.el, ok.el),
    sets,
  )
  sets.append(row, many, acts)
  let state = null,
    drawn = '',
    need = 0,
    off = null
  const shutMore = () => {
    off?.()
    off = null
    opts.hidden = !more.hidden
    moreBtn.set({ on: false })
  }
  const openMore = () => {
    opts.hidden = false
    moreBtn.set({ on: true })
    off = shutOutside(more, shutMore)
  }
  // with no room for them side by side, the options go behind one button
  const fold = () => {
    const tight = need > row.clientWidth
    if (tight === !more.hidden) return
    if (off) shutMore()
    more.hidden = !tight
    opts.hidden = tight
    if (tight) more.append(opts)
    else row.insertBefore(opts, more)
  }
  new ResizeObserver(fold).observe(row)
  const labelled = (text, control, title) => h('label', { title }, text, control)
  function control(scene, o) {
    const now = String(state.params[o.key] ?? o.default ?? ''),
      set = (v) => onSet({ params: withParam(scene, state.params, o.key, v) })
    if (o.type === 'choice' || o.type === 'flag')
      return labelled(
        o.title,
        select(null, {
          mode: o.values.length > 3 ? 'dropdown' : 'buttons',
          title: o.title,
          options: o.values.map((id, i) => ({ id, name: o.names?.[i] ?? id })),
          value: now,
          onPick: set,
        }).el,
        o.hint,
      )
    if (o.type === 'side') {
      const box = side(null, { value: now, title: o.title, onPick: set }).el
      box.dataset.key = o.key
      return labelled(o.title, box, o.hint)
    }
    if (o.type === 'color')
      return labelled(o.title, swatch(null, { value: now, title: o.title, onPick: set }).el, o.hint)
    if (o.slider) {
      const { el: box } = slider(null, {
        value: valueOf(o, now),
        min: o.min,
        max: o.max,
        title: o.title,
        said: (n) => o.said?.[n - o.min] ?? String(n),
        onPick: (n) => set(String(n)),
      })
      box.firstChild.dataset.key = o.key
      return labelled(o.title, box, o.hint)
    }
    const i = h('input', { type: o.type === 'number' ? 'number' : 'text', value: now, placeholder: 'default' })
    const wrong = () => (o.type === 'amount' ? (amount(i.value).why ?? '') : '')
    i.addEventListener('input', () => {
      i.toggleAttribute('aria-invalid', !!wrong())
      i.title = wrong()
    })
    i.addEventListener('change', () => {
      if (!wrong()) set(i.value.trim())
    })
    return labelled(o.title, i, o.hint)
  }
  return {
    el,
    actions(list) {
      acts.replaceChildren(
        ...list.map((a) => button(null, { text: a.name, title: a.title, on: a.on, onPress: a.run }).el),
      )
    },
    show(s, docs, { sample, own = [] }) {
      state = s
      const viz = s.tab === 'viz',
        part = s.tab === 'components',
        scene = viz ? LISTED.find((x) => x.name === s.id) : null
      name.textContent = viz ? scene.title : part ? s.id : GRIDS.find((g) => g.id === s.id).title
      for (const x of [ok.el, mode.el, docsBtn.el]) x.hidden = !viz
      meter.el.hidden = open.el.hidden = part
      if (!part)
        open.set({
          href:
            (viz ? `view.html?${new URLSearchParams({ m: s.id, ...s.params })}` : `grid.html?g=${s.id}`) +
            (sample ? '&sample' : ''),
        })
      if (!viz) {
        sets.hidden = true
        return
      }
      ok.show(scene)
      mode.set({ value: s.mode })
      docsBtn.set({ on: s.docs })
      const mine = s.mode === 'configure',
        set = mine
          ? []
          : (scene.options ?? []).filter(
              (o) => !['note', 'timelines'].includes(o.type) && offered(o, s.params, scene.options),
            ),
        ready = mine
          ? []
          : [
              ...docs.examples.map((e) => ({ name: e.name, params: e.params })),
              ...own.map((p) => ({ name: p.name, params: p.config, look: p.look, preset: p.id })),
            ],
        // Configure has the options in a panel of its own
        some = mine || ready.length > 0 || set.length > 0 || !many.hidden
      sets.hidden = !some
      reset.set({ disabled: !Object.keys({ ...s.params, ...s.panel }).length && s.amount == null })
      const key = JSON.stringify([s.id, s.params, mine, s.panel, s.preset, ready])
      if (key === drawn) return
      drawn = key
      const from = ready.findIndex((e) => e.preset && e.preset === s.preset),
        at = from >= 0 && exampleOf([ready[from]], s.params) === 0 ? from : exampleOf(ready, s.params),
        was = !!off
      shutMore()
      more.hidden = true
      opts.hidden = false
      more.replaceChildren(moreBtn.el)
      // drawn again under the one in use: it stays in use
      const held = row.contains(document.activeElement) ? document.activeElement.dataset.key : null
      opts.replaceChildren(...set.filter((o) => !o.top).map((o) => control(scene, o)))
      always.replaceChildren(...set.filter((o) => o.top).map((o) => control(scene, o)))
      moreBtn.set({ text: always.children.length ? 'More' : 'Options' })
      row.replaceChildren(
        ...(ready.length
          ? [
              labelled(
                'Preset',
                select(null, {
                  mode: 'dropdown',
                  title: at < 0 ? 'Your own settings' : 'preset',
                  options: ready.map((e, i) => ({ id: i, name: e.name })),
                  value: at < 0 ? null : at,
                  onPick: (i) =>
                    onSet({
                      params: ready[i].params,
                      preset: ready[i].preset ?? null,
                      panel: panelOf(scene, ready[i].look),
                    }),
                }).el,
              ),
            ]
          : []),
        ...(always.children.length ? [always] : []),
        opts,
        more,
        reset.el,
      )
      // `always` takes a second line where it has to, so it is measured by what is in it
      need = [...row.children, ...always.children]
        .filter((x) => x !== more && x !== always)
        .reduce((w, x) => w + x.offsetWidth + 14, 0)
      fold()
      if (held) row.querySelector(`[data-key="${held}"]`)?.focus()
      if (was && !more.hidden) openMore() // something in it was just changed: it stays open
    },
  }
}
