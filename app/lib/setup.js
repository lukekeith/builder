// How a view is set up: what a preset keeps, and how two of them are told to be the same.
//   a set-up is { config, look?: { bar, live }, memory? } — its options, the title bar and Live button around it, and
//   what the
//   view itself asked to have kept. Without a look, it says nothing of them: they stay as they are.
/** only what differs from the view's own defaults: what is kept */
export function ownConfig(v, config) {
  const out = {}
  for (const [k, val] of Object.entries(config ?? {})) {
    const o = v?.options?.find((x) => x.key === k)
    if (val !== '' && val != null && String(val) !== String(o?.default ?? '')) out[k] = String(val)
  }
  return out
}
const flat = (x) =>
  x === null || typeof x !== 'object'
    ? JSON.stringify(x ?? null)
    : Array.isArray(x)
      ? `[${x.map(flat)}]`
      : `{${Object.keys(x)
          .sort()
          .map((k) => `${k}:${flat(x[k])}`)}}`
/** the title bar a view has until it is told otherwise */
export const usualBar = (v) => (v.bare ? 'none' : 'top')
/** is a view set up as this preset has it? */
export const same = (v, preset, now) =>
  flat(ownConfig(v, preset.config)) === flat(ownConfig(v, now.config)) &&
  flat(preset.memory) === flat(now.memory) &&
  (!preset.look ||
    ((preset.look.bar ?? usualBar(v)) === now.look.bar && (preset.look.live !== false) === now.look.live))
/**
 * which preset a set-up is: the one it came from (on) if it still is that, else one of the person's own, else one that
 * comes with the view; or null
 */
export const match = (v, { mine, builtin }, now, on = null) =>
  [...mine.filter((p) => p.id === on), ...mine, ...builtin].find((p) => same(v, p, now)) ?? null
