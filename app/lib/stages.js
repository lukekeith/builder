// What a session did, step by step, told in few words: a row for each kind of work, and on it the steps that are close
// together as one bar (views/22-session/draw.js).

import { INK } from './palette.js'

export const ACTS = {
  // its row's name · its colour · what is on it · what one of them is called
  explore: ['explored', INK.blue, 'reading, searching, looking things up', 'look'],
  edit: ['edited', INK.teal, 'changing files', 'edit'],
  run: ['ran', INK.purple, 'other commands', 'command'],
  test: ['tested', INK.amber, 'test runs', 'test run'],
  browser: ['browser', INK.sky, 'using a browser', 'step'],
  other: ['other', INK.dim, 'questions to you, skills, plans and other tools', 'step'],
}
const LOOKS =
  /^(re-?read|re-?check|read|find|list|look|see|check|show|locate|inspect|compare|verify|view|search|print|get|count|measure|confirm|review|explore|load|examine|identify|trace|cat|sed|grep|rg|ls|head|tail|wc|find|jq|git (diff|log|show|status|grep|branch))\b/i
/** what kind of work a step is, by what it was and how it was described: most of what a shell is used for is reading */
export function actOf({ kind, text = '', files = [] }) {
  if (kind === 'read' || kind === 'search' || kind === 'web') return 'explore'
  if (kind === 'edit') return 'edit'
  if (kind === 'tests') return 'test'
  if (kind === 'shell') return files.length ? 'edit' : LOOKS.test(text) ? 'explore' : 'run'
  if (kind === 'tool') return /chrome|browser|playwright/i.test(text) ? 'browser' : 'other'
  return 'other'
}

/**
 * Steps of one kind, in order → bars, each of the steps that are close together. near: a gap (minutes) that does not
 * end a bar
 * · least: minutes from the start of one bar to the start of the next, at least, so that each has room for its words
 * · breaks: moments that end a bar when there is that room (a new request). → [{ a, b, steps }]
 */
export function groups(steps, { near = 1, least = 1, breaks = [] } = {}) {
  const out = []
  let k = 0
  for (const s of steps) {
    const g = out.at(-1),
      from = k
    while (k < breaks.length && breaks[k] <= s.a) k++
    if (g && (s.a - g.a < least || (s.a - g.b < near && k === from))) {
      g.b = Math.max(g.b, s.b)
      g.steps.push(s)
    } else out.push({ a: s.a, b: s.b, steps: [s] })
  }
  return out
}
/**
 * a bar in a few words: a single step by its own, changed files by their names, anything else by how many there were
 */
export function named({ steps }) {
  const files = [...new Set(steps.flatMap((s) => s.files ?? []))],
    n = steps.length,
    one = ACTS[steps[0].act][3]
  if (steps[0].act === 'edit' && files.length)
    return `${files.slice(0, 2).join(', ')}${files.length > 2 ? ` +${files.length - 2}` : ''}`
  return n === 1 && steps[0].text ? steps[0].text : `${n} ${one}${n === 1 ? '' : 's'}`
}
