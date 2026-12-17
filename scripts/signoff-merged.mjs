#!/usr/bin/env node
/**
 * signoff-merged — `/builder:signoff --merged`: sign off and ship, in one sitting, every feature whose
 * code is already in the target (signoff §Signing off merged features).
 *
 *   node <builder>/scripts/signoff-merged.mjs plan [--into <branch>] [--json]
 *   node <builder>/scripts/signoff-merged.mjs apply <name…> --name "<human>" --words "<verdict>" [--into <branch>]
 *
 * Eligible (action `signoff`): a registry folder at `state: built` with `walk: none`, or at
 * `state: signed-off` with `walk: agent-pass …` — the human's PASS supersedes the agent's. A folder at
 * `state: signed-off` whose SPEC already carries a human `✅ SIGNED OFF` line and no hold (a batch that
 * died between its sign-off and its ship, or a sign-off never shipped) is action `resume`: ship only.
 *
 * "In the target" is signoff §Already merged's test, per feature: its branch (`branch:`, else
 * `builder/<name>`) has no commit outside the registry that the target lacks; with no branch, the
 * manifest's `head` is an ancestor of the target; else its `pr:` reads MERGED in gh.
 *
 * Runs only on the target with a clean tree. With an `origin` remote it fetches the target first:
 * behind → fast-forwarded; diverged → blocked. Nothing is pushed.
 *
 * apply, per feature: condense's human sign-off (one commit), then `ship --merged <sha>` (one commit).
 * A feature that fails is reported and the rest carry on; re-running finishes what is missing.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { requireConfig } from './config.mjs'
import { features, isArchived, ARCHIVE } from './registry.mjs'
import { parseManifest, isSet } from './manifest.mjs'
import { read, git as gitStrict, cli, parseArgs, today, openFeature } from './feature-core.mjs'
import { signoffHuman, ship } from './condense.mjs'
import { loadFleet, fleetDir, fleetAlive } from './fleet-core.mjs'

const git = (root, args) => gitStrict(root, args, { allowFail: true })
const unquote = (v) => String(v ?? '').trim().replace(/^"(.*)"$/, '$1')
const HUMAN_HEADER = /^> ✅ SIGNED OFF/m

/** gh's view of a PR → { state, mergeCommit } or null when gh can't say. */
export function ghPrState(root, pr) {
  const n = String(pr).replace(/^#/, '').trim()
  if (!/^\d+$/.test(n)) return null
  try {
    const raw = execFileSync('gh', ['pr', 'view', n, '--json', 'state,mergeCommit'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 }).trim()
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** Fetch the target and fast-forward it → { blocked, sync }. */
function syncTarget(root, target, fetch) {
  if (!fetch || !git(root, ['remote', 'get-url', 'origin'])) return { blocked: null, sync: 'no origin — judged on the local branch' }
  if (git(root, ['fetch', '--quiet', 'origin', target]) === null) return { blocked: null, sync: `could not fetch origin/${target} — judged on the local branch` }
  const remote = `refs/remotes/origin/${target}`
  if (!git(root, ['rev-parse', '--verify', '--quiet', remote])) return { blocked: null, sync: `no origin/${target}` }
  const behind = Number(git(root, ['rev-list', '--count', `HEAD..${remote}`]) ?? 0)
  const ahead = Number(git(root, ['rev-list', '--count', `${remote}..HEAD`]) ?? 0)
  if (behind && ahead) return { blocked: `${target} has diverged from origin/${target} (${ahead} ahead, ${behind} behind) — reconcile it first. Nothing was changed.`, sync: 'diverged' }
  if (behind) {
    if (git(root, ['merge', '--ff-only', '--quiet', remote]) === null) return { blocked: `could not fast-forward ${target} to origin/${target}. Nothing was changed.`, sync: 'behind' }
    return { blocked: null, sync: `fast-forwarded ${target} by ${behind} commit${behind === 1 ? '' : 's'} from origin` }
  }
  return { blocked: null, sync: ahead ? `${target} is ${ahead} ahead of origin/${target}` : `${target} is up to date with origin` }
}

/** Where the feature's code entered the target, short — signoff §Already merged. `line` is the
 *  target's first-parent history as a Set, read once per plan. */
function mergeSha(root, target, line, tip) {
  const full = git(root, ['rev-parse', tip])
  if (full && line.has(full)) return git(root, ['rev-parse', '--short', full])
  const path = (git(root, ['rev-list', '--first-parent', '--reverse', '--ancestry-path', `${tip}..${target}`]) ?? '').split('\n').filter(Boolean)
  return path.length ? git(root, ['rev-parse', '--short', path[0]]) : git(root, ['rev-parse', '--short', full ?? tip])
}

/** The branch's own code commits, newest first: those on its first-parent line before it meets the
 *  target's first-parent line, touching anything outside the registry. A branch with none (a spec
 *  branch, or one fast-forwarded into the target) is no evidence either way. */
function ownCode(root, reg, line, branch) {
  const own = []
  for (const c of (git(root, ['rev-list', '--first-parent', branch]) ?? '').split('\n').filter(Boolean)) {
    if (line.has(c)) break
    own.push(c)
  }
  if (!own.length) return []
  const code = new Set((git(root, ['rev-list', '--first-parent', `-n`, String(own.length), branch, '--', '.', `:(exclude)${reg}`]) ?? '').split('\n').filter(Boolean))
  return own.filter((c) => code.has(c))
}

/** Is the feature's code in the target? → { via, sha, pr? } or { why }. */
function inTarget(root, cfg, target, line, name, mf, prState) {
  const reg = cfg.registry
  const branch = isSet(mf.branch) ? String(mf.branch).trim() : `builder/${name}`
  let unmerged = null
  if (branch !== target && git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])) {
    const n = Number(git(root, ['rev-list', '--count', `${target}..${branch}`, '--', '.', `:(exclude)${reg}`]) ?? -1)
    if (n > 0) unmerged = `${n} commit${n === 1 ? '' : 's'} on ${branch} not in ${target}`
    else if (n === 0) {
      const own = ownCode(root, reg, line, branch)
      if (own.length) return { via: 'branch', sha: mergeSha(root, target, line, own[0]) }
    }
  }
  const head = isSet(mf.head) ? String(mf.head).trim().split(/\s+/)[0] : null
  if (!unmerged && head && git(root, ['merge-base', '--is-ancestor', head, target]) !== null) {
    // `head` moves with each registry commit (a sign-off sets it): the code is the last commit at or before it outside the registry.
    const tip = git(root, ['rev-list', '-n', '1', head, '--', '.', `:(exclude)${reg}`]) || head
    return { via: 'head', sha: mergeSha(root, target, line, tip) }
  }
  // A PR decides last — and also when the branch still holds commits the target lacks: a squash or
  // rebase merge never brings the branch's own commits in.
  if (isSet(mf.pr)) {
    const pr = String(mf.pr).replace(/^#/, '').trim().split(/\s+/)[0]
    const s = prState(root, pr)
    const oid = s?.mergeCommit?.oid
    if (s?.state === 'MERGED' && oid) {
      if (git(root, ['merge-base', '--is-ancestor', oid, target]) !== null) return { via: 'pr', pr, sha: git(root, ['rev-parse', '--short', oid]) }
      return { why: `PR #${pr} merged (${oid.slice(0, 7)}) but that commit is not in ${target}` }
    }
    if (unmerged) return { why: `${unmerged}; PR #${pr} is ${s?.state ? s.state.toLowerCase() : 'not readable with gh'}` }
    return { why: `PR #${pr} is ${s?.state ? s.state.toLowerCase() : 'not readable with gh'}` }
  }
  return { why: unmerged ?? `no branch, head or merged PR shows its code in ${target}` }
}

/**
 * Every feature --merged would act on → { target, blocked, sync, items, left }.
 * Item = { name, path, apps, sha, via, pr?, walk: 'none'|'agent-pass', action: 'signoff'|'resume' }.
 */
export function plan(root, cfg, { target = cfg.mergeInto, prState = ghPrState, fetch = true } = {}) {
  const out = { target, blocked: null, sync: '', items: [], left: [] }
  if (git(root, ['branch', '--show-current']) !== target) {
    out.blocked = `--merged runs on ${target}, where merged work is — switch to it (git switch ${target}). Nothing was changed.`
    return out
  }
  const dirty = git(root, ['status', '--porcelain'])
  if (dirty) {
    out.blocked = `uncommitted changes — commit or stash them first. Nothing was changed.\n${dirty}`
    return out
  }
  const s = syncTarget(root, target, fetch)
  out.sync = s.sync
  if (s.blocked) {
    out.blocked = s.blocked
    return out
  }
  const reg = cfg.registry
  const fleet = existsSync(join(fleetDir(root), 'fleet.json')) ? loadFleet(root) : null
  const alive = fleet ? fleetAlive(root) : false
  const line = new Set((git(root, ['rev-list', '--first-parent', target]) ?? '').split('\n').filter(Boolean))
  for (const name of features(root, reg).sort()) {
    const rel = `${reg}/${name}`
    const mfText = read(join(root, rel, 'MANIFEST.md'))
    if (!mfText) continue
    const mf = parseManifest(mfText)
    if (mf.tier === 'program') continue
    const walk = String(mf.walk ?? 'none').trim()
    const spec = (read(join(root, rel, 'SPEC.md')) ?? '').slice(0, 1200)
    let action = null
    if (mf.state === 'built' && (walk === 'none' || !isSet(mf.walk))) action = 'signoff'
    else if (mf.state === 'signed-off' && /^agent-pass/.test(walk)) action = 'signoff'
    else if (mf.state === 'signed-off' && HUMAN_HEADER.test(spec)) action = 'resume'
    if (!action) continue
    const row = fleet?.features?.[name]
    if (alive && row && !['done', 'parked', 'failed'].includes(row.status)) {
      out.left.push({ name, why: 'running in the fleet now' })
      continue
    }
    if (isArchived(root, reg, name)) {
      out.left.push({ name, why: `${reg}/_archive/${name} already exists` })
      continue
    }
    if (action === 'resume' && isSet(mf.hold) && unquote(mf.hold) !== 'none') {
      out.left.push({ name, why: `signed off but held: "${unquote(mf.hold)}" — /builder:ship --path ${rel} when the hold lifts` })
      continue
    }
    const where = inTarget(root, cfg, target, line, name, mf, prState)
    if (where.why) {
      out.left.push({ name, why: where.why })
      continue
    }
    out.items.push({ name, path: rel, apps: isSet(mf.apps) ? String(mf.apps).trim() : '—', ...where, walk: /^agent-pass/.test(walk) ? 'agent-pass' : 'none', action })
  }
  return out
}

/** Undo a feature's uncommitted half — staged writes, `git rm`s, a half-done move — back to HEAD,
 *  so a failed commit never leaves the dirty tree that blocks the re-run. → whether it got there. */
function putBack(root, paths) {
  git(root, ['reset', '-q', '--', ...paths])
  for (const p of paths) {
    if (git(root, ['ls-tree', '-d', '--name-only', 'HEAD', p])) git(root, ['checkout', '-q', 'HEAD', '--', p])
    git(root, ['clean', '-fdq', '--', p])
  }
  return !git(root, ['status', '--porcelain', '--', ...paths])
}

export const batchNote = (n) => `batch sign-off (--merged) of ${n} merged feature${n === 1 ? '' : 's'} — no walk run; walk readiness and per-app coverage not checked`

/**
 * Sign off and ship each named feature → { ok, lines }. The verdict is the human's: `name` and
 * `words` are passed through verbatim. One feature failing never stops the rest.
 */
export function apply(root, cfg, names, { name, words, target = cfg.mergeInto, prState = ghPrState, fetch = true } = {}) {
  if (!String(name ?? '').trim() || !String(words ?? '').trim()) return { ok: false, lines: ['apply needs --name and --words — the human\'s own name and verdict, verbatim. Nothing was changed.'] }
  const p = plan(root, cfg, { target, prState, fetch })
  if (p.blocked) return { ok: false, lines: [p.blocked] }
  const lines = []
  let failed = 0
  const picked = names.map((n) => ({ n, it: p.items.find((i) => i.name === n || i.path === n) }))
  const note = batchNote(picked.filter((x) => x.it?.action === 'signoff').length)
  for (const { n, it } of picked) {
    if (!it) {
      failed++
      const why = p.left.find((l) => l.name === n)?.why
      lines.push(`✗ ${n} — ${why ? `left alone: ${why}` : 'not a merged feature waiting on a sign-off'}`)
      continue
    }
    const dir = join(root, it.path)
    try {
      if (it.action === 'signoff') {
        const set = ['state=signed-off', `walk=${name} ${today()}`, 'hold=none', 'verify=none', `next=/builder:resume --path ${it.path}`]
        if (it.walk === 'agent-pass') set.push('agent-walk=off')
        signoffHuman(openFeature(dir), { name, words, batch: true, set, ledger: [note], body: note, commit: 'docs({key}): {feature} signed off' })
      }
      ship({ _: [dir], merged: it.sha, into: target })
      lines.push(it.action === 'signoff' ? `✓ ${it.name} — signed off + shipped (merged ${it.sha})` : `✓ ${it.name} — shipped (merged ${it.sha}; already signed off)`)
    } catch (e) {
      failed++
      const back = putBack(root, [it.path, `${cfg.registry}/${ARCHIVE}/${it.name}`])
      lines.push(`✗ ${it.name} — ${e.message} — ${back ? 'put back as it was; re-run to finish it' : `could not be put back: check git status -- ${it.path}`}`)
    }
  }
  return { ok: !failed, lines }
}

function render(cfg, p) {
  if (p.blocked) return p.blocked
  const out = []
  const cell = (s) => String(s ?? '—').replace(/\|/g, '\\|')
  if (!p.items.length) out.push(`📍 nothing merged waiting on a sign-off in ${p.target}`)
  else {
    out.push(`**${cfg.project}** — features already in ${p.target}, waiting on your sign-off:\n`)
    out.push(`| Feature | Apps | In ${p.target} via | Walk |`, '|---|---|---|---|')
    for (const i of p.items) {
      const via = { branch: `merge ${i.sha}`, head: `built here ${i.sha}`, pr: `PR #${i.pr} (${i.sha})` }[i.via]
      const w = i.action === 'resume' ? 'signed off by you — ship only' : i.walk === 'agent-pass' ? 'agent pass' : 'not walked'
      out.push(`| ${cell(i.name)} | ${cell(i.apps)} | ${cell(via)} | ${cell(w)} |`)
    }
  }
  if (p.left.length) out.push('', `Left alone: ${p.left.map((l) => `${l.name} (${l.why})`).join(' · ')}`)
  if (p.sync) out.push('', p.sync)
  return out.join('\n')
}

async function main(argv) {
  const a = parseArgs(argv, { bool: ['json'] })
  const cfg = requireConfig()
  const target = a.into ?? cfg.mergeInto
  const [verb] = a._
  if (verb === 'plan') {
    const p = plan(cfg.root, cfg, { target })
    console.log(a.json ? JSON.stringify(p, null, 2) : render(cfg, p))
    return p.blocked ? 1 : 0
  }
  if (verb === 'apply' && a._.length > 1) {
    const r = apply(cfg.root, cfg, a._.slice(1), { name: a.name, words: a.words, target })
    for (const l of r.lines) console.log(l)
    return r.ok ? 0 : 1
  }
  console.error('usage: signoff-merged.mjs plan [--into <branch>] [--json] | apply <name…> --name "<human>" --words "<verdict>" [--into <branch>]')
  return 2
}

if ((() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })()) cli(main)
