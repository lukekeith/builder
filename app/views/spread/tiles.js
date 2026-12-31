// The legend of Spread: a tile for each peak, with its color, its name and what is usual, on one side of the land. The
// line between them is dragged to give either more room, and the panel keeps it; a double click puts it back. What the
// tiles show follows their size (lib/tiles.js), as the Token monitor's do.
//
//   const t = tiles(panel, { root, body, row, grip, side, lit(i) })   side: top, right, bottom or left, or null: none
//     root: it is told how it is laid out, by its classes · lit(i): the tile pointed at, or -1
//   t.set(list)     [{ name, value, says, hue, late, idle }] in order; those there is no room for are left
//                   out, the ones where nothing goes on (idle) before the others
//   t.side(s)       they are on another side
//   t.layout()      after a change of size
//   t.light(i)      the tile that is brighter, or -1
import { arrange, held } from '../../lib/tiles.js'
import { esc } from '../../lib/text.js'

export function tiles(panel, { root, body, row, grip, side, lit }) {
  const share = { high: null, wide: null, ...(panel.memory.value?.share ?? null) }
  let list = [],
    bar = null, // as laid out: { axis, total, size }
    said = '',
    on = -1

  function layout() {
    const W = body.clientWidth,
      H = body.clientHeight,
      beside = (side === 'left' || side === 'right') && W >= 420,
      small = !side || !list.length || H < (beside ? 110 : 170) || W < 200
    row.hidden = grip.hidden = small
    root.classList.toggle('beside', beside)
    for (const s of ['top', 'left', 'right']) root.classList.toggle(s, side === s && (s === 'top' || beside))
    if (small) return
    const axis = beside ? 'wide' : 'high',
      total = beside ? W : H,
      usual = beside
        ? Math.max(Math.min(250, W * 0.42), Math.min(320, W * 0.27))
        : H > W
          ? Math.max(150, H * 0.34)
          : Math.max(77, Math.min(104, H * 0.17)),
      size = held(share[axis] == null ? usual : share[axis] * total, total, beside)
    bar = { axis, total, size }
    row.style.width = beside ? `${size}px` : ''
    row.style.height = beside ? '' : `${size}px`
    grip.setAttribute('aria-orientation', beside ? 'vertical' : 'horizontal')
    grip.setAttribute('aria-valuenow', Math.round((size / total) * 100))
    const { cols, rows, n, tile, form } = arrange({
        w: beside ? size : W,
        h: beside ? H : size - 1,
        count: list.length,
        map: false,
      }).figures,
      val =
        form === 'name' ? 18 : Math.round(Math.max(20, Math.min(32, tile * 0.2, ((beside ? size : W) / cols) * 0.17)))
    row.classList.toggle('name', form === 'name')
    row.style.setProperty('--n', cols)
    row.style.setProperty('--val', `${val}px`)
    const html = list
      .map((t, i) => ({ t, i }))
      .sort((a, b) => Number(a.t.idle) - Number(b.t.idle) || a.i - b.i)
      .slice(0, n)
      .sort((a, b) => a.i - b.i)
      .map(
        ({ t, i }, j) =>
          `<div data-i=${i} class="${[Math.floor(j / cols) < rows - 1 ? 'over' : '', j % cols === cols - 1 ? 'end' : '', i === on ? 'on' : ''].join(' ').trim()}" style="--c:${t.hue}"><small><i></i>${esc(t.name)}</small><b>${esc(t.value)}</b><em${t.late ? ` style="color:${t.late}"` : ''}>${esc(t.says)}</em></div>`,
      )
      .join('')
    if (html !== said) row.innerHTML = said = html
  }
  const resize = (px) => {
      share[bar.axis] = px == null ? null : held(px, bar.total, bar.axis === 'wide') / bar.total
      layout()
    },
    keep = () => panel.memory.save({ ...panel.memory.value, share: { ...share } }),
    sizeAt = (e) => {
      const { x, y } = panel.point(e, body)
      if (bar.axis === 'wide') return side === 'left' ? x : body.offsetWidth - x
      return side === 'top' ? y : body.offsetHeight - y
    }
  panel.on(grip, 'pointerdown', (e) => {
    if (e.button || !bar) return
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
    grip.classList.add('on')
    const off = bar.size - sizeAt(e)
    let moved = false
    const move = (e) => {
        moved = true
        resize(sizeAt(e) + off)
      },
      done = () => {
        grip.classList.remove('on')
        grip.removeEventListener('pointermove', move)
        grip.removeEventListener('lostpointercapture', done)
        if (moved) keep()
      }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', done)
  })
  panel.on(grip, 'dblclick', () => {
    resize(null)
    keep()
  })
  panel.on(grip, 'keydown', (e) => {
    const way = (bar?.axis === 'wide' ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 })[e.key]
    if (!way || !bar) return
    e.preventDefault()
    e.stopPropagation()
    resize(bar.size + way * 16 * (side === 'top' || side === 'left' ? 1 : -1))
    keep()
  })
  panel.on(row, 'pointermove', (e) => lit(+(e.target.closest('[data-i]')?.dataset.i ?? -1)))
  panel.on(row, 'pointerleave', () => lit(-1))

  return {
    layout,
    side(to) {
      if (to === side) return
      side = to
      layout()
    },
    set(next) {
      list = next
      layout()
    },
    light(i) {
      if (i === on) return
      on = i
      for (const el of row.children) el.classList.toggle('on', +el.dataset.i === i)
      said = '' // as it is written no longer says which is on
    },
  }
}
