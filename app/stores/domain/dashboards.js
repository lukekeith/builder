// The dashboards in the monitor's database, and what is done to them. Every call answers { ok, status, body }.
//
//   list() · get(id) · make(body) · change(id, body) · remove(id) · order(ids)
//   projects() · views() what a panel can look at, and be · focus() the fleet run going now, and what was picked last
//   edit(id, { by, rev, moved }) the one that is open: a change is written shortly after
//                                  it is made, and only its last state
//     whole(body) · panel(id, body)   what to write, for later(): of the dashboard itself, or of a panel of it
//     later(key, make) make() is asked for what to write when the time comes; a later change under
//                        the same key takes its place
//     write(what)        now, after what is already on its way; its answer
//     leave()            the page is going: what is not yet written is sent on the way out
//     written()          what is not yet written is, now: settles once all of it is
//     rev the number of the dashboard's last change. One made elsewhere since is a 409: moved() is called
export class Dashboards {
  #server
  constructor(server) {
    this.#server = server
  }
  list() {
    return this.#server.send('GET', '/api/dashboards')
  }
  get(id) {
    return this.#server.send('GET', `/api/dashboards/${id}`)
  }
  make(body) {
    return this.#server.send('POST', '/api/dashboards', body)
  }
  change(id, body) {
    return this.#server.send('PATCH', `/api/dashboards/${id}`, body)
  }
  remove(id) {
    return this.#server.send('DELETE', `/api/dashboards/${id}`)
  }
  order(ids) {
    return this.#server.send('PATCH', '/api/dashboards', { order: ids })
  }
  panel(id, body) {
    return this.#server.send('PATCH', `/api/panels/${id}`, body)
  }
  projects() {
    return this.#server.send('GET', '/api/projects')
  }
  views() {
    return this.#server.send('GET', '/api/vizzes')
  }
  focus() {
    return this.#server.send('GET', '/api/focus')
  }
  edit(id, o) {
    return new Edited(this.#server, id, o)
  }
}

class Edited {
  #server
  #waiting = new Map()
  #chain = Promise.resolve()
  #by
  #moved
  #wait
  constructor(server, id, { by, rev = null, moved = () => {}, wait = 400 }) {
    this.#server = server
    this.id = id
    this.#by = by
    this.rev = rev
    this.#moved = moved
    this.#wait = wait
  }
  whole(body) {
    return { path: `/api/dashboards/${this.id}`, body: { ...body, by: this.#by }, whole: true }
  }
  panel(id, body) {
    return { path: `/api/panels/${id}`, body: { ...body, by: this.#by } }
  }
  later(key, make) {
    clearTimeout(this.#waiting.get(key)?.timer)
    this.#waiting.set(key, {
      make,
      timer: setTimeout(() => {
        this.#waiting.delete(key)
        this.write(make())
      }, this.#wait),
    })
  }
  leave() {
    for (const { make, timer } of this.#waiting.values()) {
      clearTimeout(timer)
      const w = make()
      this.#server.leave(w.path, this.#numbered(w))
    }
    this.#waiting.clear()
  }
  written() {
    for (const { make, timer } of this.#waiting.values()) {
      clearTimeout(timer)
      this.write(make())
    }
    this.#waiting.clear()
    return this.#chain
  }
  #numbered(w) {
    return w.whole ? { ...w.body, rev: this.rev } : w.body
  }
  write(w) {
    return (this.#chain = this.#chain.then(async () => {
      const r = await this.#server.send('PATCH', w.path, this.#numbered(w))
      if (w.whole && r.ok) this.rev = r.body.rev
      else if (w.whole && r.status === 409) this.#moved()
      return r
    }))
  }
}
