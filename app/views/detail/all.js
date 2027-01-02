// Everything that is running, in short: a block for each feature, session and headless run at work, in the order
// Running now has them (lib/running-now.js) — what it is at, what it has come to, and the latest stretches of its work,
// each in a line (lib/digest.js). A line opens onto its steps; a block's name picks it, for every panel to show. It is
// of the present, wherever the clock is.
//
// Records: the work feed, the fleet feed of all projects (or the one the panel is held to), what waits on a person, the
// sessions open now, and in brief the steps of each thing on show.
import { climb, levelAt } from '../../lib/climb.js'
import { ALL } from '../../lib/context.js'
import { doingNow, stretches, taskOf } from '../../lib/digest.js'
import { label } from '../../lib/forecast.js'
import { itemsOf, pickOf } from '../../lib/items.js'
import { INK } from '../../lib/palette.js'
import { Nothing } from '../../lib/panel.js'
import { projectColors } from '../../lib/projects.js'
import { lastEnded, rowsAt, steady } from '../../lib/running-now.js'
import { clock, durationMinutes, esc } from '../../lib/text.js'
import { DAY, MINUTE } from '../../schema/units.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { n, stepOf, sums, took } from './words.js'

const LATEST = 2 // stretches of each shown at first

/** is it everything this panel shows: nothing is picked on its dashboard, or, on a page of its own, it is asked for */
export function everything(panel) {
  const { ids, fleet, kind } = panel.options
  if (ids || fleet) return false
  return panel.clock.shared ? !panel.context.run : kind === 'all'
}

/** what the steps of a row are asked for by: a feature's own runs, or a session's or run's */
const sourceOf = (row) =>
  row.kind === 'feature' ? (row.feature ? { feature: row.feature.id } : null) : { ids: row.item.ids.join() }

