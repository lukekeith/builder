// What is waiting on a person: the panel the Open waits KPI opens beside its tile — each thing that has stopped, why,
// and
// what can be done about it there and then.
//
//   openWaits(panel, anchor, { changed, closed })   → its close()
//
// The records are GET /api/waits (monitor/waits.mjs), kept in stores/domain/waits.js. A choice is run by the monitor,
// in a
// terminal window: the page sends which wait and which choice, never a command.
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { open } from './over.js'

const CSS = `
.ke.waits { width: min(520px, calc(100vw - 24px)); max-height: min(680px, calc(100vh - 24px)); padding: 0; gap: 0; overflow: hidden; }
.waits > header { flex: none; padding: 14px 16px 12px; border-bottom: 1px solid rgba(255, 255, 255, .1); } .waits > header h4 { font-size: 14px; }
.waits .list { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.waits article { padding: 16px; border-bottom: 1px solid rgba(255, 255, 255, .08); } .waits article:last-child { border-bottom: 0; }
.waits .top { display: flex; align-items: baseline; gap: 8px; } .waits .top b { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; } .waits .top span { color: #8d97a8; } .waits .top em { margin-left: auto; font-style: normal; color: #8d97a8; white-space: nowrap; }
.waits .top i { flex: none; align-self: center; width: 8px; height: 8px; border-radius: 2px; background: #d28e05; } .waits .failed .top i { background: #e5484d; }
.waits article p { margin: 8px 0 0; color: #e8ecf2; overflow-wrap: anywhere; } .waits article p.dim { color: #8d97a8; } .waits article p u { text-decoration: none; color: #6d778a; }
.waits details { margin-top: 8px; } .waits summary { color: #8d97a8; cursor: pointer; } .waits summary:hover { color: #fff; } .waits details p { white-space: pre-line; }
.waits .do { display: grid; gap: 6px; margin-top: 12px; }
.waits .do > div { display: flex; gap: 6px; } .waits .do > div .button { flex: none; } .waits .do > div > .button:first-child { flex: 1; min-width: 0; padding: 7px 10px; text-align: left; white-space: normal; }
.waits .do .button-primary { border-color: #338ced; background: #338ced; color: #fff; font-weight: 600; } .waits .do .button-primary:hover { background: #4b9cf2; }
.waits .do > .button { justify-self: start; border-color: transparent; padding-left: 0; background: none; color: #8d97a8; } .waits .do > .button:hover { color: #fff; }
.waits input { flex: 1; min-width: 0; height: 32px; box-sizing: border-box; padding: 0 9px; border: 1px solid #454d5c; border-radius: 6px; background: #0b0e14; color: #e8ecf2; font: inherit; outline: none; } .waits input:focus { border-color: #338ced; }
.waits .said { margin-top: 8px; color: #7fd18b; } .waits .said.no { color: #f2767a; }
.waits .none { padding: 28px 16px; text-align: center; color: #8d97a8; }
.waits .off { padding: 10px 16px; border-top: 1px solid rgba(255, 255, 255, .1); } .waits .off h5 { margin-bottom: 6px; } .waits .off div { display: flex; align-items: center; gap: 8px; padding: 3px 0; color: #8d97a8; } .waits .off div button { margin-left: auto; }
`
const ago = (ms) => {
  const m = Math.max(0, Math.round(ms / 6e4))
  return m < 60
    ? `${m} min`
    : m < 1440
      ? `${Math.floor(m / 60)} h ${m % 60} min`
      : `${Math.floor(m / 1440)} d ${Math.round((m % 1440) / 60)} h`
}

export function openWaits(panel, anchor, { changed, closed } = {}) {
  const { doc } = panel.page,
    { sample, waits } = panel.data
  if (!doc.getElementById('waits-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="waits-css">${CSS}</style>`)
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
