// The docs of the view on show: what it answers, when to use it, its examples and options, the code it is used with,
// and
// the data it needs — checked against the records it is being drawn from now.
//   docsPanel({ server, onExample }) → { el, show(state, docs, { sample }) } server(sample): who is asked for the
//   records
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { button } from '../../ui/primitive/button/button.js'
import { LISTED } from '../../lib/views.js'
import { FEEDS, check } from '../../lib/feeds.js'
import { codeFor } from './code.js'
import { exampleOf } from './state.js'
import { h } from '../../ui/el.js'

const SAYS = { met: 'met', missing: 'missing', wrong: 'wrong type', none: 'nothing to check' }
/** a feed's records, as the view gets them: { data } or { why } they are not to be had */
async function records(server, id, sample) {
  const feed = FEEDS[id],
    ask = async (path) => {
      const r = await server(sample).read(path)
      if (!r.ok) throw new Error(r.error)
      return r.body
    }
  if (sample && feed.live)
    return { why: "The sample figures are made up on the page. Choose This machine to check the monitor's." }
  try {
    if (!feed.of) return { data: await ask(feed.path) }
    const run = (await ask('/api/view/work')).units
      .filter((u) => u.k === feed.of && u.n >= 15)
      .sort((a, b) => b.b - a.b)[0]
    return run
      ? { data: await ask(`${feed.path}?ids=${encodeURIComponent(run.id)}`) }
      : { why: 'There is no session on record to check it with.' }
  } catch (e) {
    return { why: `Not checked: ${e.message}.` }
  }
}

export function docsPanel({ server, onExample }) {
  const el = h('aside', { class: 'docs', 'aria-label': 'docs' }),
    sv = scrollView()
  el.append(sv.el)
  let turn = 0,
    was = ''
  const list = (items) => h('ul', {}, ...items.map((t) => h('li', {}, t)))
  function code({ name, about, text }) {
    const say = (t) => copy.set({ text: t }),
      copy = button(null, {
        text: 'Copy',
        onPress: async () => {
          try {
            await navigator.clipboard.writeText(text)
            say('Copied')
          } catch {
            getSelection().selectAllChildren(pre)
            say('Selected')
          }
          setTimeout(say, 1400, 'Copy')
        },
      }),
      pre = h('pre', {}, text)
    return [h('h4', {}, name), h('p', {}, about), h('div', { class: 'docs-code' }, pre, copy.el)]
  }
  function need({ feed: id, fields }, sample, mine) {
    const feed = FEEDS[id],
      said = h('p', { class: 'dim' }, 'Checking the records on show…'),
      table = h('table')
    const draw = (rows) =>
      table.replaceChildren(
        ...rows.map((r) =>
          h(
            'tr',
            {},
            h(
              'td',
              {},
              h('code', {}, r.at),
              h(
                'span',
                {},
                `${r.type}${r.optional ? ', when it has one' : ', required'}${r.nullable ? ', may be null' : ''}`,
              ),
            ),
            h('td', {}, r.about),
            h(
              'td',
              { class: r.state, title: r.got ? `it is ${r.got}` : r.gone ? `not on ${r.gone} of them` : null },
              r.state ? SAYS[r.state] : '',
            ),
          ),
        ),
      )
    draw(feed.fields.filter((f) => fields.includes(f.at)))
    records(server, id, sample).then(({ data, why }) => {
      if (mine !== turn) return
      if (why) {
        said.textContent = why
        return
      }
      const rows = check(feed, data, fields),
        n = (s) => rows.filter((r) => r.state === s).length,
        bad = n('missing') + n('wrong')
      draw(rows)
      said.textContent = `${n('met')} of ${rows.length} met${bad ? `, ${bad} not` : ''}${n('none') ? `, ${n('none')} with nothing on record to check` : ''}.`
    })
    return [h('h4', {}, id), h('p', {}, feed.about), said, table]
  }
  return {
    el,
    show(s, docs, { sample }) {
      const key = JSON.stringify([s.id, s.params, sample])
      if (key === was) return
      const top = was && JSON.parse(was)[0] === s.id ? sv.viewport.scrollTop : 0,
        mine = ++turn,
        scene = LISTED.find((x) => x.id === s.id)
      was = key
      const at = exampleOf(docs.examples, s.params),
        out = [
          h('h3', {}, 'What it answers'),
          h('p', {}, docs.answers),
          h('h3', {}, 'Use it for'),
          list(docs.use),
          h('h3', {}, 'Choose something else for'),
          list(docs.avoid),
        ]
      if (docs.notes.length) out.push(h('h3', {}, 'Good to know'), list(docs.notes))
      if (docs.examples.length)
        out.push(
          h('h3', {}, 'Examples'),
          h(
            'div',
            { class: 'docs-ex' },
            ...docs.examples.map((e, i) =>
              h(
                'button',
                { class: i === at ? 'on' : null, onclick: () => onExample(e.params) },
                h('b', {}, e.name),
                h('span', {}, e.about),
              ),
            ),
          ),
        )
      if (scene.options?.length)
        out.push(
          h('h3', {}, 'Options'),
          h(
            'table',
            {},
            ...scene.options.map((o) =>
              h(
                'tr',
                {},
                h('td', {}, h('code', {}, o.key), h('span', {}, o.title)),
                h(
                  'td',
                  { style: 'text-align:left;white-space:normal' },
                  o.values
                    ? o.values
                        .map((v, i) => `${v || "''"}${o.names?.[i] && o.names[i] !== v ? ` (${o.names[i]})` : ''}`)
                        .join(' · ')
                    : o.type === 'note'
                      ? o.says
                      : (o.hint ?? o.type),
                  o.default != null && o.default !== '' ? h('span', {}, `default: ${o.default}`) : null,
                ),
              ),
            ),
          ),
        )
      out.push(
        h('h3', {}, 'Code'),
        ...codeFor(
          scene,
          s.params,
          docs.data.map((d) => d.feed),
        ).flatMap(code),
      )
      if (docs.data.length) out.push(h('h3', {}, 'Data it needs'), ...docs.data.flatMap((d) => need(d, sample, mine)))
      sv.content.replaceChildren(...out)
      sv.viewport.scrollTop = top
    },
  }
}
