// KPIs: the figures of a period, a tile each — how much was done, what it cost, how well it went — and how each
// changed against the period before (docs/specs/2026-12-29-kpi-panels-design.md).
//
// A tile is a label, a figure, an optional line under it, the change (an arrow, the percent, the amount) and a line of
// the figure day by day. Its colour says what the change means, which depends on the KPI: spend going up is not green.
// Tiles differ in importance — hero, standard, compact — and one across its line (a wait open now) calls for attention
// with an edge in its colour. The same tiles are laid out as a grid, a row or a stack.
//
// The figures are the monitor's own (lib/kpi-real.js). A KPI that has none yet is drawn with a made-up one
// (lib/kpi-sample.js) and is marked as a sample. Open waits opens what is waiting (kpis/waits.js). Which tiles:
// ?set=overview|usage|quality| compare|compact, or ?kpis=<id>[:hero|compact],… ; ?layout=grid|row|stack ;
// ?period=1|7|30|90 (days).
import { scaleOf } from '../../ui/el.js'
import { drawn } from '../../ui/chart/sparkline/sparkline.js'
import { KPIS, byId, SETS, GROUPS } from '../../schema/kpi.js'
import { fmt, change, status, alerted, fit } from '../../lib/kpi.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { hoverTip } from '../../ui/primitive/tip/tip.js'
import { INK, THEME, colorOf } from '../../lib/palette.js'
import { rangeOf, usual, DAYS_IN } from '../../lib/buckets.js'
import { openWaits } from './waits.js'
import { realOf } from '../../lib/kpi-real.js'
import { card } from './card.js'
import { chooser } from './chooser.js'
import { marked } from './over.js'
import { blank as newKpi, fromSet, read as parseKpis, write } from '../../schema/tiles.js'
import { stylesOf } from '../../lib/layer.js'
import { esc } from '../../lib/text.js'
import { PERIODS as DAYS } from '../../schema/units.js'

