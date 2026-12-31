// What a test run is told as under the pointer.
import { esc, clock } from '../../lib/text.js'
import { ticking } from '../../lib/testboard.js'

const KIND = { commit: 'commit', phase: 'phase of the build', merge: 'merge' }
const WAITS = { slot: () => 'a free slot', merge: (r) => `${r.after} to merge`, service: () => 'the test service, which is off' } // prettier-ignore

export function told(r, now) {
  const c = r.command,
    rows = [
      ['Step', r.result ?? r.step ?? 'testing: this service does not say which'],
      ['Waiting for', r.wait ? WAITS[r.wait](r) : null],
      ['Running', c?.name ? [c.name, c.app && `in ${c.app}`, c.of > 1 && `${c.n} of ${c.of}`].filter(Boolean).join(' · ') : null], // prettier-ignore
      ['For', c?.name ? `${ticking(now - c.at)}${c.limit ? ` of ${Math.round(c.limit / 60000)} min at most` : ''}` : null], // prettier-ignore
      ['Asked for', `${clock(r.asked)} · ${ticking((r.result ? r.since : now) - r.asked)}${r.result ? ' in all' : ' ago'}`], // prettier-ignore
      ['Commit', r.sha && `${r.sha}${r.target ? ` → ${r.target}` : ''}`],
      ['Took in', r.folds ? `${r.folds} run${r.folds > 1 ? 's' : ''} that waited` : null],
      ['Merged', r.landed ? 'yes' : null],
      ['Service', r.stopped ? 'stopped in the middle of it' : null],
      ...r.broke.map((b) => ['Broke', `${b.name}${b.by ? ` · by ${b.by}` : ''}`]),
      ['', r.failed > r.broke.length ? `and ${r.failed - r.broke.length} more` : null],
      ['Why', r.why],
    ]
  return `<b>${esc(r.feature)}</b><small>${esc(KIND[r.kind] ?? r.kind)} · ${esc(r.project)}</small><dl>${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join('')}</dl>`
}
