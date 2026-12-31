// A view's own address. In a panel, a view is a page inside the dashboard's page, and much of what it does is set off
// by that page (a fleet starts, something is picked). A relative address given to location.replace is then read from the
// page that set it off, not from the view's own: '?m=…' became '/?m=…', and a whole dashboard loaded inside the panel.

/** this page with another query, in full */
export const withQuery = (q, at = location) => `${at.pathname}?${q.toString().replace(/=(&|$)/g, '$1')}`

/** is this page a view, which shares the store of the page it sits in? A dashboard never does: it says what is looked at
 *  and which timelines there are, and inside another it would say so for that one too */
export const isView = (at = location) => at.pathname.endsWith('/view.html')

/** what this page's address says, by key: a view's settings, and whatever else is in it */
export const given = (at = location) => Object.fromEntries(new URLSearchParams(at.search))
