// What a view is given to draw with: its settings, the page's clock and records, its title bar, its element — and the
// only way it hears events, runs frames or keeps time, so that all of it is undone when the panel goes. A view reaches
// for nothing of the page it is on. Its draw.js is `mount(panel)`, which may be called again on a fresh element, and
// two panels may show the same view at once.
//
//   const p = makePanel(view, host, values)   view: its definition (schema/view.js) and its mount(panel)
//   await p.mount()     draws it; settles when it is drawn, or has said why it can't be. On a dashboard, one that found
//                       nothing to draw (Nothing) is drawn anew when another project or run is looked at
//   p.dispose()         undoes everything added through the panel, and takes its element away
//   p.panel             the panel as it is now: a new one after each restart
//   p.pause(on)         its frames stop, and go on where they were
//   p.change(values)    other settings, taken by the view as it is (panel.changes) → false: it can't, and is to be
//                       drawn again
//
// host: what the panel is in (lib/cell.js, lib/pagehost.js):
//   { named?(view), form, id, title, preview, pin, session, data(panel), element(), keys, bar, live, memory, waiting,
//   settings, page, linked, actions(list), layer(panel), choose(key, value) }
import * as mobx from '../vendor/mobx.esm.js'
import { read } from '../schema/options.js'
import { scaleOf } from '../ui/el.js'
import { classOf, sheetOf } from './style.js'

/**
 * there is nothing on record for a view to draw: not a fault of the view's. `throw new Nothing('…what to do about it')`
 */
export class Nothing extends Error {}

/** once what was just changed is on the screen: the frame after the next one (or soon, in a page out of sight) */
export const painted = () =>
  new Promise((/** @type {(v?: any) => void} */ resolve) => {
    const t = setTimeout(resolve, 120)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(t)
        resolve()
      }),
    )
  })

/** the pointer in an element's own pixels, however big the element is drawn (a preview is drawn scaled) */
export function pointIn(el, e) {
  const r = el.getBoundingClientRect(),
    by = scaleOf(el)
  return { x: (e.clientX - r.left) / by, y: (e.clientY - r.top) / by }
}

const never = new Promise(() => {})

