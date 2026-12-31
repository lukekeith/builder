// What is chosen on a panel itself, in its title bar, that can be set in its settings as well. A panel keeps the two
// apart: its settings, and what was picked since, which goes over them. Its settings open with what it shows
// (settled), and what is applied there is what it shows from then on: the picks that say the same are gone.
//
//   settled(view, { config, picks, memory }) → { config, picks, memory }   the picks and what the view remembers put
//                into the settings, and what is left of each: null for nothing
//   An option says where it is picked (schema/view.js): bar { as: the control's name on the bar, says: { its words:
//   the value }, clears: [keys that picking it puts back] }, where the words are not the value or its name · memory:
//   the key a button of the view's own is remembered by, true or false
const plain = (t) => String(t).trim().toLowerCase()

/** the value a pick stands for, or undefined */
export function valueOfPick(o, pick) {
  const said = Object.entries(o.bar.says ?? {}).find(([words]) => plain(words) === plain(pick))
  if (said) return said[1]
  // what goes by itself says what that comes to, too: auto · 3 h
  if (/^auto\b/.test(plain(pick)) && o.type === 'span') return ''
  const i = (o.names ?? []).findIndex((n) => plain(n) === plain(pick))
  return i >= 0 ? o.values[i] : (o.values ?? o.words ?? []).find((v) => v !== '' && plain(v) === plain(pick))
}
const left = (all, gone) => {
  const kept = Object.entries(all ?? {}).filter(([k]) => !gone.has(k))
  return kept.length ? Object.fromEntries(kept) : null
}
export function settled(view, { config, picks, memory }) {
  const to = { ...(config ?? {}) },
    put = new Set(),
    told = new Set()
  for (const o of view?.options ?? []) {
    const pick = o.bar && picks?.[o.bar.as]
    if (typeof pick === 'string') {
      const v = valueOfPick(o, pick)
      if (v !== undefined) {
        for (const k of o.bar.clears ?? []) delete to[k]
        to[o.key] = v
        put.add(o.bar.as)
      }
    }
    if (o.memory && typeof memory?.[o.memory] === 'boolean') {
      to[o.key] = o.values[memory[o.memory] ? 0 : 1]
      told.add(o.memory)
    }
  }
  return { config: to, picks: left(picks, put), memory: left(memory, told) }
}
