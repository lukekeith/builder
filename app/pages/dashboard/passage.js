// Going into and out of the layout editor, which is another load of the page: what is on it goes out and what comes
// next comes in,
// round the floating toolbar, which stays where it is and grows or shrinks into the next one. The page puts the toolbar
// that was
// there back up before this has loaded (index.html).
//   leave(host, go) · arrive(host, bar)
const MORPH = 'builder.morph'
/** a part that is put away: it neither goes out nor comes in */
const put = (k) => k.matches('.off, .floatbar-off')

/**
 * Going into or out of the layout editor, which is another load of the page: what is on host goes out (the matrix
 * behind it stays), its floating
 *  bar stays where it is, then go() — and the page that comes next brings its own in around that bar (arrive). */
export function leave(host, go) {
  const bar = host.querySelector('.floatbar:not(.floatbar-off)'),
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    sessionStorage.setItem(
      MORPH,
      JSON.stringify({ html: bar?.outerHTML ?? '', w: bar?.offsetWidth ?? 0, at: Date.now() }),
    )
  } catch {
    /* it arrives without the move */
  }
  const out = still
    ? []
    : [...(bar?.parentNode === host ? host.children : bar ? bar.parentNode.children : host.children)]
        .filter((k) => k !== bar && !put(k))
        .map(
          (k) =>
            k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' })
              .finished,
        )
  Promise.all(out)
    .catch(() => {})
    .then(go)
}
/**
 * the other half of leave: what is on host comes in, and its bar (if it has one) grows or shrinks from the one before
 */
export function arrive(host, bar = null) {
  for (const g of document.querySelectorAll('.floatbar-ghost')) g.remove()
  let m = null
  try {
    m = JSON.parse(sessionStorage.getItem(MORPH))
    sessionStorage.removeItem(MORPH)
  } catch {
    /* nothing to come from */
  }
  if (m && Date.now() - m.at < 4000 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ease = 'cubic-bezier(.2, .7, .2, 1)'
    // once whoever made the bar has finished setting the page up: only what is showing comes in — a part that is put
    // away (the layout picker, while the board is up) stays away
    queueMicrotask(() => {
      for (const k of host.children)
        if (k !== bar && !put(k)) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: ease })
    })
    if (bar && m.w) {
      bar.style.overflow = 'hidden'
      bar
        .animate([{ width: `${m.w}px` }, { width: `${bar.offsetWidth}px` }], { duration: 260, easing: ease })
        .finished.catch(() => {})
        .then(() => {
          bar.style.overflow = ''
        })
    }
  }
}
