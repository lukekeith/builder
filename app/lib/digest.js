// What a run did, told in a few lines rather than step by step: its steps gathered into stretches of work, each said in
// words. No page — views/detail/all.js draws them.
//
//   stretches(items) → [{ a, b, items, said: [{ text, bad? }] }]   oldest first. items: a run's steps as the feed
//                      `detail` has them, in order
//   doingNow(items)  → what it is at, or null where no step is still going
//   taskOf(items)    → the first line of what was last asked of it, or null
import { count } from './text.js'
import { MINUTE } from '../schema/units.js'

const PAUSE = 10 * MINUTE // without a step for this long, what follows is another stretch
const LONG = 30 * MINUTE // and no stretch goes on for longer
const MOST = 4 // things said of one
const endOf = (it) => it.at + (it.ms ?? 0)
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

/** the files these steps changed, and the lines in and out of them */
function changed(items) {
  const edits = items.flatMap((it) => (it.kind === 'edit' ? [it] : it.kind === 'read' ? [] : (it.files ?? [])))
  const sum = (key) => edits.reduce((n, e) => n + (e[key] ?? 0), 0)
  return { files: new Set(edits.map((e) => e.file)).size, added: sum('added'), removed: sum('removed') }
}

/** these steps in words, the most telling first */
function said(items) {
  const of = (...kinds) => items.filter((it) => kinds.includes(it.kind)),
    bad = (list) => list.filter((it) => it.failed).length,
    out = [],
    say = (n, text, failed = 0) => {
      if (!n) return
      out.push({ text })
      if (failed) out.push({ text: `${failed} failed`, bad: true })
    }
  const edits = changed(items),
    tests = of('tests'),
    shell = of('shell'),
    questions = of('question').length,
    commits = of('commit').length,
    agents = of('agent').length,
    read = new Set(of('read').flatMap((it) => it.files ?? [])).size
  say(questions, questions === 1 ? 'asked you a question' : `asked you ${questions} questions`)
  say(commits, commits === 1 ? 'committed' : `${commits} commits`)
  say(edits.files, `edited ${count(edits.files, 'file')} +${edits.added} −${edits.removed}`)
  say(tests.length, `ran tests ${times(tests.length)}`, bad(tests))
  say(agents, `sent out ${count(agents, 'agent')}`, bad(of('agent')))
  const main = out.filter((x) => !x.bad).length
  say(main < MOST ? shell.length : 0, `ran ${count(shell.length, 'command')}`)
  say(main < MOST - 1 ? read : 0, `read ${count(read, 'file')}`)
  say(main < MOST - 2 ? of('search', 'web').length : 0, `searched ${times(of('search', 'web').length)}`)
  if (!out.length) out.push({ text: of('plan', 'skill', 'tool').length ? 'planned the work' : 'talked it through' })
  return out
}

export function stretches(items) {
  const out = []
  let now = null,
    done = true
  for (const it of items) {
    if (done || it.kind === 'ask' || it.at - now.b > PAUSE || it.at - now.a > LONG) {
      now = { a: it.at, b: it.at, items: [] }
      out.push(now)
    }
    now.items.push(it)
    now.b = Math.max(now.b, endOf(it))
    done = it.kind === 'commit' // what was committed is done with
  }
  return out.map((s) => ({ ...s, said: said(s.items) }))
}

const DOING = {
  edit: (it) => `editing ${it.file}`,
  read: (it) => `reading ${it.files?.at(-1) ?? 'files'}`,
  search: (it) => `searching ${it.text ?? ''}`,
  tests: () => 'running tests',
  commit: () => 'committing',
  agent: (it) => `agent · ${it.text ?? ''}`,
  say: () => 'thinking',
  ask: () => 'starting',
  question: () => 'waiting on your answer',
}
export function doingNow(items) {
  const it = items.findLast((x) => x.running)
  return it ? (DOING[it.kind]?.(it) ?? it.text ?? it.kind).trim() : null
}

export const taskOf = (items) =>
  items
    .findLast((it) => it.kind === 'ask')
    ?.text.trim()
    .split('\n')[0] ?? null
