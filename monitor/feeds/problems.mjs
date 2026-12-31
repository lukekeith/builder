// What the monitor could not read, so that a page can say so: records that are there but cannot be read, and a fleet that
// is at work while its records are nowhere to be found. Kept in memory: each pass (collect/index.mjs) says again what is
// still wrong, and one that is not said again is gone.
//
//   problem(db, key, { kind, project, what, why }, now)   this is wrong · kind: 'fleet' | 'transcript' | 'missing'
//   solved(db, key)                                        it no longer is
//   only(db, kind, keys)                                   of that kind, no others are
//   problemsView(db, now)                                  { now, problems: [{ kind, project, what, why, since }] }, longest first
const LASTS = { missing: 60000 }, AGAIN = 10000 // ms it has to have been wrong for before it is said: a file caught at a bad moment is right the next time
const KEPT = 120000 // ms after it was last seen to be wrong
const all = new WeakMap(), of = (db) => all.get(db) ?? all.set(db, new Map()).get(db)

export function problem(db, key, p, now = Date.now()) {
  const had = of(db).get(key)
  of(db).set(key, { ...p, since: had && now - had.last < KEPT ? had.since : now, last: now })
}
export const solved = (db, key) => { of(db).delete(key) }
/** of one kind, only these are still wrong */
export const only = (db, kind, keys) => { for (const [k, p] of of(db)) if (p.kind === kind && !keys.has(k)) of(db).delete(k) }
export function problemsView(db, now = Date.now()) {
  for (const [k, p] of of(db)) if (now - p.last >= KEPT) of(db).delete(k)
  const problems = [...of(db).values()].filter((p) => p.last - p.since >= (LASTS[p.kind] ?? AGAIN)).sort((a, b) => a.since - b.since).map(({ last, ...p }) => p)
  return { now, problems }
}
