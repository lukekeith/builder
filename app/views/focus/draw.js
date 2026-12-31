// The treemap: where the time, money, tokens, commits, lines or the like of a period went, or what is at work right
// now — a block for each thing, as large as its share (docs/specs/2026-12-30-treemap-tokens-design.md).
// Six maps come ready-made (lib/treemap.js MAPS), and each is only a choice of three things that can be chosen one by
// one:
//   · grouped by   project, feature, kind of work, model, or what the time went on — one inside another
//   · sized by     active time, spend, tokens, commits, tool calls, lines added… (?by=, as view.js lists them)
//   · coloured by  the group, what is inside it, the kind of work, or how it changed since the period before
// Working now is live: a block for each agent, as large as what it wrote in the last ten minutes. Its blocks keep their
// places and grow and shrink there. A narrow panel has a ranked list of bars in place of the map.
//
// A block's name and value are in its middle, as large as its value is beside the largest: --scale (0 to 1) of
// --most, and no larger than --fit, what its box has room for. ?labels=corner: small, in the corner.
//
// ?map=time|now|money|rework|models|activity ; ?group= ; ?within= ; ?by=time|spend|tokens|commits|tool-calls|… ;
// ?color=group|within|work|change ;
// ?period=1|7|30|90 ; ?as=map|list ; ?labels=center|corner
import { INK } from '../../lib/palette.js'
import { fmt } from '../../lib/kpi.js'
import { squarify, label, pivot, possible, agentsBy, steady, MAPS } from '../../lib/treemap.js'
import { colorOf, WORK } from '../../lib/work.js'
import { esc } from '../../lib/text.js'
import { PERIODS } from '../../schema/units.js'

