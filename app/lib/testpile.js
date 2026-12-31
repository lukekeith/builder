// The dots of one column of the Test runs view, packed: one on top of another, or in a grid. A pile is rows of ids,
// each as long as the pile is wide but the last. One that comes in goes in at the left of the row it is level with,
// so that it only ever goes across; its row moves to the right, and what no longer fits there goes down, one place
// each, to the end. When one goes, the same happens the other way round. So as few as can be move, and those
// straight.
//   add(pile, id, across)         a new one, at the end
//   put(pile, id, row, across)    take(pile, id)
//   again(pile, across)           the same ones, in rows of another length
//   across(how, n, { w, h })      how many side by side, for n in a column of this size: how: 'stack' or 'grid'
//   packed(size…)                 how big, and where: see testboard.js fit
const LEAST = 18, // the least a dot of a stack has, up and down, before there are two side by side
  APART = 1.2, // from one center to the next, in dots
  MOST = 48

/** a new one, at the end */
export function add(pile, id, across) {
  if (pile.length && pile.at(-1).length < across) pile.at(-1).push(id)
  else pile.push([id])
}
export function put(pile, id, row, across) {
  if (row >= pile.length) return void pile.push([id])
  pile[row].unshift(id)
  if (pile[row].length <= across) return
  let down = pile[row].pop()
  for (let i = row + 1; down; i++) {
    if (!pile[i]) pile.push([])
    const next = pile[i].length === across ? pile[i].pop() : null
    pile[i].push(down)
    down = next
  }
}
export function take(pile, id) {
  const row = pile.findIndex((r) => r.includes(id))
  if (row < 0) return
  pile[row].splice(pile[row].indexOf(id), 1)
  for (let i = row; i < pile.length - 1; i++) pile[i].push(pile[i + 1].pop())
  if (!pile.at(-1).length) pile.pop()
}
export function again(pile, across) {
  const all = pile.flat(),
    out = []
  for (let i = 0; i < all.length; i += across) out.push(all.slice(i, i + across))
  return out
}
const sizeOf = (across, n, w, h) =>
  Math.max(6, Math.min(MOST, w / (1 + (across - 1) * APART), h / (Math.ceil(n / across) * APART)))

export function across(how, n, { w, h }) {
  const most = Math.max(1, Math.floor((w / 6 - 1) / APART) + 1)
  let best = 1
  for (let c = 1; c <= Math.min(most, n); c++) {
    if (how === 'stack') {
      best = c
      if (Math.ceil(n / c) * LEAST <= h) break
      continue
    }
    // as big as they can be, and then as near to a square as it goes
    const more = sizeOf(c, n, w, h) - sizeOf(best, n, w, h),
      square = (x) => Math.abs(x - Math.ceil(n / x))
    if (more > 0.01 || (more > -0.01 && square(c) < square(best))) best = c
  }
  return best
}
/** n: as many as there is room made for · → { d, gap, first(rows): where the first of so many rows is } */
export function packed(n, wide, { w, h, from }) {
  const d = sizeOf(wide, n, w, h),
    gap = d * APART
  return {
    d,
    gap,
    first: (rows) => ({ top: 0, middle: 0.5, bottom: 1 })[from] * Math.max(0, h - rows * gap) + gap / 2,
  }
}
