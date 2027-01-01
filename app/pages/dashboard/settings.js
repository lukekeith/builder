// A panel's settings: which view it shows — found by metric or by the kind of chart (choosing.js) — and then how that
// is set up: its presets and its form beside a picture of it, its size, its title and what it looks at. Only one is
// open at a time.
//
//   panelSettings(c, { session, domain, linked, root, board, grid, vizzes, projects, refreshed, again })
//     session · domain · linked   what the page's panels share, and so a picture of one (lib/gridview.js)
//     c the panel, a cell of board.tree · vizzes: every view there is · projects: what a panel can be pinned to
//     refreshed() the panel shows something else now, and was drawn again · again() the whole page is to be: a size was
//     changed
import { chooser, thumb } from './choosing.js'
import { choose, optionSections, panelSection, section } from '../settings/form.js'
import { ALL } from '../../lib/context.js'
import { readSize, resize, savedOf, sizesOf } from '../../lib/layout.js'
import { presets } from '../settings/presets.js'
import { preview as drawView } from '../settings/preview.js'
import { eachOf, GROUPS, metricOf, shownAs, toldBy } from '../../schema/metrics.js'
import { ownConfig, usualBar } from '../../lib/setup.js'
import { esc } from '../../lib/text.js'
import { timelinesIn } from '../../lib/timelines.js'
import { settled } from '../../schema/picks.js'
import { dialog, FADE } from '../../ui/layout/dialog/dialog.js'
import { button } from '../../ui/primitive/button/button.js'
import { field, textBox } from '../../ui/primitive/field/field.js'
import { select } from '../../ui/primitive/select/select.js'

let shown = null // closes the one that is open

