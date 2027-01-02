// Imported for its effect: the folders `git` and `node` are found in come first on PATH, for this process and all it starts.
//
// A program started by name is tried in each folder of PATH in turn, and macOS checks every try, missing or not — about
// 250 a second for the whole machine, in a queue that the next `node` to start waits behind. With eleven folders ahead of
// /usr/bin, 30 runs of `git` made the next `node` wait over a second, and tests run side by side took as long as in turn.
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'

const dirs = (process.env.PATH ?? '').split(delimiter).filter(Boolean)
const git = dirs.find((d) => existsSync(join(d, 'git')))
const node = dirs.find((d) => existsSync(join(d, 'node')))
// The same `node` must still be the one found: its folder goes first where git's holds another.
const first = git && existsSync(join(git, 'node')) ? [node, git] : [git, node]
process.env.PATH = [...new Set([...first.filter(Boolean), ...dirs])].join(delimiter)
