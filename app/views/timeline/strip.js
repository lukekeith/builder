// One strip of time: what ran along it, its playhead, how it is dragged and zoomed, and its row of controls.
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { C, INK, fade } from '../../lib/palette.js'
import { GEAR, RESET } from '../../ui/icons.js'
import { shownOn, zoomed, ticks, nameOf } from '../../lib/timelines.js'
import { clock as hhmm, clockSeconds, monthDay } from '../../lib/text.js'
import { DAY, MINUTE as MIN } from '../../schema/units.js'

export function strips(
  S,
  {
    panel,
    SHOWN,
    B,
    BARRED,
    RESETS,
    CONTROLS,
    HEAD,
    ZOOM,
    FOLLOW,
    GRAB,
    STEPS,
    PACES,
    DRAW,
    TICKS,
    HIDDEN,
    ME,
    timeline,
    whenever,
    SPEEDS,
    SKIP,
    jump,
    skip,
    step,
    toTask,
    last,
    pack,
    lengthOf,
    unzoom,
  },
) {
  /** one timeline in el, as tall as el is. id: which of the store's it is */
  function strip(el, id = ME, { controls = CONTROLS, head = HEAD } = {}) {
    let pull = 0,
      wheeled = 0,
      // how far the strip is pulled past an end of the record (ms) — it is only drawn there: the window itself stops at
      // the end · when the wheel last turned · the frame before
      settled = 0
    const self = () => timeline(id),
      rest = () => Math.min(last(), self().end ?? Infinity),
      end = () => rest() + pull,
      start = () => end() - self().span
    const shown = () => shownOn(self(), panel.timelines.list, HIDDEN)
    el.className = 'tl' + (controls === 'above' ? ' above' : '')
    el.innerHTML = `<div class=track><canvas></canvas>${BARRED || controls !== 'none' ? '' : `<div class=long><button class=len tabindex=-1></button><button class=back tabindex=-1 title="${RESETS}" aria-label="${RESETS}">${RESET}</button>${panel.settings ? `<button class=set tabindex=-1 title="settings for this timeline" aria-label="settings for this timeline">${GEAR}</button>` : ''}</div>`}</div>
    ${
      controls === 'none'
        ? ''
        : `<div class=ctl>
      <div class=end><button class=live tabindex=-1 title="follow the clock: what is happening now"><i></i>Live</button><span class=code title="the moment on show"></span></div>
      <div class=mid>
        <button class=prev tabindex=-1 title="back ${SKIP} minutes (←)">${jump(-1)}</button>
        ${STEPS ? `<button class=ptask tabindex=-1 title="to the start of the task before (shift ←)">${step(-1)}</button>` : ''}
        <button class=play tabindex=-1 title="play or pause (space)"></button>
        ${STEPS ? `<button class=ntask tabindex=-1 title="to the start of the next task (shift →)">${step(1)}</button>` : ''}
        <button class=next tabindex=-1 title="forward ${SKIP} minutes (→)">${jump(1)}</button>
      </div>
      <div class="end right">${PACES ? `<div class=speeds title="replay speed">${SPEEDS.map((v) => `<button tabindex=-1 data-p=${v}>${v}×</button>`).join('')}</div>` : ''}<span class=nowis title="now"></span>${BARRED ? '' : `<button class="cog len" tabindex=-1></button><button class="cog back" tabindex=-1 title="${RESETS}" aria-label="${RESETS}">${RESET}</button>`}${panel.settings ? `<button class="cog set" tabindex=-1 title="settings for this view" aria-label="settings for Master timeline">${GEAR}</button>` : ''}</div>
    </div>`
    }`
    const $ = (x) => el.querySelector(x),
      play = $('.play'),
      live = $('.live'),
      when = $('.code'),
      speeds = $('.speeds'),
      nowis = $('.nowis'),
      track = $('.track'),
      long = $('.long'),
      len = $('.len')
    // clear of the playhead's handle, which is at that end while it is live
    if (long && head === 'drag') long.style.right = '18px'
    const press = (x, fn) =>
      $(x)?.addEventListener('click', (e) => {
        fn(e)
        e.currentTarget.blur()
      })
    // a press on the controls is kept from the page's own chart handling, which would take the pointer — and the click
    // with it
    $('.ctl')?.addEventListener('pointerdown', (e) => e.stopPropagation())
    long?.addEventListener('pointerdown', (e) => e.stopPropagation())
    press('.set', () => panel.openSettings())
    press('.len', () => unzoom(id))
    press('.back', () => {
      if (!SHOWN) panel.timelines.reset(id)
    })
    press('.prev', () => skip(-1))
    press('.next', () => skip(1))
    press('.ptask', () => toTask(-1))
    press('.ntask', () => toTask(1))
    let W = 0,
      H = 0,
      hover = null,
      hoverX = 0,
      over = null,
      held = null,
      near = null,
      // drawn: what the strip was drawn for last
      drawn = '',
      says0 = '',
      // over: where the pointer is · held: what is being dragged · near: what is under the pointer · rowH: the rows'
      // height on screen, eased so it does not jump as the window moves
      rowH = 0
    const { g: ctx } = canvas(null, {
      el: $('canvas'),
      look: 'over',
      cap: Infinity,
      exact: true,
      observe: panel.observe,
      onSize(w, h) {
        W = w
        H = h
        drawn = '' // it has been wiped
        if (long) long.hidden = H < 30
      },
    })

    press('.play', () => {
      if (panel.clock.playing) panel.clock.pause()
      else {
        if (!panel.clock.shared && panel.clock.now() >= B) panel.clock.seek(start())
        panel.clock.play()
      }
    })
    if (live) {
      // the panel's title bar has a Live already, and one is enough; or the panel's settings hide it
      live.hidden = !panel.bar.live || panel.bar.says
      press('.live', () => {
        panel.timelines.goLive()
      }) // back to now, and running — every timeline with it
    }
    // what is drawn as elements follows the store's state, whoever changed it
    speeds?.addEventListener('click', (e) => {
      if (e.target.dataset?.p) {
        panel.clock.setPace(+e.target.dataset.p)
        e.target.blur()
      }
    })
    if (speeds)
      whenever(() => {
        for (const b of speeds.children) b.classList.toggle('on', +b.dataset.p === panel.clock.pace)
      })
    if (play)
      whenever(() => {
        play.innerHTML = panel.clock.playing
          ? '<svg viewBox="0 0 12 12"><path d="M2.5 1.5h2.4v9H2.5zM7.1 1.5h2.4v9H7.1z"/></svg>'
          : '<svg viewBox="0 0 12 12"><path d="M2.5 1v10l8-5z"/></svg>'
      })
    whenever(() => {
      if (!len) return
      const l = lengthOf(self())
      len.textContent = l.text
      len.title = l.title
      len.disabled = !l.zoomed
      ;(long ?? len).classList.toggle('zoomed', l.zoomed)
    })

    // ── the pointer: on the playhead, on another timeline's window or its edge, or on the strip itself ──
    let atEnd = false // the pointer is on the right edge: that is now, not a moment a little before it
    const px = (e) => panel.point(e, track).x,
      X = (ms) => ((ms - start()) / self().span) * W,
      T = (x) => start() + (x / Math.max(1, W)) * self().span
    const msAt = (e) => {
      const f = Math.max(0, Math.min(1, px(e) / Math.max(1, W)))
      atEnd = f > 0.995 && self().end == null
      return atEnd ? Infinity : start() + f * self().span
    }
    const box = (t) => {
      const b = Math.min(last(), t.end ?? Infinity),
        x1 = Math.min(W, X(b)),
        x0 = Math.max(0, X(b - t.span)),
        w = Math.max(3, x1 - x0)
      return { t, x0: Math.min(x0, W - w), w, a: b - t.span, b, off: x1 < 0 || X(b - t.span) > W }
    }
    /**
     * the handle on top of a playhead that can be moved: wide enough to take hold of, and whole at either end of the
     * strip, where it leans in
     */
    const cap = (at) => {
      const w = Math.min(14, H * 0.5),
        x = Math.max(0, Math.min(W - w, at - w / 2))
      return { x, w, h: w * 0.7 }
    }
    function under(e) {
      const x = px(e),
        at = X(panel.clock.now()),
        c = cap(at),
        top = panel.point(e, track).y <= c.h + 4
      if (
        head === 'drag' &&
        at >= -2 &&
        at <= W + 2 &&
        (Math.abs(x - at) <= 6 || (top && x >= c.x - 3 && x <= c.x + c.w + 3))
      )
        return { what: 'head' }
      for (const w of shown()
        .map(box)
        .filter((w) => !w.off)
        .reverse()) {
        // the shortest is on top
        const reach = w.w < 12 ? 4 : 0
        if (x < w.x0 - reach || x > w.x0 + w.w + reach) continue
        const edge = w.t.zoom && w.w >= 18 ? (x - w.x0 < 5 ? 'left' : w.x0 + w.w - x < 5 ? 'right' : null) : null
        return { what: edge ?? 'window', id: w.t.id, a: w.a, b: w.b }
      }
      return { what: 'strip' }
    }
    const says = (u) =>
      u.what === 'head'
        ? 'move'
        : u.id
          ? !GRAB
            ? 'default'
            : u.what === 'window'
              ? held
                ? 'grabbing'
                : 'grab'
              : 'col-resize'
          : head === 'drag'
            ? ZOOM
              ? 'pointer'
              : 'ew-resize'
            : GRAB && shown().length
              ? 'pointer'
              : ZOOM
                ? 'grab'
                : 'default'
    // Its own window goes no further than now, nor back past the first work on record. Pulled past either, the strip
    // gives, less the further it is pulled, and let go it springs back — as the Agent timeline does.
    const GIVE = 0.35,
      ends = () => {
        const h = last()
        return [Math.min(h, S.M0 * MIN + self().span), h]
      }
    /** the strip dragged to end here */
    const pan = (to) => {
      const [l, h] = ends(),
        at = Math.max(l, Math.min(h, to))
      panel.timelines.move(id, at)
      pull = (to - at) * GIVE
    }
    /** the strip moved along by a turn of the wheel: past an end each turn moves it less */
    const nudge = (d) => {
      const [l, h] = ends(),
        at = rest()
      wheeled = performance.now()
      if (pull && Math.sign(d) !== Math.sign(pull)) {
        pull = Math.abs(d) >= Math.abs(pull) ? 0 : pull + d
        return
      } // back the way it came
      const to = Math.max(l, Math.min(h, at + d)),
        over = at + d - to
      if (to !== at) panel.timelines.move(id, to)
      pull += over * GIVE * Math.max(0, 1 - Math.abs(pull) / (self().span * 0.12))
    }
    const spring = () => {
      const t = performance.now(),
        dt = Math.min(100, t - settled)
      settled = t
      if (!pull || held || t - wheeled < 140) return
      pull *= Math.pow(0.8, dt / 16.7)
      if (Math.abs(pull) < self().span * 0.0008) pull = 0
    }
    /**
     * another timeline's window put to end here, kept on this strip; at its right edge, when that is now, it is at now
     * again
     */
    const put = (tid, to) => {
      const t = panel.timelines.get(tid)
      if (!t) return
      const hi = end(),
        lo = start() + t.span
      panel.timelines.move(
        tid,
        self().end == null && to >= hi - self().span / Math.max(1, W) ? null : Math.max(lo, Math.min(hi, to)),
      )
    }
    // Things move only while the button is held. The press is kept from the page's own chart handling, which would
    // otherwise take the pointer and with it the release — leaving the playhead following a pointer that had let go.
    track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || SHOWN) return
      e.stopPropagation()
      e.preventDefault()
      panel.focus() // the keys are this view's from here
      const u = under(e),
        t = T(px(e))
      if (u.id && GRAB) held = { ...u, grab: u.b - t }
      else if (u.what === 'head' || (head === 'drag' && !ZOOM)) {
        held = { what: 'head', resume: panel.clock.playing }
        panel.clock.pause()
        panel.clock.seek(msAt(e))
        // a click or a drag: known once it moves, or is let go
      } else held = { what: 'strip', x: px(e), end: end(), moved: false }
      track.setPointerCapture(e.pointerId)
      track.style.cursor = says(held)
    })
    track.addEventListener('pointermove', (e) => {
      if (SHOWN) return
      if (held && !(e.buttons & 1)) drop() // no button down: it was let go somewhere we did not hear of
      hover = msAt(e)
      hoverX = px(e)
      over = { clientX: e.clientX, clientY: e.clientY }
      if (!held) {
        near = under(e)
        track.style.cursor = says(near)
        track.title =
          near.id && GRAB
            ? near.what === 'window'
              ? 'drag to move this timeline to another time'
              : 'drag to show more or less time on this timeline'
            : near.what === 'head'
              ? 'drag to go to another moment'
              : near.what === 'strip'
                ? [
                    head === 'drag'
                      ? 'click to go to this moment'
                      : GRAB && shown().length
                        ? 'click to bring the window here'
                        : '',
                    ZOOM ? 'drag to move the strip along in time' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : ''
        return panel.timelines.point(near.id ?? id)
      }
      const t = Math.max(start(), Math.min(end(), T(px(e))))
      if (held.what === 'head') panel.clock.seek(hover)
      else if (held.what === 'strip') {
        // dragged, the strip itself goes along under the pointer; the windows on it stay at their times
        if (!held.moved && Math.abs(px(e) - held.x) < 4) return
        held.moved = true
        if (ZOOM) {
          track.style.cursor = 'grabbing'
          pan(held.end - ((px(e) - held.x) / Math.max(1, W)) * self().span)
        }
      } else if (held.what === 'window') put(held.id, T(px(e)) + held.grab)
      else {
        // by an edge: the other edge stays where it is
        const most = self().span * 0.95,
          span = Math.max(10 * MIN, Math.min(most, held.what === 'left' ? held.b - t : t - held.a))
        panel.timelines.zoom(held.id, {
          span,
          end: held.what === 'left' ? panel.timelines.get(held.id).end : held.a + span,
        })
      }
    })
    const drop = (e) => {
      if (!held) return
      const h = held
      held = null
      const click = h.what === 'strip' && !h.moved && e?.type === 'pointerup'
      if (click && head === 'drag') {
        const to = msAt(e)
        panel.clock.seek(to)
        near = under(e)
        if (to === Infinity) panel.clock.play()
      } // a click: the playhead comes to it
      else if (click && GRAB) {
        const first = shown()[0]
        if (first) {
          put(first.id, T(h.x) + first.span / 2)
          near = under(e)
          panel.timelines.point(near.id ?? id)
        }
      } // or, with no playhead to move, the longest window does
      if (h.what !== 'head') return
      if (atEnd) panel.clock.seek(Infinity)
      if (h.resume || atEnd) panel.clock.play() // let go on the right edge: back to now, and running
    }
    for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(up, drop)
    panel.on(window, 'pointerup', drop, true)
    panel.on(window, 'blur', drop)
    const left = () => {
      hover = null
      near = over = null
      if (!SHOWN && !held) panel.timelines.point(null)
    }
    track.addEventListener('pointerleave', left)
    panel.cleanup(() => {
      if (!SHOWN) panel.timelines.point(null)
    })
    track.addEventListener(
      'wheel',
      (e) => {
        if (!ZOOM || SHOWN || held) return
        e.preventDefault()
        e.stopPropagation()
        const t = self(),
          line = e.deltaMode === 1 ? 16 : 1,
          dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * line,
          dy = e.shiftKey ? 0 : e.deltaY * line
        if (Math.abs(dx) > Math.abs(dy)) nudge((dx / Math.max(1, W)) * t.span)
        else if (dy) {
          const f = Math.max(0, Math.min(1, px(e) / Math.max(1, W)))
          panel.timelines.zoom(
            id,
            zoomed(t, t.span * Math.exp(Math.max(-60, Math.min(60, dy)) * 0.004), start() + f * t.span, f, last()),
          )
        }
      },
      { passive: false },
    )

    /** on a page of its own, the run is over; a grid's clock runs on, live */
    const ended = () => {
      if (!panel.clock.shared && panel.clock.playing && panel.clock.now() >= B) panel.clock.pause()
    }
    let settling = false, // the rows are on their way to another height: drawn on, until they have it
      was = null // the window and whether the playhead was in it, a frame ago
    return () => {
      spring()
      if (over && !held && !SHOWN) {
        near = under(over)
        const c = says(near)
        if (track.style.cursor !== c) track.style.cursor = c
        // a click brings the playhead under a pointer that is still, and it runs on from there: the cursor says what is
        // under it now
      }
      const me = self(),
        at = panel.clock.now(),
        key = `${me.span}|${me.end}`
      if (FOLLOW && !SHOWN && panel.clock.shared) {
        // the playhead has left by itself, not the strip from under it: the strip goes after it
        const b = rest(),
          a = b - me.span,
          inside = at >= a - 1000 && at <= b + 1500
        if (!inside && was?.in && was.key === key && !held)
          panel.timelines.move(id, at < a ? at + me.span * 0.9 : at + me.span * 0.1)
        was = { in: inside, key: `${me.span}|${me.end}` }
      }
      const t1 = end(),
        t0 = t1 - me.span,
        x = (ms) => ((ms - t0) / me.span) * W,
        tall = H >= 30,
        atNow = panel.clock.live() - at < 1500
      if (when) {
        // left: the playhead's moment, and how far behind now it is; right: now
        const lag = Math.round((panel.clock.live() - at) / MIN)
        const moment = `<b>${monthDay(at)} ${clockSeconds(at)}</b>${lag >= 1 ? ` <span>−${lag >= 60 ? Math.floor(lag / 60) + ' h ' + String(lag % 60).padStart(2, '0') + ' m' : lag + ' min'}</span>` : ''}`
        if (moment !== says0) when.innerHTML = says0 = moment
        const is = `now ${monthDay(last())} ${clockSeconds(last())}`
        if (nowis.textContent !== is) nowis.textContent = is
        live.classList.toggle('on', atNow) // lit while the playhead is at now
        // speeds are for replaying what is behind now; at now there is only real time
        speeds?.classList.toggle('off', atNow)
      }
      // a fast replay that catches up with now carries on at real time
      if (!SHOWN && atNow && panel.clock.pace !== 1) panel.clock.setPace(1)
      // A strip at now moves a pixel in half a minute, or in half an hour. Drawn again each frame all the same, its
      // thousands of bars keep the graphics card from what does move on the page: so, only once there is another
      // picture to be seen — something a quarter of a pixel away from where it was, or any other thing that is drawn.
      const wins = shown()
          .map(box)
          .filter((w) => !w.off),
        q = (v) => Math.round(v * 4),
        picture = JSON.stringify([
          S.TAKEN,
          me.span,
          q((t0 / me.span) * W),
          at >= t0 && at <= t1 + 1500 ? q(x(Math.min(at, t1))) : null,
          wins.map((w) => [nameOf(w.t), q(w.x0), q(w.w), panel.timelines.pointed === w.t.id]),
          hover == null || held || near?.id ? null : [q(hoverX), atEnd],
          panel.timelines.pointed === id && !near && panel.timelines.list.length > 1,
          long?.textContent,
        ])
      if (picture === drawn && !settling) return ended()
      drawn = picture
      settling = false
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = fade(INK.bright, 0.05)
      ctx.fillRect(0, 0, W, H)
      // Everything up to now. With room, every agent run is a rectangle in its project's colour, in rows that only keep
      // apart what ran at the same time and share the height there is — the Agent timeline's drawing, set to
      // agents.
      // Without room (a single line), or asked for (?draw=busy), it is how many were working, a column a pixel.
      if (tall && DRAW === 'runs' && S.UNITS.length) {
        const room = H - 13,
          cap = Math.max(1, Math.floor(room / 3)),
          row = pack(cap)
        let used = 0
        for (let i = 0; i < S.UNITS.length && S.UNITS[i].a < t1; i++)
          if (S.UNITS[i].b > t0) used = Math.max(used, row[i] + 1)
        const want = Math.min(14, room / Math.max(1, used))
        rowH = rowH && Math.abs(want - rowH) > 0.02 ? rowH + (want - rowH) * 0.25 : want
        settling = rowH !== want
        const gap = rowH >= 5 ? 1 : 0
        ctx.globalAlpha = used >= cap ? 0.6 : 0.85
        for (let i = 0; i < S.UNITS.length && S.UNITS[i].a < t1; i++) {
          const u = S.UNITS[i]
          if (u.b <= t0) continue
          const xa = Math.max(-2, x(u.a)),
            xb = Math.min(W + 2, x(Math.min(u.b, t1))),
            y = H - (row[i] + 1) * rowH
          if (y < 11) continue
          ctx.fillStyle = S.PCOL[u.p]
          ctx.fillRect(xa, y, Math.max(1, xb - xa), Math.max(1, rowH - gap))
        }
        ctx.globalAlpha = 1
      } else {
        const col = new Float32Array(Math.ceil(W)),
          b0 = t0 / MIN - S.M0,
          per = me.span / MIN / W,
          stop = Math.min(S.BINS, t1 / MIN - S.M0) // b0: the bin at the left edge · per: bins a pixel
        let peak = 1
        for (let i = 0; i < W; i++) {
          let n = 0
          for (
            let k = Math.max(0, Math.floor(b0 + i * per)), e = Math.max(k + 1, Math.floor(b0 + (i + 1) * per));
            k < e && k < stop;
            k++
          )
            n = Math.max(n, S.BUSY[k])
          col[i] = n
          if (n > peak) peak = n
        }
        for (let i = 0; i < W; i++) {
          const n = col[i]
          if (!n) continue
          // against the busiest minute on show; a month has a few very busy hours: the root keeps the ordinary ones
          // visible
          const s = me.span > 2 * DAY ? Math.sqrt(n / peak) : n / peak
          if (tall) {
            ctx.fillStyle = fade(INK.blueSoft, 0.75)
            const h = Math.max(1.5, s * (H - 12))
            ctx.fillRect(i, H - h, 1, h)
          } // room to spare: a chart
          else {
            ctx.fillStyle = fade(INK.blueSoft, (0.22 + 0.7 * s).toFixed(3))
            ctx.fillRect(i, 0, 1, H)
          } // a single line: shades
        }
      }
      // the hours and the days, all the way across; named when there is room
      const free = tall && long ? long.offsetLeft : W // where the names stop: the strip's own length is said there
      ctx.font = '9px ui-sans-serif, system-ui, sans-serif'
      ctx.textBaseline = 'top'
      for (const k of ticks(t0, t1, W)) {
        const p = Math.round(x(k.t)) + 0.5,
          text = k.day ? monthDay(k.t) : hhmm(k.t)
        ctx.strokeStyle = fade(INK.text, k.named ? 0.28 : 0.1)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(p, tall && k.named ? 0 : H - 4)
        ctx.lineTo(p, H)
        ctx.stroke()
        if (tall && k.named && p + 4 + ctx.measureText(text).width < free) {
          ctx.fillStyle = k.day ? INK.grey80 : INK.dim
          ctx.fillText(text, p + 3, 2)
        }
      }
      if (TICKS) {
        ctx.fillStyle = C.st.done
        for (const m of S.MERGES)
          if (m <= t1 && m >= t0) ctx.fillRect(Math.round(x(m)) - 1, 0, me.span > 2 * DAY ? 1 : 2, H)
      }
      // the windows of the shorter timelines: what is outside the longest is set back, and each is outlined and named
      if (wins.length) {
        const w = wins[0]
        ctx.fillStyle = fade(INK.bg, 0.45)
        ctx.fillRect(0, 0, w.x0, H)
        ctx.fillRect(w.x0 + w.w, 0, W - w.x0 - w.w, H)
      }
      wins.forEach((w, i) => {
        const lit = panel.timelines.pointed === w.t.id
        ctx.fillStyle = lit ? fade(INK.sky, 0.18) : fade(INK.text, 0.1)
        ctx.fillRect(w.x0, 0, w.w, H)
        ctx.strokeStyle = lit ? INK.sky : INK.text
        ctx.lineWidth = 1
        ctx.strokeRect(w.x0 + 0.5, 0.5, Math.max(1, w.w - 1), H - 1)
        if (!tall) return
        ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif'
        ctx.textBaseline = 'middle'
        const text = nameOf(w.t),
          tw = ctx.measureText(text).width + 8,
          y = H - 9 - i * 16,
          inside = w.w > tw + 8,
          tx = inside ? w.x0 + 4 : w.x0 - tw - 3 >= 0 ? w.x0 - tw - 3 : w.x0 + w.w + 3
        if (y < 20) return
        ctx.fillStyle = fade(INK.bg, 0.85)
        ctx.fillRect(tx, y - 7, tw, 14)
        ctx.fillStyle = lit ? INK.sky : INK.text
        ctx.fillText(text, tx + 4, y + 0.5)
      })
      if (hover != null && !held && !near?.id && head !== 'hide') {
        // where the pointer is, and what moment that would be
        const hv = atEnd ? t1 : Math.min(t1, T(hoverX)),
          hx = Math.round(x(hv)),
          text = atEnd ? 'now' : me.span > 2 * DAY ? `${monthDay(hv)} ${hhmm(hv)}` : hhmm(hv)
        ctx.font = '9px ui-sans-serif, system-ui, sans-serif'
        const w = ctx.measureText(text).width
        ctx.fillStyle = fade(INK.text, 0.5)
        ctx.fillRect(hx, 0, 1, H)
        ctx.fillStyle = INK.text
        ctx.textBaseline = 'middle'
        ctx.fillText(text, hx + 5 + w > W ? hx - 5 - w : hx + 5, H / 2 + 0.5)
      }
      if (head !== 'hide' && at >= t0 && at <= t1 + 1500) {
        // the moment on show — if it is in this window
        const w = head === 'drag' ? 2 : 1,
          hx = Math.max(0, Math.min(W - w, Math.round(x(Math.min(at, t1))) - (w >> 1)))
        ctx.fillStyle = INK.text
        ctx.fillRect(hx, 0, w, H)
        if (head === 'drag') {
          const c = cap(hx + w / 2)
          ctx.beginPath()
          ctx.moveTo(c.x, 0)
          ctx.lineTo(c.x + c.w, 0)
          ctx.lineTo(hx + w, c.h)
          ctx.lineTo(hx, c.h)
          ctx.fill()
        }
      }
      if (panel.timelines.pointed === id && !near && panel.timelines.list.length > 1) {
        ctx.strokeStyle = INK.sky
        ctx.lineWidth = 1
        ctx.strokeRect(0.5, 0.5, W - 1, H - 1)
      } // its window is under the pointer, on a longer one
      ended()
    }
  }

  return { strip }
}
