// What the card of an agent or a feature says.
import { card } from '../../lib/fleet.js'
import { duration } from '../../lib/text.js'
import { MINUTE } from '../../schema/units.js'

const LONG = 1.25 // times as long as is usual: said
const time = (ms) => duration(ms / MINUTE)

/**
 * sizes: what agents are sized by (sizes.js) · usual: how long its kind takes · amount: and how much it comes to ·
 * click: what one does
 */
export function agentCard(x, { usual, amount, sizes, along, own, of, click }) {
  const times = usual ? x.took / usual : 0,
    said = sizes.said && sizes.id !== 'tool-calls'
  return card(
    x.what,
    of.several ? `${of.label} · ${of.project}` : of.label,
    [
      [x.live ? 'at work' : 'took', time(x.took)],
      ['usually', usual ? time(usual) + (times > LONG ? ` · ${times.toFixed(1)}× as long` : '') : null],
      [sizes.title, said ? sizes.said(x.amount) + (amount ? ` · usually ${sizes.said(amount)}` : '') : null],
      ['calls', x.n + (x.live ? ` · ${x.rate} in the last minute` : '')],
      [
        'alongside',
        along ? `${along} other${along > 1 ? 's' : ''}${own ? `, ${own} of its own feature` : ''}` : 'no other',
      ],
      ['model', x.model],
    ],
    click,
  )
}

export function featureCard(f, sizes, click) {
  const n = f.agents.filter((x) => x.live).length,
    tasks = f.ahead.filter((x) => x.role === 'implement').length
  return card(
    f.label,
    f.project,
    [
      ['progress', f.alone ? null : f.merged ? 'merged' : `${Math.round(f.level * 100)}%`],
      [f.over ? 'took' : 'going for', f.alone ? time(f.took) : null],
      ['its own calls', f.alone && !f.over ? `${f.rate} in the last minute` : null],
      ['needs you', f.stop?.why ?? (f.stop ? 'it has stopped' : null)],
      ['next', f.stop?.next],
      ['agents', `${f.agents.length} sent out${n ? `, ${n} at work` : ''}`],
      [sizes.title, sizes.said ? sizes.said(f.amount) : null],
      ['still to do', tasks ? `${tasks} task${tasks > 1 ? 's' : ''}` : null],
    ],
    click,
  )
}
