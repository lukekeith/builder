// Approve, or Approved, for the view on show. Taking it back says where the view is in use first.
//   approval({ approvals, onChange }) → { el, show(scene) } approvals: the domain's · onChange(): it was approved, or
//   is no longer
import { h } from '../../ui/el.js'
import { button } from '../../ui/primitive/button/button.js'
import { shutOutside } from './outside.js'

export function approval({ approvals, onChange }) {
  const el = h('div', { class: 'top-ok' }),
    btn = button(null, { onPress: press })
  let scene = null,
    off = null
  const shut = () => {
    off?.()
    off = null
    el.querySelector('.pop')?.remove()
  }
  const pop = (text, ...buttons) => {
    shut()
    el.append(
      h(
        'div',
        { class: 'pop', role: 'dialog', 'aria-label': 'approval' },
        h('p', {}, text),
        h('div', {}, ...buttons, button(null, { text: buttons.length ? 'Cancel' : 'Close', onPress: shut }).el),
      ),
    )
    off = shutOutside(el, shut)
  }
  const draw = () => {
    btn.set(
      scene.approved
        ? { text: '✓ Approved', on: true, tone: null, title: 'dashboards can use this view · press to take it back' }
        : { text: 'Approve', on: false, tone: 'primary', title: 'let dashboards use this view' },
    )
  }
  async function set(to) {
    btn.set({ disabled: true })
    const r = await approvals.set(scene.id, to),
      said = r.body
    btn.set({ disabled: false })
    if (!r.ok)
      return pop(
        r.status === 404
          ? 'Approving a view needs the monitor started for development: npm run dev:all.'
          : `Not saved: ${said?.error ?? 'the monitor did not answer'}.`,
      )
    scene.approved = to
    shut()
    draw()
    onChange()
  }
  async function press() {
    if (el.querySelector('.pop')) return shut()
    if (!scene.approved) return set(true)
    const mine = scene,
      r = await approvals.of(scene.id),
      d = r.ok ? r.body : null
    if (mine !== scene) return
    if (!d)
      return pop(
        r.status === 404
          ? 'Changing an approval needs the monitor started for development: npm run dev:all.'
          : 'The monitor did not answer.',
      )
    if (!d.panels) return set(false)
    const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
    pop(
      `${scene.title} is on ${n(d.panels, 'panel')} across ${n(d.dashboards, 'dashboard')}. ${d.panels === 1 ? 'It stays as it is' : 'They stay as they are'}, but no new panel can use it.`,
      button(null, { text: 'Take approval back', tone: 'go', onPress: () => set(false) }).el,
    )
  }
  el.append(btn.el)
  return {
    el,
    show(s) {
      if (s !== scene) shut()
      scene = s
      draw()
    },
  }
}
