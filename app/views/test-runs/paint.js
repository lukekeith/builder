// What the board of test runs looks like, drawn on a canvas: the columns, the globs on it, and what is said beside
// them.
import { INK, C, fade } from '../../lib/palette.js'
import { ticking, spent, late, STEPS } from '../../lib/testboard.js'

const FONT = 'Inter, system-ui, sans-serif',
  RING = 1 / 6 // of a glob's width: 8 of 48 pixels
const ENDS = { green: C.st.done, red: INK.red, 'env-broken': C.st.waiting, conflict: C.st.waiting }
export const endColor = (result) => ENDS[result] ?? INK.faint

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
      if (set.legend) me.legend(g, { w, h, globs })
      if (!globs.size) return me.nothing(g, { w, h, now, state })
      const all = [...globs.entries()].map(([id, x]) => ({ id, ...x })),
        picked = all.find((x) => x.id === over && !x.gone)
      if (picked) me.trail(g, picked, now)
      // those on their way pass over those that stand
      all.sort((a, b) => Math.abs(a.at.vx) - Math.abs(b.at.vx))
      const told = set.labels && !picked
      if (told) for (const x of all) me.words(g, x, now)
      for (const x of all) me.glob(g, x, { dim: picked && x.id !== over ? 0.25 : 1, over: x === picked })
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

    /** the projects of the runs that are not over: a result has a color of its own */
    legend(g, { w, h, globs }) {
      const names = new Map()
      for (const { run, gone } of globs.values()) if (!run.result && !gone) names.set(run.project, color(run))
      const all = [...names].sort(([a], [b]) => a.localeCompare(b)),
        end = w - me.fit.cw - 12
      let x = 14
      type(g, 11)
      g.textAlign = 'left'
      for (const [i, [name, paint]] of all.entries()) {
        const wide = 14 + g.measureText(name).width,
          rest = `+${all.length - i}`,
          more = i < all.length - 1 ? 16 + g.measureText(rest).width : 0 // what does not fit is said to be there
        if (x + wide + more > end) {
          g.fillStyle = INK.dim
          if (x + more <= end + 12) g.fillText(rest, x, h - 10)
          return
        }
        if (set.columns === 'lines') {
          g.fillStyle = INK.bg // the lines of the columns do not run through the words
          g.fillRect(x - 4, h - 22, wide + 8, 16)
        }
        line(g, x + 4, x + 4, h - 14, 8, paint)
        g.fillStyle = INK.dim
        g.fillText(name, x + 14, h - 10)
        x += wide + 16
      }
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

    /** a glob is one color: its center, and a ring of the same at half strength. Hollow: its step is unknown */
    glob(g, { run, at, gone }, { dim, over }) {
      const d = at.d * (gone ?? 1),
        paint = over ? INK.bright : me.color(run),
        dot = (size, style, alpha) => line(g, at.x, at.x, at.y, size, style, alpha)
      if (d < 0.5) return
      dot(d, INK.bg, dim) // the lines of the columns do not show through its ring
      dot(d, paint, 0.5 * dim)
      dot(d * (1 - 2 * RING), INK.bg, dim)
      if (!me.unsaid(run)) dot(d * (1 - 2 * RING), paint, dim)
    },
    /** its project's; once it is over, how it ended; grey when its service went away in the middle of it */
    color: (run) => (run.result ? endColor(run.result) : run.stopped ? INK.faint : color(run)),
    /** it is being tested, and its service does not say at which step: it stands where testing begins, hollow */
    unsaid: (run) => run.step === null,

    /** the name, and the time at this step, beside a glob that has its place to itself */
    words(g, { run, at, to, gone }, now) {
      const { cw, gap } = me.fit,
        show = Math.max(0, 1 - Math.abs(at.x - to.x) / 24) * (gone ?? Math.min(1, at.d / Math.max(1, to.d)))
      if (!to.alone || show <= 0 || gap < 14) return
      const x = at.x + at.d / 2 + 8,
        room = (to.col + 1) * cw - x - 6
      if (room < 26) return
      const time = me.time(run, now),
        warn = run.result ? endColor(run.result) : late(run, now) ? C.st.waiting : null
      g.textAlign = 'left'
      g.globalAlpha = show
      const two = gap >= 34,
        size = Math.max(10, Math.min(13, gap * 0.42))
      if (two) {
        type(g, 13, 600)
        g.fillStyle = INK.text
        g.fillText(cut(g, run.feature, room), x, at.y - 3)
        type(g, 12)
        g.fillStyle = warn ?? INK.dim
        const more = me.more(run, time, now)
        g.fillText(cut(g, g.measureText(more).width > room ? time : more, room), x, at.y + 13)
      } else {
        const wide = () => g.measureText(time).width
        type(g, size)
        const name = cut(g, run.feature, room - wide() - 6)
        g.fillStyle = INK.text
        g.fillText(name, x, at.y + size * 0.36)
        const from = name ? g.measureText(name).width + 6 : 0
        if (room - from < wide()) return
        g.fillStyle = warn ?? INK.dim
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
      line(g, Math.min(...xs, at.x), Math.max(...xs, at.x), at.y, 2, paint, 0.6)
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