/** one mounting of a view: the panel it is given, and what undoes it */
let made = 0
function one(view, host, values, { restart, choose }) {
  const key = `p${++made}`
  const undo = new Set(),
    frames = new Set(),
    el = host.element(classOf(view.name))
  let gone = false,
    waits = false, // it found nothing to draw and has gone, but what it said is still there to be read, and pressed
    paused = false,
    given = values, // what its settings were read from
    takes = null // how the view takes other settings without being drawn again
  /** keeps the way to undo something; asked for once the panel has gone, it is undone at once */
  const keep = (off) => {
    if (gone) {
      off()
      return () => {}
    }
    undo.add(off)
    return () => {
      if (undo.delete(off)) off()
    }
  }
  const { session, bar } = host
  const box = mobx.observable.box({ w: el.clientWidth, h: el.clientHeight }, { deep: false })
  const observe = (target, fn) => {
    if (gone) return () => {}
    const o = new ResizeObserver(fn)
    for (const t of [target].flat()) o.observe(t)
    return keep(() => o.disconnect())
  }
  let sized = false
  const panel = {
    id: host.id,
    view,
    title: host.title,
    preview: !!host.preview,
    form: host.form,
    el,
    options: Object.freeze(read(view, values)),
    get context() {
      return session.selection.context
    },
    pinned: host.pin != null,
    clock: session.clock,
    timelines: session.timelines,
    /** what was picked on the dashboard, as it was said; set: something is picked here */
    selection: {
      get now() {
        return session.selection.now
      },
      set: (work) => {
        if (!gone || waits) session.selection.pick(work)
      },
    },
    /** { w, h } of the element, in its own pixels (observed) */
    get size() {
      if (!sized && !gone) {
        sized = true
        observe(el, () => mobx.runInAction(() => box.set({ w: el.clientWidth, h: el.clientHeight })))
      }
      return box.get()
    },
    data: null,
    memory: {
      get value() {
        return host.memory?.data ?? null
      },
      get kept() {
        return !!host.memory
      },
      save(next) {
        if (!gone) host.memory?.save(next)
      },
    },
    bar: {
      present: !!bar,
      live: host.live !== false,
      says: !!bar?.live /* it has a Live of its own */,
      title: bar?.title ?? '',
      set(v) {
        if (!gone) bar?.set(v)
      },
      scope(name) {
        if (!gone) bar?.scope(name)
      },
    },
    loading: {
      start() {
        if (!gone) host.waiting?.start()
      },
      done() {
        if (!gone) host.waiting?.done()
      },
    },
    get layer() {
      return (this._layer ??= host.layer(panel))
    },
    /** the page it is on, for what floats over every panel (lib/onpage.js) */
    page: host.page,
    /** the runs the page was opened on, by a link to them */
    linked: host.linked ?? [],
    /**
     * what can be done here, [{ name, title, on, run }…], where the page has a place for it and there is no title bar
     */
    actions: (list) => {
      if (!gone && !bar) host.actions?.(list)
    },
    settings: !!host.settings,
    openSettings: () => host.settings?.(),
    /**
     * a setting changed in the view itself, on a page of its own: kept in its address, and there when it is drawn again
     * (null: no longer set)
     */
    choose(key, value) {
      if (!gone) {
        choose(key, value)
        host.choose?.(key, value)
      }
    },
    /**
     * fn(options, was): it has other settings, and goes on as it is with them. A view that never asks for them, or
     * whose fn gives false, is drawn again instead
     */
    changes(fn) {
      takes = fn
    },
    restart(why) {
      if (!gone) restart(why)
    },
    /** a name for an id inside the view, this panel's own: two of a view may be on a page */
    uid: (name) => `${key}-${name}`,
    point: (e, of = el) => pointIn(of, e),
    focus: () => el.focus({ preventScroll: true }),
    on(target, type, fn, options) {
      if (gone) return () => {}
      target.addEventListener(type, fn, options)
      return keep(() => target.removeEventListener(type, fn, options))
    },
    /** the keys pressed while the panel has the keyboard; first: ahead of whatever else in it listens for them */
    keys: (fn, { first = false } = {}) => panel.on(host.keys ?? el, 'keydown', fn, first),
    /**
     * react(fn): runs now, and again when what it read changes · react(get, fn, options): fn(value) when get() gives
     * another
     */
    react: (get, fn, options) => (gone ? () => {} : keep(fn ? mobx.reaction(get, fn, options) : mobx.autorun(get))),
    /** fn(now) every frame, until the off() it returns. One that throws stops there, and is logged */
    frame(fn) {
      if (gone) return () => {}
      const f = {
        id: 0,
        run(now) {
          f.id = 0
          fn(now)
          if (frames.has(f) && !paused) f.id = requestAnimationFrame(f.run)
        },
      }
      frames.add(f)
      if (!paused) f.id = requestAnimationFrame(f.run)
      return keep(() => {
        frames.delete(f)
        cancelAnimationFrame(f.id)
      })
    },
    observe,
    after(ms, fn) {
      if (gone) return () => {}
      const off = keep(() => clearTimeout(t)),
        t = setTimeout(() => {
          off()
          fn()
        }, ms)
      return off
    },
    every(ms, fn) {
      if (gone) return () => {}
      const t = setInterval(fn, ms)
      return keep(() => clearInterval(t))
    },
    /** fn() before the next frame, once */
    next(fn) {
      if (gone) return () => {}
      const off = keep(() => cancelAnimationFrame(t)),
        t = requestAnimationFrame((now) => {
          off()
          fn(now)
        })
      return off
    },
    cleanup: keep,
    /**
     * another view, drawn in this panel in this one's place: its own settings, styles and name, and the rest is this
     * panel's. bar: the title bar it is given (panel.bar), where that is not this panel's own
     */
    async draw(other, { bar = panel.bar } = {}) {
      const name = classOf(other.name)
      el.classList.add(name)
      host.named?.(other)
      try {
        const { mount } = await loaded(other)
        const inner = Object.create(panel, {
          view: { value: other },
          bar: { value: bar },
          options: { value: Object.freeze(read(other, given)), writable: true },
          // it is told in its own options, not in those of the view that draws it
          changes: {
            value: (fn) =>
              panel.changes(() => {
                const was = inner.options
                inner.options = Object.freeze(read(other, given))
                return fn(inner.options, was)
              }),
          },
        })
        return await mount(inner)
      } catch (e) {
        el.classList.remove(name)
        host.named?.(view)
        throw e
      }
    },
    /** what a promise gives, for as long as the panel is there: a view that has gone never hears */
    still: (p) =>
      Promise.resolve(p).then(
        (v) => (gone ? never : v),
        (e) => {
          if (gone) return never
          throw e
        },
      ),
    get gone() {
      return gone
    },
  }
  panel.data = host.data?.(panel) ?? null
  host.named?.(view)
  return {
    panel,
    el,
    change(values) {
      if (gone || !takes) return false
      const was = panel.options,
        to = Object.freeze(read(view, values))
      if (JSON.stringify(was) === JSON.stringify(to)) return true
      // what only an address asks for (which run, which records) is what the view was drawn for
      if (view.addressing?.some(({ key }) => JSON.stringify(was[key]) !== JSON.stringify(to[key]))) return false
      given = values
      panel.options = to
      if (takes(to, was) !== false) return true
      panel.options = was
      return false
    },
    pause(on) {
      if (paused === on) return
      paused = on
      for (const f of frames) {
        if (on) {
          cancelAnimationFrame(f.id)
          f.id = 0
        } else if (!f.id) f.id = requestAnimationFrame(f.run)
      }
    },
    /** waiting: what it put on the page stays until it is drawn anew, and what is pressed there can still pick */
    dispose({ waiting = false } = {}) {
      waits = waiting
      if (gone) return
      gone = true
      for (const off of [...undo].reverse()) {
        try {
          off()
        } catch (e) {
          console.error(e)
        }
      }
      undo.clear()
      frames.clear()
    },
  }
}

