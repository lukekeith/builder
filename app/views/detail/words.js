// What a step of a run says, and what its steps come to: the words and marks both of Run detail's lists are made of
// (draw.js: one run, step by step · all.js: everything running, in short).
import { INK } from '../../lib/palette.js'
import { esc, clock, weekday } from '../../lib/text.js'

const KIND = {
  ask: ['asked', INK.text],
  say: ['said', INK.faint],
  edit: ['edited', INK.teal],
  read: ['read', INK.blue],
  search: ['searched', INK.blue],
  shell: ['ran', INK.purple],
  tests: ['tests', INK.amber],
  commit: ['committed', INK.green],
  agent: ['agent', INK.pink],
  plan: ['plan', INK.dim],
  skill: ['skill', INK.dim],
  web: ['web', INK.dim],
  tool: ['tool', INK.dim],
  question: ['asked you', INK.sky],
}
/** how long, in one word; nothing under a second */
export const took = (ms) =>
  ms >= 3600000
    ? `${+(ms / 3600000).toFixed(1)} h`
    : ms >= 60000
      ? `${Math.round(ms / 60000)} min`
      : ms >= 1000
        ? `${Math.round(ms / 1000)} s`
        : ''
export const n = (k, one, many = one + 's') => `${k.toLocaleString('en-US')} ${k === 1 ? one : many}`
const delta = (e) =>
  `${e.added ? `<b class=add>+${e.added}</b>` : ''}${e.removed ? `<b class=rem>−${e.removed}</b>` : ''}${e.created ? '<em>new</em>' : ''}`
/** what a run's steps come to → HTML */
export const sums = (t) =>
  [
    t.files ? `${n(t.files, 'file')} <b class=add>+${t.added}</b><b class=rem>−${t.removed}</b>` : '',
    t.commits ? n(t.commits, 'commit') : '',
    t.tests ? n(t.tests, 'test run') : '',
    t.agents ? n(t.agents, 'agent') : '',
    n(t.steps, 'step'),
    t.failed ? `<b class=bad>${t.failed} failed</b>` : '',
  ]
    .filter(Boolean)
    .join('<i>·</i>')

/** a step → HTML. key: what it is known by · sub: it is under another · isOpen: it is opened out */
export function stepOf(it, { key, sub = false, isOpen = false }) {
  const [word, c] = KIND[it.kind] ?? ['', INK.dim],
    dur = took(it.ms ?? 0)
  let body = ''
  if (it.kind === 'ask' || it.kind === 'say') body = esc(it.text)
  else if (it.kind === 'edit')
    body = `<span class=k>${it.created ? 'created' : 'edited'}</span><span class=f>${esc(it.file)}</span>${delta(it)}`
  else if (it.kind === 'read')
    body = `<span class=k>read</span>${
      it.files.length === 1
        ? `<span class=f>${esc(it.files[0])}</span>`
        : `${n(it.files.length, 'file')}<ul>${it.files
            .slice(0, isOpen ? 200 : 4)
            .map((f) => `<li class=f>${esc(f)}</li>`)
            .join('')}${!isOpen && it.files.length > 4 ? `<li>and ${it.files.length - 4} more</li>` : ''}</ul>`
    }`
  else if (it.kind === 'agent')
    body = `<span class=ag><span class=k>agent${it.sub ? ` · ${esc(it.sub)}` : ''}</span>${esc(it.text)}${it.totals ? `<em>${sums(it.totals)}</em>` : '<em>still out, or its record is gone</em>'}</span>`
  else
    body = `<span class=k>${word}</span>${esc(it.text)}${it.list ? `<ul>${it.list.map((t) => `<li${t.done ? ' class=done' : ''}>${esc(t.text)}</li>`).join('')}</ul>` : ''}`
  if (it.files && it.kind !== 'read')
    body += `<ul>${it.files.map((f) => `<li><span class=f>${esc(f.file)}</span>${delta(f)}</li>`).join('')}</ul>`
  if (it.kind !== 'ask' && it.kind !== 'say' && (dur || it.failed))
    body += `<em>${it.failed ? '<b class=bad>failed</b> ' : ''}${dur && (it.ms ?? 0) >= 2000 ? dur : ''}${it.background ? ' · in the background' : ''}</em>`
  return `<div class="dt-it ${it.kind}${sub ? ' sub' : ''}${it.failed ? ' failed' : ''}${it.running ? ' running' : ''}${isOpen ? ' open' : ''}" data-key="${key}" style="--c:${c}"><time data-at=${it.at} title="${esc(weekday(it.at))} · take the dashboard's clock here">${clock(it.at)}</time><i></i><div>${body}</div></div>`
}
