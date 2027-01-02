// What the run that is picked did, step by step: a vertical timeline to review the work by. For a session, an agent
// run or a fleet run alike (the monitor reads it from the transcripts: the feed `detail`, monitor/reports/detail.mjs).
//
// A step says what was done, never what was written: a file changed is its path and the lines in and out, a shell
// command is the line that describes it, a reply is its opening with the code left out. An agent that was sent out is
// one step that opens onto its own steps. A fleet run is a part for each of its runs, in the order they began.
// Which run: ?ids=<agent id>[,…] or ?fleet=<fleet run id>; on a dashboard, the one picked in the work list
// (panel.context.run). With nothing picked — or nothing on record for it — the view is empty.
import { INK } from '../../lib/palette.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { sizeOf } from '../../ui/el.js'
import { painted } from '../../lib/panel.js'
import { esc, clock, weekday } from '../../lib/text.js'

export async function mount(panel) {
  const set = panel.options,
    app = panel.el
  const KIND = {
    ask: ['asked', INK.text],
    say: ['said', INK.faint],
    edit: ['edited', INK.teal],
    read: ['read', INK.blue],
    search: ['searched', INK.blue],
    shell: ['ran', INK.purple],
    tests: ['tests', INK.amber],
    commit: ['committed', INK.green],
    agent: ['agent', INK.pink],
    plan: ['plan', INK.dim],
    skill: ['skill', INK.dim],
    web: ['web', INK.dim],
    tool: ['tool', INK.dim],
    question: ['asked you', INK.sky],
  }
  const took = (ms) =>
    ms >= 3600000
      ? `${+(ms / 3600000).toFixed(1)} h`
      : ms >= 60000
        ? `${Math.round(ms / 60000)} min`
        : ms >= 1000
          ? `${Math.round(ms / 1000)} s`
          : ''
  const n = (k, one, many = one + 's') => `${k.toLocaleString('en-US')} ${k === 1 ? one : many}`
  const delta = (e) =>
    `${e.added ? `<b class=add>+${e.added}</b>` : ''}${e.removed ? `<b class=rem>−${e.removed}</b>` : ''}${e.created ? '<em>new</em>' : ''}`
  const sums = (t) =>
    [
      t.files ? `${n(t.files, 'file')} <b class=add>+${t.added}</b><b class=rem>−${t.removed}</b>` : '',
      t.commits ? n(t.commits, 'commit') : '',
      t.tests ? n(t.tests, 'test run') : '',
      t.agents ? n(t.agents, 'agent') : '',
      n(t.steps, 'step'),
      t.failed ? `<b class=bad>${t.failed} failed</b>` : '',
    ]
      .filter(Boolean)
      .join('<i>·</i>')

  const BARRED = panel.bar.present // in a panel: its title bar is the one header there is
  app.innerHTML = `<div class=dt><div class=dt-body></div></div>`
  const list = scrollView()
  app.querySelector('.dt-body').append(list.el)

  // On a page of its own (the catalog) nothing is picked, so it shows the latest of the kind asked for
  // (?kind=session|run|fleet) that has enough in it to read, or of the first kind there is one of.
  let EX = null
  if (!panel.clock.shared && !set.ids && !set.fleet) {
    const w = await panel.data.work().catch(() => null),
      last = (k) => (w?.units ?? []).filter((u) => u.k === k && u.id && u.n >= 15).sort((x, y) => y.b - x.b)[0]
    const fleet = (w?.fleets ?? []).slice().sort((x, y) => y.a - x.a)[0],
      by = (u) => u && { ids: [u.id] }
    const all = {
      session: by(last('session')),
      run: by(last('run')),
      fleet: fleet && { fleet: fleet.id },
    }
    const src = all[set.kind] ?? (set.kind ? null : (all.session ?? all.fleet ?? all.run))
    if (src) EX = { src }
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  /** which run to show: asked for in the address, or picked on the dashboard —
   *  as the feed `detail` is asked for it, or null */
  const source = () => {
    if (set.fleet) return { fleet: set.fleet }
    if (set.ids) return { ids: set.ids }
    if (EX) return EX.src
    const r = panel.clock.shared ? panel.context.run : null
    if (!r) return null
    return r.kind === 'fleet' ? (r.id ? { fleet: r.id } : null) : r.ids?.length ? { ids: [...r.ids] } : null
  }

  const open = new Set() // the steps that are opened out: an agent's own steps, a long reply in full
  function item(it, key, sub = false) {
    const [word, c] = KIND[it.kind] ?? ['', INK.dim],
      dur = took(it.ms ?? 0),
      isOpen = open.has(key)
    let body = ''
    if (it.kind === 'ask' || it.kind === 'say') body = esc(it.text)
    else if (it.kind === 'edit')
      body = `<span class=k>${it.created ? 'created' : 'edited'}</span><span class=f>${esc(it.file)}</span>${delta(it)}`
    else if (it.kind === 'read')
      body = `<span class=k>read</span>${
        it.files.length === 1
          ? `<span class=f>${esc(it.files[0])}</span>`
          : `${n(it.files.length, 'file')}<ul>${it.files
              .slice(0, isOpen ? 200 : 4)
              .map((f) => `<li class=f>${esc(f)}</li>`)
              .join('')}${!isOpen && it.files.length > 4 ? `<li>and ${it.files.length - 4} more</li>` : ''}</ul>`
      }`
    else if (it.kind === 'agent')
      body = `<span class=ag><span class=k>agent${it.sub ? ` · ${esc(it.sub)}` : ''}</span>${esc(it.text)}${it.totals ? `<em>${sums(it.totals)}</em>` : '<em>still out, or its record is gone</em>'}</span>`
    else
      body = `<span class=k>${word}</span>${esc(it.text)}${it.list ? `<ul>${it.list.map((t) => `<li${t.done ? ' class=done' : ''}>${esc(t.text)}</li>`).join('')}</ul>` : ''}`
    if (it.files && it.kind !== 'read')
      body += `<ul>${it.files.map((f) => `<li><span class=f>${esc(f.file)}</span>${delta(f)}</li>`).join('')}</ul>`
    if (it.kind !== 'ask' && it.kind !== 'say' && (dur || it.failed))
      body += `<em>${it.failed ? '<b class=bad>failed</b> ' : ''}${dur && (it.ms ?? 0) >= 2000 ? dur : ''}${it.background ? ' · in the background' : ''}</em>`
    return `<div class="dt-it ${it.kind}${sub ? ' sub' : ''}${it.failed ? ' failed' : ''}${it.running ? ' running' : ''}${isOpen ? ' open' : ''}" data-key="${key}" style="--c:${c}"><time data-at=${it.at} title="${esc(weekday(it.at))} · take the dashboard's clock here">${clock(it.at)}</time><i></i><div>${body}</div></div>`
  }
  const head = (p) =>
    `<header><b>${p.going ? '<b class=on title="running now"></b>' : ''}${esc(p.title ?? (D.kind === 'fleet' ? p.sub.split(' · ')[0] : D.kind === 'run' ? 'Agent run' : 'Session'))}</b><span>${esc(D.kind === 'fleet' ? p.sub.split(' · ').slice(1).join(' · ') : p.sub)}</span><span>${weekday(p.a)} · ${clock(p.a)} – ${clock(p.b)}</span><span class=tot>${sums(p.totals)}</span></header>`

  // ── the rows ──────────────────────────────────────────────────────────────────────────────────────────────────────
  // Everything there is to show is one flat list of rows — a part's heading, a day, a step, an opened agent's steps —
  // and only the rows in view (and a few either side) are in the page, however many there are. A row's height is a
  // guess until it has been drawn once, then what it measured; the part being read is named in a bar pinned on top.
  const TZ = new Date().getTimezoneOffset() * 60000
  // the latest step first (the default), or the run read from its start (?order=oldest)
  let NEWEST = set.order !== 'oldest'
  /** is the list on its latest step — the top, newest first; the bottom, oldest first */
  const atEnd = () => {
    const v = list.viewport
    return NEWEST ? v.scrollTop < 2 : v.scrollHeight - v.scrollTop - v.clientHeight < 2
  }
  const goEnd = () => {
    list.viewport.scrollTop = NEWEST ? 0 : OFF[ROWS.length]
  }
  let D = null,
    ROWS = [],
    H = new Float64Array(0),
    OFF = new Float64Array(1),
    drawn = '',
    stick = false
  const seen = new Map() // row → the height it measured at this width
  const hkey = (r) => r.key + (open.has(r.key) ? '+' : '')
  function guess(r) {
    if (r.t !== 'item') return r.t === 'head' ? 34 : r.t === 'day' ? 30 : r.t === 'none' ? 64 : 26
    const it = r.it,
      per = Math.max(20, (list.viewport.clientWidth - (r.sub ? 150 : 90)) / 6.3)
    if (it.kind === 'ask' || it.kind === 'say') {
      const lines = it.text.split('\n').reduce((k, l) => k + Math.max(1, Math.ceil(l.length / per)), 0)
      return (open.has(r.key) ? lines : Math.min(4, lines)) * 17.4 + (it.kind === 'ask' ? 24 : 6)
    }
    const under =
      (it.kind === 'read'
        ? it.files.length > 1
          ? Math.min(it.files.length, open.has(r.key) ? 200 : 5)
          : 0
        : (it.files?.length ?? 0)) + (it.list?.length ?? 0)
    return 23.4 + under * 17.4
  }
  function flatten() {
    ROWS = []
    const parts = [...(D?.parts ?? []).entries()]
    for (const [pi, p] of NEWEST ? parts.reverse() : parts) {
      // in a panel a run of one part needs no header of its own: the title bar says it
      if (!BARRED || parts.length > 1) ROWS.push({ t: 'head', key: `h${pi}`, p, pi })
      if (p.cut && !NEWEST) ROWS.push({ t: 'cut', key: `c${pi}`, p, pi })
      let d = null
      const n = p.items.length
      for (let k = 0; k < n; k++) {
        // a row's key is its place in the record, whichever way the list runs
        const i = NEWEST ? n - 1 - k : k,
          it = p.items[i],
          dd = Math.floor((it.at - TZ) / 86400000),
          key = `${pi}.${i}`
        if (dd !== d) {
          d = dd
          ROWS.push({ t: 'day', key: `d${pi}.${dd}`, at: it.at, pi })
        }
        ROWS.push({ t: 'item', key, it, pi })
        if (it.kind !== 'agent' || !it.items || !open.has(key)) continue
        const m = it.items.length
        for (let j = 0; j < m; j++) {
          const x = NEWEST ? m - 1 - j : j
          ROWS.push({ t: 'item', key: `${key}.${x}`, it: it.items[x], pi, sub: true })
        }
        if (!m) ROWS.push({ t: 'none', key: `${key}.n`, text: 'It left no steps on record.', pi })
      }
      if (p.cut && NEWEST) ROWS.push({ t: 'cut', key: `c${pi}`, p, pi })
      if (!n) ROWS.push({ t: 'none', key: `n${pi}`, text: 'Nothing happened in it.', pi })
    }
    H = new Float64Array(ROWS.length)
    for (let i = 0; i < ROWS.length; i++) H[i] = seen.get(hkey(ROWS[i])) ?? guess(ROWS[i])
    sum()
  }
  function sum() {
    OFF = new Float64Array(ROWS.length + 1)
    for (let i = 0; i < ROWS.length; i++) OFF[i + 1] = OFF[i] + H[i]
    list.content.style.height = OFF[ROWS.length] + 'px'
    list.refresh()
  }
  /** the row that lies across this height */
  const at = (y) => {
    let lo = 0,
      hi = ROWS.length - 1
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1
      if (OFF[m] <= y) lo = m
      else hi = m - 1
    }
    return lo
  }
  const html = (r) =>
    r.t === 'item'
      ? item(r.it, r.key, r.sub)
      : r.t === 'head'
        ? `<section class=dt-part>${head(r.p)}</section>`
        : r.t === 'day'
          ? `<div class=dt-day>${weekday(r.at)}</div>`
          : r.t === 'cut'
            ? `<div class=dt-cut>${n(r.p.cut, 'earlier step')} not shown</div>`
            : `<div class=dt-none>${r.text}</div>`
  const win = document.createElement('div'),
    pinned = document.createElement('div')
  win.className = 'dt-win'
  pinned.className = 'dt-part dt-pin'
  list.content.append(win)
  app.querySelector('.dt-body').append(pinned)
  let pin = ''
  function rows(force = false, again = 0) {
    const v = list.viewport
    if (!ROWS.length) {
      win.innerHTML = ''
      pinned.hidden = true
      drawn = ''
      return
    }
    if (stick) goEnd()
    const top = v.scrollTop,
      first = at(top),
      i0 = Math.max(0, first - 10),
      i1 = Math.min(ROWS.length, at(top + v.clientHeight) + 11),
      key = `${i0}:${i1}`
    if (key !== drawn || force) {
      drawn = key
      win.style.transform = `translateY(${OFF[i0]}px)`
      win.innerHTML = ROWS.slice(i0, i1).map(html).join('')
      // what was drawn is measured: a row that is not the height it was taken for moves the rows after it, and the
      // place being read stays where it is
      let moved = 0,
        changed = false
      for (let k = 0, el = win.firstElementChild; el; el = el.nextElementSibling, k++) {
        const i = i0 + k,
          h = sizeOf(el).h
        seen.set(hkey(ROWS[i]), h)
        if (Math.abs(h - H[i]) < 0.5) continue
        if (i < first) moved += h - H[i]
        H[i] = h
        changed = true
      }
      if (changed) {
        sum()
        win.style.transform = `translateY(${OFF[i0]}px)`
        if (stick) goEnd()
        else if (moved) v.scrollTop = top + moved
        if (again < 3) return rows(true, again + 1)
      }
    }
    const p = D.parts[ROWS[first].pi],
      k = `${ROWS[first].pi}:${p.going}:${JSON.stringify(p.totals)}`
    pinned.hidden = BARRED // in a panel nothing is pinned under the title bar: a second bar
    if (!BARRED && k !== pin) {
      pin = k
      pinned.innerHTML = head(p)
    }
  }
  list.viewport.addEventListener(
    'scroll',
    () => {
      stick = ROWS.length > 0 && atEnd()
      if (stick) caught()
      rows()
    },
    { passive: true },
  )
  // Any move by hand lets go of the latest step at once, however small — the list is the reader's to scroll at any
  // time — and it is held again only when they are back on it.
  const free = () => {
    stick = false
    panel.next(() => {
      if (ROWS.length && atEnd()) stick = true
    })
  }
  for (const ev of ['wheel', 'pointerdown', 'touchstart', 'keydown'])
    list.el.addEventListener(ev, free, { passive: true, capture: true })
  let width = 0
  panel.observe(list.viewport, () => {
    const w = list.viewport.clientWidth
    if (w !== width) {
      width = w
      seen.clear()
      if (D) flatten()
    }
    rows(true)
  })

  // What has been done since the reader left the end: said in the title bar, with the way back down.
  // an arrow to where the latest is: down, or up when the newest is first
  const DOWN = () =>
    `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${NEWEST ? ' transform="scale(1 -1)"' : ''}><path d="M12 5v14M6 13l6 6 6-6"/></svg>`
  let seenN = 0
  // every step, those of the agents it sent out too: work inside a running agent is an update
  const count = () => D?.totals?.steps ?? 0
  const caught = () => {
    if (seenN !== count()) {
      seenN = count()
      figures()
    }
  }
  const toEnd = () => {
    stick = true
    seenN = count()
    rows(true)
    figures()
  }
  function figures() {
    if (!BARRED) return
    if (!D?.parts.length) return panel.bar.set({ stats: [] })
    const t = D.totals,
      fresh = stick ? 0 : Math.max(0, count() - seenN),
      N = (v) => v.toLocaleString('en-US')
    const act = fresh
      ? [
          {
            icon: DOWN(),
            text: `View ${N(fresh)} update${fresh === 1 ? '' : 's'}`,
            title: 'go to the latest step',
            run: toEnd,
          },
        ]
      : []
    // A letter and a figure each, said in full on hover; as many as the panel is wide enough for, the most telling
    // first.
    const all = [
      ['s', N(t.steps), null, `${N(t.steps)} steps on record`],
      [
        'f',
        `${N(t.files)} <span style="color:${INK.green}">+${N(t.added)}</span> <span style="color:${INK.red}">−${N(t.removed)}</span>`,
        null,
        `${N(t.files)} files changed · ${N(t.added)} lines added · ${N(t.removed)} removed`,
      ],
      ...(t.failed ? [['x', N(t.failed), INK.red, `${N(t.failed)} steps failed`]] : []),
      ['c', N(t.commits), null, `${N(t.commits)} commits`],
      ['t', N(t.tests), null, `${N(t.tests)} test runs`],
      ['a', N(t.agents), null, `${N(t.agents)} agents sent out`],
    ]
    const wide = (s) => 17 + 8 + 7 * (s[0].length + s[1].replace(/<[^>]+>/g, '').length)
    let room = app.clientWidth - 32 - 8 * panel.bar.title.length - 17 - (fresh ? 150 : 0)
    panel.bar.set({ actions: act, stats: all.filter((s) => (room -= wide(s)) >= 0) })
  }
  let shown = ''
  function draw() {
    const none = list.content.querySelector(':scope > .dt-none')
    none?.remove()
    const v = list.viewport,
      i0 = ROWS.length ? at(v.scrollTop) : -1,
      held = i0 >= 0 && !stick ? { key: ROWS[i0].key, by: v.scrollTop - OFF[i0] } : null
    flatten()
    pin = ''
    if (held) {
      const i = ROWS.findIndex((r) => r.key === held.key)
      if (i >= 0) v.scrollTop = OFF[i] + held.by
    } // more was done: what is being read stays where it is
    if (!ROWS.length) {
      list.content.insertAdjacentHTML(
        'beforeend',
        `<div class=dt-none>${D ? 'Nothing on record for this run.' : 'Nothing is picked.'}</div>`,
      )
      panel.bar.set({ stats: [] })
      return rows(true)
    }
    rows(true)
    if (stick) seenN = count()
    figures()
  }
  let off = null,
    busy = false,
    want = false
  async function load(fresh = false) {
    if (busy) {
      want = true
      return
    }
    busy = true
    const src = source()
    if (fresh) {
      open.clear()
      seen.clear()
      D = null
      stick = false
      draw()
    }
    // from the page's records (lib/api.js): the monitor's database, told of changes over its socket
    const d = src ? await panel.data.read('detail', src) : null
    // ?repeat=<n>: the same steps n times over, to try the view at size
    if (d && set.repeat > 1) for (const p of d.parts) p.items = Array.from({ length: set.repeat }, () => p.items).flat()
    busy = false
    if (!same(src, source())) return load(true) // another was picked while this one was read
    const key = JSON.stringify(
      d?.parts.map((p) => [p.id, p.items.length, p.b, p.items.at(-1)?.ms, p.going, p.items.at(-1)?.running]) ?? null,
    )
    if (key !== shown || fresh) {
      shown = key
      D = d
      if (fresh) {
        stick = !!d && (NEWEST || Date.now() - d.b < 300000)
        seenN = d?.totals?.steps ?? 0
        if (!stick) list.viewport.scrollTop = 0
      } // a run still going opens on its latest step, a finished one at its start
      draw() // on the latest step, it stays there as more is done
    }
    // hear of more being done in its project (a run still going): read again
    if (fresh) {
      off?.()
      off = d?.projectId ? panel.data.on(`project:${d.projectId}`, () => load()) : null
    }
    if (want) {
      want = false
      load()
    }
  }
  list.content.addEventListener('click', (e) => {
    const t = e.target.closest('time')
    if (t && panel.clock.shared) return panel.clock.seek(+t.dataset.at)
    const it = e.target.closest('.dt-it'),
      k = it?.dataset.key
    if (!k || !it.matches('.ask, .say, .agent, .read')) return
    if (open.has(k)) open.delete(k)
    else open.add(k)
    stick = false
    flatten()
    rows(true)
  })
  if (panel.clock.shared && !set.ids && !set.fleet)
    panel.react(
      () => JSON.stringify(panel.context.run),
      () => {
        panel.loading.start()
        load(true).finally(() => painted().then(panel.loading.done))
      },
    )
  panel.observe(app, figures)
  panel.changes((to) => {
    NEWEST = to.order !== 'oldest'
    stick = !!D && (NEWEST || Date.now() - D.b < 300000)
    if (!stick) list.viewport.scrollTop = 0
    draw()
    figures()
  })
  load(true)
}
