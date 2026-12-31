// A page's own address, as the page reads and writes it.
//   given()        what it says, by key: a view's settings, and whatever else is in it
//   all(key)       every one of a key that may be there more than once: ?run=…&run=…
//   put(key, value)   one of them is another now (null: gone); the page stays, and Back does not go through it
// in full: a relative one is read from whichever page set it off
export const withQuery = (q, at) => `${at.pathname}?${q.toString().replace(/=(&|$)/g, '$1')}`

export class Address {
  #page
  constructor(page) {
    this.#page = page
  }
  has(key) {
    return new URLSearchParams(this.#page.location.search).has(key)
  }
  all(key) {
    return new URLSearchParams(this.#page.location.search).getAll(key)
  }
  given() {
    return Object.fromEntries(new URLSearchParams(this.#page.location.search))
  }
  put(key, value) {
    const { location, history } = this.#page,
      q = new URLSearchParams(location.search)
    if (value == null) q.delete(key)
    else q.set(key, value)
    history.replaceState(null, '', withQuery(q, location))
  }
}
