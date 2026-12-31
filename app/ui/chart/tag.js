// Words over a drawing, on a ground of their own, so they read against whatever is under them.
/** the ground: with round corners (r) it is a plate, without them a plain rectangle */
import { INK, fade } from '../../lib/palette.js'

export function plate(g, x, y, w, h, { r = 0, fill = fade(INK.bg, 0.85) } = {}) {
  g.fillStyle = fill
  if (r) {
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  } else g.fillRect(x, y, w, h)
}
/**
 * text on its ground, in the font that is set: x its left edge, y its middle. pad: the room at the left and the right
 * of the words
 */
export function tag(g, text, x, y, { color, pad = [4, 4], h = 16, drop = 0.5, ...ground }) {
  plate(g, x, y - h / 2, g.measureText(text).width + pad[0] + pad[1], h, ground)
  g.textAlign = 'left'
  g.fillStyle = color
  g.fillText(text, x + pad[0], y + drop)
}
