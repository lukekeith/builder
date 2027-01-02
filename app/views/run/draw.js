// The run that is picked, whatever kind it is: a fleet run as Fleet run draws it (fleet-run), a session or an agent run
// as Session run does (session); and with nothing picked, everything at work (running-now). On a dashboard it follows
// what is picked there, in the work list or here: another kind loads the other view here, in this panel alone, and
// "All running" goes back to everything. On a page of its own (the catalog) nothing can be picked, so it shows what is
// asked for (?kind=all|fleet|session|run), the newest of its kind: the examples in its docs (views/run/docs.js).
// Until Running now is approved (views/approved.js) the fleet is drawn in its place, and there is no such button. In a
// project no fleet has run in, the newest session is drawn where the fleet would be.
import { Nothing } from '../../lib/panel.js'
import { button } from '../../ui/primitive/button/button.js'
import { approved } from '../approved.js'
import FLEET from '../fleet-run/view.js'
import ALL from '../running-now/view.js'
import SESSION from '../session/view.js'
import { barWith, whichOf } from './which.js'

export async function mount(panel) {
  const { shared } = panel.clock,
    all = approved.includes('running-now')
  const which = () => whichOf({ shared, run: panel.context.run, kind: panel.options.kind, all })
  const was = which()
  if (shared)
    panel.react(which, (now) => {
      if (now !== was) {
        panel.loading.start()
        panel.restart('another kind of run is picked')
      }
    })
  if (was === 'all') {
    panel.bar.set({}) // it says nothing there itself: what the run before it said goes
    return panel.draw(ALL)
  }
  if (!shared || !all) return drawRun(panel, was)
  const back = {
    text: 'All running',
    title: 'back to everything that is running',
    run() {
      const moved = panel.selection.now.took // the clock was taken to this run: picking nothing forgets it
      panel.selection.set({ run: null })
      if (moved) panel.timelines.goLive()
    },
  }
  const bar = barWith(panel.bar, back)
  bar.set({})
  let nothing = null // why the run can't be drawn: the way back is there all the same
  try {
    await drawRun(panel, was, { bar })
  } catch (e) {
    if (!(e instanceof Nothing)) throw e
    nothing = e
  }
  if (!panel.bar.present)
    button(panel.el, { text: back.text, title: back.title, look: 'card', onPress: back.run }).el.classList.add(
      'run-all',
    )
  if (nothing) throw nothing
}

/** the run itself; where no fleet has run, the newest session */
async function drawRun(panel, which, given) {
  if (which === 'session') return panel.draw(SESSION, given)
  try {
    await panel.draw(FLEET, given)
  } catch (e) {
    if (!(e instanceof Nothing)) throw e
    await panel.draw(SESSION, given)
  }
}
