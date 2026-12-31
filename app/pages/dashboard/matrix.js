// The matrix of points behind a dashboard and its drawing board.
import { INK } from '../../lib/palette.js'

const PITCH = 28 // px between the matrix's points, near enough: the page is divided into whole cells

/** the matrix for a page this size: whole cells near PITCH across, counted in twelves each way so the page's half,
 *  thirds and quarters each fall on a point */
export const cells = (W, H) => {
  const cols = Math.max(12, Math.round(W / PITCH / 12) * 12),
    rows = Math.max(12, Math.round(H / PITCH / 12) * 12)
  return { cols, rows, cw: W / cols, ch: H / rows }
}
/** The matrix of points, drawn as host's own background and kept to its size: a point at every crossing, every
 *  fourth one a little stronger. It is the page's, not the layout editor's — the same points sit behind the dashboard
 *  and the drawing board, so nothing of it changes going from one to the other. What was drawn is remembered, for the
 *  page to put up before this module has loaded (index.html). */
export function matrix(host) {
  const dot = (w, h, d, o) =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><rect x='${-d / 2}' y='${-d / 2}' width='${d}' height='${d}' fill='${INK.bright}' fill-opacity='${o}'/><rect x='${w - d / 2}' y='${-d / 2}' width='${d}' height='${d}' fill='${INK.bright}' fill-opacity='${o}'/><rect x='${-d / 2}' y='${h - d / 2}' width='${d}' height='${d}' fill='${INK.bright}' fill-opacity='${o}'/><rect x='${w - d / 2}' y='${h - d / 2}' width='${d}' height='${d}' fill='${INK.bright}' fill-opacity='${o}'/></svg>`)}")`
  const paint = () => {
    const W = host.clientWidth || 1,
      H = host.clientHeight || 1,
      { cw, ch } = cells(W, H)
    const css = {
      backgroundImage: `${dot(cw * 4, ch * 4, 2.5, 0.3)}, ${dot(cw, ch, 1.5, 0.16)}`,
      backgroundSize: `${cw * 4}px ${ch * 4}px, ${cw}px ${ch}px`,
      backgroundPosition: '0 0',
    } // each tile carries its point in quarters at its four corners: a point at every crossing, from the page's corner
    Object.assign(host.style, css)
    try {
      localStorage.setItem('builder.matrix', JSON.stringify({ W, H, css }))
    } catch {
      /* drawn here all the same */
    }
  }
  new ResizeObserver(paint).observe(host)
  paint()
}
