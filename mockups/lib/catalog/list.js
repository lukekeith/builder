// The list down the side: every view, or every ready-made dashboard — as rows, or as cards with a large picture — found
// by words and by whether it is approved.
//   catalogList({ onRecords }) → { el, show(state, { sample }), step(by) → the id beside the one on show, refresh() }
import { SCENES } from '../scenes.js'
import { GRIDS } from '../grids.js'
import { scrollView } from '../scrollview.js'
import { kept } from './state.js'
import { h, segment, esc } from './ui.js'

const GROUPS = { machine: 'Whole machine', fleet: 'A fleet run', project: 'One project', feature: 'One feature' }
const ABOUT = { viz: 'Where views are tried, read about and approved before they go on the <a href="/">dashboard</a>. ↑ ↓ to switch.', grids: 'Views laid out together, as ready-made dashboards. Drag the line between two to resize them.' }
const row = (id, src, title, about, ok = false) => `<a href="#${id}" data-id="${id}"><span data-src="${src}"></span><b>${esc(title)}${ok ? ' <em title="approved for dashboards">✓</em>' : ''}</b><i>${esc(about)}</i></a>`

const DRAWS = 3000 // ms a preview draws for before it holds still
/** a preview holds still once it has drawn, and moves while its row is pointed at: a dozen views drawing at once would
    take the page's time from the one on the stage. Its frames are asked for as ever, and kept until it is let go. */
function holding(f) {
  let kept = null, real = null, timer = 0
  const w = () => f.contentWindow
  const hold = () => { try { if (real || !w()) return; real = w().requestAnimationFrame; kept = []; w().requestAnimationFrame = (fn) => kept.push(fn) } catch { /* it has gone */ } }
  const go = () => { clearTimeout(timer); try { if (!real) return; w().requestAnimationFrame = real; real = null; for (const fn of kept.splice(0)) w().requestAnimationFrame(fn) } catch { /* it has gone */ } }
  const later = (ms) => { clearTimeout(timer); timer = setTimeout(() => (f.closest('a')?.matches(':hover') ? later(500) : hold()), ms) }
  f.addEventListener('load', () => { real = null; later(DRAWS) })
  f.go = go; f.rest = () => later(150)
}

