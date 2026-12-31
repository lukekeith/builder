// The meter: how many frames a second the views on show manage. Each asks its own page for the next frame, as a view
// does, and the slowest of them is what is said.
//   meter(() => frames) → { el }
import { h } from '../../ui/el.js'

export function meter(frames) {
  const el = h('span', { class: 'fps', title: 'Frames a second of what is on show, over the last second. The previews in the list hold still, so they take little of it.' })
  const on = new Map() // a frame's window → the frames it has drawn since the last look
  const count = (w) => { const n = { n: 0 }; on.set(w, n); const beat = () => { if (on.get(w) !== n) return; n.n++; w.requestAnimationFrame(beat) }; w.requestAnimationFrame(beat) }
  let at = performance.now()
  setInterval(() => {
    const now = performance.now(), spent = (now - at) / 1000, here = frames().map((f) => { try { return f.contentDocument?.readyState === 'complete' ? f.contentWindow : null } catch { return null } }).filter(Boolean)
    at = now
    const seen = here.filter((w) => on.get(w)?.old).map((w) => Math.round(on.get(w).n / spent)), least = Math.min(...seen)
    for (const w of [...on.keys()]) if (!here.includes(w)) on.delete(w)
    for (const w of here) if (!on.has(w)) count(w); else { on.get(w).n = 0; on.get(w).old = true }
    const known = !document.hidden && seen.length > 0, said = known ? `${least} fps` : '– fps'
    if (el.textContent !== said) el.textContent = said
    el.classList.toggle('slow', known && least >= 30 && least < 50); el.classList.toggle('bad', known && least < 30)
  }, 1000)
  el.textContent = '– fps'
  return { el }
}
