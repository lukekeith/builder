// The meter: how many frames a second the page manages while a view is on show.
//   meter(() => what is on show, or null) → { el }
import { h } from '../../ui/el.js'

export function meter(shown) {
  const el = h('span', {
    class: 'fps',
    title:
      'Frames a second of what is on show, over the last second. The previews in the list hold still, so they take little of it.',
  })
  let on = null,
    frames = 0,
    at = performance.now()
  const beat = () => {
    if (!on) return
    frames++
    requestAnimationFrame(beat)
  }
  setInterval(() => {
    const now = performance.now(),
      fps = Math.round(frames / ((now - at) / 1000)),
      was = on
    at = now
    frames = 0
    on = shown()
    if (on && !was) requestAnimationFrame(beat)
    const known = !document.hidden && !!on && on === was,
      said = known ? `${fps} fps` : '– fps' // a second of the same thing
    if (el.textContent !== said) el.textContent = said
    el.classList.toggle('slow', known && fps >= 30 && fps < 50)
    el.classList.toggle('bad', known && fps < 30)
  }, 1000)
  el.textContent = '– fps'
  return { el }
}
