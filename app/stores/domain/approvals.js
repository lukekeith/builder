// Which views dashboards may use: kept in a file of this repo, so it is changed only by a monitor started for
// development.
//   of(id) where a view is in use: { ok, status, body: { panels, dashboards } } · set(id, to) approve it,
//                or take that back
export class Approvals {
  #server
  constructor(server) {
    this.#server = server
  }
  of(id) {
    return this.#server.send('GET', `/dev/approval?id=${id}`)
  }
  set(id, to) {
    return this.#server.send('POST', '/dev/approval', { id, approved: to })
  }
}
