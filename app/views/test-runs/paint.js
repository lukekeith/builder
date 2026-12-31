// What the board of test runs looks like, drawn on a canvas: the columns, the globs on it, and what is said beside
// them.
import { INK, C, fade } from '../../lib/palette.js'
import { ticking, spent, late, STEPS } from '../../lib/testboard.js'

const FONT = 'Inter, system-ui, sans-serif',
  RING = 1 / 6 // of a glob's width: 8 of 48 pixels
const ENDS = { green: C.st.done, red: INK.red, 'env-broken': C.st.waiting, conflict: C.st.waiting }
export const endColor = (result) => ENDS[result] ?? INK.faint
const TESTING = [1, 5] // the first and the last of its columns

export function painter({ set, color }) {
  const type = (g, size, weight = 500) => {
    g.font = `${weight} ${size}px ${FONT}`
  }
  /** as much of a line as there is room for */
  const cut = (g, s, room) => {
    if (g.measureText(s).width <= room) return s
    let n = s.length
    while (n > 1 && g.measureText(`${s.slice(0, n)}…`).width > room) n--
    return n > 1 ? `${s.slice(0, n)}…` : ''
  }
  const line = (g, x1, x2, y, width, style, alpha = 1) => {
    g.globalAlpha = alpha
    g.strokeStyle = style
    g.lineWidth = Math.max(0.1, width)
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(x1, y)
    g.lineTo(x2 + 0.01, y)
    g.stroke()
    g.globalAlpha = 1
  }

  const me = {
    /** @type {any} */
    fit: null, // how big things are (lib/testboard.js fit)

    /** @param {any} g @param {any} what what draw.js knows */
    all(g, { w, h, now, state, globs, over }) {
      const f = me.fit
      if (!f || !state) return
      const count = new Map()
      for (const { to, gone, run } of globs.values())
        if (!gone && !me.unsaid(run)) count.set(to.col, (count.get(to.col) ?? 0) + 1)
      me.columns(g, { w, h, count })
      me.today(g, { w, h, state })
      if (!globs.size) return me.nothing(g, { w, h, now, state })
      const all = [...globs.entries()].map(([id, x]) => ({ id, ...x })),
        picked = all.find((x) => x.id === over && !x.gone)
      if (picked) me.trail(g, picked, now)
      // those on their way pass under those that stand
      const parted = (x) => Math.abs(x.at.front - x.at.back) + me.reach(x.run, x.at, x.to)
      all.sort((a, b) => parted(b) - parted(a))
      // one that could be at any step lies across them all, if it has that much of its row to itself; else it is a ring
      const taken = (x) => all.some((o) => o !== x && !o.gone && o.to.y === x.to.y && o.to.col > 0 && o.to.col < 6)
      for (const x of all) x.ring = me.unsaid(x.run) && taken(x)
      const told = set.labels && !picked
      if (told) for (const x of all) if (!me.unsaid(x.run)) me.words(g, x, now)
      for (const x of all) {
        const dim = picked && x.id !== over ? 0.25 : 1
        me.glob(g, x, { dim, over: x === picked })
        if (told && me.unsaid(x.run) && !x.ring) me.words(g, x, now)
      }
    },

    columns(g, { w, h, count }) {
      const { columns, cw } = me.fit
      columns.forEach((name, i) => {
        if (set.columns === 'panels') {
          g.fillStyle = fade(INK.bright, 0.05)
          g.fillRect(i * cw + (i ? 4 : 0), 0, cw - (i ? 4 : 0) - (i < columns.length - 1 ? 4 : 0), h)
        } else if (i) {
          g.fillStyle = fade(INK.bright, 0.16)
          g.fillRect(Math.round(i * cw), 0, 1, h)
        }
        const size = cw < 104 ? 10 : 12,
          n = count.get(i) ?? 0
        type(g, size, 600)
        g.letterSpacing = `${size * 0.12}px`
        g.textAlign = 'center'
        g.fillStyle = fade(INK.bright, 0.5)
        g.fillText(cut(g, name.toUpperCase() + (n > 1 ? `  ${n}` : ''), cw - 8), (i + 0.5) * cw, 25)
        g.letterSpacing = '0px'
      })
    },

    today(g, { w, h, state }) {
      const { green, red, other } = state.today,
        parts = [
          [green, 'green'],
          [red, 'red'],
          [other, 'other'],
        ].filter(([n]) => n),
        text = parts.map(([n, what]) => `${n} ${what}`).join(' · ')
      if (!text) return
      type(g, 11)
      g.textAlign = 'center'
      g.fillStyle = INK.dim
      const { cw } = me.fit
      g.fillText(cut(g, `${text} today`, cw - 10), w - cw / 2, h - 10)
    },

    nothing(g, { w, h, now, state }) {
      const say = (s, y, size, style) => {
        type(g, size)
        // over the lines of the columns, which would run through the words
        const wide = g.measureText(s).width + 20
        g.fillStyle = INK.bg
        g.fillRect((w - wide) / 2, y - size - 2, wide, size + 8)
        g.fillStyle = style
        g.textAlign = 'center'
        g.fillText(s, w / 2, y)
      }
      say('No tests running', h / 2, 14, INK.text)
      const { last } = state
      if (!last) return
      const mins = Math.max(0, Math.round((now - last.at) / 60000)),
        ago = mins < 1 ? 'just now' : mins < 90 ? `${mins} min ago` : mins < 2880 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} days ago` // prettier-ignore
      say(`last: ${last.feature}, ${last.result}, ${ago}`, h / 2 + 21, 12, INK.dim)
    },

    /** a glob is one color: its center, and round it a ring of the same at half strength */
    glob(g, { run, at, to, gone, ring }, { dim, over }) {
      const d = at.d * (gone ?? 1),
        paint = over ? INK.bright : me.color(run),
        end = at.front + (ring ? 0 : me.reach(run, at, to))
      if (d < 0.5) return
      line(g, at.back, end, at.y, d, INK.bg, dim) // the lines of the columns do not show through its ring
      line(g, at.back, end, at.y, d, paint, 0.5 * dim)
      line(g, at.back, end, at.y, d * (1 - 2 * RING), INK.bg, dim)
      if (!ring) line(g, at.back, end, at.y, d * (1 - 2 * RING), paint, dim)
    },
    /** its project's; once it is over, how it ended; grey when its service went away in the middle of it */
    color: (run) => (run.result ? endColor(run.result) : run.stopped ? INK.faint : color(run)),
    /** it is being tested, and at which step is not known: it lies across every one it could be at */
    unsaid: (run) => run.step === null && me.fit.columns.length === STEPS.length,
    reach(run, at, to) {
      if (!me.unsaid(run)) return 0
      const { cw, d } = me.fit,
        far = Math.max(0, (TESTING[1] + 1) * cw - 12 - d / 2 - at.front)
      return far * Math.max(0, 1 - Math.abs(at.front - to.x) / cw) // on its way in, as long as its front has come
    },

    /** the name, and the time at this step, beside a glob that has its place to itself */
    words(g, { run, at, to, gone }, now) {
      const { cw, rh } = me.fit,
        apart = Math.abs(at.front - at.back) + Math.abs(at.front - to.x),
        show = Math.max(0, 1 - apart / 24) * (gone ?? Math.min(1, at.d / Math.max(1, to.d)))
      if (!to.alone || show <= 0 || rh < 14) return
      const across = me.unsaid(run),
        x = at.front + (across ? 0 : at.d / 2 + 8),
        room = (across ? (TESTING[1] - TESTING[0]) * cw : (to.col + 1) * cw) - x - 6 + (across ? x : 0)
      if (room < 26 || (across && me.reach(run, at, to) < 60)) return
      const time = me.time(run, now),
        warn = run.result ? endColor(run.result) : late(run, now) ? C.st.waiting : null
      g.textAlign = 'left'
      g.globalAlpha = show
      const two = rh >= 34 && !across,
        size = Math.max(10, Math.min(13, rh * 0.42))
      if (two) {
        type(g, 13, 600)
        g.fillStyle = INK.text
        g.fillText(cut(g, run.feature, room), x, at.y - 3)
        type(g, 12)
        g.fillStyle = warn ?? INK.dim
        g.fillText(cut(g, me.more(run, time, now), room), x, at.y + 13)
      } else {
        const wide = () => g.measureText(time).width
        type(g, size)
        const name = cut(g, run.feature, room - wide() - 6)
        g.fillStyle = across ? INK.bg : INK.text
        g.fillText(name, x, at.y + size * 0.36)
        const from = name ? g.measureText(name).width + 6 : 0
        if (room - from < wide()) return
        g.fillStyle = across ? INK.bg : (warn ?? INK.dim)
        g.fillText(time, x + from, at.y + size * 0.36)
      }
    },
    /** how long it has been at this step; once it is over, how it ended */
    time: (run, now) => (run.result ? run.result : ticking(now - run.since)),
    /** the same with a word more, where there is a second line for it */
    more(run, time, now) {
      if (run.result) return `${time} · ${ticking(run.since - run.asked)}`
      if (run.stopped) return `${time} · service stopped`
      if (run.wait === 'merge') return `${time} · after ${run.after}`
      if (run.wait === 'service') return `${time} · service is off`
      if (late(run, now)) return `${ticking(now - run.command.at)} of ${Math.round(run.command.limit / 60000)} min`
      if (me.fit.columns.length < STEPS.length && run.step !== 'queued') return `${time} · ${run.step ?? 'testing'}`
      return `${time} · ${run.kind}`
    },

    /** the way it came, along its row, and how long it was at each step */
    trail(g, { run, at }, now) {
      const { x, d, columns } = me.fit
      if (columns.length < STEPS.length) return
      const been = [...new Set(run.path.map((s) => STEPS.indexOf(s.step)))].filter((i) => i >= 0),
        paint = INK.bright
      if (!been.length) return
      const xs = been.map((i) => x(i))
      line(g, Math.min(...xs, at.front), Math.max(...xs, at.front), at.y, 2, paint, 0.6)
      type(g, 11)
      g.textAlign = 'center'
      for (const s of spent([...run.path, ...(run.result ? [] : [{ step: null, at: now }])])) {
        const i = STEPS.indexOf(s.step),
          here = s.step === run.step
        if (!here) line(g, x(i), x(i), at.y, Math.min(10, d * 0.4), paint)
        const under = at.y + (here ? d / 2 : Math.min(5, d * 0.2)) + 13
        g.fillStyle = INK.text
        g.fillText(ticking(s.ms) + (s.times > 1 ? ` ×${s.times}` : ''), Math.max(x(i), i * me.fit.cw + 24), under)
      }
    },
  }
  return me
}
