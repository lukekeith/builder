// The run that is picked, whatever kind it is: a fleet run as Fleet run draws it (16-run), a session or an agent run
// as Session run does (22-session). On a dashboard it follows the work list: picking another kind loads the other
// view here, in this panel alone. With nothing picked it shows the fleet — or, in a project no fleet has run in, the
// newest session. On a page of its own (the catalog) there is no work list to pick in, so it shows the newest of the
// kind asked for (?kind=fleet|session|run): the examples in its docs (views/23-run/docs.js).
import { Nothing } from '../../lib/panel.js'
import FLEET from '../16-run/view.js'
import SESSION from '../22-session/view.js'

export async function mount(panel) {
  const kind = () => {
    if (!panel.clock.shared) return panel.options.kind === 'fleet' ? 'fleet' : 'session'
    const r = panel.context.run
    return r && r.kind !== 'fleet' && r.ids?.length ? 'session' : 'fleet'
  }
  const was = kind()
  if (panel.clock.shared)
    panel.react(kind, (now) => {
      if (now !== was) {
        panel.loading.start()
        panel.restart('another kind of run is picked')
      }
    })
  if (was === 'session') return panel.draw(SESSION)
  try {
    await panel.draw(FLEET)
  } catch (e) {
    if (!(e instanceof Nothing)) throw e
    await panel.draw(SESSION)
  }
}
