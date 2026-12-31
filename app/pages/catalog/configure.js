// Configure: a view as it is set up on a dashboard. A panel of its own — title bar and all — taken by any edge or
// corner to try it at a size, and on its left the settings such a panel has: the very form a dashboard's are made of
// (pages/settings/form.js). Down the left are its presets, to edit, add to or start from (pages/settings/presets.js).
// The two stand side by side in the middle until either is dragged by its handle; a double-click on a handle puts them
// back. What is set shows at once, and is in the address (state.js).
//   configure({ seat, reset, onSet }) → { el, show(state, scene, sample), leave() }
//     seat(scene, set, { sample, … }) → the view in an element, as the stage makes them
//     reset(set): other settings, taken by it as it is → false: it is to be drawn again
//     onSet({ params, panel, size, preset })
import { titlebar, seat as under } from '../../ui/layout/titlebar/titlebar.js'
import { field, textBox } from '../../ui/primitive/field/field.js'
import { optionSections, panelSection } from '../settings/form.js'
import { ownConfig, usualBar } from '../../lib/setup.js'
import { known, presets } from '../settings/presets.js'
import { preview } from '../settings/preview.js'
import { panelOf } from './state.js'
import { sizesFor } from './sizes.js'
import { EDGES, HEAD, MARGIN, placed, resized, sizeOf } from './box.js'
import { h } from '../../ui/el.js'
import { domainOf } from '../../stores/root.js'

const DOTS =
  '<svg viewBox="0 0 10 16" width="8" height="13" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg>'
const GAP = 24,
  NAMES = { n: 'top', s: 'bottom', e: 'right', w: 'left' }
