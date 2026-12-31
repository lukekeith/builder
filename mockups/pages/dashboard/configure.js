// Configure mode (a tab's menu → Configure): every panel under a dark cover with its tools on it — settings, and delete, which asks
// first. It is how a panel with nothing to press is reached: one with no title bar, a thin strip. It lasts until it is left (the
// floating button, Escape, or a press on a cover) — over a reload too, which a change of size or a delete brings.
//
//   configure(root, { board, grid, settings, remove, gone })     settings(cell) · remove(cell) · gone()   it was left
//   wasOn(id)     it was on for this dashboard when the page was loaded again
import { floatbar } from '../../lib/designer.js'
import { SCENES } from '../../lib/scenes.js'
import { esc } from '../../lib/text.js'
import { GEAR } from '../../ui/icons.js'

const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/></svg>'
const KEY = 'builder.configure'
export const wasOn = (id) => { try { return sessionStorage.getItem(KEY) === id } catch { return false } }

export function configure(root, { board, grid, settings, remove, gone }) {
  try { sessionStorage.setItem(KEY, board.id) } catch { /* no storage: the mode ends with the page */ }
  const bar = floatbar(root, `<button class=on data-do=done title="configure mode — press to leave it (Esc)">${GEAR}Configure</button>`, 'builder.configure.bar')
  const name = (c) => c.title || SCENES.find((x) => x.id === c.m)?.title || (c.m === 'empty' ? 'Empty panel' : c.m)
  const tools = (o) => { o.innerHTML = `<b>${esc(name(o.c))}</b><div class=cfgt role=toolbar><button data-do=set title="Settings" aria-label="settings for ${esc(name(o.c))}">${GEAR}</button><button class=del data-do=ask title="${board.cells.length < 2 ? 'the last panel is kept' : 'Delete this panel'}" aria-label="delete ${esc(name(o.c))}" ${board.cells.length < 2 ? 'disabled' : ''}>${TRASH}</button></div>` }
  const cover = () => { for (const c of board.cells) { const el = grid.el(c); if (!el || el.querySelector(':scope > .cfgo')) continue; const o = document.createElement('div'); o.className = 'cfgo' + (el.clientHeight < 88 ? ' thin' : ''); o.c = c; tools(o); el.append(o) } }
  const click = (e) => {
    const o = e.target.closest('.cfgo'), what = e.target.closest('button')?.dataset.do
    if (o && !e.target.closest('.cfgt')) return done() // a press on the cover itself, off the tools: out of configure mode
    if (!o || !what) return
    if (what === 'set') settings(o.c)
    else if (what === 'ask') o.innerHTML = `<b>Delete “${esc(name(o.c))}”?</b><span>Its settings go with it.</span><div class=cfgt><button data-do=keep>Keep</button><button class=del data-do=del>Delete</button></div>`
    else if (what === 'keep') tools(o)
    else if (what === 'del') remove(o.c)
  }
  const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.dialog, .menu, .troubles, .select-menu')) done() }
  const seen = new MutationObserver(cover) // a panel drawn again (its settings applied) is covered again
  const done = () => { try { sessionStorage.removeItem(KEY) } catch { /* nothing kept */ } seen.disconnect(); root.removeEventListener('click', click); removeEventListener('keydown', key); bar.remove(); for (const o of root.querySelectorAll('.cfgo')) o.remove(); gone() }
  root.addEventListener('click', click); addEventListener('keydown', key)
  bar.addEventListener('click', (e) => { if (e.target.closest('[data-do=done]')) done() })
  seen.observe(root, { childList: true, subtree: true }); cover()
}
