// Going into and out of the layout editor, which is another load of the page: what is on it goes out, and what comes
// next comes in.
//   leave(host, go) · arrive(host)
const LEFT = 'builder.left'
/** a part that is put away: it neither goes out nor comes in */
const put = (k) => k.matches('.off')
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** what is on host goes out (the matrix behind it stays), then go() — and the page that comes next brings its own in */
export function leave(host, go) {
  try {
    sessionStorage.setItem(LEFT, String(Date.now()))
  } catch {
    /* it arrives without the move */
  }
  const out = still()
    ? []
    : [...host.children]
        .filter((k) => !put(k))
        .map(
          (k) =>
            k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' })
              .finished,
        )
  Promise.all(out)
    .catch(() => {})
    .then(go)
}
/** the other half of leave: what is on host comes in */
export function arrive(host) {
  let left = 0
  try {
    left = +sessionStorage.getItem(LEFT)
    sessionStorage.removeItem(LEFT)
  } catch {
    /* nothing to come from */
  }
  if (Date.now() - left > 4000 || still()) return
  // once whoever fills host has finished: only what is showing comes in — a part that is put away (the layout picker,
  // while the board is up) stays away
  queueMicrotask(() => {
    for (const k of host.children)
      if (!put(k)) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2, .7, .2, 1)' })
  })
}
