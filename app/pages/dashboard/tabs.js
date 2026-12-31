// A tab for each dashboard, and a "+" after the last one that makes another. The tab of the one on show carries a small
// mark that
// opens what can be done with it; double-clicking its name renames it too, in place. A tab is dragged to another place
// among them.
//
//   const t = tabStrip(tabs, { board, can, go, add, named, on }) tabs: the element they go in · board:
//   stores/ui/dashboard.js
//     can     { design, configure }   what the menu offers beside renaming, copying and deleting
//     go(id) to another dashboard · add() to a new one · named() a draft was given a name · on(what) 'design' |
//             'configure' | 'drop' | 'gone'
//   t.busy    its menu is open, or a name is being written: what else is listening for Escape leaves it alone
import * as mobx from '../../vendor/mobx.esm.js'
import { esc } from '../../lib/text.js'
import { menu } from '../../ui/primitive/menu/menu.js'
import { DRAFT } from '../../stores/ui/dashboard.js'

export function tabStrip(tabs, { board, can, go, add, named, on }) {
  let opened = null,
    editing = false
  const draw = () => {
    tabs.innerHTML =
      board.all
        .map(
          (x) =>
            `<button role=tab class="tab${x.id === board.id ? ' on' : ''}" aria-selected="${x.id === board.id}" data-go="${esc(x.id)}" title="${esc(x.title)}"><span>${esc(x.title)}</span>${x.id === board.id ? '<i class=more title="rename, duplicate or delete"></i>' : ''}</button>`,
        )
        .join('') + `<button class="tab add" data-do=new title="new dashboard" aria-label="new dashboard">+</button>`
    tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  draw()
  mobx.reaction(() => board.all, draw)
  // dashboards made, renamed or removed in another window show up when this one is looked at again
  const fresh = () => board.refresh(() => !editing && !opened && !pull)
  addEventListener('focus', fresh)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fresh()
  })

  const shut = () => {
    opened?.dispose()
    opened = null
    tabs.querySelector('.more')?.classList.remove('open')
    removeEventListener('pointerdown', away, true)
    removeEventListener('blur', shut)
    removeEventListener('keydown', key, true)
  }
  const away = (e) => {
    if (!opened?.el.contains(e.target) && !e.target.closest?.('.more')) shut()
  }
  const key = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      shut()
    }
  }
  const RENAME = { id: 'rename', name: 'Rename' }
  const all = () =>
    board.draft
      ? [RENAME, 'line', { id: 'drop', name: 'Discard' }]
      : [
          RENAME,
          { id: 'copy', name: 'Duplicate' },
          { id: 'design', name: 'Edit layout', disabled: !can.design },
          { id: 'configure', name: 'Configure', disabled: !can.configure },
          'line',
          {
            id: 'ask',
            name: 'Delete…',
            danger: true,
            disabled: board.all.length < 2,
            title: board.all.length < 2 ? 'the last dashboard is kept' : null,
          },
        ]
  const sure = () => [
    {
      ask: `Delete “${board.title}”? Its panels and their settings go with it.`,
      items: [
        { id: 'keep', name: 'Keep' },
        { id: 'del', name: 'Delete', danger: true },
      ],
    },
  ]
  async function pick(what) {
    if (what === 'rename') {
      shut()
      rename()
    } else if (what === 'design' || what === 'configure') {
      shut()
      on(what)
    } else if (what === 'ask') opened.set({ items: sure() })
    else if (what === 'keep') opened.set({ items: all() })
    else if (what === 'copy') {
      const r = await board.copy()
      if (r.ok) go(r.body.id)
    } else if (what === 'del') {
      const r = await board.remove()
      if (r.ok) on('gone')
      else opened?.set({ items: all() })
    } else on(what)
  }
  function open(tab) {
    const r = tab.getBoundingClientRect() // hung from its tab, flush, at least as wide
    opened = menu(document.body, {
      items: all(),
      at: { left: Math.max(0, Math.min(r.left, innerWidth - 250)), top: 36 },
      onPick: pick,
    })
    opened.el.style.minWidth = `${Math.max(160, Math.round(r.width) + 1)}px`
    tabs.querySelector('.more')?.classList.add('open')
    addEventListener('pointerdown', away, true)
    addEventListener('blur', shut)
    addEventListener('keydown', key, true) // a press in a panel takes the focus away: that closes it too
  }
  // A tab is dragged along the bar to another place among the tabs, and the order is kept (PATCH /api/dashboards).
  let pull = null,
    pulled = false
  const tabOf = (did) => [...tabs.querySelectorAll('.tab[data-go]')].find((t) => t.dataset.go === did)
  tabs.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.tab[data-go]')
    if (!b || b.dataset.go === DRAFT || editing || e.button !== 0 || e.target.closest('.more') || board.all.length < 2)
      return
    pull = { id: b.dataset.go, x: e.clientX, moved: false }
  })
  // The tab picked up follows the pointer exactly — a copy of it, lifted off the bar — while the tab itself stays,
  // dimmed,
  // where it was; a blue line between two tabs says where it will go. Nothing moves until it is let go.
  const slot = (x) => {
    // the place among the tabs the pointer is at: before the first tab whose middle is right of it
    const els = [...tabs.querySelectorAll('.tab[data-go]')]
    let k = els.findIndex((el) => {
      const r = el.getBoundingClientRect()
      return x < r.left + r.width / 2
    })
    if (k < 0) k = els.length
    return { k, els }
  }
  addEventListener('pointermove', (e) => {
    if (!pull) return
    if (!pull.moved && Math.abs(e.clientX - pull.x) < 6) return
    const mine = tabOf(pull.id)
    if (!mine) return
    if (!pull.moved) {
      pull.moved = true
      shut()
      tabs.classList.add('sorting')
      mine.classList.add('moving')
      const r = mine.getBoundingClientRect()
      pull.dx = pull.x - r.left
      pull.top = r.top
      pull.ghost = mine.cloneNode(true)
      pull.ghost.classList.remove('moving')
      pull.ghost.classList.add('ghost')
      Object.assign(pull.ghost.style, { width: `${r.width}px`, height: `${r.height}px`, top: `${r.top}px` })
      pull.mark = Object.assign(document.createElement('i'), { className: 'tabmark' })
      top.append(pull.ghost, pull.mark)
    }
    pull.ghost.style.left = `${e.clientX - pull.dx}px`
    const { k, els } = slot(e.clientX),
      i = board.all.findIndex((d) => d.id === pull.id)
    pull.to = k > i ? k - 1 : k // where it lands once it is taken out of where it was
    const edge =
      k < els.length ? els[k].getBoundingClientRect().left : els[els.length - 1].getBoundingClientRect().right
    pull.mark.hidden = pull.to === i // dropped here, it stays where it is: no line
    Object.assign(pull.mark.style, {
      left: `${edge - 1}px`,
      top: `${pull.top}px`,
      height: `${pull.ghost.offsetHeight}px`,
    })
  })
  const letGo = async (e) => {
    if (!pull) return
    const p = pull
    pull = null
    tabs.classList.remove('sorting')
    tabs.querySelector('.moving')?.classList.remove('moving')
    p.ghost?.remove()
    p.mark?.remove()
    if (!p.moved) return
    pulled = true
    setTimeout(() => {
      pulled = false
    }) // the click that ends a drag opens nothing
    const i = board.all.findIndex((d) => d.id === p.id)
    if (e.type === 'pointercancel' || p.to == null || p.to === i) return
    const ids = board.all.map((d) => d.id)
    ids.splice(p.to, 0, ...ids.splice(i, 1))
    await board.order(ids)
  }
  addEventListener('pointerup', letGo)
  addEventListener('pointercancel', letGo)
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || editing || pulled) return
    if (b.dataset.do === 'new') {
      if (!board.draft) add()
      return
    }
    if (b.dataset.go !== board.id) return go(b.dataset.go)
    if (e.target.closest('.more')) opened ? shut() : open(b)
  })
  tabs.addEventListener('dblclick', (e) => {
    if (e.target.closest('.tab.on') && !e.target.closest('.more') && !editing) {
      shut()
      rename()
    }
  })
  function rename() {
    const label = tabs.querySelector('.tab.on span')
    if (!label) return
    const box = document.createElement('input')
    box.type = 'text'
    box.value = board.title
    box.maxLength = 80
    box.setAttribute('aria-label', 'dashboard name')
    if (!globalThis.CSS.supports('field-sizing', 'content')) {
      const fit = () => {
        box.style.width = `${Math.max(1, box.value.length)}ch`
      }
      box.style.width = `${label.getBoundingClientRect().width}px`
      box.addEventListener('input', fit)
    } // a browser that cannot size a field to its text
    editing = true
    label.replaceWith(box)
    box.focus()
    box.select()
    let done = false
    const end = (keep) => {
      if (done) return
      done = true
      editing = false
      const next = box.value.trim()
      if (keep && next && next !== board.title) {
        board.rename(next)
        if (board.draft) named()
      }
      draw()
    }
    box.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Enter') end(true)
      else if (e.key === 'Escape') end(false)
    })
    box.addEventListener('click', (e) => e.stopPropagation())
    box.addEventListener('blur', () => end(true))
  }
  return {
    get busy() {
      return !!opened || editing
    },
  }
}
