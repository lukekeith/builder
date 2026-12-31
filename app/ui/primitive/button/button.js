// Button: something to press.
//   button(into, { text, icon, title, label, act, look, tone, on, disabled, href, onPress }) → { el, set(props),
//   dispose() }
//     look one of LOOKS: where it is · tone: 'go' (what the page is for), 'primary', 'danger' · icon: its svg, before
//     the text
//     label what a screen reader says, where the text or title is not enough · act: a name for what it does, for
//     whoever hears its press higher up
//     href   it is a link, in a tab of its own
import { h, names } from '../../el.js'

export const LOOKS = {
  page: '',
  dialog: 'button-dialog',
  card: 'button-card',
  bar: 'button-bar',
  tool: 'button-tool',
  small: 'button-small',
}
export const TONES = ['go', 'primary', 'danger']

/**
 * @param {any} into
 * @param {{ text?: string, look?: string, tone?: string, on?: boolean, icon?: string, title?: string, label?: string,
 *   act?: string, href?: string, disabled?: boolean, onPress?: (e: Event) => void }} [props]
 */
export function button(into, props = {}) {
  let p = { text: '', look: 'page', ...props }
  const el = h(p.href ? 'a' : 'button', p.href ? { target: '_blank' } : { type: 'button' })
  el.addEventListener('click', (e) => p.onPress?.(e))
  const draw = () => {
    if (p.tone && !TONES.includes(p.tone)) throw new Error(`button: no tone called ${p.tone}`)
    el.className = names('button', LOOKS, p.look, { [p.tone]: p.tone, on: p.on })
    if (p.icon) el.innerHTML = p.icon
    else el.replaceChildren()
    if (p.text) el.append(p.text)
    for (const [k, v] of [
      ['title', p.title],
      ['aria-label', p.label ?? (p.icon && !p.text ? p.title : null)],
      ['data-do', p.act],
      ['href', p.href],
    ])
      if (v) el.setAttribute(k, v)
      else el.removeAttribute(k)
    if (!p.href) el.disabled = !!p.disabled
  }
  draw()
  into?.append(el)
  return {
    el,
    set(more) {
      if (Object.entries(more).every(([k, v]) => p[k] === v)) return
      p = { ...p, ...more }
      draw()
    },
    dispose: () => el.remove(),
  }
}