export function configure({ seat, reset, onSet }) {
  const view = h('div', { class: 'cfg-view' }),
    says = h('span'),
    hint = 'drag to move · double-click to put both back in the middle',
    lift = h('div', { class: 'cfg-lift', title: hint }, h('i', { html: DOTS }), says),
    box = h('div', { class: 'cfg-box' }, lift, view)
  const pre = presets({
      read: () => ({
        config: ownConfig(scene, draft.config),
        look: { bar: draft.bar, live: draft.live },
        memory: memory.data,
      }),
      use,
      shot: (box, p) =>
        preview(box, {
          viz: scene,
          config: p.config,
          memory: p.memory,
          w: r.w,
          h: r.h,
          lazy: true,
          domain: domainOf(window, records),
        }),
      onPick: () => {
        if (scene) change()
      },
      split: true,
    }),
    name = h('b'),
    head = h('header', { title: hint }, h('i', { html: DOTS }), name, h('span', {}, 'Panel settings')),
    panel = h('aside', { class: 'cfg-panel', 'aria-label': 'panel settings' }, head, pre.el),
    el = h('div', { class: 'cfg' }, panel, box),
    all = h('div', { class: 'cfg-all' }, h('aside', { class: 'cfg-list', 'aria-label': 'presets' }, pre.list), el)
  let scene = null,
    draft = null,
    sent = '',
    drawn = '',
    records = null,
    memory = null,
    want = null,
    at = null,
    r = null,
    side = null,
    moved = false,
    later = 0,
    over = null,
    W = null,
    H = null
  // at: where the view was left (null: the middle) · side: where the settings were (null: just left of the view)
  const whole = () => ({ w: el.clientWidth, h: el.clientHeight }),
    room = () => {
      const a = whole()
      return side ? a : { ...a, x: panel.offsetWidth + GAP }
    }

  // ── the two of them: where they are, and the view's size ──
  function put(next) {
    r = next
    box.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`
    const [lo, hi] = scene.fit ?? [0, Infinity],
      shape = r.w / r.h,
      ok = shape >= lo * 0.98 && shape <= hi * 1.02
    says.replaceChildren(
      `${r.w} × ${r.h}`,
      ...(ok ? [] : [h('em', {}, shape < lo ? 'narrower than it suits' : 'wider than it suits')]),
    )
    for (const [i, v] of [
      [W, r.w],
      [H, r.h],
    ])
      if (i && i !== document.activeElement) i.value = v
  }
  /**
   * the settings: left of the view, on its middle line — or where they were left. They stay there as the form grows and
   * shrinks, as far as they fit
   */
  let level = null
  function stand() {
    const a = whole(),
      H = panel.offsetHeight,
      W = panel.offsetWidth,
      fit = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)))
    if (!side) level ??= Math.max(HEAD, r.y + r.h / 2 - H / 2)
    panel.style.left = fit(side?.x ?? r.x - GAP - W, MARGIN, a.w - MARGIN - W) + 'px'
    panel.style.top = fit(side?.y ?? level, MARGIN, a.h - MARGIN - H) + 'px'
  }
  const place = () => {
    if (scene && el.clientWidth) {
      panel.style.maxHeight = el.clientHeight - 2 * MARGIN + 'px'
      put(placed(want, room(), at))
      stand()
    }
  }
  const middle = () => {
    at = side = level = null
    moved = false
    place()
  }
  /** something taken by its handle: the other one stays where it is */
  function handle(grab, what, set) {
    grab.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      grab.setPointerCapture(e.pointerId)
      el.classList.add('moving')
      for (const x of [box, panel]) x.style.zIndex = x === what ? 2 : 1
      const x = what.offsetLeft - e.clientX,
        y = what.offsetTop - e.clientY
      const move = (m) => {
        if (!moved) {
          moved = true
          at = { x: r.x, y: r.y }
          side = { x: panel.offsetLeft, y: panel.offsetTop }
        }
        set({ x: x + m.clientX, y: y + m.clientY })
        place()
      }
      const done = () => {
        grab.removeEventListener('pointermove', move)
        grab.removeEventListener('lostpointercapture', done)
        el.classList.remove('moving')
        at &&= { x: r.x, y: r.y }
        side &&= { x: panel.offsetLeft, y: panel.offsetTop }
      }
      grab.addEventListener('pointermove', move)
      grab.addEventListener('lostpointercapture', done)
    })
    grab.addEventListener('dblclick', middle)
  }
  handle(lift, box, (to) => {
    at = to
  })
  handle(head, panel, (to) => {
    side = to
  })
  const keep = () => {
    want = { w: r.w, h: r.h }
    at = { x: r.x, y: r.y }
    send()
  }
  new ResizeObserver(() => {
    if (!moved) level = null
    place()
  }).observe(el)
  new ResizeObserver(() => {
    if (r) stand()
  }).observe(panel)
  for (const edge of EDGES) {
    const grip = h('div', {
      class: `cfg-grip at-${edge}`,
      title: 'drag to resize · double-click to put it back',
      ...(edge.length === 1
        ? {
            role: 'separator',
            tabindex: '0',
            'aria-label': `${NAMES[edge]} edge`,
            'aria-orientation': 'ns'.includes(edge) ? 'horizontal' : 'vertical',
          }
        : null),
    })
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      grip.setPointerCapture(e.pointerId)
      el.classList.add('sizing')
      const from = r,
        move = (m) => {
          put(resized(from, edge, m.clientX - e.clientX, m.clientY - e.clientY, room()))
          stand()
        }
      const done = () => {
        grip.removeEventListener('pointermove', move)
        grip.removeEventListener('lostpointercapture', done)
        el.classList.remove('sizing')
        if (r !== from) keep()
      }
      grip.addEventListener('pointermove', move)
      grip.addEventListener('lostpointercapture', done)
    })
    grip.addEventListener('dblclick', () => {
      want = usual()
      if (!moved) at = level = null
      place()
      send()
    })
    grip.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]
      if (!by) return
      e.preventDefault()
      e.stopPropagation()
      put(resized(r, edge, ...by, room()))
      stand()
      keep()
    })
    box.append(grip)
  }
  const usual = () => {
    const all = sizesFor(scene.fit)
    return all.find((z) => z.id === 'large') ?? all.find((z) => z.suits) ?? all[0]
  } // a strip has no large

  // ── the panel: the view in it, under its title bar ──
  function draw() {
    const set = ownConfig(scene, draft.config),
      of = JSON.stringify([scene.id, records, draft.title, draft.bar, draft.live]),
      key = of + JSON.stringify(set)
    if (key === drawn) return
    const same = drawn.startsWith(of)
    drawn = key
    if (same && reset(set)) return
    const bar =
      draft.bar === 'none'
        ? null
        : titlebar(null, {
            title: draft.title.trim() || scene.title,
            clock: draft.live ? 'now' : null,
            gear: () => panel.querySelector('input, button')?.focus(),
          })
    over?.dispose()
    over = bar
    const f = seat(scene, set, { sample: records, memory, live: draft.live, bar })
    if (bar) under(f, bar, draft.bar)
    view.replaceChildren(f, ...(bar ? [bar.el] : []))
  }

  // ── its settings ──
  function send() {
    const look = { ...(draft.title.trim() ? { title: draft.title.trim() } : null), ...panelOf(scene, draft) },
      params = ownConfig(scene, draft.config)
    sent = JSON.stringify([params, look, pre.on])
    onSet({ params, panel: look, size: `${want.w}x${want.h}`, preset: pre.on })
  }
  const change = (wait = 0) => {
    pre.changed()
    clearTimeout(later)
    later = setTimeout(() => {
      draw()
      send()
    }, wait)
  }
  /**
   * what the view keeps for itself: it is part of how it is set up, and drawn again only when it is another preset's
   */
  const keeps = (data) => ({
    data: data ?? null,
    save(d) {
      this.data = d
      if (memory === this) pre.changed()
    },
  })
  function use(p) {
    draft.config = { ...p.config }
    if (p.look) {
      draft.bar = p.look.bar ?? usualBar(scene)
      draft.live = p.look.live !== false
    }
    memory = keeps(p.memory)
    drawn = ''
    form()
    change()
  }
  function form() {
    const on = {
      change,
      redraw: () => {
        form()
        change()
      },
    }
    const px = (kind) => {
      const b = textBox(null, {
          type: 'number',
          value: want[kind],
          mark: kind.toUpperCase(),
          onInput: (t) => {
            if (+t < 40) return
            want = { ...want, [kind]: Math.round(+t) }
            place()
            change(500)
          },
        }),
        i = b.input
      i.addEventListener('blur', () => {
        want = { w: r.w, h: r.h }
        i.value = r[kind]
      })
      return b
    } // left, it says what it came to: no more than there is room for
    const w = px('w'),
      h = px('h')
    W = w.input
    H = h.input
    pre.form.replaceChildren(
      panelSection(scene, draft, on, [
        field(null, { label: 'Width', control: w.el, hint: 'Pixels. Or drag any edge of the panel.' }).el,
        field(null, { label: 'Height', control: h.el }).el,
      ]),
      ...optionSections(scene, draft, on),
    )
  }
  return {
    el: all,
    show(s, to, sample) {
      const other = scene !== to,
        size = sizeOf(s.size),
        said = JSON.stringify([s.params, s.panel, s.preset])
      if (other || records !== sample) {
        clearTimeout(later)
        memory = keeps(known(to.id, s.preset)?.memory)
        drawn = ''
      } else if (said !== sent && s.preset !== pre.on) {
        memory = keeps(known(to.id, s.preset)?.memory)
        drawn = ''
      }
      const again = records !== sample
      records = sample
      scene = to
      name.textContent = to.title
      if (other) {
        want = size ?? usual()
        if (!moved) at = level = null
      } else if (size) want = size
      const before = sent
      if (other || said !== sent) {
        // not what was just set here: an example, Reset, a link, another view
        clearTimeout(later)
        sent = said
        draft = {
          config: { ...s.params },
          title: s.panel.title ?? '',
          bar: s.panel.bar ?? usualBar(to),
          live: s.panel.live !== 'off',
        }
        form()
      }
      place()
      draw()
      if (other || again || said !== before) pre.open(to, { on: s.preset })
    },
    leave() {
      clearTimeout(later)
      scene = null
      drawn = ''
      view.replaceChildren()
    },
  }
}
