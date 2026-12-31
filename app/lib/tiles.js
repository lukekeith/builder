// What fits in a bar of figures and a chart, whatever size it is dragged to (the token monitor's,
// views/28-tokens/draw.js).
//
//   arrange({ w, h, count, figures, map })
//     → { stacked, figures: { w, h, cols, rows, n, tile, form } | null, map: { w, h } | null }
//       They share it half and half: side by side, or one over the other where it is taller than it is wide. Where a
//       half
//       is too small to read, the figures have it all.
//       form   'range'   a figure's name, value, its scale and what is said under it
//              'words'   without the scale: too low for its lines and names to be told apart
//              'name'    its name and value alone
export const FORMS = { range: 156, words: 75, name: 50 } // how high a figure has to be for each
const WIDE = 120,
  MAP = { w: 130, h: 60 }

export function arrange({ w, h, count, figures = true, map = true }) {
  const stacked = h >= 2 * MAP.h && (w < 4 * WIDE || h > w),
    half = stacked ? { w, h: h / 2 } : { w: w / 2, h }
  const both = figures && map && half.w >= MAP.w && half.h >= (stacked ? FORMS.name : 0),
    whole = { w, h }
  const f = figures ? (both ? half : whole) : null,
    m = map && (both || !figures) ? (both ? half : whole) : null
  if (!f) return { stacked, figures: null, map: m }
  const most = Math.max(1, Math.min(count, Math.floor(f.w / WIDE) || 1)),
    all = Math.ceil(count / most),
    fit = (px) => Math.floor(f.h / px)
  // side by side as long as there is width for it, however high the bar is. With their scales if they all fit so, or at
  // least three do; else as many as fit in words; else names and values
  const rows =
    fit(FORMS.range) >= all
      ? all
      : fit(FORMS.range) * most >= 3
        ? fit(FORMS.range)
        : Math.max(1, Math.min(all, fit(FORMS.words)))
  const n = Math.min(count, rows * most),
    cols = Math.ceil(n / rows),
    tile = Math.floor(f.h / rows)
  return {
    stacked,
    figures: {
      ...f,
      cols,
      rows,
      n,
      tile,
      form: tile >= FORMS.range ? 'range' : tile >= FORMS.words ? 'words' : 'name',
    },
    map: m,
  }
}
/** the size a bar can be dragged to: enough for a name and a value, and leaving the chart enough to be one */
export const held = (px, total, across) =>
  Math.round(Math.max(across ? 130 : FORMS.name, Math.min(total - (across ? 160 : 90), px)))