export function catalogList({ onRecords, sample }) {
  const sv = scrollView(), el = h('nav', { class: 'list', 'aria-label': 'views' }, sv.el), rows = h('div', { class: 'list-rows' }), none = h('p', { class: 'list-none', hidden: true }, 'Nothing matches.'), about = h('p')
  const form = kept('form', 'list'), approved = kept('state', 'all')
  let state = null, tab = null, records = sample, quiet = false
  const tabs = segment([['viz', 'Views'], ['grids', 'Dashboards']], { value: 'viz', label: 'what is listed', pick: (to) => { location.hash = to === 'viz' ? '#' + SCENES[0].id : '#grid:' + GRIDS[0].id } })
  const whose = segment([['sample', 'Sample data'], ['mine', 'This machine']], { value: records ? 'sample' : 'mine', label: 'which records the views are drawn from', pick: (to) => { records = to === 'sample'; pictures(true); onRecords(records) } })
  const words = h('input', { type: 'search', placeholder: 'Filter by name or question…', 'aria-label': 'filter the list', autocomplete: 'off', spellcheck: 'false' })
  const states = segment([['all', 'All'], ['yes', 'Approved'], ['no', 'Not approved']], { value: approved.get(), label: 'approved or not', group: 'state', pick: (to) => { approved.set(to); filter() } })
  const forms = segment([['list', 'List'], ['cards', 'Grid']], { value: form.get(), label: 'how the list is drawn', pick: (to) => { form.set(to); shape() } })
  sv.content.append(h('div', { class: 'list-head' }, h('h1', {}, 'Builder viz catalog'), about, h('div', {}, tabs.el, whose.el)), h('div', { class: 'list-find' }, words, h('div', {}, states.el, forms.el)), rows, none)

  // a picture is loaded when it comes into sight and dropped when it leaves, so only a few views run at once. While a
  // Three.js view is shown at many sizes the others of its kind have none: a browser gives a page only so many of those
  const three = (box) => { const s = SCENES.find((x) => x.id === box.parentNode.dataset.id); return !!s && !s.options }
  const draw = (box, on) => {
    if (!on || (quiet && three(box))) return box.replaceChildren()
    if (box.firstChild) return
    const f = h('iframe', { tabindex: '-1', 'aria-hidden': 'true', loading: 'lazy' })
    f.inert = true; holding(f); f.src = box.dataset.src + (records ? '&sample' : ''); box.append(f)
  }
  for (const [ev, what] of [['mouseover', 'go'], ['mouseout', 'rest']]) rows.addEventListener(ev, (e) => { const a = e.target.closest('a'); if (a && !a.contains(e.relatedTarget)) a.querySelector('iframe')?.[what]() })
  const seen = new Set(), sight = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); draw(e.target, e.isIntersecting) } }, { rootMargin: '120px' })
  const fit = new ResizeObserver((es) => { for (const e of es) e.target.style.setProperty('--k', (e.contentRect.width / 960).toFixed(4)) })
  function pictures(again = false) {
    if (again) for (const b of rows.querySelectorAll('span')) b.replaceChildren()
    sight.disconnect(); fit.disconnect(); seen.clear()
    for (const b of rows.querySelectorAll('span')) { sight.observe(b); fit.observe(b) }
  }
  const shape = () => { rows.classList.toggle('cards', form.get() === 'cards'); pictures(true); rows.querySelector('.on')?.scrollIntoView({ block: 'nearest' }) }
  /** every word typed has to be in a row's name, question, number or group; and it is approved, or not */
  function filter() {
    const q = words.value.toLowerCase().split(/\s+/).filter(Boolean), n = { all: 0, yes: 0, no: 0 }, want = approved.get()
    let head = null, any = false
    for (const x of rows.children) {
      if (x.tagName === 'H2') { head = x; head.hidden = true; continue }
      const s = SCENES.find((v) => v.id === x.dataset.id), text = `${s?.n ?? ''} ${x.textContent} ${head?.textContent ?? ''}`.toLowerCase(), hit = q.every((w) => text.includes(w)), is = s?.approved ? 'yes' : 'no'
      if (hit) { n.all++; n[is]++ }
      x.hidden = !hit || (!!s && want !== 'all' && want !== is) // a dashboard is neither: only the words count for it
      if (!x.hidden) { any = true; if (head) head.hidden = false }
    }
    states.el.hidden = tab === 'grids'; states.count(n); none.hidden = any
  }
  words.addEventListener('input', filter)
  words.addEventListener('keydown', (e) => { if (e.key === 'Escape') { words.value = ''; filter() } })
  function fill() {
    rows.innerHTML = tab === 'grids' ? '<h2>Ready-made</h2>' + GRIDS.map((g) => row('grid:' + g.id, `grid.html?g=${g.id}`, g.title, g.about)).join('')
      : Object.entries(GROUPS).map(([scope, name]) => `<h2>${name}</h2>` + SCENES.filter((s) => s.scope === scope).map((s) => row(s.id, `view.html?m=${s.id}&embed`, s.title, s.question, s.approved)).join('')).join('')
    about.innerHTML = ABOUT[tab]; rows.classList.toggle('cards', form.get() === 'cards'); filter(); pictures()
  }
  const mark = () => { const id = state.tab === 'grids' ? 'grid:' + state.id : state.id; for (const a of rows.querySelectorAll('a')) { a.classList.toggle('on', a.dataset.id === id); if (a.dataset.id === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current') } }
  return {
    el,
    show(s) {
      const first = !state, hush = s.tab === 'viz' && s.mode === 'grid' && !SCENES.find((x) => x.id === s.id).options
      state = s
      if (hush !== quiet) { quiet = hush; for (const b of seen) draw(b, true) }
      if (tab !== s.tab) { tab = s.tab; tabs.set(tab); fill() }
      mark()
      if (first) rows.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
    },
    /** the row before or after the one on show, among those that are not filtered out */
    step(by) {
      const all = [...rows.querySelectorAll('a:not([hidden])')], i = all.findIndex((a) => a.classList.contains('on'))
      if (!all.length) return null
      const to = all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length]
      to.scrollIntoView({ block: 'nearest' }); return to.dataset.id
    },
    refresh() { fill(); mark() },
  }
}
