// The layout editor: what a new dashboard opens on, before it has a layout, and what Edit layout goes back to.
//
//   designer(root, { done, start, cancel })
//       done(layout)   is handed the layout chosen or drawn: a tree of splits in the shape lib/gridview.js draws. A
//                      leaf is {} for a new, empty panel, or { panel } for one that was already there.
//       start          a layout to go on from (its leaves { panel, name }): the board opens on it, for editing
//       cancel()       with start: left with nothing changed
//
// It is a drawing board: a matrix of points fills the page, and they are what a line snaps to.
//   1. Pick a layout — seven common ones, or Custom.
//   2. Custom: draw the panels. Press anywhere and drag across for a horizontal line, up or down for a vertical one.
//      A line belongs to the panel it starts in and runs from one side of that panel to the other. Dragged on past
//      the panel's edge, it carries through the next panel too. While the button is down a muted line shows the
//      line that letting go would make, and the stretch actually drawn — press to pointer — is white.
//   3. A line can be dragged to move it. Clicked, it shows a handle at each end: an end dragged back shortens the line
//      (the panels either side join), dragged on it runs through the next panel; delete removes the line.
//      A click on a panel sets its width and height: a share of the board, or a fixed number of pixels.
//
//   5. The bin in a panel's corner takes the panel off: those beside it take its room.
//
// While a layout is on the board a blue line is round it (ui/layout/outline) and the page's bar is dark. A press on the
// dark leaves, the changes kept; so does Escape on a layout that was there before, once nothing is picked out. ⌘Z takes
// back the last change. On the line are Cancel, which leaves with nothing changed (a new one: back to the layouts), and
// Done, which is Save once there is something to keep.
//
// presets: ready-made dashboards to offer above the bare layouts — [{ id, name, note, tree }], tree only for the
// picture; preset(id) is told which was picked (the dashboard takes its panels and their views whole).
// escape(): told of an Escape with nothing on the board to call off — from a board with lines on it, the first one goes
// back to the choices. Returns { drawn() }: the layout on the board now, or null while nothing has been drawn.
import { INK } from '../../../lib/palette.js'
import { clamp } from '../../../lib/num.js'
import { readSize } from '../../../lib/layout.js'
import { esc } from '../../../lib/text.js'
import { TRASH } from '../../../ui/icons.js'
import { outline } from '../../../ui/layout/outline/outline.js'
import { arrive } from '../passage.js'
import { drawingBoard, E, endsOf, selOf, tidy } from './board.js'
import { CUSTOM, LAYOUTS, thumb } from './layouts.js'

/** the layout tool's mark: a board cut into panels */
export const LAYOUT_ICON =
  '<svg viewBox="0 0 16 16"><rect x="1.7" y="2.2" width="12.6" height="11.6" rx="1.6"/><path d="M6.2 2.2v11.6M6.2 8h8.1"/></svg>'