/**
 * a view with what it takes to draw it: mount(panel), and its styles on the page. again: '?at=<n>' when it was just
 * saved (lib/hot.js), and is to be read anew. One that has its mount is whole already.
 */
export async function loaded(view, again = '') {
  if (view.mount) return view
  const [{ mount }] = await Promise.all([
    again ? import(`../views/${view.name}/draw.js${again}`) : view.load(),
    sheetOf(view.name, again),
    ...(view.sheets ?? []).map((file) => sheetOf(view.name, again, file)),
  ])
  return { ...view, mount }
}

/** @param {any} view @param {any} host @param {Record<string, any>} [values] */
export function makePanel(view, host, values = {}) {
  let now = null,
    paused = false,
    unwait = () => {}
  /** what the dashboard is looking at, as far as it is for this panel: one held to a project keeps that */
  const lookedAt = () => {
    const { project, runs } = host.session.selection.context
    return JSON.stringify([host.pin == null ? project : host.pin, runs])
  }
  async function mount() {
    unwait()
    const shared = !!host.session.shared, // on a dashboard
      was = shared ? lookedAt() : null
    const mine = (now = one(view, host, values, {
        restart: again,
        choose: (key, value) => {
          values = { ...values, [key]: value ?? undefined }
        },
      })),
      { panel, el } = mine
    if (paused) mine.pause(true)
    try {
      await view.mount(panel)
      if (!panel.gone) await painted()
    } catch (e) {
      if (panel.gone) return
      console.error(e)
      const pre = document.createElement('pre')
      pre.className = 'err'
      pre.textContent = e.stack || String(e)
      el.append(pre)
      panel.loading.done()
      const waiting = shared && e instanceof Nothing
      mine.dispose({ waiting })
      // what the view listened with is gone: the panel hears for it that the dashboard looks at something else
      if (waiting)
        unwait = mobx.when(
          () => lookedAt() !== was,
          () => {
            host.waiting?.start()
            again()
          },
        )
      return
    }
    panel.loading.done()
  }
  /** the same view from the start, on a fresh element, once whatever asked for it is through */
  function again() {
    const was = now
    was.dispose()
    queueMicrotask(() => {
      if (now !== was) return
      was.el.remove()
      host.bar?.fresh()
      mount()
    })
  }
  return {
    get panel() {
      return now?.panel ?? null
    },
    mount,
    change(next) {
      if (!now?.change(next)) return false
      values = next
      return true
    },
    pause(on) {
      paused = on
      now?.pause(on)
    },
    dispose() {
      const was = now
      now = null
      unwait()
      was?.dispose()
      was?.el.remove()
    },
  }
}
