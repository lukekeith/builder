// What the + opens: the layouts and ready-made dashboards to choose from, over the dashboard that is open. Nothing is
// made until one is chosen, so it is put away like any dialog: Escape, Cancel, or a press beside it.
//   newDashboard({ presets, make, custom })
//     make(body)   { layout } or { preset } → false if it could not be made · custom()  to the drawing board
import { button } from '../../../ui/primitive/button/button.js'
import { dialog, FADE } from '../../../ui/layout/dialog/dialog.js'
import { scrollView } from '../../../ui/layout/scrollview/scrollview.js'
import { h } from '../../../ui/el.js'
import { choices, chosenIn } from './layouts.js'

let shown = false
export function newDashboard({ presets, make, custom }) {
  if (shown) return
  shown = true
  const was = document.activeElement,
    box = dialog(document.body, { label: 'new dashboard', name: 'nd', onClose: () => close() }),
    pick = h('div', { class: 'pick', html: choices(presets) }),
    err = h('p', { class: 'err', role: 'alert', hidden: true }, 'Not made: the monitor did not answer.')
  let busy = false
  const close = () => {
    if (!shown || busy) return
    shown = false
    removeEventListener('keydown', key, true)
    box.shut()
    if (was instanceof HTMLElement) was.focus({ preventScroll: true })
    setTimeout(() => box.dispose(), FADE)
  }
  const key = (e) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  }
  pick.append(err)
  pick.addEventListener('click', async (e) => {
    const to = chosenIn(e)
    if (busy) return
    if (to.custom) return custom()
    if (!to.ready && !to.layout) return
    busy = true
    err.hidden = true
    const made = await make(to.ready ? { preset: to.ready } : { layout: to.layout }).catch(() => false)
    busy = false
    err.hidden = made !== false
  })
  const shut = button(null, { act: 'cancel', text: 'Cancel', look: 'dialog', onPress: close }).el
  shut.classList.add('shut')
  const scroll = scrollView()
  scroll.content.append(pick)
  box.el.append(shut, scroll.el)
  box.el.tabIndex = -1
  addEventListener('keydown', key, true)
  box.open()
  box.el.focus({ preventScroll: true })
}
