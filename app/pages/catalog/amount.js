// How many there are of what a view shows: a slider in the top bar, for a view whose docs say what can be made up in
// any number (docs.amount: { title, feed, most, load: () => Promise<(n, now) => a state of the feed> }). It stands in
// for the sample records of that feed, in every panel on the page, and only on this page. Until it is moved, and once
// it is reset, the sample records are shown.
//   amount({ feeds, onSet }) → { el, show(docs, { sample }, n) }  n: as the address has it, or null
import { h } from '../../ui/el.js'

const EVERY = 500 // ms: how often it is made up again, so that things move

export function amount({ feeds, onSet }) {
  const range = h('input', { type: 'range', min: '0', step: '1' }),
    says = h('output'),
    name = h('span'),
    el = h('label', { class: 'top-amount', hidden: true }, name, range, says)
  let of = null, // the docs.amount on show
    make = null,
    n = null
  const say = () => {
    says.textContent = n == null ? 'sample' : String(n)
    range.setAttribute('aria-valuetext', says.textContent)
  }
  const apply = () => {
    if (!of) return
    feeds.standIn(of.feed, make && n != null ? () => make(n, Date.now()) : null, EVERY)
  }
  range.addEventListener('input', () => {
    n = +range.value
    say()
    apply()
  })
  range.addEventListener('change', () => onSet({ amount: +range.value }))
  return {
    el,
    async show(docs, { sample }, want) {
      const next = sample ? (docs.amount ?? null) : null
      if (next !== of) {
        if (of) feeds.standIn(of.feed, null)
        of = next
        make = null
      }
      el.hidden = !of
      if (!of) return
      name.textContent = of.title
      el.title = `how many ${of.title.toLowerCase()} there are, to see it with a few or a lot`
      range.max = String(of.most)
      n = want == null ? null : Math.min(of.most, want)
      if (document.activeElement !== range || n != null) range.value = String(n ?? Math.round(of.most / 10))
      say()
      if (!make) {
        const made = await of.load()
        if (of !== next) return // another view was chosen meanwhile
        make = made
      }
      apply()
    },
  }
}
