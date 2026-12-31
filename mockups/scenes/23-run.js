// The run that is picked, whatever kind it is: a fleet run as Fleet run draws it (16-run.js), a session or an agent run
// as Session run does (22-session.js). On a dashboard it follows the work list: picking another kind loads the other
// view here, in this panel alone. With nothing picked it shows the fleet — or, in a project no fleet has run in, the
// newest session. On a page of its own (the catalog) there is no work list to pick in, so it shows the newest of the
// kind asked for (?kind=fleet|session|run): the examples in its docs (docs/23-run.js).
import { store } from '../lib/store.js'
import { loading } from '../lib/loading.js'
import { given } from '../lib/address.js'
import { read } from '../schema/options.js'
import view from './23-run/view.js'

const alone = !store.shared
const kind = () => { if (alone) return read(view, given()).kind === 'fleet' ? 'fleet' : 'session'; const r = store.context.run; return r && r.kind !== 'fleet' && r.ids?.length ? 'session' : 'fleet' }
const was = kind()
if (store.shared) { const off = store.mobx.reaction(kind, (now) => { if (now !== was) { loading.start(); location.reload() } }); addEventListener('pagehide', off) }
if (was === 'session') await import('./22-session.js')
else { try { await import('./16-run.js') } catch (e) { if (!/No fleet has run/.test(e?.message ?? '')) throw e; await import('./22-session.js') } }