export function designer(root, { done, start = null, cancel = null, presets = [], preset = null, escape = null }) {
  const el = document.createElement('div')
  el.className = 'dz'
  el.innerHTML = `<svg></svg>
    <div class="pick${start ? ' off' : ''}"><h2>New dashboard</h2><p>${presets.length ? 'Take a ready-made dashboard, start from a layout, or draw your own.' : 'Start from a layout, or draw your own.'}</p>${presets.length ? `<h3>Ready-made</h3><div class=cards>${presets.map((g) => `<button class="card ready" data-p="${esc(g.id)}">${thumb(g.tree)}<div><b>${esc(g.name)}</b><span>${esc(g.note)}</span></div></button>`).join('')}</div><h3>Layouts</h3>` : ''}<div class=cards>${LAYOUTS.map((l) => `<button class=card data-l="${l.id}">${thumb(l.tree())}<div><b>${l.name}</b><span>${l.note}</span></div></button>`).join('')}<button class=card data-l=custom>${CUSTOM}<div><b>Custom</b><span>draw the panels yourself</span></div></button></div></div>
    <div class="hint off"></div>`
  root.replaceChildren(el)
  const svg = el.querySelector('svg'),
    pick = el.querySelector('.pick'),
    hint = el.querySelector('.hint')
  arrive(el)

  const board = drawingBoard()
  let drawing = false,
    sent = false,
    mark = null // the blue line round the board
  let down = null,
    line = null // a line being drawn: where the press was, and what it would cut
  let mv = null,
    over = null // a line being moved; the line under the pointer
  let sl = null,
    overH = null // a panel being slid between its neighbours by its handle; the handle under the pointer
  let sel = null,
    ed = null,
    // a line picked out (its end handles show); one of its ends being dragged; the handle under the pointer
    overEnd = -1
  let here = null,
    chosen = null,
    dim = null,
    dimKey = '' // the pointer; the panel whose size is being set, and its box
  const at = (e) => {
    const b = el.getBoundingClientRect()
    return { x: clamp(e.clientX - b.left, 0, b.width), y: clamp(e.clientY - b.top, 0, b.height) }
  }
  const unsaved = () => (start ? board.past.length > 0 : !!board.tree.split)
  /** away from the board: what was changed or drawn is kept, a size still being typed too */
  const away = () => {
    dim?.querySelector('input')?.blur()
    if (unsaved()) save()
    else drop()
  }
  /** away from it with nothing kept */
  const drop = () => {
    if (sent) return
    if (!start) return stage(false)
    sent = true
    cancel?.()
  }
  const actions = () => [
    {
      text: 'Cancel',
      act: 'cancel',
      quiet: true,
      title: start ? 'leave the layout as it was' : 'back to the layouts',
      onPress: drop,
    },
    unsaved()
      ? { text: 'Save', act: 'save', title: start ? 'keep the changes' : 'make the dashboard', onPress: away }
      : { text: 'Done', act: 'save', title: 'nothing was changed', onPress: away },
  ]
  const save = () => {
    closeDim()
    board.relay()
    finish(tidy(board.tree))
  }
  const pct = (v, of) => `${Math.round((v / of) * 100)}%`

  // ── a panel's size, set by hand: a share of the board, or a fixed number of pixels ──
  const closeDim = () => {
    dim?.remove()
    dim = chosen = null
    dimKey = ''
  }
  /** the layer the measures' values sit on, there for as long as the layout is being edited */
  function openDim() {
    closeDim()
    dim = document.createElement('div')
    dim.addEventListener('pointerdown', (e) => e.stopPropagation())
    dim.addEventListener('mousedown', (e) => {
      // a size being typed is taken once the button has been pressed, not under the press: it moves the button
      if (e.target.closest('.del')) e.preventDefault()
    })
    dim.addEventListener('click', (e) => {
      const del = e.target.closest('.del')
      if (del) {
        const { leaf } = board.L.leaves[+del.dataset.i]
        dim.querySelector('input')?.blur()
        if (board.remove(leaf)) sel = over = here = null
        return draw()
      }
      // a value pressed: it can be typed — 500 or 500px, 50% or 0.5
      const b = e.target.closest('button.dv')
      if (!b || b.classList.contains('off')) return
      const i = document.createElement('input'),
        kind = b.dataset.k,
        leaf = board.L.leaves[+b.dataset.i]?.leaf
      i.className = 'dv'
      i.value = b.textContent
      i.style.cssText = b.style.cssText
      i.setAttribute('aria-label', kind === 'row' ? 'width' : 'height')
      i.spellcheck = false
      b.replaceWith(i)
      i.focus()
      i.select()
      let ended = false
      const end = (ok) => {
        if (ended) return
        ended = true
        const v = ok ? readSize(i.value) : null
        i.remove()
        dimKey = ''
        if (v && leaf && board.L.rect.has(leaf)) board.resize(leaf, kind, v.value, v.unit)
        draw()
      }
      i.addEventListener('keydown', (ev) => {
        ev.stopPropagation()
        if (ev.key === 'Enter') end(true)
        else if (ev.key === 'Escape') end(false)
      })
      i.addEventListener('blur', () => end(true))
    })
    el.append(dim)
  }
  /** every panel's values, put where its measures are now (left alone while one is being typed in) */
  function placeDims() {
    if (!dim || dim.querySelector('input')) return
    let html = ''
    if (board.L.leaves.length > 1)
      board.L.leaves.forEach((r, i) => {
        const leaf = r.leaf
        if (r.x1 - r.x0 >= 34 && r.y1 - r.y0 >= 30)
          html += `<button class=del data-i=${i} style="left:${Math.round(r.x1) - 32}px;top:${Math.round(r.y0) + 8}px" title="delete this panel" aria-label="delete ${esc(leaf.name ?? `panel ${i + 1}`)}">${TRASH}</button>`
        if (r.x1 - r.x0 < 64 || r.y1 - r.y0 < 48) return // no room for them
        const m = board.measures(r)
        const of = (kind) => {
          const z = board.sizeOf(leaf, kind)
          return {
            z,
            text: z.fixed ? `${Math.round(z.px)}px` : `${+((z.px / z.of) * 100).toFixed(1)}%`,
            can: !z.whole && !!z.others,
          }
        }
        const why = (x, word, group) =>
          x.z.whole
            ? `the ${word} of the whole board`
            : !x.z.others
              ? `${word}: it takes what the others leave`
              : `${word}${x.z.shared ? ` of the ${group} this panel is in` : ''} — click to type one: 500 or 500px, 50% or 0.5`
        const tag = (x, kind, at, word, group) =>
          `<button class="dv${x.can ? '' : ' off'}" data-k=${kind} data-i=${i} style="left:${Math.round(at.x)}px;top:${Math.round(at.y)}px" title="${why(x, word, group)}">${x.text}</button>`
        html += tag(of('row'), 'row', m.row, 'width', 'column') + tag(of('col'), 'col', m.col, 'height', 'row')
      })
    if (html === dimKey) return
    dimKey = html
    dim.innerHTML = html
  }

  function draw() {
    board.size(el.clientWidth || 1, el.clientHeight || 1)
    board.relay()
    const { W, H, cw, ch } = board
    // the matrix: a point at every crossing, every fourth one a little stronger
    // the matrix itself is the page's own background (matrix, below): the same points whether the layout is being
    // edited or not
    let s = ''
    let cursor = ''
    if (drawing) {
      const all = board.L.leaves,
        hit = new Set(line?.white.map((r) => r.leaf))
      all.forEach((r, i) => {
        const w = r.x1 - r.x0,
          h = r.y1 - r.y0,
          on = r.leaf === chosen
        s += `<rect x="${r.x0 + 0.5}" y="${r.y0 + 0.5}" width="${Math.max(0, w - 1)}" height="${Math.max(0, h - 1)}" fill="${INK.bright}" fill-opacity="${hit.has(r.leaf) || on ? 0.045 : 0.012}" stroke="${INK.bright}" stroke-opacity="${on ? 0.9 : 0.3}"/>`
        if (w > 70 && h > 44 && !on)
          s += `<text x="${r.x0 + 14}" y="${r.y0 + 34}" fill-opacity=".9" style="font-size:24px;font-weight:700">${r.leaf.name ? esc(r.leaf.name) : i + 1}</text>`
      })
      const stroke = (d, a, b) => (d.hz ? `M${d.pos} ${a}V${b}` : `M${a} ${d.pos}H${b}`)
      if (line) {
        // muted: the line that letting go now would make — the whole of every panel the drag has reached. White: the
        // stretch actually drawn, from where the press was to where the pointer is.
        const { h, pos, white, a0, a1 } = line,
          seg = (a, b) => (h ? `M${a} ${pos}H${b}` : `M${pos} ${a}V${b}`)
        const wa = white[0][a0],
          wb = white.at(-1)[a1],
          from = clamp(h ? down.x : down.y, wa, wb),
          to = clamp(h ? here.x : here.y, wa, wb)
        s += `<path d="${seg(wa, wb)}" stroke="${INK.bright}" stroke-opacity=".34" stroke-width="1.5"/><path d="${seg(Math.min(from, to), Math.max(from, to))}" stroke="${INK.bright}" stroke-width="2"/>`
        s += `<text x="${h ? Math.min(from, to) + 2 : pos + 8}" y="${h ? pos - 8 : Math.min(from, to) + 12}" fill="${INK.text}">${h ? 'y ' + pct(pos, H) : 'x ' + pct(pos, W)}</text>`
      } else if (mv || over) {
        // a line that can be taken hold of, or is being moved: the whole of it, white
        const d0 = mv ?? over,
          group = mv ? board.L.lines.filter((d) => mv.group.some((g) => g.n === d.n && g.k === d.k)) : over.group
        for (const d of group) s += `<path d="${stroke(d, d.a0, d.a1)}" stroke="${INK.bright}" stroke-width="2"/>`
        cursor = d0.hz ? 'ew-resize' : 'ns-resize'
        if (mv && group[0])
          s += `<text x="${mv.hz ? group[0].pos + 8 : here.x + 12}" y="${mv.hz ? here.y - 10 : group[0].pos - 8}" fill="${INK.text}">${mv.hz ? 'x ' + pct(group[0].pos, W) : 'y ' + pct(group[0].pos, H)}</text>`
      } else if (here && !down && !overH && !sl) {
        // where a line would start: the matrix point nearest the pointer
        const x = Math.round(here.x / cw) * cw,
          y = Math.round(here.y / ch) * ch
        s += `<path d="M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}" stroke="${INK.bright}" stroke-opacity=".8"/><text x="${x + 11}" y="${y - 9}">x ${pct(x, W)} · y ${pct(y, H)}</text>`
      }
      if (sel) {
        // the line picked out: white, a handle at each end; an end being dragged shows how far it could go
        const o = ed ? (ed.end ? sel.a0 : sel.a1) : 0,
          a = ed ? Math.min(ed.at.v, o) : sel.a0,
          b = ed ? Math.max(ed.at.v, o) : sel.a1
        const ln = (u, w) => (sel.hz ? `M${sel.pos} ${u}V${w}` : `M${u} ${sel.pos}H${w}`),
          knob = (v) => {
            const [x, y] = sel.hz ? [sel.pos, v] : [v, sel.pos]
            return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" fill="${INK.bg}" stroke="${INK.bright}" stroke-width="1.5"/>`
          }
        if (ed) {
          const vs = [...ed.stops.map((x) => x.v), o]
          s += `<path d="${ln(Math.min(...vs), Math.max(...vs))}" stroke="${INK.bright}" stroke-opacity=".3" stroke-width="1.5"/>`
        }
        if (!mv)
          s +=
            (b - a > E ? `<path d="${ln(a, b)}" stroke="${INK.bright}" stroke-width="2"/>` : '') +
            knob(a) +
            (b - a > E ? knob(b) : '')
        if (ed || overEnd >= 0) cursor = sel.hz ? 'ns-resize' : 'ew-resize'
      }
      if (!line && board.L.leaves.length > 1)
        for (const r of board.L.leaves) {
          // every panel's measures: red, a tick at each end
          if (r.x1 - r.x0 < 64 || r.y1 - r.y0 < 48) continue
          const m = board.measures(r)
          // the lines dashed, their end ticks whole
          s += `<g stroke="${INK.redHot}" stroke-opacity=".45" fill="none" pointer-events="none"><path d="M${r.x0} ${m.row.y}H${r.x1}M${m.col.x} ${r.y0}V${r.y1}" stroke-dasharray="4 4"/><path d="M${r.x0 + 0.5} ${m.row.y - 5}v10M${r.x1 - 0.5} ${m.row.y - 5}v10M${m.col.x - 5} ${r.y0 + 0.5}h10M${m.col.x - 5} ${r.y1 - 0.5}h10"/></g>`
        }
      for (const h of line ? [] : board.handles()) {
        // the handle a panel between two others is moved by
        const on = sl ? sl.leaf === h.leaf : overH === h.leaf
        s += `<circle cx="${h.x}" cy="${h.y}" r="7.25" fill="${INK.bg}" stroke="${INK.bright}" stroke-opacity="${on ? 1 : 0.7}" stroke-width="1.5"/>`
        if (on) cursor = h.hz ? 'ew-resize' : 'ns-resize'
      }
      hint.innerHTML = sel
        ? '<b>Line picked</b> · drag an end to shorten it or run it on · drag the line to move it · delete removes it'
        : board.L.leaves.length < 2
          ? 'Press and drag to draw a line: <b>across</b> for a horizontal one, <b>up or down</b> for a vertical one'
          : `Drag to draw a line · drag a line to move it · click a red value to type a width or height · ⌘Z takes back the last change`
    }
    mark?.set({ actions: actions() })
    svg.style.cursor = cursor
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
    svg.innerHTML = s
    if (dim) {
      dim.style.display = line ? 'none' : ''
      placeDims()
    }
  }
  const stage = (to) => {
    drawing = to
    el.classList.toggle('draw', to)
    pick.classList.toggle('off', to)
    // the card that was pressed lets go of the keys: Enter would press it again, and the board begin again
    if (to) pick.querySelector(':focus')?.blur()
    mark?.dispose()
    mark = to ? outline(document.body, { around: root, look: 'page', onLeave: away, actions: actions() }) : null
    hint.classList.toggle('off', !to)
    down = line = mv = over = sel = ed = sl = overH = null
    closeDim()
    if (to) openDim()
    draw()
  }
  const finish = (layout) => {
    if (sent) return
    sent = true
    draw()
    Promise.resolve(done(layout))
      .catch(() => {})
      .finally(() => {
        sent = false
        draw()
      })
  }

  pick.addEventListener('click', (e) => {
    const ready = e.target.closest('.card')?.dataset.p
    if (ready) {
      if (!sent) {
        sent = true
        Promise.resolve(preset?.(ready))
          .catch(() => {})
          .finally(() => {
            sent = false
          })
      }
      return
    }
    const id = e.target.closest('.card')?.dataset.l
    if (!id) return
    if (id === 'custom') {
      board.start({})
      stage(true)
    } else finish(LAYOUTS.find((l) => l.id === id).tree())
  })
  const undo = () => {
    if (board.undo()) {
      down = line = mv = over = sel = ed = sl = overH = null
      dimKey = ''
      draw()
    }
  }

  svg.addEventListener('pointerdown', (e) => {
    if (!drawing || e.button !== 0) return
    const p = at(e)
    board.relay()
    const d = board.lineAt(p),
      grip = sel ? endsOf(sel).findIndex(([x, y]) => Math.hypot(p.x - x, p.y - y) <= 9) : -1
    try {
      svg.setPointerCapture(e.pointerId)
    } catch {
      /* a pointer that cannot be held: it still works while it stays over the board */
    }
    e.preventDefault()
    here = p
    if (grip >= 0) {
      ed = { end: grip, stops: board.stopsFor(sel, grip) }
      ed.at = ed.stops[0]
      over = null
      return draw()
    }
    const hd = board.handleAt(p)
    if (hd) {
      // a panel taken by its handle
      const r = board.L.rect.get(hd.leaf),
        pr = board.L.rect.get(hd.par)
      sl = {
        ...hd,
        ext: hd.par.parts.map((q) => {
          const b = board.L.rect.get(q)
          return hd.hz ? b.x1 - b.x0 : b.y1 - b.y0
        }),
        p0: hd.hz ? p.x : p.y,
        start: hd.hz ? r.x0 : r.y0,
        span: hd.hz ? [pr.x0, pr.x1] : [pr.y0, pr.y1],
        was: structuredClone(board.tree),
        moved: false,
      }
      sel = over = null
      return draw()
    }
    sel = null
    if (d) {
      mv = {
        group: (e.altKey ? [d] : board.run(d)).map(({ n, k }) => ({ n, k })),
        hz: d.hz,
        pos0: d.pos,
        pos: d.pos,
        was: structuredClone(board.tree),
        moved: false,
      }
      over = null
      return draw()
    } // alt: this stretch of the line alone
    const r = board.L.leaves.find((r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)
    if (r) {
      down = { ...p, leaf: r.leaf }
      line = null
    }
    draw()
  })
  svg.addEventListener('pointermove', (e) => {
    if (!drawing) return
    here = at(e)
    if (sl) board.slide(sl, sl.hz ? here.x : here.y)
    else if (ed) {
      const v = sel.hz ? here.y : here.x
      ed.at = ed.stops.reduce((b, o) => (Math.abs(o.v - v) < Math.abs(b.v - v) ? o : b))
    } else if (mv) board.moveTo(mv, mv.hz ? here.x : here.y)
    else if (down) line = board.plan(down, here)
    else {
      board.relay()
      const d = board.lineAt(here)
      over = d ? { ...d, group: e.altKey ? [d] : board.run(d) } : null
      overEnd = sel ? endsOf(sel).findIndex(([x, y]) => Math.hypot(here.x - x, here.y - y) <= 9) : -1
    }
    overH = !sl && !ed && !mv && !down ? (board.handleAt(here)?.leaf ?? null) : null
    if (overH) over = null
    draw()
  })
  svg.addEventListener('pointerleave', () => {
    if (!down && !mv && !ed && !sl) {
      here = over = overH = null
      draw()
    }
  })
  const up = (ok) => {
    if (sl) {
      if (ok && sl.moved) board.past.push(sl.was)
      else if (sl.moved) board.tree = sl.was
      sl = null
      dimKey = ''
      return draw()
    } // a panel let go where it was slid to
    if (ed) {
      // an end let go: the board takes the panels of the stop it rests on
      if (ok && ed.at.rects) {
        const o = ed.end ? sel.a0 : sel.a1,
          v = ed.at.v
        board.reshape(ed.at.rects)
        sel = Math.abs(v - o) < E ? null : { ...sel, [ed.end ? 'a1' : 'a0']: v }
      }
      ed = null
      return draw()
    }
    if (mv) {
      // a line let go: moved, it stays there; only pressed, it is picked out — either way its handles show
      if (ok && mv.moved) board.past.push(mv.was)
      else if (mv.moved) board.tree = mv.was
      board.relay()
      const group = ok ? board.L.lines.filter((d) => mv.group.some((g) => g.n === d.n && g.k === d.k)) : []
      sel = group.length ? selOf(group) : null
      mv = null
      return draw()
    }
    if (!down) return
    if (ok && line) {
      board.keep()
      for (const r of line.white) board.cut(r.leaf, line.h ? 'col' : 'row', line.pos)
    }
    down = line = null
    draw()
  }
  svg.addEventListener('pointerup', () => up(true))
  svg.addEventListener('pointercancel', () => up(false))
  const key = (e) => {
    if (!el.isConnected) return removeEventListener('keydown', key, true)
    if (e.target.tagName === 'INPUT') return
    if (e.key === 'Escape' && !(drawing && (down || mv || ed || sl || sel))) {
      if (start) return away()
      return drawing && (board.tree.split || !escape) ? stage(false) : escape?.()
    }
    if (!drawing) return
    if (e.key === 'Escape' && (down || mv || ed || sl)) {
      e.preventDefault()
      up(false)
    } else if (e.key === 'Escape' && sel) {
      sel = null
      draw()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !ed) {
      // the whole line taken away, where the panels either side can join
      e.preventDefault()
      board.relay()
      const gone = board.stopsFor(sel, 0).find((o) => o.rects && Math.abs(o.v - sel.a1) < E)
      if (gone) {
        board.reshape(gone.rects)
        sel = null
        draw()
      }
    } else if (e.key === 'Escape' && chosen) {
      closeDim()
      draw()
    } else if (e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
      e.preventDefault()
      undo()
    }
  }
  addEventListener('keydown', key, true)
  new ResizeObserver(draw).observe(el)
  if (start) {
    board.start(structuredClone(start))
    stage(true)
  } else draw() // a layout that is already there: straight to the board, its panels on it
  return {
    drawn: () => {
      if (!drawing || !board.tree.split) return null
      closeDim()
      board.relay()
      return tidy(board.tree)
    },
  }
}