export async function mount(panel) {
  const app = panel.el
  const by = panel.view.options.find((o) => o.key === 'by'),
    UNIT = { time: 'hours', spend: 'money' },
    BY = by.values.map((b, i) => [b, by.names[i], UNIT[b] ?? 'count']).filter(([b]) => b),
    COSTS = ['spend', 'tokens', 'failed-steps'] // more of these is the worse
  const stateOf = (set) => ({
    map: set.map,
    group: set.group || null,
    within: set.within || null,
    size: set.by || null,
    color: set.color || null,
    days: +set.period,
    corner: set.labels === 'corner',
    as: set.as || 'auto',
  })
  const state = stateOf(panel.options)

  app.innerHTML = `<div class=fo><div class=fo-body></div></div><div class=fo-tip hidden role=tooltip></div>`
  const body = app.querySelector('.fo-body'),
    tip = app.querySelector('.fo-tip')
  const pen = document.createElement('canvas').getContext('2d')
  pen.font = `600 100px ${getComputedStyle(body).fontFamily}`
  const measure = (t) => pen.measureText(t).width / 100
  const pc = (v) => (v > 0 && v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`),
    ago = (t, now) => {
      const m = Math.max(0, Math.round((now - t) / 6e4))
      return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
    }

  // What is asked for: the figures of a period, or the agents at work now. Only the one that is shown is listened to.
  const FEED = { now: 'agents', then: 'focus' },
    got = {}
  let off = null,
    on = null
  function hear() {
    const want = state.map === 'now' ? 'now' : 'then'
    if (on === want) return
    off?.()
    on = want
    off = panel.data.watch(FEED[want], (d) => {
      got[want] = d
      draw(true)
    })
    off.first.then(() => {
      if (!got[want]) {
        got[want] = { failed: true }
        draw()
      }
    })
  }

  /** the blocks, and how to say them: { list, total, unit, live, had, how } */
  function gathered() {
    const m = MAPS[state.map],
      live = state.map === 'now',
      how = live
        ? {
            group: ['project', 'feature', 'work', 'model'].includes(state.group) ? state.group : m.group,
            within: 'agent',
            size: 'tokens',
          }
        : possible({ group: state.group ?? m.group, within: state.within ?? m.within, size: state.size ?? m.size })
    const d = got[live ? 'now' : 'then'],
      p = live ? d : d?.[state.days],
      /** @type {any[] & { total?: any, was?: any, of?: any }} */
      list = live ? agentsBy(p?.agents ?? [], how.group) : pivot(p?.rows ?? [], { ...how, had: p?.had })
    return {
      live,
      how,
      list,
      now: d?.now,
      reading: !live && !!d?.reading?.includes(how.size),
      failed: d?.failed,
      had: list.some((g) => g.prev != null),
      color: live && state.color === 'change' ? 'work' : (state.color ?? m.color),
      unit: BY.find(([b]) => b === how.size)[2],
    }
  }
  // which blocks come after which, by the block they are in: kept, so that they stay where they are
  const order = new Map()
  let drawn = null
  function draw(move = false) {
    const G = gathered(),
      { live, how, list, unit, color } = G
    const shown = list.reduce((a, g) => a + g.value, 0),
      total = list.total ?? shown,
      before = list.was ?? 0
    const W = body.clientWidth,
      H = body.clientHeight,
      ranked = state.as === 'list' || (state.as === 'auto' && (W < 340 || H < 180))
    const share = (v, of) => (of ? v / of : 0),
      last = (v) => (before && v != null ? v / before : null)
    const amount = (x) => (live ? `${fmt('count', x.out)} tokens` : fmt(unit, x.value)),
      moved = (x) => {
        const now = share(x.value, total),
          was = last(x.prev)
        if (was == null) return ''
        const d = (now - was) * 100
        return Math.abs(d) < 0.5 ? '<em>same share</em>' : `<em>${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)} pts</em>`
      }
    // against the period before: more spent, written or failed is red; more of anything else, green
    const change = (x) => (x.prev == null ? null : x.prev === 0 ? Infinity : x.value / x.prev - 1),
      changeText = (c) =>
        c == null
          ? ''
          : c === Infinity
            ? 'new'
            : Math.abs(c) < 0.005
              ? 'no change'
              : `${c > 0 ? '+' : '−'}${fmt('percent', Math.min(999, Math.abs(c) * 100))}`
    const hue = (g, gi, x, xi) => {
      if (color === 'change') {
        const c = change(x)
        return c == null || Math.abs(c) < 0.005 ? INK.dim : c > 0 === COSTS.includes(how.size) ? INK.red : INK.green
      }
      return color === 'work'
        ? (WORK[x.work] ?? WORK.other)
        : color === 'within' && how.within !== 'none'
          ? colorOf(how.within, x.name, xi)
          : colorOf(how.group, g.name, gi)
    }
    const strong = (x) => {
      if (color === 'change') {
        const c = change(x)
        return c == null ? 14 : 12 + 48 * Math.min(1, Math.abs(c))
      }
      if (color !== 'group') return 38
      const was = last(x.prev)
      return Math.max(13, Math.min(32, 20 + (was == null ? 0 : share(x.value, total) - was) * 300))
    } // more of the whole than before: stronger
    const says = (x) =>
      live
        ? `${amount(x)} · ${ago(x.a, G.now)}`
        : color === 'change' && change(x) != null
          ? changeText(change(x))
          : `${amount(x)} · ${pc(share(x.value, total))}`
    const groupHue = (g, gi) =>
      color === 'group'
        ? colorOf(how.group, g.name, gi)
        : how.group === 'work' && color !== 'change'
          ? colorOf('work', g.name)
          : INK.dim
    // a colour by what is inside is the same in every group: placed by its size over all of them
    const places = new Map()
    if (color === 'within') {
      const sums = new Map()
      for (const g of list) for (const x of g.parts) sums.set(x.name, (sums.get(x.name) ?? 0) + x.value)
      ;[...sums].sort((a, b) => b[1] - a[1]).forEach(([n], i) => places.set(n, i))
    }
    const at = (x) => places.get(x.name) ?? 0
    if (!list.length) {
      drawn = null
      const d = got[on]
      body.innerHTML = `<div class=fo-none>${!d ? 'Reading the records…' : G.failed ? 'The records could not be read.' : G.reading ? 'Still being counted for the first time.' : live ? 'Nothing is at work now.' : how.group === 'feature' ? 'No work on a feature in this period.' : `No ${BY.find(([b]) => b === how.size)[1]} on record in this period.`}</div>`
    } else if (ranked) {
      drawn = null
      const top = Math.max(...list.map((g) => g.value))
      body.innerHTML = `<div class=fo-list>${list
        .map(
          (g, i) =>
            `<div class=fo-row style="--hue:${groupHue(g, i)}"><b>${esc(g.name)}</b><span>${amount(g)}</span><span>${live ? `${g.parts.length} at work` : `${pc(share(g.value, total))} ${moved(g)}`}</span><i><u style="width:${share(g.value, top) * 100}%"></u></i></div>` +
            (how.within === 'none'
              ? ''
              : g.parts
                  .map(
                    (x) =>
                      `<div class="fo-row f" style="--hue:${hue(g, i, x, at(x))}"><b>${esc(x.name)}</b><span>${amount(x)}</span><span>${live ? ago(x.a, G.now) : color === 'change' ? changeText(change(x)) : pc(share(x.value, total))}</span><i><u style="width:${share(x.value, top) * 100}%"></u></i></div>`,
                  )
                  .join('')),
        )
        .join('')}</div>`
    } else {
      if (!drawn) {
        body.innerHTML = '<div class=fo-map></div>'
        drawn = body.firstChild
      }
      drawn.classList.toggle('move', move && drawn.childElementCount > 0)
      const HEAD = 22,
        flat = how.within === 'none',
        largest = Math.max(...list.flatMap((g) => g.parts.map((x) => x.value))),
        most = Math.min(84, 0.17 * Math.sqrt((largest / shown) * W * H)),
        seen = new Set()
      drawn.style.setProperty('--most', `${most.toFixed(1)}px`)
      const put = (key, cls, css, html, more = {}) => {
        let el = drawn.querySelector(`[data-key="${CSS.escape(key)}"]`)
        if (!el) {
          el = document.createElement('div')
          el.dataset.key = key
          drawn.append(el)
        }
        seen.add(key)
        el.className = cls
        el.style.cssText = `${css};z-index:${seen.size}` // one over another as if drawn from the start
        if (el.said !== html) {
          el.innerHTML = html
          el.said = html
        }
        for (const [k, v] of Object.entries(more)) el.setAttribute(k, v)
      }
      const places2 = (key, items, ...box) => {
        const l = live ? steady(order.get(key), items) : items
        if (live)
          order.set(
            key,
            l.map((x) => x.key),
          )
        return squarify(
          l.map((x) => x.value),
          ...box,
          live,
        ).map((r) => ({ ...r, it: l[r.i] }))
      }
      for (const r of places2('', list, 0, 0, W, H)) {
        const g = r.it,
          gi = list.indexOf(g),
          room = !flat && r.h > HEAD + 24,
          id = `${how.group}:${g.key}`,
          y0 = room ? HEAD : 0
        if (room)
          put(
            `p ${id}`,
            'fo-p',
            `left:${r.x}px;top:${r.y}px;width:${r.w}px;--hue:${groupHue(g, gi)}`,
            `<b>${esc(g.name)}</b><span>${amount(g)}${live ? '' : ` · ${pc(share(g.value, total))}`}</span>${live ? '' : color === 'change' ? `<em>${changeText(change(g))}</em>` : moved(g)}`,
          )
        for (const c of places2(id, g.parts, r.x, r.y + y0, r.w, r.h - y0)) {
          const x = c.it,
            text = says(x),
            scale = Math.sqrt(x.value / largest) // a block's side grows as the root of its value, and so do its words
          let kind = c.w < 64 || c.h < 34 ? (c.w < 40 || c.h < 20 ? ' tiny' : ' small') : '',
            size = '',
            words = `<b>${esc(x.name)}</b><span>${text}</span>`
          if (!state.corner) {
            const l = label(x.name, text, { w: c.w - 2, h: c.h - 2, want: scale * most, measure })
            kind = l ? ` mid${l.cut ? ' cut' : ''}` : ''
            size = l ? `;--scale:${scale.toFixed(3)};--fit:${l.fit.toFixed(1)}px` : ''
            words = l ? `<b>${l.lines.map(esc).join('<br>')}</b>${l.value ? `<span>${text}</span>` : ''}` : ''
          }
          const was = last(x.prev),
            full = live
              ? `${amount(x)} in the last ten minutes · ${x.work} · at it for ${ago(x.a, G.now)}`
              : `${amount(x)} · ${pc(share(x.value, total))} of the whole${was == null ? '' : ` · was ${fmt(unit, x.prev)}, ${pc(was)}`}`
          put(
            `f ${id} ${x.key}`,
            `fo-f${kind}`,
            `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;--hue:${hue(g, gi, x, at(x))};--str:${strong(x).toFixed(0)}%${size}`,
            words,
            {
              tabindex: 0,
              'aria-label': `${flat ? '' : `${g.name}, `}${x.name}, ${text}`,
              'data-tip': flat ? x.name : `${g.name} · ${x.name}`,
              'data-tip2': full,
            },
          )
        }
      }
      for (const el of [...drawn.children]) if (!seen.has(el.dataset.key)) el.remove()
    }
    const top = list[0],
      maps = Object.keys(MAPS),
      of = (l, v) => l.findIndex(([x]) => x === v)
    panel.bar.set({
      controls: [
        {
          title: 'the map',
          options: maps.map((k) => MAPS[k].name),
          on: maps.indexOf(state.map),
          pick: (i) => {
            Object.assign(state, { map: maps[i], group: null, within: null, size: null, color: null })
            hear()
            draw(true)
          },
        },
        ...(live
          ? []
          : [
              {
                title: 'what a block is as large as',
                options: BY.map(([, t]) => t),
                on: of(BY, how.size),
                pick: (i) => {
                  state.size = BY[i][0]
                  draw(true)
                },
              },
              {
                title: 'the period',
                options: PERIODS.map(([, t]) => t),
                on: of(PERIODS, state.days),
                pick: (i) => {
                  state.days = PERIODS[i][0]
                  draw(true)
                },
              },
            ]),
      ],
      stats: !top
        ? []
        : live
          ? [
              ['at work', list.reduce((n, g) => n + g.parts.length, 0)],
              [
                'tokens in 10 min',
                fmt(
                  'count',
                  list.reduce((n, g) => n + g.out, 0),
                ),
              ],
            ]
          : [
              ['most', `${esc(top.name)} ${pc(share(top.value, total))}`],
              ...(list.of > list.length ? [['features', `${list.length} of ${list.of}`]] : []),
              ['in all', fmt(unit, total)],
            ],
    })
  }
  body.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[data-tip]')
    if (!el) {
      tip.hidden = true
      return
    }
    tip.innerHTML = `${esc(el.dataset.tip)}<span>${esc(el.dataset.tip2)}</span>`
    tip.hidden = false
    const r = el.getBoundingClientRect(),
      { x, y } = panel.point({ clientX: r.left, clientY: r.top }),
      w = tip.offsetWidth,
      h = tip.offsetHeight
    tip.style.left = `${Math.max(4, Math.min(app.clientWidth - w - 4, x + 8))}px`
    tip.style.top = `${y + 26 + h > app.clientHeight ? Math.max(4, y - h - 4) : y + 26}px`
  })
  body.addEventListener('pointerleave', () => {
    tip.hidden = true
  })
  hear()
  await off.first
  panel.changes((to) => {
    Object.assign(state, stateOf(to))
    hear()
    draw(true)
  })
  panel.observe(body, () => draw()) // the blocks are laid out for the room there is
}
