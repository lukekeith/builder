// A panel's settings: which view it shows — searched, the ones that suit the panel's shape first — and then how that is
// set up: its presets and its form beside a picture of it, its size, its title and what it looks at. Only one is open
// at a time.
//
//   panelSettings(c, { session, domain, linked, root, board, grid, vizzes, projects, refreshed, again })
//     session · domain · linked   what the page's panels share, and so a picture of one (lib/gridview.js)
//     c the panel, a cell of board.tree · vizzes: every view there is · projects: what a panel can be pinned to
//     refreshed() the panel shows something else now, and was drawn again · again() the whole page is to be: a size was
//     changed
import { choose, optionSections, panelSection, section } from '../settings/form.js'
import { ALL } from '../../lib/context.js'
import { readSize, resize, savedOf, sizesOf } from '../../lib/layout.js'
import { presets } from '../settings/presets.js'
import { preview as drawView } from '../settings/preview.js'
import { ownConfig, usualBar } from '../../lib/setup.js'
import { esc } from '../../lib/text.js'
import { timelinesIn } from '../../lib/timelines.js'
import { dialog, FADE } from '../../ui/layout/dialog/dialog.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { button } from '../../ui/primitive/button/button.js'
import { field, textBox } from '../../ui/primitive/field/field.js'

let shown = null // closes the one that is open

export function panelSettings(
  c,
  { session, domain, linked, root, board, grid, vizzes, projects, refreshed, again: reload },
) {
  shown?.(true)
  const draft = {
    viz: c.m,
    title: c.title ?? '',
    config: { ...(c.params ?? {}) },
    pin: c.pin ?? null,
    bar: c.bar ?? 'top',
    live: c.live !== false,
    memory: c.memory ?? null,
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
  const fitSays = (o) =>
    o === 0
      ? 'Fits this panel'
      : Math.abs(o) < 0.5
        ? 'Close fit'
        : o < 0
          ? 'Better in a wider panel'
          : 'Better in a taller panel'
  const ratio = shape >= 1 ? `${+shape.toFixed(1)} : 1` : `1 : ${+(1 / shape).toFixed(1)}`
  const BACK =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>'
  el.innerHTML = `<div class=bar title="drag to move · double-click to put it back in the middle"><span class=grip><svg viewBox="0 0 10 16" width="8" height="13" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg></span><b></b></div>
    <div class=vl><div class=find><input type=text placeholder="Search views" aria-label="search views" spellcheck=false><small>This panel is ${Math.round(PW)} × ${Math.round(PH)} (${ratio}) · the views that suit that shape come first</small></div></div>
    <div class=pv><div class=see><div class=shot></div><div class=cap></div></div><div class=set></div></div><div class=err hidden></div>`
  const press = (act, text, more) => button(null, { act, text, look: 'dialog', ...more }).el
  el.querySelector('.bar b').before(press('back', 'All views', { icon: BACK }))
  el.querySelector('.bar').append(press('cancel', 'Cancel'), press('apply', 'Apply', { tone: 'go' }))
  const lsv = scrollView(),
    list = lsv.content,
    one = (q) => el.querySelector(q)
  list.classList.add('list')
  one('.vl').append(lsv.el)
  const find = one('.find input'),
    shot = one('.pv .shot'),
    cap = one('.pv .cap'),
    err = one('.err'),
    go = one('[data-do=apply]')
  const view = () => vizzes.find((x) => x.id === draft.viz)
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
  const preview = (wait = 0) => {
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
  // the views: searched by name, by what they answer, by id; in the order of how well they suit the panel
  function cards() {
    const want = find.value.trim().toLowerCase(),
      hits = ranked.filter(({ v }) => !want || `${v.title} ${v.question} ${v.id}`.toLowerCase().includes(want))
    list.replaceChildren()
    if (!hits.length) list.innerHTML = '<p class=none>No view matches that.</p>'
    for (const { v, off: o } of hits) {
      const b = document.createElement('button')
      b.className = `vc${v.id === draft.viz ? ' on' : ''}`
      b.dataset.viz = v.id
      b.innerHTML = `<span class=shot></span><b>${esc(v.title)}</b><p>${esc(v.question ?? '')}</p><span class="fit${o === 0 ? ' ok' : ''}">${fitSays(o)}</span>`
      list.append(b)
      show(b.firstChild, v, {}, 900, true)
    }
  }
  /** which of the two screens is on: the views to choose from, or the chosen one */
  function screen(which) {
    const views = which === 'views'
    one('.vl').hidden = !views
    one('.pv').hidden = views
    one('[data-do=back]').hidden = views
    go.hidden = views
    err.hidden = true
    one('.bar b').textContent = views ? 'Choose a view' : view().title
    if (!views) return draw()
    if (!list.children.length) cards()
    for (const b of list.querySelectorAll('.vc')) b.classList.toggle('on', b.dataset.viz === draft.viz)
    find.focus()
  }
  const opened = (tab) => {
    pre.tab(tab)
    pre.open(view(), { fresh: true, was: draft.viz === c.m ? setUp() : null })
  }
  function choice(to) {
    const other = to !== draft.viz,
      back = to === c.m // the view the panel has already is shown as the panel has it
    if (other)
      Object.assign(draft, {
        viz: to,
        config: back ? { ...(c.params ?? {}) } : {},
        memory: back ? (c.memory ?? null) : null,
        fresh: !back,
        bar: back
          ? (c.bar ?? 'top')
          : vizzes.find((x) => x.id === to).bare
            ? 'none'
            : draft.bar === 'none'
              ? 'top'
              : draft.bar,
      }) // a strip comes without a title bar
    screen('one')
    if (other) opened(back ? 'configure' : 'presets')
  }
  function draw() {
    const v = view(),
      body = pre.form
    body.replaceChildren()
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
      ...optionSections(v, draft, on),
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
  list.addEventListener('click', (e) => {
    const to = e.target.closest('.vc')?.dataset.viz
    if (to) choice(to)
  })
  find.addEventListener('input', cards)
  const apply = async () => {
    const v = vizzes.find((x) => x.id === draft.viz),
      config = ownConfig(v, draft.config) // only what differs from the view's own defaults is kept
    if (!v) return
    const afresh =
        draft.viz !== c.m
          ? { picks: null, tags: null, memory: draft.memory }
          : draft.fresh
            ? { picks: null, memory: draft.memory }
            : null,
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
    Object.assign(
      c,
      { m: next.viz, params: config, title: next.title, pin: next.pin, bar: next.bar, live: !!next.live },
      afresh,
    )
    refreshed() // another view may pick what the last one did not, or the other way round
    close()
    grid.refresh(c)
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
