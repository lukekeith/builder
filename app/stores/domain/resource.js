// One thing the monitor has: asked for once however many want it, and kept until it is stale.
//
//   value · loading · error   as they are now (observed): what it said last, is it being asked, why there is nothing
//   load()    what it is: asked for only when it is not here, nor on its way
//   stale()   it has changed: the next to want it asks anew. What it was stays until then
//   put(value, part)   it was sent, not asked for; part: only that key of it is new
import * as mobx from '../../vendor/mobx.esm.js'

export class Resource {
  value = null
  loading = false
  error = null
  #read
  #asked = null

  constructor(read) {
    this.#read = read
    mobx.makeAutoObservable(this, { value: mobx.observable.ref })
  }
  load() {
    return this.#asked ?? this.#ask()
  }
  stale() {
    this.#asked = null
    this.loading = false
  }
  put(value, part) {
    if (part && this.value == null) return false // only some of it, and the rest never came: the whole is on its way
    this.value = part ? { ...value, [part]: { ...this.value[part], ...value[part] } } : value
    this.error = null
    return true
  }
  #ask() {
    this.loading = true
    const mine = this.#read()
      .catch(() => null)
      .then((v) => {
        this.#came(mine, v || null)
        return v || null
      })
    this.#asked = mine
    return mine
  }
  #came(mine, v) {
    if (this.#asked !== mine) return // asked again since: that one's answer is the one
    mobx.runInAction(() => {
      this.loading = false
      if (v) {
        this.value = v
        this.error = null
      } else {
        this.#asked = null
        this.error = 'the monitor did not answer'
      }
    })
  }
}
