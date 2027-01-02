// What a request is judged by before it is let change anything.
//
//   ownPage(req)  did a page of this monitor send this, and not another site through the browser?

/** did a page of this monitor send this, and not another site through the browser? */
export function ownPage(req) {
  const host = req.headers.host ?? '',
    local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  return (
    local && req.headers.origin === `http://${host}` && /^application\/json\b/.test(req.headers['content-type'] ?? '')
  )
}
