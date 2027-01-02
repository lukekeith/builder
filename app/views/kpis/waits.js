// What is waiting on a person: the panel the Open waits KPI opens beside its tile — each thing that has stopped, why,
// and what can be done about it there and then.
//
//   openWaits(panel, anchor, { changed, closed })   → its close()
//
// The records are GET /api/waits (monitor/fleets/waits.mjs), kept in stores/domain/waits.js. A choice is run by the
// monitor, in a terminal window: the page sends which wait and which choice, never a command.
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { open } from './over.js'

const ago = (ms) => {
  const m = Math.max(0, Math.round(ms / 6e4))
  return m < 60
    ? `${m} min`
    : m < 1440
      ? `${Math.floor(m / 60)} h ${m % 60} min`
      : `${Math.floor(m / 1440)} d ${Math.round((m % 1440) / 60)} h`
}

export function openWaits(panel, anchor, /** @type {any} */ { changed, closed } = {}) {
  const { doc } = panel.page,
    { sample, waits } = panel.data
  const el = h('div', { class: 'ke waits', role: 'dialog', 'aria-label': 'What is waiting on you' }),
    said = new Map() // what became of a choice, by wait
  let asking = null,
    words = null // the choice whose words are being written, `<wait>:<n>`, and the field they are written in
  const act = (more) => button(null, { look: 'card', ...more })
  const choice = (w, c, n) => {
    const tone = n ? null : 'primary'
    if (asking === `${w.id}:${n}`) {
      words = h('input', {
        placeholder: 'Commit message for your changes',
        'aria-label': 'commit message',
        onkeydown: (e) => {
          if (e.key === 'Enter') run(w.id, n)
        },
      })
      return h('div', {}, words, act({ text: 'Commit and land', tone: 'primary', onPress: () => run(w.id, n) }).el)
    }
    const copy = act({
      text: 'Copy',
      title: `copy ${c.command}`,
      onPress: async () => {
        try {
          await doc.defaultView.navigator.clipboard.writeText(c.command)
          copy.set({ text: 'Copied' })
        } catch {
          copy.set({ text: 'Could not copy' })
        }
      },
    })
    return h(
      'div',
      {},
      act({ text: c.label, title: c.command, tone, disabled: !w.here || !!sample, onPress: () => run(w.id, n) }).el,
      copy.el,
    )
  }
  const item = (w) => {
    const told = said.get(w.id),
      more = [w.stuck, w.step && `Recommended: ${w.step}`].filter(Boolean).join('\n\n')
    return h(
      'article',
      { class: w.status, 'data-id': w.id },
      h(
        'div',
        { class: 'top' },
        h('i'),
        h('b', {}, w.feature),
        h('span', {}, w.project),
        h('em', {}, `${w.status === 'failed' ? 'failed' : 'parked'}${w.at ? ` · ${ago(Date.now() - w.at)} ago` : ''}`),
      ),
      h('p', {}, w.why ?? 'No reason is on record.'),
      w.next
        ? h(
            'p',
            { class: 'dim' },
            h('u', {}, /^\/builder:/.test(w.next) ? 'Next step:' : 'Yours to do first:'),
            ` ${w.next}`,
          )
        : null,
      more ? h('details', {}, h('summary', {}, 'What was found'), h('p', {}, more)) : null,
      h(
        'div',
        { class: 'do' },
        ...w.choices.map((c, n) => choice(w, c, n)),
        act({
          text: 'Ignore until it stops again',
          title: 'leave it out of the count until it stops again',
          disabled: !!sample,
          onPress: () => count(w.id, false),
        }).el,
      ),
      told ? h('div', { class: `said${told.bad ? ' no' : ''}`, role: 'status' }, told.text) : null,
    )
  }
  const draw = () => {
    const d = waits.data ?? { open: [], ignored: [] },
      top = el.querySelector('.list')?.scrollTop ?? 0,
      opened = new Set([...el.querySelectorAll('details[open]')].map((x) => x.closest('article').dataset.id))
    words = null
    const list = h('div', { class: 'list' }, ...d.open.map(item))
    el.replaceChildren(
      h(
        'header',
        {},
        h('h4', {}, d.open.length ? `${d.open.length} waiting on you` : 'Nothing is waiting on you'),
        h(
          'p',
          {},
          sample
            ? 'Sample records: the choices are shown, not run.'
            : d.open.length
              ? 'A choice opens a terminal window in the project and runs there.'
              : 'A feature that stops and needs you will be listed here.',
        ),
      ),
      list,
      ...(d.ignored.length
        ? [
            h(
              'div',
              { class: 'off' },
              h('h5', {}, 'Ignored'),
              ...d.ignored.map((w) =>
                h(
                  'div',
                  {},
                  h('span', {}, `${w.feature} · ${w.project}`),
                  act({ text: 'Count it again', onPress: () => count(w.id, true) }).el,
                ),
              ),
            ),
          ]
        : []),
    )
    list.scrollTop = top
    for (const x of el.querySelectorAll('article'))
      if (opened.has(x.dataset.id) && x.querySelector('details')) x.querySelector('details').open = true
    words?.focus()
  }
  const again = async () => {
    await waits.load()
    draw()
    shown.place()
    changed?.()
  }
  const run = async (id, n) => {
    const w = waits.data.open.find((x) => x.id === id),
      c = w?.choices[n]
    if (!c) return
    const typed = words?.value.trim() ?? ''
    if (c.asks && asking !== `${id}:${n}`) {
      asking = `${id}:${n}`
      return draw()
    }
    if (c.asks && !typed) return words.focus()
    asking = null
    const bad = await waits.run(id, n, typed || undefined)
    said.set(
      id,
      bad
        ? { bad: true, text: `Not started: ${bad}.` }
        : { text: 'Started in a terminal window. It leaves this list when the feature moves on.' },
    )
    draw()
  }
  /** counted among what waits, or left out of it */
  const count = async (id, on) => {
    const bad = await (on ? waits.count(id) : waits.ignore(id))
    if (bad) {
      said.set(id, { bad: true, text: `Not done: ${bad}.` })
      return draw()
    }
    said.delete(id)
    await again()
  }
  draw()
  const shown = open(panel, anchor, el, closed, true)
  return Object.assign(() => shown.close(), {
    redraw: () => {
      if (!asking) {
        draw()
        shown.place()
      }
    },
  })
}
