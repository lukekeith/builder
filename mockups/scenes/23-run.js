// The run that is picked, whatever kind it is: a fleet run as Fleet run draws it (16-run.js), a session or an agent run
// as Session run does (22-session.js). On a dashboard it follows the work list: picking another kind loads the other
// view here, in this panel alone. With nothing picked it shows the fleet — or, in a project no fleet has run in, the
// newest session. On a page of its own (the catalog) there is no work list to pick in, so it has a switch — a fleet
// run, a session, an agent run — and shows the newest of whichever is chosen (?kind=fleet|session|run).
import { store } from '../lib/store.js'
import { loading } from '../lib/loading.js'

const q = new URLSearchParams(location.search), alone = !store.shared
const kind = () => { if (alone) return q.get('kind') === 'session' || q.get('kind') === 'run' ? 'session' : 'fleet'; const r = store.context.run; return r && r.kind !== 'fleet' && r.ids?.length ? 'session' : 'fleet' }
if (alone) {
  const now = ['session', 'run'].includes(q.get('kind')) ? q.get('kind') : 'fleet', bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;z-index:50;top:8px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;font-size:11px;color:var(--dim)'
  bar.innerHTML = '<span>what is picked</span>' + [['fleet', 'A fleet run'], ['session', 'A session'], ['run', 'An agent run']].map(([k, name]) => `<button data-kind=${k} style="font:inherit;cursor:pointer;padding:2px 8px;border-radius:4px;border:1px solid #333945;color:${k === now ? 'var(--text)' : 'var(--dim)'};background:${k === now ? '#1a1f29' : '#06080c'}">${name}</button>`).join('')
  bar.addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.kind; if (!k || k === now) return; const u = new URL(location.href); u.searchParams.set('kind', k); location.replace(u) })
  document.body.append(bar)
}
const was = kind()
if (store.shared) { const off = store.mobx.reaction(kind, (now) => { if (now !== was) { loading.start(); location.reload() } }); addEventListener('pagehide', off) }
if (was === 'session') await import('./22-session.js')
else { try { await import('./16-run.js') } catch (e) { if (!/No fleet has run/.test(e?.message ?? '')) throw e; await import('./22-session.js') } }
