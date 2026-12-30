// A view's presets — ready-made ones to pick from, the person's own first — and the form that sets it up
// (lib/panelform.js). A dashboard's panel settings have them as two tabs; the catalog's Configure has the presets as a
// list down its left side and the form in a panel of its own (split). A preset is made from what is set, saved again
// after a change, and renamed, copied and deleted from the menu under its three dots. The ones that come with a view are its docs'
// examples (docs/<view>.js); the person's own are in the monitor's database, never in a file (monitor/presets.mjs).
//
//   const p = presets({ read, use, shot, onPick, split })      p.el: the two tabs, or (split) the form alone and p.list the list · p.form: where the form goes · p.tab('presets' | 'configure')
//     read()          how the view is set up now: { config, look: { bar, live }, memory }  (lib/setup.js)
//     use(preset)     one was picked: set the view up so, and draw the form
//     shot(box, preset)   draw the view set up so in the box
//     onPick(id)      the one of the person's own that is being worked on now, or null
//   p.open(view, { on, was, fresh })   show a view's · on: the one being worked on · was: the set-up of the panel, to go back to
//   p.changed()       the set-up is another one now
//   presetsOf(viz, fresh) → { builtin, mine } · known(viz, id) → one of the person's own, once they are read
import { scrollView } from './scrollview.js'
import { match, same } from './setup.js'

