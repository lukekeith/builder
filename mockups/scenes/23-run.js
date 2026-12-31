// The run that is picked, whatever kind it is: a fleet run as Fleet run draws it (16-run.js), a session or an agent run
// as Session run does (22-session.js). On a dashboard it follows the work list: picking another kind loads the other
// view here, in this panel alone. With nothing picked it shows the fleet — or, in a project no fleet has run in, the
// newest session. On a page of its own (the catalog) there is no work list to pick in, so it shows the newest of the
// kind asked for (?kind=fleet|session|run): the examples in its docs (docs/23-run.js).
import { Nothing } from '../lib/panel.js'

const FLEET = () => load('16-run'), SESSION = () => load('22-session')
const load = async (id) => { const [draw, def] = await Promise.all([import(`./${id}.js`), import(`./${id}/view.js`)]); return { ...def.default, mount: draw.mount } }

export async function mount(panel) {
  const kind = () => {
    if (!panel.clock.shared) return panel.options.kind === 'fleet' ? 'fleet' : 'session'
    const r = panel.context.run
    return r && r.kind !== 'fleet' && r.ids?.length ? 'session' : 'fleet'
  }
  const was = kind()
  if (panel.clock.shared) panel.react(kind, (now) => { if (now !== was) { panel.loading.start(); panel.restart('another kind of run is picked') } })
  if (was === 'session') return panel.draw(await SESSION())
  try { await panel.draw(await FLEET()) } catch (e) { if (!(e instanceof Nothing)) throw e; await panel.draw(await SESSION()) }
}