export function panelSettings(
  c,
  { session, domain, linked, root, board, grid, vizzes, projects, refreshed, again: reload },
) {
  shown?.(true)
  // what was picked on the panel itself is part of what it is set to: the form shows it, and Apply is the last word
  const present = settled(
    vizzes.find((v) => v.id === c.m),
    { config: c.params, picks: c.picks, memory: c.memory },
  )
  const draft = {
    viz: c.m,
    title: c.title ?? '',
    config: { ...present.config },
    pin: c.pin ?? null,
    bar: c.bar ?? 'top',
    live: c.live !== false,
    memory: present.memory,
    fresh: false,
    timelines: timelinesIn(board.cells.filter((x) => x !== c)),
    // timelines: the others on this dashboard · bar: where the title bar is — 'top', 'bottom' or 'none' · fresh: set up
    // from a preset or as another view, so what was picked on the panel goes
  }
  const box = dialog(document.body, { label: 'panel settings', name: 'pm big', onClose: () => close() }),
    { el } = box
  // the panel's own size and shape: every view is shown in it, and the ones that suit it come first
  const size = grid.box(c) ?? { width: 800, height: 450 },
    PW = Math.max(40, size.width),
    PH = Math.max(40, size.height),
    shape = PW / PH
  // only the views approved for dashboards are offered (lib/views.js), and the one the panel already has
  const off = (v) => {
    const [lo, hi] = v.fit ?? [0, Infinity]
    return shape < lo ? -Math.log(lo / shape) : shape > hi ? Math.log(shape / hi) : 0
  } // 0: it suits; under: the panel is too narrow for it; over: too wide
  const ranked = vizzes
    .filter((v) => v.approved || v.id === c.m)
    .map((v, i) => ({ v, i, off: off(v) }))
    .sort((p, n) => Math.abs(p.off) - Math.abs(n.off) || p.i - n.i)
  const SZ = sizesOf(board.tree, c, root.clientWidth || 1, root.clientHeight || 1)
  draft.size = { row: SZ.row?.text ?? '', col: SZ.col?.text ?? '' }
  const BACK =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>'
  el.innerHTML = `<div class=bar title="drag to move · double-click to put it back in the middle"><span class=grip><svg viewBox="0 0 10 16" width="8" height="13" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg></span><b></b></div>
    <div class=pv><div class=see><div class=shot></div><div class=cap></div></div><div class=set><div class=about></div></div></div><div class=err hidden></div>`
  const press = (act, text, more) => button(null, { act, text, look: 'dialog', ...more }).el
  el.querySelector('.bar b').before(press('back', 'All views', { icon: BACK }))
  el.querySelector('.bar').append(press('cancel', 'Cancel'), press('apply', 'Apply', { tone: 'go' }))
  const one = (q) => el.querySelector(q),
    choosing = chooser({
      views: ranked,
      pick: (v, shown, of) => choice(v.id, shown, of),
    })
  one('.bar b').after(choosing.find)
  one('.pv').before(choosing.el)
  const shot = one('.pv .shot'),
    cap = one('.pv .cap'),
    err = one('.err'),
    go = one('[data-do=apply]')
  const view = () => vizzes.find((x) => x.id === draft.viz)
  let metric = view() ? metricOf(view().name, draft.config) : null // what the panel shows
  const show = (box, viz, config, most, lazy, as = null) =>
    drawView(box, {
      viz,
      config,
      w: as?.w ?? PW,
      h: as?.h ?? PH,
      most,
      lazy,
      bar: as?.bar ?? 'none',
      live: as?.live !== false,
      title: as?.title,
      memory: as?.memory ?? null,
      pin: draft.pin ?? null,
      panel: c.id,
      session,
      domain,
      linked,
    })
  // the chosen view's presets and its form, in two tabs (../settings/presets.js)
  const setUp = () => ({
    config: ownConfig(view(), draft.config),
    look: { bar: draft.bar, live: draft.live },
    memory: draft.memory,
  })
  const pre = presets({
    read: setUp,
    shot: (box, p) => show(box, view(), p.config, 700, true, { memory: p.memory }),
    use: (p) => {
      draft.config = { ...p.config }
      if (p.look) {
        draft.bar = p.look.bar ?? usualBar(view())
        draft.live = p.look.live !== false
      }
      draft.memory = p.memory ?? null
      draft.fresh = true
      draw()
    },
  })
  one('.set').append(pre.el)
  /**
   * the size the panel would be with what is typed for its width and height (a size that cannot be read changes
   * nothing)
   */
  const wanted = () => {
    const one = (kind, now) => {
      const z = SZ[kind],
        t = (draft.size[kind] ?? '').trim(),
        v = z?.others && t && t !== z.text ? readSize(t) : null
      return v ? Math.max(40, now * ((v.unit === 'px' ? v.value : (z.board * v.value) / 100) / z.px)) : now
    }
    return { w: one('row', PW), h: one('col', PH) }
  }
  let again = 0
  /** what the panel shows now: it may have been set in the form, or by a preset */
  const metricNow = () => {
    const { name } = view()
    return !toldBy(name) || shownAs(metric, name, draft.config) || (name === 'kpis' && draft.memory?.kpis != null)
      ? metric
      : metricOf(name, draft.config)
  }
  const preview = (wait = 0) => {
    if (metricNow() !== metric) return draw()
    pre.changed()
    clearTimeout(again)
    again = setTimeout(() => {
      const v = view()
      if (v && el.isConnected)
        show(shot, v, draft.config, 1400, false, {
          ...wanted(),
          bar: draft.bar,
          live: draft.live,
          title: draft.title.trim(),
          memory: draft.memory,
        })
    }, wait)
  }
  /** the metrics the view can show: another is shown in the same chart, which stays as it is set up */
  function dataOf(v) {
    const key = toldBy(v.name),
      all = eachOf(v.name),
      order = Object.keys(GROUPS)
    const menu = select(null, {
      mode: 'dropdown',
      look: 'form',
      title: 'Data: what the chart shows',
      options: all
        .map(({ metric: m }) => ({ id: m.id, name: m.title, group: GROUPS[m.group] }))
        .sort((a, b) => order.findIndex((g) => GROUPS[g] === a.group) - order.findIndex((g) => GROUPS[g] === b.group)),
      value: metric.id,
      onPick(id) {
        const to = all.find((x) => x.metric.id === id),
          config = { ...draft.config }
        for (const k of Object.keys(shownAs(metric, v.name, config)?.config ?? {})) delete config[k]
        Object.assign(config, to.shown.config)
        // a tile stays the kind of tile it is. So many tokens is no target for commits, and what is good of one is
        // not of the other
        const kind = v.name === 'kpis' && /^[\w-]+(:[^,]*)?$/.exec(draft.config[key] ?? '')?.[1]
        if (kind) config[key] += kind.replace(/:(b-t|g-)[^:]*/g, '')
        for (const o of v.options) if (o.type === 'amount') delete config[o.key]
        draft.config = config
        metric = to.metric
        draw()
      },
    })
    return field(null, { label: 'Data', control: menu.el }).el
  }
  /** the metric the panel shows, and the other ways to show it: over the presets and the form */
  function about() {
    const box = one('.set .about'),
      v = view(),
      now = shownAs(metric, v.name, draft.config),
      titled = (s) => esc(vizzes.find((x) => x.name === s.view).title),
      others = metric?.shown.filter((s) => ranked.some((x) => x.v.name === s.view)) ?? []
    box.hidden = !metric
    if (!metric) return
    const told = toldBy(v.name)
    box.innerHTML = `<div class=what>${told ? '' : `<b>${esc(metric.title)}</b><button type=button data-do=back>Change</button>`}</div>${
      others.length > 1
        ? `<div class=ways role=group aria-label="shown as">${others
            .map(
              (a, i) =>
                `<button type=button data-way=${i} aria-pressed=${a === now} title="${titled(a)}" aria-label="${titled(a)}">${thumb(a.view, a.config)}</button>`,
            )
            .join('')}</div>`
        : ''
    }`
    if (told) box.querySelector('.what').append(dataOf(v))
    for (const b of box.querySelectorAll('[data-way]'))
      b.onclick = () => {
        const a = others[+b.dataset.way]
        if (a !== now) choice(vizzes.find((x) => x.name === a.view).id, a, metric)
        box.querySelector(`[data-way="${b.dataset.way}"]`)?.focus()
      }
  }
  /** which of the two screens is on: the views to choose from, or the chosen one */
  function screen(which) {
    const views = which === 'views'
    one('.vl').hidden = !views
    one('.pv').hidden = views
    one('[data-do=back]').hidden = views
    go.hidden = views
    choosing.find.hidden = !views
    err.hidden = true
    one('.bar b').textContent = views ? 'Choose a view' : view().title
    if (!views) return draw()
    choosing.show(metric, draft.viz)
  }
  const opened = (tab) => {
    pre.tab(tab)
    pre.open(view(), { fresh: true, was: draft.viz === c.m ? setUp() : null })
  }
  /** a view was chosen; shown: to show a metric, which says how it is set up */
  function choice(to, shown, of) {
    const other = to !== draft.viz,
      back = to === c.m // the view the panel has already is shown as the panel has it
    if (other)
      Object.assign(draft, {
        viz: to,
        config: back ? { ...present.config } : {},
        memory: back ? present.memory : null,
        fresh: !back,
        bar: back
          ? (c.bar ?? 'top')
          : vizzes.find((x) => x.id === to).bare
            ? 'none'
            : draft.bar === 'none'
              ? 'top'
              : draft.bar,
      }) // a strip comes without a title bar
    const sets = Object.keys(shown?.config ?? {}).length > 0,
      // tiles picked on the panel itself are shown in place of the ones it is set up with
      own = view().name === 'kpis' && draft.memory?.kpis != null,
      had = own ? null : metricOf(view().name, draft.config)
    metric = of ?? had
    // set up as its picture has it, but for what the panel shows already: that stays as the person has it
    if (sets && (had !== metric || (other && !back))) {
      draft.config = { ...draft.config, ...shown.config, ...shown.look }
      if (own) draft.memory = { ...draft.memory, kpis: undefined }
    }
    screen('one')
    // told what to show, there is nothing to pick a preset for: one could say something else
    if (other || sets) opened(back || sets ? 'configure' : 'presets')
  }
  function draw() {
    const v = view(),
      body = pre.form
    body.replaceChildren()
    metric = metricNow()
    about()
    cap.innerHTML = `<p>${esc(v.question ?? '')}</p><span>Preview · not interactive</span>`
    preview()
    const on = { change: preview, redraw: draw }
    const size = [
      ['row', 'Width', 'column'],
      ['col', 'Height', 'row'],
    ].map(([kind, word, group]) => {
      const z = SZ[kind],
        box = textBox(null, {
          value: z?.others ? draft.size[kind] : (z?.text ?? '100%'),
          placeholder: z?.text ?? '',
          mark: word[0],
          onInput: (t) => {
            draft.size[kind] = t
            preview(600)
          },
        })
      box.input.disabled = !z?.others
      return field(null, {
        label: word,
        control: box.el,
        hint: z?.others
          ? `${z.shared ? `The ${word.toLowerCase()} of the ${group} this panel is in. ` : ''}Pixels (500 or 500px) hold it to that size; a share of the dashboard (50% or 0.5) lets it stretch.`
          : z
            ? 'It takes what the others leave.'
            : "The whole dashboard's.",
      }).el
    })
    const withFleets = projects.filter((p) => p.fleet_runs)
    body.append(
      panelSection(v, draft, on, size),
      // what it shows is chosen over the form
      ...optionSections(v, draft, { ...on, without: metric && v.name !== 'kpis' ? toldBy(v.name) : null }),
      section('Looks at', [
        choose({
          label: 'Project',
          options: [
            { id: '', name: 'Follows the dashboard' },
            { id: ALL, name: 'All projects' },
            ...withFleets.map((p) => ({ id: p.id, name: `Pinned to ${p.name}` })),
          ],
          value: draft.pin ?? '',
          pick: (to) => {
            draft.pin = to || null
            preview()
          },
          hint: 'A pinned panel keeps to its project whatever is selected elsewhere on the dashboard.',
        }),
      ]),
    )
  }
  const apply = async () => {
    const v = vizzes.find((x) => x.id === draft.viz),
      config = ownConfig(v, draft.config) // only what differs from the view's own defaults is kept
    if (!v) return
    const afresh =
        draft.viz !== c.m
          ? { picks: null, tags: null, memory: draft.memory }
          : draft.fresh
            ? { picks: null, memory: draft.memory }
            : { picks: present.picks, memory: draft.memory },
      /** @type {any} */
      next = {
        viz: draft.viz,
        config,
        title: draft.title.trim() || null,
        pin: draft.pin,
        bar: draft.bar,
        live: draft.live ? 1 : 0,
        ...afresh,
      }
    // a width or height that was typed over: the layout changes, and with it the page is drawn again
    const todo = []
    for (const kind of ['row', 'col']) {
      const z = SZ[kind],
        t = draft.size[kind].trim()
      if (!z?.others || t === z.text || t === '') continue
      const to = readSize(t)
      if (!to) {
        err.hidden = false
        err.textContent = `${kind === 'row' ? 'Width' : 'Height'}: a number of pixels (500 or 500px) or a share of the dashboard (50% or 0.5).`
        return
      }
      todo.push([z, to])
    }
    const moved = todo.length > 0
    // both read before either is applied: a bad one leaves the layout as it was
    for (const [z, to] of todo) resize(z, to)
    if (moved) next.fixed = c.fixed > 0 ? c.fixed : null
    const r = await board.panel(c.id, next)
    if (!r.ok) {
      err.hidden = false
      err.textContent = r.body?.error ?? 'Not saved: the monitor did not answer.'
      return
    }
    if (moved) {
      await board.relayout(savedOf(board.tree))
      return reload()
    }
    const kept = (x) =>
        JSON.stringify([
          x.m,
          x.title || null,
          x.pin ?? null,
          x.bar ?? 'top',
          x.live !== false,
          x.picks ?? null,
          x.memory ?? null,
          x.tags ?? null,
        ]),
      was = kept(c)
    Object.assign(
      c,
      { m: next.viz, params: config, title: next.title, pin: next.pin, bar: next.bar, live: !!next.live },
      afresh,
    )
    refreshed() // another view may pick what the last one did not, or the other way round
    close()
    // where nothing but its settings is another, the view may take them as it is
    if (kept(c) === was) grid.change(c)
    else grid.refresh(c)
  }
  el.addEventListener('click', (e) => {
    const what = e.target.closest('[data-do]')?.dataset.do
    if (what === 'cancel') close()
    else if (what === 'apply') apply()
    else if (what === 'back') screen('views')
  })
  const onKey = (e) => {
    if (e.target.closest?.('.prs-name, .menu')) return
    if (e.key === 'Escape') {
      if (document.querySelector('.select-menu')) return // it closes that, and not the settings under it
      e.stopPropagation()
      close()
    } else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && !go.hidden) apply()
  }
  addEventListener('keydown', onKey, true)
  box.open()
  box.moved(one('.bar'))
  if (view()) {
    screen('one')
    opened('configure')
  } else screen('views') // once it is on the page: the previews are sized from the boxes they sit in
  function close(now = false) {
    if (shown !== close) return
    shown = null
    removeEventListener('keydown', onKey, true)
    box.shut()
    setTimeout(() => box.dispose(), now ? 0 : FADE)
  }
  shown = close
}
