// Something opened under a button, shut by a press anywhere else, by Escape, or by a press inside a view.
//   shutOutside(box, shut) → off()      shut() is called once; off(): it was shut another way
export function shutOutside(box, shut) {
  const away = (e) => { if (!box.contains(e.target) && !e.target.closest?.('.select-menu, .swatch-pop')) done() }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done() } }
  const blur = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') done() })
  function off() { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); removeEventListener('blur', blur) }
  function done() { off(); shut() }
  addEventListener('pointerdown', away, true); addEventListener('keydown', key, true); addEventListener('blur', blur)
  return off
}
