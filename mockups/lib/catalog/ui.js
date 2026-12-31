// Small things the catalog's parts are made of.
/** something opened under a button, shut by a press anywhere else, by Escape, or by a press inside a view */
export function shutOutside(box, shut) {
  const away = (e) => { if (!box.contains(e.target) && !e.target.closest?.('.select-menu, .swatch-pop')) done() }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done() } }
  const blur = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') done() })
  function off() { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); removeEventListener('blur', blur) }
  function done() { off(); shut() }
  addEventListener('pointerdown', away, true); addEventListener('keydown', key, true); addEventListener('blur', blur)
  return off
}
