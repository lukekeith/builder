// Field: a name, and under it what it is set with.
//   field(into, { label, hint, full, control }) → { el, set({ wrong }), dispose() }
//     control an element: a textBox, a select, a swatch… · hint: what there is to say of it, under an "i" · full: two
//     columns wide
//     wrong     what is wrong with what was typed, said under it ('': nothing)
//   check(into, { label, hint, on, onPick })   shown or not, with its name beside it
//   textBox(into, { type, value, placeholder, mark, onInput })   a box to type in · mark: what it is, in it ('W')
import { h, nothing } from '../../el.js'
import { tipNote } from '../tip/tip.js'

const named = (label, hint) => {
  const el = h('span', { class: 'field-name' }, label),
    note = hint ? tipNote(el, { text: hint }) : null
  return { el, note }
}
export function field(into, { label = '', hint = '', full = false, control }) {
  const typed = control.matches('.field-box'),
    name = named(label, hint),
    why = h('span', { class: 'field-wrong' })
  const el = h(
    typed ? 'label' : 'div',
    { class: `field${full ? ' field-full' : ''}`, role: typed ? null : 'group', 'aria-label': typed ? null : label },
    name.el,
    control,
    typed ? why : null,
  ) // a label presses the first button in it: only a box to type in has one
  into?.append(el)
  return {
    el,
    set({ wrong }) {
      if (wrong == null) return
      why.textContent = wrong
      control.classList.toggle('field-box-wrong', !!wrong)
      control.querySelector('input').toggleAttribute('aria-invalid', !!wrong)
    },
    dispose() {
      name.note?.dispose()
      el.remove()
    },
  }
}
export function check(into, { label = '', hint = '', on = false, onPick = nothing }) {
  const box = h('input', { type: 'checkbox', class: 'field-check' }),
    name = named(label, hint),
    el = h('label', { class: 'field field-tick' }, box, name.el)
  box.checked = on
  box.addEventListener('change', () => onPick(box.checked))
  into?.append(el)
  return {
    el,
    set(p = {}) {
      if ('on' in p) box.checked = p.on
    },
    dispose() {
      name.note?.dispose()
      el.remove()
    },
  }
}
export function textBox(into, { type = 'text', value = '', placeholder = '', mark = null, onInput = nothing } = {}) {
  const input = h('input', { type }),
    el = h('div', { class: 'field-box' }, mark ? h('span', {}, mark) : null, input)
  input.value = value ?? ''
  input.placeholder = placeholder
  input.spellcheck = false
  input.addEventListener('input', () => onInput(input.value))
  into?.append(el)
  return {
    el,
    input,
    set(p = {}) {
      if ('value' in p) input.value = p.value ?? ''
    },
    dispose: () => el.remove(),
  }
}
