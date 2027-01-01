// The person's own presets, a list for each view, in the monitor's database (monitor/dashboards/presets.mjs).
//
//   mine(viz, fresh)   the list, asked for once; fresh: anew · known(viz, id)   one of them, once they are read
//   create(body) · change(id, body) · remove(id)   → { got } or { why }. The list has it by then
export class Presets {
  #server
  #asked = new Map()
  #lists = new Map()
  constructor(server) {
    this.#server = server
  }
  mine(viz, fresh = false) {
    if (fresh || !this.#asked.has(viz))
      this.#asked.set(
        viz,
        this.#server.send('GET', `/api/presets?viz=${encodeURIComponent(viz)}`).then((r) => {
          const l = r.ok && r.body ? r.body : []
          this.#lists.set(viz, l)
          return l
        }),
      )
    return this.#asked.get(viz)
  }
  known(viz, id) {
    return (id ? this.#lists.get(viz)?.find((p) => p.id === id) : null) ?? null
  }
  async #write(method, path, body) {
    const r = await this.#server.send(method, path, body)
    return r.ok ? { got: r.body } : { why: r.body?.error ?? 'Not saved: the monitor did not answer.' }
  }
  #place(id, ...one) {
    for (const l of this.#lists.values()) {
      const i = l.findIndex((p) => p.id === id)
      if (i >= 0) l.splice(i, 1, ...one)
    }
  }
  async create(body) {
    const r = await this.#write('POST', '/api/presets', body)
    if (r.got) this.#lists.get(body.viz)?.push(r.got)
    return r
  }
  async change(id, body) {
    const r = await this.#write('PATCH', `/api/presets/${id}`, body)
    if (r.got) this.#place(id, r.got)
    return r
  }
  async remove(id) {
    const r = await this.#write('DELETE', `/api/presets/${id}`)
    if (!r.why) this.#place(id)
    return r
  }
}
