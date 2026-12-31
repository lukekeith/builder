// A view drawn for show in a box: laid out at the size its panel would be (no bigger than `most` on its long side, the
// shape kept, but for a thin strip's) and scaled down to fit, so it is as it would be in the panel. It takes no press,
// wheel or key.
//   preview(box, { viz, config, w, h, most, lazy, bar, live, title, memory, pin, panel, domain, session, linked })
//     panel: the id of the panel it is a preview of. The view is told it is one (panel.preview): it reads the page's
//     state and changes none
//     bar: 'top' | 'bottom' — its title bar is drawn too, and the view hands it its controls and figures · 'none' — not
//     lazy: drawn once it is about to come into sight · domain · session · linked: as a view's seat has them
//     (lib/seat.js)
// Drawn in a box that has the same view already, with nothing but other settings, that one takes them as it is if it
// can. Otherwise the old picture stays until the new one is drawn.
// It goes when its box leaves the page, or when another is drawn in the box.
import { goesWith, seatView } from '../../lib/seat.js'
import { h as make, names } from '../../ui/el.js'
import { titlebar, seat } from '../../ui/layout/titlebar/titlebar.js'

const NEAR = '800px',
  drawn = new WeakMap(), // box → the picture in it: { of, change(set), wrap, go() }
  coming = new WeakMap() // box → the one that is to take its place, once it is drawn

/** run() once the element is in sight, or nearly; → off() */
function whenNear(el, run) {
  const sight = new IntersectionObserver(
    (all) => {
      if (all.some((e) => e.isIntersecting)) {
        sight.disconnect()
        run()
      }
    },
    { rootMargin: NEAR, scrollMargin: NEAR },
  )
  sight.observe(el)
  return () => sight.disconnect()
}

export function preview(
  box,
  {
    viz,
    config = {},
    w,
    h,
    most = 900,
    lazy = false,
    bar = 'none',
    live = true,
    title = '',
    memory = null,
    pin = null,
    panel = null,
    domain,
    session = undefined, // one of its own
    linked = [],
  },
) {
  const set = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== '' && v != null)),
    bw = box.clientWidth || 236,
    bh = box.clientHeight || 132,
    of = JSON.stringify([viz.id, w, h, bw, bh, most, bar, live, title, memory, pin, panel]),
    had = drawn.get(box)
  coming.get(box)?.go()
  if (!lazy && had?.of === of && had.change(set)) return
  const k0 = Math.min(1, most / Math.max(w, h)),
    vw = Math.round(Math.max(w * k0, Math.min(w, 180))),
    // a thin strip keeps its thickness: made thinner still, it would draw itself another way
    vh = Math.round(Math.max(h * k0, Math.min(h, 180)))
  const k = Math.min((bw - 2) / vw, (bh - 2) / vh, 1)
  const el = make('div', { class: 'preview-view' }),
    over = bar === 'none' ? null : titlebar(null, { title: title || viz.title, clock: live ? 'now' : null })
  const stage = make(
    'div',
    {
      class: names('preview', { plain: '', small: 'preview-small' }, lazy ? 'small' : 'plain'),
      role: 'img',
      'aria-label': `${viz.title}, a preview`,
      style: `width:${vw}px;height:${vh}px;transform:scale(${k})`,
    },
    el,
    over?.el,
  )
  const wrap = make('i', { style: `width:${Math.floor(vw * k)}px;height:${Math.floor(vh * k)}px` }, stage)
  stage.inert = true
  if (over) seat(el, over, bar)
  let view = null
  const draw = () => {
    view = seatView(el, {
      view: viz.name,
      set,
      session,
      domain,
      linked,
      id: panel,
      title,
      preview: true,
      pin,
      live,
      bar: over,
      memory: { data: memory, save() {} },
    })
  }
  const mine = { of, wrap, change: (to) => !!view?.change(to), go: () => {} },
    // the one before it is seen until this one is there to see
    after = !lazy && !!had?.wrap.isConnected
  const here = () => {
    if (coming.get(box) === mine) coming.delete(box)
    wrap.classList.remove('preview-coming')
    drawn.set(box, mine)
    box.replaceChildren(wrap)
    had?.go()
  }
  let off = () => {}
  mine.go = () => {
    if (drawn.get(box) === mine) drawn.delete(box)
    if (coming.get(box) === mine) coming.delete(box)
    off()
    view?.dispose()
    over?.dispose()
    wrap.remove()
  }
  if (after) {
    coming.set(box, mine)
    wrap.classList.add('preview-coming')
    box.append(wrap)
    draw()
    view.drawn.then(() => {
      if (coming.get(box) === mine) here()
    })
  } else {
    here()
    if (lazy) off = whenNear(wrap, draw)
    else draw()
  }
  goesWith(wrap, mine.go)
}