const icon = (d) => `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const DOTS = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>', PLUS = icon('M8 3.5v9M3.5 8h9')
const CSS = `
  .prs { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; color: #e8ecf2; font-size: 12px; line-height: 16px; } .prs [hidden] { display: none !important; }
  .prs button { all: unset; box-sizing: border-box; cursor: pointer; } .prs button:focus-visible { outline: 2px solid #338ced; outline-offset: 1px; }
  .prs-tabs { flex: none; display: flex; gap: 4px; padding: 8px 12px; border-bottom: 1px solid #2a303b; } .prs .prs-tabs button { padding: 5px 9px; border-radius: 6px; color: #8d97a8; font-weight: 600; } .prs .prs-tabs button:hover { color: #e8ecf2; } .prs .prs-tabs button[aria-selected=true] { background: #262c37; color: #fff; }
  .prs-pane { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
  .prs-list section { padding: 14px 16px 16px; } .prs-list section + section { border-top: 1px solid #2a303b; } .prs-list h4 { display: flex; align-items: center; justify-content: space-between; margin: 0 0 10px; font-size: 12px; font-weight: 600; } .prs-list section > p { margin: 0; color: #8d97a8; }
  .prs .prs-new { display: flex; align-items: center; gap: 4px; margin: -4px -6px -4px 0; padding: 4px 6px; border-radius: 6px; color: #7cc4ff; font-weight: 400; } .prs .prs-new:hover { background: rgba(255, 255, 255, .07); }
  .prs-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 12px 10px; }
  .prs-card { position: relative; min-width: 0; } .prs .prs-pick { display: block; width: 100%; border-radius: 8px; } .prs-pick > b { display: block; margin-top: 6px; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; } .prs-pick > small { display: block; overflow: hidden; color: #8d97a8; font-size: 11px; line-height: 15px; text-overflow: ellipsis; white-space: nowrap; }
  .prs-shot { position: relative; display: grid; place-items: center; height: 88px; border-radius: 8px; outline: 1px solid #2f3642; background: #06080c; overflow: hidden; } .prs-shot > i { display: block; position: relative; overflow: hidden; } .prs-shot iframe { position: absolute; left: 0; top: 0; border: 0; transform-origin: 0 0; pointer-events: none; }
  .prs-pick:hover .prs-shot { outline-color: #596273; } .prs-card.on .prs-shot { outline: 2px solid #338ced; } .prs-card.on .prs-pick > b { color: #fff; font-weight: 600; }
  .prs .prs-dots { position: absolute; top: 5px; right: 5px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; background: rgba(22, 26, 33, .94); color: #c3cad6; opacity: 0; } .prs-card:hover .prs-dots, .prs .prs-dots:focus-visible, .prs .prs-dots[aria-expanded=true] { opacity: 1; } .prs .prs-dots:hover, .prs .prs-dots[aria-expanded=true] { background: #2b323e; color: #fff; }
  .prs-menu { position: fixed; z-index: 9200; box-sizing: border-box; min-width: 132px; padding: 6px; border: 1px solid #2f3642; border-radius: 10px; background: #161a21; box-shadow: 0 10px 28px rgba(0, 0, 0, .55); color: #e8ecf2; font: 12px/16px ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; } .prs-menu button { all: unset; box-sizing: border-box; display: block; width: 100%; padding: 5px 10px; border-radius: 6px; cursor: pointer; } .prs-menu button:hover, .prs-menu button:focus-visible { background: #338ced; color: #fff; } .prs-menu button.del { color: #ff8a94; } .prs-menu button.del:hover, .prs-menu button.del:focus-visible { background: #e5484d; color: #fff; }
  /* as a list down the side: a row each, the picture small beside the name */
  .prs-list.rows section { padding: 14px 8px 12px; } .prs-list.rows h4, .prs-list.rows section > p { margin-left: 8px; margin-right: 8px; } .prs-list.rows .prs-cards { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .prs-list.rows .prs-card { border-radius: 8px; } .prs-list.rows .prs-card:hover { background: rgba(255, 255, 255, .05); } .prs-list.rows .prs-card.on { background: #16283d; } .prs-list.rows .prs-pick { display: grid; grid-template-columns: 60px minmax(0, 1fr); column-gap: 10px; align-content: center; min-height: 52px; padding: 6px 36px 6px 8px; } .prs-list.rows .prs-shot { grid-row: 1 / span 2; align-self: center; height: 38px; border-radius: 5px; } .prs-list.rows .prs-card.on .prs-shot { outline: 1px solid #338ced; }
  .prs-list.rows .prs-pick > b { grid-column: 2; margin: 0; } .prs-list.rows .prs-pick > b:last-child { grid-row: 1 / span 2; align-self: center; } .prs-list.rows .prs-pick > small { grid-column: 2; } .prs .prs-list.rows .prs-dots { top: 14px; right: 6px; background: none; color: #8d97a8; opacity: 1; } .prs .prs-list.rows .prs-dots:hover, .prs .prs-list.rows .prs-dots[aria-expanded=true] { background: #2b323e; color: #fff; } .prs-list.rows .prs-card input.prs-name[type=text] { position: absolute; top: 13px; left: 76px; width: calc(100% - 84px); margin: 0; } .prs-list.rows .prs-ask { display: flex; align-items: center; } .prs-list.rows .prs-ask p { flex: 1; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; } .prs-list.rows .prs-card > .prs-why { padding: 0 8px 8px 78px; }
  .prs-ask { position: absolute; inset: 0; display: grid; place-content: center; gap: 8px; padding: 8px; border-radius: 8px; background: rgba(22, 26, 33, .97); text-align: center; } .prs-ask p { margin: 0; overflow-wrap: anywhere; } .prs-ask div { display: flex; justify-content: center; gap: 6px; }
  .prs-foot { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid #2a303b; } .prs-foot > span { flex: 1 1 90px; min-width: 0; overflow: hidden; color: #8d97a8; text-overflow: ellipsis; white-space: nowrap; } .prs-foot > span b { color: #e8ecf2; font-weight: 500; }
  .prs .prs-btn { flex: none; height: 26px; padding: 0 10px; border: 1px solid #333a47; border-radius: 6px; line-height: 24px; font-weight: 500; white-space: nowrap; } .prs .prs-btn:hover { border-color: #596273; } .prs .prs-btn.go { border-color: #338ced; background: #338ced; color: #fff; } .prs .prs-btn.go:hover { background: #4b9cf5; } .prs .prs-btn.del { border-color: #e5484d; color: #ff8a94; }
  .prs-why { flex: 1 0 100%; margin: 0; color: #f2767a; } .prs-card .prs-why { margin-top: 4px; }
  .prs input.prs-name[type=text] { flex: 1 1 90px; box-sizing: border-box; width: 100%; min-width: 0; height: 26px; padding: 0 8px; border: 1px solid #338ced; border-radius: 6px; outline: 0; background: #1d222b; color: #e8ecf2; font: inherit; } .prs-card input.prs-name[type=text] { margin-top: 5px; }
`
const el = (tag, cls = '', ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside.filter((x) => x != null)); return e }
const button = (cls, says, run, title = '') => { const b = el('button', cls); b.type = 'button'; if (says.startsWith('<')) b.innerHTML = says; else b.textContent = says; if (title) { b.title = title; b.setAttribute('aria-label', title) } b.addEventListener('click', (e) => { e.stopPropagation(); run() }); return b }

const asked = new Map(), came = new Map() // by view: what was asked for, and what came
export function presetsOf(viz, fresh = false) {
  if (fresh || !asked.has(viz)) {
    const docs = import(`../docs/${viz}.js`).then((m) => m.default.examples, () => []), own = fetch(`/api/presets?viz=${encodeURIComponent(viz)}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : []), () => [])
    asked.set(viz, Promise.all([docs, own]).then(([examples, mine]) => { const all = { builtin: (examples.length ? examples : [{ name: 'As it comes', params: {} }]).map((e) => ({ name: e.name, about: e.about, config: e.params })), mine }; came.set(viz, all); return all }))
  }
  return asked.get(viz)
}
export const known = (viz, id) => (id ? came.get(viz)?.mine.find((p) => p.id === id) ?? null : null)
const send = async (method, path, body) => { const r = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).catch(() => null), said = await r?.json().catch(() => null); return r?.ok ? { got: said } : { why: said?.error ?? 'Not saved: the monitor did not answer.' } }

/** the menu under the three dots: [name, run] each; shut by a press elsewhere, Escape, or one being chosen */
function menu(dots, items) {
  if (dots.getAttribute('aria-expanded') === 'true') return
  const m = el('div', 'prs-menu', ...items.map(([name, run]) => { const b = button(name === 'Delete' ? 'del' : '', name, () => { shut(); run() }); b.setAttribute('role', 'menuitem'); return b })), r = dots.getBoundingClientRect()
  const away = (e) => { if (!m.contains(e.target) && !dots.contains(e.target)) shut() }, blur = () => shut()
  const key = (e) => { const all = [...m.children], by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (e.key === 'Escape') { shut(); dots.focus() } else if (by) all[(all.indexOf(document.activeElement) + by + all.length) % all.length].focus(); else return; e.preventDefault(); e.stopPropagation() }
  function shut() { m.remove(); dots.removeAttribute('aria-expanded'); removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); removeEventListener('blur', blur); removeEventListener('wheel', away, true) }
  m.setAttribute('role', 'menu'); dots.setAttribute('aria-expanded', 'true'); document.body.append(m)
  m.style.left = `${Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth))}px`; m.style.top = `${r.bottom + 4 + m.offsetHeight > innerHeight ? r.top - 4 - m.offsetHeight : r.bottom + 4}px`
  addEventListener('pointerdown', away, true); addEventListener('keydown', key, true); addEventListener('blur', blur); addEventListener('wheel', away, true); m.firstChild.focus()
}
export function presets({ read, use, shot, onPick = () => {}, split = false }) {
  if (!document.getElementById('prs-css')) { const s = el('style'); s.id = 'prs-css'; s.textContent = CSS; document.head.append(s) }
  const list = scrollView(), sv = scrollView(), foot = el('div', 'prs-foot'), tabs = el('div', 'prs-tabs'), panes = { presets: el('div', 'prs-pane', list.el), configure: el('div', 'prs-pane', sv.el, foot) }, root = split ? el('div', 'prs', panes.configure) : el('div', 'prs', tabs, panes.presets, panes.configure), side = split ? el('div', 'prs', panes.presets) : null
  list.content.classList.add('prs-list'); list.content.classList.toggle('rows', split); sv.content.classList.add('pform'); tabs.setAttribute('role', 'tablist')
  for (const [id, name] of [['presets', 'Presets'], ['configure', 'Configure']]) { const b = button('', name, () => tab(id)); b.dataset.tab = id; b.setAttribute('role', 'tab'); tabs.append(b); panes[id].setAttribute('role', 'tabpanel'); panes[id].setAttribute('aria-label', name) }
  let view = null, all = { builtin: [], mine: [] }, on = null, was = null, at = 'configure', stale = true, naming = false, renaming = null, cards = []
  const pick = (id) => { if (on !== id) { on = id; onPick(id) } }

  function tab(id) {
    if (split) { if (stale && view) draw(); return }
    at = id
    for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.tab === id)
    for (const [k, p] of Object.entries(panes)) p.hidden = k !== id
    if (id === 'presets' && stale) draw(); else mark()
  }
  const now = () => match(view, all, read(), on)
  /** which card is on, and what the foot says */
  function mark() {
    if (!view) return
    const it = now(), set = all.mine.find((p) => p.id === on) ?? it ?? (was && same(view, was, read()) ? was : null)
    for (const { card, p } of cards) { card.classList.toggle('on', p === set); card.querySelector('.prs-pick').setAttribute('aria-pressed', p === set) }
    if (!naming) says(it)
  }
  function says(it) {
    const from = all.mine.find((p) => p.id === on), edited = from && it !== from, text = el('span')
    if (from ?? it) text.append(el('b', '', (from ?? it).name), edited ? ' · changed' : ''); else text.textContent = 'Not a preset yet'
    text.title = text.textContent
    foot.replaceChildren(text, ...(edited ? [button('prs-btn', 'Save as new', ask), button('prs-btn go', 'Save', save)] : it ? [button('prs-btn', 'Save as new', ask)] : [button('prs-btn go', 'Save as preset', ask)]))
  }
  /** a field to type a name in: Enter or the button takes it, Escape or leaving it empty does not */
  function named(value, done, cancel) {
    const i = el('input', 'prs-name'); i.type = 'text'; i.value = value; i.maxLength = 60; i.placeholder = 'Name of the preset'; i.spellcheck = false; i.setAttribute('aria-label', 'name of the preset')
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(i.value) } else if (e.key === 'Escape') cancel() })
    return i
  }
  const complain = (box, why) => { box.querySelector('.prs-why')?.remove(); const p = el('p', 'prs-why', why); p.setAttribute('role', 'alert'); box.append(p) }
  function ask() {
    naming = true; tab('configure')
    const done = () => { naming = false; mark() }, go = async () => {
      const mine = view, r = await send('POST', '/api/presets', { viz: view.id, name: i.value, ...read() })
      if (mine !== view) return
      if (r.why) { complain(foot, r.why); return i.focus() }
      all.mine.push(r.got); stale = true; naming = false; pick(r.got.id); if (split) draw(); else mark()
    }, i = named('', go, done)
    foot.replaceChildren(i, button('prs-btn', 'Cancel', done), button('prs-btn go', 'Save', go)); i.focus()
  }
  async function save() { const mine = view, r = await send('PATCH', `/api/presets/${on}`, read()); if (mine !== view) return; if (r.why) return complain(foot, r.why); put(r.got) }
  const put = (p) => { all.mine.splice(all.mine.findIndex((x) => x.id === p.id), 1, p); stale = true; if (split || at === 'presets') draw(); else mark() }
  /** one more of the person's own, set up as `of` is: it is the one being worked on, and its name is ready to be typed over */
  async function add(name, of, box) {
    const mine = view, has = new Set(all.mine.map((p) => p.name.toLowerCase())); let n = 1, says = name.slice(0, 54)
    while (has.has(says.toLowerCase())) says = `${name.slice(0, 54)} ${++n}`
    const { config, look = read().look, memory = null } = of, r = await send('POST', '/api/presets', { viz: view.id, name: says, config, look, memory })
    if (mine !== view) return
    if (r.why) return complain(box, r.why)
    all.mine.push(r.got); naming = false; renaming = r.got.id; pick(r.got.id); use(r.got); draw()
  }

  function cardOf(p, own) {
    const box = el('span', 'prs-shot'), name = el('b', '', p.name), go = button('prs-pick', '', () => { go.focus({ preventScroll: true }); naming = false; pick(own ? p.id : null); use(p); mark() }), card = el('div', 'prs-card', go)
    go.append(box, name); if (p.about) go.append(el('small', '', p.about)); go.title = p.about ? `${p.name}: ${p.about}` : p.name
    const acts = []
    if (own) {
      const rename = () => { // left, it keeps the name typed; Escape puts the old one back
        let over = false
        const back = () => { if (over) return; over = true; i.remove(); name.hidden = false; card.querySelector(':scope > .prs-why')?.remove() }
        const take = async (to) => {
          if (over) return; if (!to.trim() || to.trim() === p.name) return back()
          over = true; const r = await send('PATCH', `/api/presets/${p.id}`, { name: to }); if (r.why) { over = false; complain(card, r.why) } else put(r.got)
        }
        const i = named(p.name, take, back)
        name.hidden = true; card.append(i); i.focus(); i.select(); i.addEventListener('blur', () => { if (document.hasFocus()) take(i.value) })
      }
      const drop = () => { const over = el('div', 'prs-ask', el('p', '', `Delete “${p.name}”?`), el('div', '', button('prs-btn', 'Keep', () => over.remove()), button('prs-btn del', 'Delete', async () => { const r = await send('DELETE', `/api/presets/${p.id}`); if (r.why) return complain(card, r.why); all.mine = all.mine.filter((x) => x !== p); came.set(view.id, all); if (on === p.id) pick(null); draw() }))); card.append(over); over.querySelector('button').focus() }
      if (!split) acts.push(['Edit', () => { go.click(); tab('configure') }])
      acts.push(['Rename', rename], ['Duplicate', () => add(`${p.name} copy`, p, card)], ['Delete', drop])
      if (renaming === p.id) { renaming = null; queueMicrotask(rename) }
    }
    else if (p !== was) acts.push(['Duplicate', () => add(`${p.name} copy`, p, card)])
    if (acts.length) { const dots = button('prs-dots', DOTS, () => menu(dots, acts), `${p.name}: more`); dots.setAttribute('aria-haspopup', 'menu'); card.append(dots) }
    cards.push({ card, p, box })
    return card
  }
  function draw() {
    stale = false; cards = []
    const part = (title, items, more = null, none = '', cls = '') => { const h = el('h4', '', title, more); return el('section', cls, h, items.length ? el('div', 'prs-cards', ...items) : el('p', '', none)) }
    const lost = was && !match(view, all, was) // set up like no preset there is: it can be gone back to
    list.content.replaceChildren(...(lost ? [part('This panel', [cardOf(was, false)])] : []), part('Yours', all.mine.map((p) => cardOf(p, true)), button('prs-new', `${PLUS}<span>New</span>`, () => add('New preset', read(), list.content.querySelector('.mine')), 'make a preset of what is set now'), 'Set the view up as you like it, then press New to keep it.', 'mine'), part('Built in', all.builtin.map((p) => cardOf(p, false))))
    for (const { p, box } of cards) shot(box, p)
    mark()
  }
  // the arrow keys, on a preset that was just picked, pick the one that way of it: down the list, or across the cards
  list.content.addEventListener('keydown', (e) => {
    const from = e.target.closest?.('.prs-pick'), by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (!from || !by || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault(); e.stopPropagation() // not the catalog's own list of views
    const all = [...list.content.querySelectorAll('.prs-pick')], at = from.getBoundingClientRect()
    const next = by[0] ? all[all.indexOf(from) + by[0]] : all.map((b) => ({ b, r: b.getBoundingClientRect() })).filter(({ r }) => (r.top - at.top) * by[1] > 4).sort((p, n) => (p.r.top - n.r.top) * by[1] || Math.abs(p.r.left - at.left) - Math.abs(n.r.left - at.left))[0]?.b
    if (next) { next.focus(); next.click() }
  })
  tab('configure')
  return {
    el: root, list: side, form: sv.content, tab, get at() { return at }, get on() { return on },
    async open(v, { on: id = null, was: panel = null, fresh = false } = {}) {
      const other = view !== v; view = v; on = id; was = panel && { ...panel, name: 'As it is now' }; naming = false; stale = true
      if (other) { all = { builtin: [], mine: [] }; list.content.replaceChildren(); cards = [] }
      const got = await presetsOf(v.id, fresh); if (view !== v) return
      all = got; if (on && !all.mine.some((p) => p.id === on)) pick(null)
      if (split || at === 'presets') draw(); else mark()
    },
    changed: mark,
  }
}