export async function showAll(panel) {
  panel.el.innerHTML = '<div class="dt dt-all"><div class=dt-body></div></div>'
  const list = scrollView()
  panel.el.querySelector('.dt-body').append(list.el)
  const only = panel.data.pinned ? panel.data.project() : null,
    open = new Set(), // what is opened out: a stretch, a step of one, the earlier ones of a block
    did = new Map() // a row's key → its steps and what they come to, as last read
  let rows = [],
    gone = false

  // ── the records ──
  const feeds = {
    work: panel.data.open('work'),
    fleet: panel.data.open('fleet', { project: only ?? ALL }),
    waits: panel.data.open('waits'),
  }
  let sessions = null,
    ready = false // the records are here, and what is drawn from them can be
  const heard = panel.data.watch('sessions', (d) => {
    sessions = d
    if (ready) again()
  })
  await panel.still(Promise.all([...Object.values(feeds).map((f) => f.first), heard.first]))
  if (!feeds.work.value) throw new Nothing('The monitor has no work on record yet.\nIs it running? npm run dev:all')

  /** how full a feature is drawn, for the same order and the same figure as Running now */
  const levels = new Map()
  function levelOf(f, t) {
    if (!levels.has(f)) {
      const climbed = structuredClone(f)
      climb(climbed, { A: f.a, end: (Date.now() - f.a + 30 * DAY) / MINUTE, off: feeds.fleet.value?.off ?? [] })
      levels.set(f, climbed)
    }
    return levelAt(levels.get(f), (t - f.a) / MINUTE)
  }
  let records = null
  function take() {
    const work = feeds.work.value,
      features = (feeds.fleet.value?.sessions ?? []).flatMap((s) => s.features)
    features.forEach(label)
    levels.clear()
    records = { work, items: itemsOf(work), features, waits: feeds.waits.value?.open ?? [], sessions, only, levelOf }
  }

  // ── what each did ──
  async function read(row) {
    const src = sourceOf(row)
    if (!src) return
    const d = await panel.data.read('detail', { ...src, brief: 1 }).catch(() => null)
    if (gone || !d) return
    const items = d.parts.flatMap((p) => p.items).sort((a, b) => a.at - b.at)
    did.set(row.key, {
      totals: d.totals,
      items,
      cut: d.parts.reduce((sum, p) => sum + p.cut, 0),
      stretches: stretches(items).reverse(),
    })
  }
  let busy = false,
    want = false
  /** the rows as they are now, and what each of them did since */
  async function again() {
    if (gone || !feeds.work.value) return
    if (busy) return void (want = true)
    busy = true
    take()
    const live = panel.clock.live()
    rows = steady(
      rowsAt(records, live, live),
      rows.map((r) => r.key),
    )
    const here = new Set(rows.map((r) => r.key))
    for (const key of did.keys()) if (!here.has(key)) did.delete(key)
    await Promise.all(rows.map(read))
    busy = false
    if (gone) return
    draw()
    if (want) {
      want = false
      panel.after(1000, again) // a busy machine tells of a change many times a second
    }
  }

  // ── a block ──
  const opener = (key, text, extra = '') =>
    `<button type=button class="dt-line${extra}" data-open="${esc(key)}" aria-expanded=${open.has(key)}>${text}</button>`
  function stretch(row, s) {
    const key = `${row.key}|${s.a}`,
      long = took(s.b - s.a),
      words = s.said.map((x) => (x.bad ? `<b class=bad>${esc(x.text)}</b>` : esc(x.text))).join('<i>·</i>')
    const steps = open.has(key)
      ? `<div class=dt-steps>${s.items
          .map((it, i) => stepOf(it, { key: `${key}|${i}`, isOpen: open.has(`${key}|${i}`) }))
          .reverse()
          .join('')}</div>`
      : ''
    return opener(key, `<time>${clock(s.a)}</time><span>${words}</span><em>${long}</em>`) + steps
  }
  function nowOf(row, d, live) {
    const line = (k, text) => `<p class=dt-now><span class=k>${k}</span><span>${esc(text)}</span></p>`
    if (row.state === 'over') return line(row.mark, `${durationMinutes(live - row.till)} ago`)
    if (row.state === 'asks') {
      const why = records.waits.find((w) => w.id === row.key.slice('feature:'.length))?.why
      return line('waiting', `on you since ${clock(row.till)}${why ? ` · ${why}` : ''}`)
    }
    const doing = d && doingNow(d.items)
    return doing ? line('now', doing) : ''
  }
  function block(row) {
    const live = panel.clock.live(),
      d = did.get(row.key),
      { work } = records,
      project = work.projects[work.ids.indexOf(row.project)],
      task = d && row.kind === 'session' ? taskOf(d.items) : null,
      more = `${row.key}|earlier`,
      all = d?.stretches ?? [],
      shown = open.has(more) ? all : all.slice(0, LATEST),
      can = panel.clock.shared && !!(row.fleet || row.item),
      name = `<i class=dt-sq style="--c:${projectColors(work).of(project)}"></i>${esc(row.name)}`
    const state =
      row.state === 'asks'
        ? '<b class=dt-asks>needs you</b>'
        : row.state === 'going' && row.feature
          ? `<span class=dt-pct>${Math.round(row.near * 100)}%</span>`
          : ''
    return `<section class="dt-block ${row.state}"><header>${
      can
        ? `<button type=button class=dt-name data-pick="${esc(row.key)}" title="show it in full, in every panel">${name}</button>`
        : `<span class=dt-name>${name}</span>`
    }<span>${esc(project ?? '')} · ${durationMinutes((row.state === 'over' ? row.till : live) - row.a)}</span>${state}</header>${
      task ? `<p class=dt-task>${esc(task)}</p>` : ''
    }${nowOf(row, d, live)}${d ? `<p class="dt-sum tot">${sums(d.totals)}</p>` : ''}${shown
      .map((s) => stretch(row, s))
      .join('')}${
      all.length > LATEST
        ? opener(more, open.has(more) ? 'Show less' : `${all.length - LATEST} earlier`, ' dt-more')
        : ''
    }${open.has(more) && d.cut ? `<p class=dt-cut>${n(d.cut, 'step')} before these: open it in full</p>` : ''}</section>`
  }
  function draw() {
    const top = list.viewport.scrollTop,
      held = document.activeElement?.closest?.('.dt-all [data-open], .dt-all [data-pick]')?.dataset
    if (rows.length) list.content.innerHTML = rows.map(block).join('')
    else {
      const last = lastEnded(records, panel.clock.live())
      list.content.innerHTML = `<div class=dt-none><b>Nothing is running</b>${
        last ? `<br>${esc(last.name)} ended ${durationMinutes(panel.clock.live() - last.at)} ago` : ''
      }</div>`
    }
    list.refresh()
    list.viewport.scrollTop = top
    if (held)
      // drawn again under the keyboard: what it was on has it still
      for (const el of list.content.querySelectorAll('button'))
        if (el.dataset.open === held.open && el.dataset.pick === held.pick) el.focus({ preventScroll: true })
    const asks = rows.filter((r) => r.state === 'asks').length
    panel.bar.set({
      stats: [
        ['running', String(rows.filter((r) => r.state === 'going').length)],
        ...(asks ? [['needs you', String(asks), INK.red]] : []),
      ],
    })
  }

  function pick(row) {
    const live = panel.clock.live()
    const picked = pickOf(row, records.items, {
      now: panel.clock.now(),
      live,
      span: panel.timelines.viewSpan,
      fleetRun: panel.selection.now?.fleetRun ?? null,
    })
    if (!picked) return
    if (picked.turn) {
      panel.timelines.look(picked.turn.end)
      panel.clock.seek(picked.turn.at)
    }
    panel.selection.set(picked.what)
  }
  list.content.addEventListener('click', (e) => {
    const on = e.target.closest('[data-pick], [data-open], time[data-at], .dt-it')
    if (!on) return
    if (on.dataset.pick) return pick(rows.find((r) => r.key === on.dataset.pick))
    if (on.dataset.at) return panel.clock.shared && panel.clock.seek(+on.dataset.at)
    if (on.matches('.dt-it:not(.ask, .say, .read)')) return
    const key = on.dataset.open ?? on.dataset.key
    if (!open.delete(key)) open.add(key)
    draw()
  })

  for (const f of Object.values(feeds)) panel.react(() => f.value, again)
  if (panel.clock.shared)
    panel.react(
      () => everything(panel),
      (still) => {
        if (still) return
        panel.loading.start()
        panel.restart('a run is picked')
      },
    )
  panel.every(30000, again) // how long each has taken, and what has been over for a while goes
  panel.changes(() => draw())
  panel.cleanup(() => (gone = true))
  ready = true
  await again()
}