export async function mount(panel) {
  const set = panel.options,
    app = panel.el,
    real = realOf(panel),
    { made, figure } = real
  /** @type {[number, string, string][]} */
  const PERIODS = DAYS.map(([days, name]) => [days, name, `the ${name} before`])
  const LAYOUTS = ['grid', 'row', 'stack'],
    COLOR = { good: THEME.green[0], warn: THEME.amber[0], bad: THEME.red[0], neutral: THEME.grey[0] }
  const state = { set: set.set, layout: set.layout, days: +set.period }
  // The panel's own list, once it has been edited on the panel (its edit mode, below): kept in the panel's memory, so
  // it is saved with the dashboard. Until then the list is the one asked for: ?kpis=, or a ready-made set.
  const memory = panel.form === 'widget' ? panel.memory : null,
    KEPT = () => memory?.value?.kpis ?? null
  let own = KEPT() != null ? parseKpis(KEPT()) : set.kpis
  let editing = false
  const mine = () => (own ??= fromSet(state.set)) // the list as it is shown, made the panel's own to change
  const keep = () => {
    memory?.save({ ...memory.value, kpis: write(own) })
  }
  /** the tiles asked for: [{ k, as }] */
  const tiles = () => {
    const list =
      state.set === 'states' && !own
        ? STATES
        : (own ?? SETS[state.set]).map((x) => (typeof x === 'string' ? { id: x } : x))
    return list.filter((x) => byId[x.id]).map((x) => ({ ...x, k: byId[x.id], as: x.as ?? 'standard' }))
  }
  // every state a tile has, side by side: for looking at the component itself (the catalog's "Every state")
  const STATES = [
    { id: 'commits', as: 'hero', note: 'hero · good' },
    { id: 'spend', as: 'hero', note: 'hero · up is not good' },
    { id: 'open-waits', as: 'hero', note: 'hero · across its line' },
    { id: 'tasks-done', note: 'standard · good' },
    { id: 'sessions', note: 'standard · no good way' },
    { id: 'failed-steps', note: 'standard · warning' },
    { id: 'first-pass', note: 'standard · under its line', force: { cur: 64, prev: 79 } },
    { id: 'lead-time', note: 'standard · down is good' },
    { id: 'projects', note: 'standard · no change', force: { prev: null } },
    { id: 'forecast', note: 'standard · no line of days', spark: false },
    { id: 'active-time', as: 'compact' },
    { id: 'spend', as: 'compact' },
    { id: 'open-waits', as: 'compact' },
    { id: 'first-pass', as: 'compact' },
  ]

  app.innerHTML = `<div class=kp><div class=kp-body></div></div>`
  const list = scrollView(),
    host = document.createElement('div'),
    tip = hoverTip(panel, { delay: 60 })
  app.querySelector('.kp-body').append(list.el)
  list.content.append(host)
  list.content.style.position = 'relative' // the chart's pointer line is placed in it

  // In the catalog, which has no title bar over the view, editing is a button of its top bar (panel.actions).
  const tellHost = () =>
    panel.actions([
      {
        name: editing ? 'Done editing' : 'Edit KPIs',
        title: 'change which KPIs are shown, their order and how each is drawn',
        on: editing,
        run: () => edit(!editing),
      },
    ])

  const ARROW = {
    up: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M5 1.5 9 8H1z" fill="currentColor"/></svg>',
    down: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M5 8.5 1 2h8z" fill="currentColor"/></svg>',
    flat: '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M1.5 5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  }
  /** the figure day by day: a line, what is under it at low strength, and today's point open — the day is not over */
  const when = (d, days) =>
    days === 1
      ? d.toLocaleTimeString(undefined, { hour: 'numeric' })
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
  /**
   * is it a figure that adds up over time? then a target for it is so much a day, whatever the period: its line is
   * drawn at what that comes to in a bucket
   */
  const daily = (k) => k.how === 'sum' && !k.motion
  const opens = (id) => id === 'open-waits' && real.has(id) // a tile that opens what its figure counts
  function tile(t, i) {
    const k = t.k,
      f = { ...figure(k.id, state.days), ...t.force }
    const show = (v) => (k.plain ? (+v).toFixed(v < 10 ? 2 : 1) : fmt(k.unit, v))
    const good = t.good ?? k.good,
      ch = change(f.cur, f.prev, k.unit),
      st = status(ch, good, k.alert, f.cur),
      hot = alerted(k.alert, f.cur)
    const sub =
        t.sub === false
          ? ''
          : f.cur == null
            ? (k.none?.(f) ?? (f.reading ? 'counting, for the first time…' : 'nothing on record'))
            : [k.sub?.(f), f.since ? `on record since ${when(new Date(f.since), 7)}` : ''].filter(Boolean).join(' · '),
      vs = PERIODS.find(([d]) => d === state.days)[2]
    const amt = ch
      ? k.plain
        ? `${ch.amount > 0 ? '+' : ch.amount < 0 ? '−' : ''}${show(Math.abs(ch.amount))}`
        : ch.text
      : ''
    const c =
      t.change === false
        ? ''
        : ch
          ? `<span class=c>${ARROW[ch.dir]}<b>${ch.dir === 'flat' ? 'no change' : ch.pctText}</b>${ch.dir === 'flat' ? '' : `<span class=amt>${amt}</span>`}</span>`
          : '<span class=c><span class=vs>nothing to compare</span></span>'
    // the colour of the wrong side of a chart's line: red when the figure itself is badly off, else amber
    const wrong = st === 'bad' ? COLOR.bad : COLOR.warn
    const says = { good: 'better', warn: 'a little worse', bad: hot ? 'across its line' : 'worse', neutral: '' }[st]
    const more = f.motion
      ? `${show(f.cur)} now · ${show(f.prev)} three minutes ago`
      : ch
        ? `${show(f.cur)} · was ${show(f.prev)} in ${vs}${says ? ` · ${says}` : ''}`
        : show(f.cur)
    return (
      `<div class="kt ${t.as === 'compact' && t.details ? 'standard' : t.as === 'full' ? 'hero full' : t.as}${t.details ? ' det' : ''}${t.spark === false ? ' nosp' : ''}${t.as === 'compact' && t.spark !== false && (t.chart === 'line' || t.chart === 'bars') ? ' mini' : ''} ${st}${hot ? ' alert' : ''}${t.accent ? ' accent' : ''}${opens(k.id) ? ' opens' : ''}" tabindex=0 style="--st:${COLOR[st]}${t.accent ? `;--ac:${colorOf(t.accent)}` : ''}${t.tint && !t.split ? `;--ch:${t.tint === 'neutral' ? COLOR.neutral : colorOf(t.tint)}` : ''}" data-i=${i}>` +
      `<div class=in><span class=l>${esc(k.title)}${k.motion ? '<i class=mv title="a motion KPI: it moves by the second"></i>' : ''}${made(k.id) ? '<i class=smp title="a made-up figure: this KPI is not connected to your records yet">sample</i>' : ''}</span><div class=m><b class=v>${esc(show(f.cur))}</b>${c}</div>${sub ? `<span class=s>${esc(sub)}</span>` : ''}${t.details ? `<p class=d>${esc(k.about)}<span>${esc(more)}</span></p>` : ''}${t.spark === false ? '' : drawn(f.detail ?? f.series, { as: t.chart, axis: t.axis, f, show, counted: k.how === 'sum', sides: t.split && good !== 'none' ? { above: good === 'up' ? COLOR.good : wrong, below: good === 'up' ? wrong : COLOR.good } : null, base: t.base === 'target' && t.target != null ? (daily(k) ? { v: t.target * DAYS_IN[f.by], name: 'target', says: `${show(t.target)} a day` } : { v: t.target, name: 'target' }) : t.base === 'avg' ? { v: usual(f.detail ?? f.series, k.how === 'sum'), name: 'avg' } : t.base === 'prev' && f.before?.length ? { v: mean(f.before), name: 'before' } : null })}${t.note ? `<i class=note>${esc(t.note)}</i>` : ''}</div>${editing ? `<button class=x title="take it off the panel" aria-label="remove ${esc(k.title)}"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>` : ''}</div>`
    )
  }

  // Motion KPIs move all the time: their figure counts, and their chart slides a step to the left over each step and is
  // then drawn again a step on, so it reads as one smooth drawing. They are redrawn in place — the tile itself is
  // left as it is, so one being pointed at, picked or edited is not disturbed. Nothing moves while a tile is dragged.
  let numbered = 0
  panel.frame((now) => {
    if (drag?.moved || document.hidden) return
    // the figure counts four times a second; the chart is drawn again only when its step is over
    const figures = now - numbered > 250
    if (figures) numbered = now
    shown.forEach((t, i) => {
      if (!t.k.motion) return
      const el = host.querySelector(`.kt[data-i="${i}"]`),
        sp = el?.querySelector('.sparkline.sparkline-moving')
      if (!el) return
      const due = sp && Date.now() - +sp.dataset.end >= figure(t.k.id, state.days).step
      if (!figures && !due) return
      const next = Object.assign(document.createElement('div'), { innerHTML: tile(t, i) }).firstElementChild
      for (const part of figures ? ['.v', '.c', '.d', ...(due ? ['.sparkline'] : [])] : ['.sparkline']) {
        const a = el.querySelector(part),
          b = next.querySelector(part)
        if (a && b) a.replaceWith(b)
      }
    })
    if (hov && shown[hov.i]?.k.motion) point() // the line stays on its point as the chart moves under it
  })

  // The panel cut into cells for the tiles there are, again whenever its size changes: they always fill it exactly.
  let shown = []
  function cut() {
    const box = list.viewport ?? list.el,
      w = box.clientWidth,
      h = box.clientHeight
    if (!w || !h || !shown.length) return
    const want = shown.map((t) =>
      t.as === 'full'
        ? state.layout === 'row'
          ? 4
          : 12
        : t.as === 'hero' || (t.details && state.layout === 'grid')
          ? state.layout === 'row'
            ? 3
            : 2
          : state.layout === 'row' && t.as !== 'compact'
            ? 2
            : 1,
    ) // a full tile has a row of the grid to itself; in a line of tiles: a hero is half as wide again
    const f = fit(want, w, h, state.layout)
    host.classList.toggle('min', f.min)
    host.style.height = f.min ? '' : `${h}px`
    host.style.gridTemplateColumns =
      f.min && state.layout === 'row' ? `repeat(${f.cols}, minmax(48px, 1fr))` : `repeat(${f.cols}, minmax(0, 1fr))`
    host.style.gridTemplateRows = f.min ? '' : `repeat(${f.rows}, minmax(0, 1fr))`
    host.style.gridAutoRows = f.min ? 'minmax(64px, auto)' : ''
    ;[...host.children].forEach((el, i) => {
      el.style.gridColumn = `span ${f.spans[i]}`
    })
    list.refresh?.()
  }
  function draw() {
    tellHost()
    const ts = tiles()
    host.className = `kp-tiles ${state.layout}${editing ? ' edit' : ''}`
    host.innerHTML = ts.map(tile).join('')
    shown = ts
    // in a panel, the button is on the outside of the blue line (kpis/over.js, marked)
    adder.hidden = !editing || !!unmark
    cut()
    // in a panel, the period and the layout are the title bar's to choose; and what calls for attention is said there
    const hot = ts.filter((t) => alerted(t.k.alert, figure(t.k.id, state.days).cur))
    panel.bar.set({
      sample: ts.length > 0 && ts.every((t) => made(t.k.id)),
      controls: [
        {
          title: 'the period the figures are of',
          options: PERIODS.map(([, t]) => t),
          on: PERIODS.findIndex(([d]) => d === state.days),
          pick: (i) => {
            state.days = PERIODS[i][0]
            draw()
          },
        },
        {
          title: 'how the tiles are laid out',
          options: LAYOUTS,
          on: LAYOUTS.indexOf(state.layout),
          pick: (i) => {
            state.layout = LAYOUTS[i]
            draw()
          },
        },
      ],
      stats: editing
        ? [['editing', 'click a KPI to change it · drag to reorder']]
        : hot.length
          ? [['needs a look', hot.map((t) => t.k.title).join(', '), INK.red]]
          : [],
      tools: [
        {
          icon: TILES,
          on: editing,
          title: editing
            ? 'leave editing — the changes are already kept (Esc)'
            : 'edit the KPIs: add, remove, reorder, and how each is drawn',
          run: () => edit(!editing),
        },
      ],
      actions: [
        ...(editing
          ? [
              {
                icon: '',
                text: 'Start over from a set',
                title: `replace the list with a ready-made set: ${Object.keys(SETS).join(', ')} — press again for the next`,
                run: () => {
                  const names = Object.keys(SETS)
                  state.set = names[(names.indexOf(state.set) + 1) % names.length]
                  own = fromSet(state.set)
                  keep()
                  draw()
                },
              },
            ]
          : []),
      ],
    })
  }
  // Edit mode: the tiles become things to arrange. Click one for its card, drag it to another's place, × takes it off,
  // and the last tile adds from the catalog. What is arranged is kept at once. In a tile's card each choice shows on
  // the tile as it is made, and is kept when the card is done with; Cancel puts the panel back as it was before the
  // card — a KPI swapped comes back, and one just added goes. The one on the blue line does so for the whole of it.
  const TILES =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>'
  const PLUS =
    '<svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9"/></svg>'
  let closeOpen = null
  let unmark = null
  function edit(on) {
    closeOpen?.()
    if (on === editing) return
    editing = on
    unmark?.()
    if (on) before = { own: own && copy(), set: state.set, kept: KEPT() }
    unmark = on ? marked(panel, { done: () => edit(false), cancel, add: addFrom }) : null
    if (on) mine()
    tip.off()
    draw()
  }
  /** out of edit mode with the KPIs as they were when it was gone into: all that was kept since is put back */
  let before = null
  function cancel() {
    closeOpen?.()
    own = before.own
    state.set = before.set
    if (KEPT() !== before.kept) memory?.save({ ...memory.value, kpis: before.kept ?? undefined })
    edit(false)
  }
  const changed = () => {
    keep()
    draw()
  }
  const at = (i) => host.querySelector(`.kt[data-i="${i}"]`)
  // how the editor and the list of KPIs picture a tile: this view's own drawing of it, and the styles that go with it —
  // held to the view's class, so what is drawn with them sits in an element that has it
  const PICTURES = {
    // the period's lowest, average and highest of a KPI, as its chart has them: what a target is offered from
    // for one that adds up, of its days: there is no telling a day from one hour
    range: (as) => {
      const sum = daily(byId[as.id]),
        f = figure(as.id, sum ? Math.max(7, state.days) : state.days),
        got = f.detail ?? f.series,
        by = sum ? DAYS_IN[f.by] : 1,
        xs = (got.length ? got : [f.cur ?? 0]).map((v) => v / by),
        whole = sum && xs.length > 1 ? xs.slice(0, -1) : xs
      return { lo: Math.min(...whole), avg: mean(whole), hi: Math.max(...whole) }
    },
    preview: (as) => tile({ ...as, k: byId[as.id], as: as.as ?? 'standard' }, -1),
    css: () => {
      const cs = getComputedStyle(app)
      return `:host { ${['--bg', '--dim', '--text'].map((v) => `${v}: ${cs.getPropertyValue(v)}`).join('; ')} } ${stylesOf(panel.page.doc, ['sparkline'])}${stylesOf(app.ownerDocument, ['kpis/view'])}`
    },
  }
  const copy = () => own.map((x) => ({ ...x }))
  /**
   * was: the list to go back to on Cancel — from before the KPI was added or swapped, when that is how the card came to
   * open
   */
  function openCard(i, was = copy()) {
    const k = own[i],
      el = at(i)
    if (!k || !el) return
    el.classList.add('picked')
    let touched = false
    closeOpen = card(panel, () => at(i), k, {
      change: () => {
        touched = true
        draw()
        at(i)?.classList.add('picked')
      },
      swap: () => {
        closeOpen = chooser(
          panel,
          () => at(i),
          new Set(own.map((x) => x.id)),
          (id) => {
            k.id = id
            changed()
            openCard(i, was)
          },
          null,
          true,
          PICTURES,
        )
      }, // and back to its editor, now of the KPI it became
      remove: () => {
        own.splice(i, 1)
        changed()
      },
      closed: (cancelled) => {
        at(i)?.classList.remove('picked')
        if (touched && !cancelled) keep()
      },
      cancel: () => {
        own = was
        if (KEPT() != null && KEPT() !== write(own)) keep()
        draw()
      }, // kept again only if something was kept since
      // the editor's pictures of the layouts are this KPI's own tile, drawn here with its figures and shown there small
      ...PICTURES,
    })
  }
  // Adding is a button on the panel's bottom edge, over the tiles and not among them: the tiles stay laid out exactly
  // as they will be when editing is done.
  const adder = document.createElement('button')
  adder.className = 'kp-add'
  adder.hidden = true
  adder.title = 'add a KPI from the catalog'
  adder.innerHTML = `${PLUS}Add a KPI`
  app.querySelector('.kp-body').append(adder)
  function addFrom(button) {
    closeOpen?.()
    closeOpen = chooser(
      panel,
      () => button,
      new Set(own.map((x) => x.id)),
      (id) => {
        const was = copy()
        own.push(newKpi(id))
        changed()
        openCard(own.length - 1, was)
      },
      null,
      false,
      PICTURES,
    )
  } // picked, it is on the panel and its editor opens where the list was
  adder.addEventListener('click', () => addFrom(adder))
  let drag = null
  host.addEventListener('pointerdown', (e) => {
    if (!editing || e.button !== 0) return
    const el = e.target.closest('.kt')
    if (!el) return
    e.preventDefault()
    if (e.target.closest('.x')) {
      closeOpen?.()
      own.splice(+el.dataset.i, 1)
      changed()
      return
    }
    drag = { i: +el.dataset.i, x: e.clientX, y: e.clientY, moved: false, last: -1 }
    try {
      host.setPointerCapture(e.pointerId)
    } catch {
      /* it still moves while the pointer stays over the panel */
    }
  })
  // What is picked up is seen twice: a copy of the tile goes with the pointer, and the tile itself — ghosted — sits
  // where it would be put, the others making room for it as the pointer passes them. Let go, it is there; a drag that
  // is called off puts the list back as it was.
  const ghosted = () => at(drag.i)?.classList.add('moving')
  host.addEventListener('pointermove', (e) => {
    if (!drag) return
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return
    if (!drag.moved) {
      drag.moved = true
      drag.was = own.slice()
      closeOpen?.()
      const el = at(drag.i),
        r = el.getBoundingClientRect(),
        by = scaleOf(el)
      drag.ghost = el.cloneNode(true)
      drag.ghost.classList.add('ghost')
      drag.ghost.removeAttribute('data-i')
      drag.ghost.querySelector('.x')?.remove()
      Object.assign(drag.ghost.style, { width: `${r.width / by}px`, height: `${r.height / by}px` })
      drag.dx = (drag.x - r.left) / by
      drag.dy = (drag.y - r.top) / by
      app.append(drag.ghost)
      ghosted()
    }
    const p = panel.point(e)
    drag.ghost.style.transform = `translate(${p.x - drag.dx}px, ${p.y - drag.dy}px)`
    const over = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.matches?.('.kp-tiles .kt[data-i]')),
      j = over ? +over.dataset.i : -1
    if (j < 0 || j === drag.i) {
      drag.last = -1
      return
    } // over nothing, or over its own place
    // the tile it has just changed places with, still under the pointer where tiles differ in size: not back again
    if (j === drag.last) return
    own.splice(j, 0, ...own.splice(drag.i, 1))
    drag.last = j > drag.i ? j - 1 : j + 1 // where the tile that was there is now
    drag.i = j
    draw()
    ghosted()
  })
  const drop = (e) => {
    if (!drag) return
    const d = drag
    drag = null
    d.ghost?.remove()
    if (!d.moved) return openCard(d.i)
    if (e.type === 'pointercancel') {
      own.splice(0, own.length, ...d.was)
      draw()
      return
    }
    changed()
  }
  host.addEventListener('pointerup', drop)
  host.addEventListener('pointercancel', drop)
  panel.keys((e) => {
    if (e.key === 'Escape' && editing) edit(false)
  })
  // Open waits is real, and its tile opens what is waiting: why each stopped, and what can be done about it from here
  let waiting = null
  function showWaits(el) {
    if (editing || waiting || !el?.classList.contains('opens')) return
    const i = el.dataset.i
    unpoint()
    tip.off()
    waiting = openWaits(panel, () => at(i), {
      changed: draw,
      closed: () => {
        waiting = null
      },
    })
  }
  host.addEventListener('click', (e) => showWaits(e.target.closest('.kt')))
  host.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('opens')) {
      e.preventDefault()
      showWaits(e.target)
    }
  })
  // the figures are sent by the monitor as they change
  const reread = () => {
    if (!drag && !editing) draw()
    waiting?.redraw()
  }
  panel.changes((to) => {
    if (editing) return false
    Object.assign(state, { layout: to.layout, days: +to.period })
    tip.off()
    draw()
  })
  real.follow(() => editing || shown.some((t) => t.k.motion))
  // what a tile measures, said under the pointer or the focus
  // Pointing at a tile's chart reads it: a thin white line at the point nearest the pointer, a dot on the chart there
  // (and one on its dotted line, when it has one), and a tooltip with that point — when, how much, and how it stands
  // against the period's average. Nothing shows for a tile as a whole. The line and dots are the panel's, not the
  // chart's, so they stay while a moving chart is drawn again under them.
  host.insertAdjacentHTML(
    'afterend',
    '<i class=kc-line hidden></i><i class=kc-dot hidden></i><i class="kc-dot kc-base" hidden></i>',
  )
  const [cline, cdot, cbase] = [...host.parentElement.querySelectorAll('.kc-line, .kc-dot')]
  let hov = null // { i: the tile, x, y: where the pointer is }
  const unpoint = () => {
    hov = null
    cline.hidden = cdot.hidden = cbase.hidden = true
    tip.out()
  }
  const ago = (ms) =>
    ms < 1500 ? 'now' : ms < 9e4 ? `${Math.round(ms / 1000)} s ago` : `${(ms / 6e4).toFixed(1)} min ago`
  function point() {
    const el = hov && at(hov.i),
      sp = el?.querySelector('.sparkline'),
      plot = sp?.querySelector('.plot'),
      t = hov && shown[hov.i]
    if (!plot || !t || !sp.dataset.facts) return unpoint()
    const d = JSON.parse(sp.dataset.facts),
      r = plot.getBoundingClientRect(),
      by = scaleOf(host.parentElement),
      // the chart's corner, and its size, in the panel's own pixels
      at0 = panel.point({ clientX: r.left, clientY: r.top }, host.parentElement),
      size = { w: r.width / by, h: r.height / by },
      k = t.k,
      moving = sp.classList.contains('moving')
    const show = (v) => (k.plain ? (+v).toFixed(v < 10 ? 2 : 1) : fmt(k.unit, v)),
      frac = Math.max(0, Math.min(1, (hov.x - r.left) / r.width))
    // which point, and where it is across the chart now (a moving chart's points are on their way left)
    const phase = moving ? Math.max(0, Math.min(1, (Date.now() - +sp.dataset.end) / d.step)) : 0,
      m = moving ? d.v.length - 1 : d.v.length
    let i, fx
    if (d.bars) {
      const slots = m - 0.28
      i = Math.max(0, Math.min(d.v.length - 1, Math.floor(frac * slots + phase)))
      fx = (i + 0.36 - phase) / slots
    } else {
      i = Math.max(0, Math.min(d.v.length - 1, Math.round(frac * (m - 1) + phase)))
      fx = (i - phase) / (m - 1)
    }
    if (fx < 0 || fx > 1) {
      i += fx < 0 ? 1 : -1
      fx = d.bars ? (i + 0.36 - phase) / (m - 0.28) : (i - phase) / (m - 1)
    }
    const H = 28,
      PAD = 3,
      py = (v) =>
        d.bars
          ? (H - ((v - d.lo) / (d.hi - d.lo || 1)) * (H - PAD)) / H
          : d.hi === d.lo
            ? 0.5
            : (H - PAD - ((v - d.lo) / (d.hi - d.lo)) * (H - 2 * PAD)) / H
    const x = at0.x + fx * size.w,
      v = d.v[i]
    Object.assign(cline.style, { left: `${x}px`, top: `${at0.y}px`, height: `${size.h}px` })
    Object.assign(cdot.style, {
      left: `${x}px`,
      top: `${at0.y + py(v) * size.h}px`,
      background: getComputedStyle(sp).color,
    })
    if (d.base) Object.assign(cbase.style, { left: `${x}px`, top: `${at0.y + py(d.base[1]) * size.h}px` })
    cline.hidden = cdot.hidden = false
    cbase.hidden = !d.base
    // when: the bucket, by name; a moving chart counts back from now
    const whenText = moving ? ago(Date.now() - (d.last - (d.n - 1 - i) * d.step)) : rangeOf(d, i)
    const avg = d.avg,
      off = avg ? ((v - avg) / Math.abs(avg)) * 100 : 0,
      prev = i > 0 ? d.v[i - 1] : null
    const rows = [
      [`<i style="background:${getComputedStyle(sp).color}"></i>${esc(k.title)}`, show(v)],
      [
        'against the average',
        `${off >= 0 ? '+' : '−'}${Math.abs(off).toFixed(Math.abs(off) < 10 ? 1 : 0)}% · avg ${show(avg)}`,
      ],
      ...(prev == null
        ? []
        : [
            [
              moving ? 'from the point before' : `from the ${d.by} before`,
              `${v - prev >= 0 ? '+' : '−'}${show(Math.abs(v - prev))}`,
            ],
          ]),
      ...(d.base && d.base[0] !== 'avg'
        ? [
            [
              `<i class=dot></i>${esc(d.base[0])}`,
              d.base[2]
                ? `${d.base[2]}${d.by === 'day' ? '' : ` · ${show(d.base[1])} in the ${d.by}`}`
                : show(d.base[1]),
            ],
          ]
        : []),
    ]
    tip.over(
      `<div class=tip-rows><b>${esc(whenText)}</b>${rows.map(([a, b]) => `<p><span>${a}</span><em>${esc(b)}</em></p>`).join('')}</div>`,
      { clientX: hov.x, clientY: hov.y },
    )
  }
  host.addEventListener('pointermove', (e) => {
    const sp = editing || drag ? null : e.target.closest('.kt')?.querySelector('.sparkline .plot'),
      r = sp?.getBoundingClientRect()
    if (
      r &&
      e.clientX >= r.left - 4 &&
      e.clientX <= r.right + 4 &&
      e.clientY >= r.top - 6 &&
      e.clientY <= r.bottom + 6
    ) {
      hov = { i: +e.target.closest('.kt').dataset.i, x: e.clientX, y: e.clientY }
      point()
    } else unpoint()
  })
  host.addEventListener('pointerleave', unpoint)
  host.addEventListener('pointerdown', () => {
    unpoint()
    tip.off()
  })
  list.el?.addEventListener?.('scroll', unpoint, { passive: true })
  panel.observe(list.el, () => cut())
  await real.on(reread) // before anything is drawn: a sample figure is not to be seen in a real one's place
  void KPIS
  void GROUPS // the whole catalog and its groups: what a panel's settings will pick from
  draw()
}
