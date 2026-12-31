// Sums for lists and numbers.
export const sum = (list) => list.reduce((a, b) => a + b, 0)
/** v kept within lo and hi; where they cross, hi */
export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
/** the middle one of those above zero (the upper of two); 0 where there is none */
export const median = (list) => {
  const s = list.filter((x) => x > 0).sort((a, b) => a - b)
  return s.length ? s[Math.floor(s.length / 2)] : 0
}
