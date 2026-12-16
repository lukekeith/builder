# `/builder:signoff --merged` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/builder:signoff --merged` lists every feature already merged into the target, takes one
confirmation and one verdict, and signs off and ships each one.

**Architecture:** A new `scripts/signoff-merged.mjs` with `plan` and `apply`, shaped like
`scripts/archive.mjs`. `apply` reuses condense's human sign-off and `ship({ merged })` in-process, per
feature. The signoff skill gains a `## Signing off merged features` section that drives the script.

**Tech Stack:** Node ESM scripts, no dependencies; `node:test`; git.

**Spec:** [docs/specs/2026-12-15-signoff-merged-design.md](../specs/2026-12-15-signoff-merged-design.md)

## Global Constraints

- PASS only. `--merged` with `--path` or `--hold` is refused.
- Nothing is pushed.
- The script never decides the verdict: `--name` and `--words` are required by `apply` and passed
  through verbatim.
- Each feature's commit body and ledger line read exactly: `batch sign-off (--merged) of <n> merged
  features — no walk run; walk readiness and per-app coverage not checked`.
- Eligibility uses signoff §Already merged's test (code on the branch outside the registry is all in
  the target), not archive's "folder is on the target".
- Release: minor, 6.5.0 (RELEASING.md: a new flag).

**Correction to the spec, made while planning:** an agent pass sets `state: signed-off` (condense
`--signoff agent`). So eligible means `state: built` with `walk: none`, or `state: signed-off` with
`walk: agent-pass …`. A human-signed `signed-off` feature is archive's to ship, not this one's.

## Review Focus

1. **Feature branch with registry-only commits beyond the target.** Example: the fleet's sign-off
   commits after the merge. It is still eligible, because only commits outside the registry count.
   Test in Task 1.
2. **A `build: here` feature with no branch.** It is eligible when its manifest `head` is an ancestor
   of the target, and the merge sha is that head. Test in Task 1.
3. **Run off the target branch, or with a dirty tree.** `plan` reports it as `blocked` and lists no
   items. `apply` changes nothing. Test in Task 1 and Task 2.
4. **Re-run after a crash between a feature's sign-off commit and its ship.** That feature is now
   `state: signed-off` with a human header, which is not eligible, so the batch would leave it
   half-done. `plan` must list it as `resume` (ship only). Test in Task 2.
5. **A name typed that isn't eligible.** It gets a `✗ <name> — left alone: <why>` line, and the
   rest of the batch carries on. Test in Task 2.

---

### Task 1: `plan` — find the merged features

**Files:**
- Create: `scripts/signoff-merged.mjs`
- Test: `scripts/test/signoff-merged.test.mjs`

**Interfaces:**
- Produces:
  - `plan(root, cfg, { target = cfg.mergeInto, prState = ghPrState, fetch = true } = {})` →
    `{ target, blocked: string|null, sync: string, items: Item[], left: {name, why}[] }`
  - `Item = { name, path, apps: string, sha: string, via: 'branch'|'head'|'pr', walk: 'none'|'agent-pass', action: 'signoff'|'resume' }`
  - `ghPrState(root, pr)` → `{ state, mergeCommit }|null`: runs `gh pr view <pr> --json
    state,mergeCommit` and returns null on any failure
  - CLI: `signoff-merged.mjs plan [--into <branch>] [--json]`; the markdown render is the default

- [ ] **Step 1: Write the failing tests.** Use a fixture in the style of `archive.test.mjs`: a temp
  repo on `main` with `.claude/builder.md`, a bare `origin` clone, and `CLAUDE_PROJECT_DIR`. The
  fixture's features:
  `merged-branch` (state built, walk none, branch `builder/merged-branch` merged into main with
  `--no-ff`, plus one registry-only commit on the branch after the merge); `here` (state built, no
  branch, `head:` = a main commit); `unmerged` (branch with an unmerged commit to `app/x.js`);
  `agent` (state signed-off, `walk: agent-pass 2026-12-01 abc1234`, its branch merged); `human`
  (state signed-off with `walk: Luke 2026-12-01`); `pr-only` (state built, no branch, no head,
  `pr: 7`). Tests:
  - `plan lists built and agent-passed features whose code is in main`: the item names are exactly
    `['agent', 'here', 'merged-branch', 'pr-only']` when `prState` returns `{ state: 'MERGED',
    mergeCommit: { oid: <a main sha> } }`, and `merged-branch.via === 'branch'`, `here.via ===
    'head'`, `here.sha` is the short `head`, `agent.walk === 'agent-pass'`.
  - `unmerged code is left alone with the count`: `left` has `unmerged` with `why` matching
    `/1 commit on builder\/unmerged not in main/`.
  - `a human sign-off is not this command's`: `human` appears in neither `items` nor `left`.
  - `a PR that isn't merged is left alone`: `prState` returns `{ state: 'OPEN' }`, so `pr-only` is in
    `left`.
  - `blocked off the target`: after `git switch -c other`, `blocked` matches `/runs on main/` and
    `items` is `[]`.
  - `blocked on a dirty tree`: write an untracked `app/y.js`, and `blocked` matches
    `/uncommitted changes/`.
  - `diverged from origin blocks; behind fast-forwards`: push a new commit to origin from a second
    clone. `plan` then gives `sync` matching `/fast-forwarded/` and local `main` equals
    `origin/main`. Make a local commit as well, and `blocked` matches `/diverged/`.

- [ ] **Step 2: Run them.** Run `node --test scripts/test/signoff-merged.test.mjs`. Expected: FAIL,
  because the module is not found.

- [ ] **Step 3: Implement `plan` and `ghPrState`.** Sync runs first: when an `origin` remote exists,
  `git fetch --quiet origin <target>`, then fast-forward with `merge --ff-only` when behind, or block
  when diverged. Do this only when on the target with a clean tree; otherwise block. Reuse archive's
  exclusions (folder dirty, `buildingInSession`, a fleet row in flight, `isArchived`, programs), and
  import from `archive.mjs`/`fleet-core.mjs` rather than copying.
  For each eligible state, the code-in-target test:
  - If `refs/heads/<mf.branch ?? builder/<name>>` exists and isn't the target: `git rev-list
    --count <target>..<branch> -- . ':(exclude)<registry>'` is `0` → `via: 'branch'`.
  - Else if `mf.head` is an ancestor of the target → `via: 'head'`.
  - Else if `mf.pr` is set and `prState` says `MERGED` → `via: 'pr'`.
  - Else left alone, with the count, or `no branch, head or merged PR shows its code in <target>`.

  The merge sha follows signoff §Already merged. Use the PR's `mergeCommit.oid` for `via: 'pr'`.
  Otherwise use the head (or branch tip) when it is on `git rev-list --first-parent <target>`; else
  the first of `git rev-list --first-parent --reverse --ancestry-path <tip>..<target>`. Shorten it
  with `rev-parse --short`. Take `apps` from the manifest's `apps:`.

  `render(cfg, p)` prints a heading line. Then the table `| Feature | Apps | In main via | Walk |`
  (via shown as `merge <sha>`, `built here <sha>` or `PR #<n>`), then `Left alone: <name> (<why>) ·
  …`, then the `sync` line. With no items, it prints `📍 nothing merged waiting on a sign-off`.

- [ ] **Step 4: Run the tests.** Same command. Expected: PASS. Also run `node --test
  'scripts/test/*.test.mjs'`, and every test should pass.

- [ ] **Step 5: Commit.** Commit with `feat(signoff): signoff-merged plan — the features already in
  the target`.

### Task 2: `apply` — sign off and ship each one

**Files:**
- Modify: `scripts/condense.mjs` (export `signoffHuman`; no behaviour change)
- Modify: `scripts/signoff-merged.mjs`
- Test: `scripts/test/signoff-merged.test.mjs`

**Interfaces:**
- Consumes: `plan` and `Item` from Task 1; `signoffHuman(f, a)` and `ship(a)` from
  `condense.mjs`; `openFeature` from `feature-core.mjs`.
- Produces: `apply(root, cfg, names, { name, words, target, prState, fetch })` → `{ ok, lines }`.
  CLI: `signoff-merged.mjs apply <name…> --name "<n>" --words "<w>" [--into <branch>]`. Exit 0 when
  every name succeeded, 1 otherwise, and 2 on usage.

- [ ] **Step 1: Write the failing tests** (same fixture):
  - `apply signs off and ships each feature`: `apply(root, cfg, ['merged-branch', 'here'], { name:
    'Luke', words: 'been using it' })` gives `ok`. Then `docs/features/_archive/merged-branch/SPEC.md`
    contains `> ✅ SHIPPED` and the line `> ✅ SIGNED OFF <date> — <sha> · by Luke: "been using it"`,
    `docs/features/merged-branch` is gone, and `git log --format=%s` has `docs(merged-branch):
    merged-branch signed off` followed by `docs(merged-branch): merged-branch shipped — merged <sha>`.
    The sign-off commit's body contains `batch sign-off (--merged) of 2 merged features`.
  - `over an agent pass the human line replaces the robot one`: after `apply` on `agent`, the archived
    SPEC has no `🤖` line, and the sign-off commit's MANIFEST diff sets `agent-walk: off`.
  - `a name that isn't eligible is refused and the rest go on`: `['unmerged', 'here']` gives `ok:
    false`, the lines include `✗ unmerged — left alone:` and `✓ here — signed off + shipped (merged
    <sha>)`, and `here` is archived.
  - `re-run after a crash finishes the ship`: run `signoffHuman` alone on `here` (simulating a crash
    before the ship). `plan` then lists `here` with `action: 'resume'`, and `apply` ships it without a
    second sign-off commit.
  - `refuses without --name and --words`: returns `ok: false` with a line matching `/--name and
    --words/`, and nothing is committed.
  - `blocked plan → nothing changed`: off the target, the lines match `/runs on main/` and HEAD is
    unchanged.

- [ ] **Step 2: Run them.** Expected: FAIL, because `apply` is not exported.

- [ ] **Step 3: Implement `apply`.**
  - Recompute `plan`. If it is blocked, return that reason with nothing changed.
  - In `plan`, an item whose header already carries a human `✅ SIGNED OFF` at `state: signed-off`,
    with its code in the target, becomes `action: 'resume'`. Add that branch to Task 1's eligibility.
  - For each name, `signoff` items call `signoffHuman(openFeature(dir), a)` with `--set
    walk=<name> <today>`, `state=signed-off`, `hold=none`, `verify=none`, `next=/builder:resume
    --path <rel>` (plus `agent-walk=off` when `walk === 'agent-pass'`), `head: true`, the Global
    Constraints ledger line as `ledger` and `body`, and `commit: 'docs({key}): {feature} signed
    off'`.
  - Every item then runs `ship({ _: [dir], merged: it.sha, into: target })`.
  - When a feature throws, push `✗ <name> — <message>` and continue. A half-done feature stays
    resumable, because both scripts are idempotent.
  - Print `✓ <name> — signed off + shipped (merged <sha>)`, or `✓ <name> — shipped (merged <sha>;
    already signed off)` for a resume.
  - Do not run ship's one-lesson check.

- [ ] **Step 4: Run the tests.** Run `node --test 'scripts/test/*.test.mjs'`. Expected: all pass.

- [ ] **Step 5: Commit.** Commit with `feat(signoff): signoff-merged apply — sign off and ship each
  merged feature`.

### Task 3: The skill, its docs and the preview

**Files:**
- Modify: `skills/signoff/SKILL.md` (Invocation line; a new `## Signing off merged features` section
  before `## The go-ahead`; a Handoff row)
- Modify: `skills/resume/REFERENCE.md` §Flags (a `--merged` row)
- Modify: `skills/help/SKILL.md:44` (mention `--merged`)
- Modify: `preview/stages/3-build-to-ship.json`, `preview/paths.json` (a new stage
  `signoff-merged`)
- Modify: `CHANGELOG.md` (an Unreleased/6.5.0 entry)

- [ ] **Step 1: Write the skill section.** Use plain rules, matching 6.4.2's style. The steps:
  1. Refuse alongside `--path` or `--hold`.
  2. Run `node <builder>/scripts/signoff-merged.mjs plan` and print its output verbatim. If it is
     blocked or empty, say so and stop.
  3. Ask one AskUserQuestion: **Sign off all** (Recommended) · **Not now**. Above it, the
     REFERENCE §Before a picker trio must say that the record carries your name and that the commit
     body says no walk ran. A reply naming features means exactly those.
  4. If the invocation carried no verdict, ask for one in a single open question.
  5. Run `apply <names…> --name "<human>" --words "<verdict verbatim>"` and print its lines.
  6. Print the footer `📍 <n> signed off + shipped — already in <target>; nothing left to do`, plus
     the push and `/builder:tidy` line. There is no numbered footer.

  Add `--merged` to the Invocation line and a Handoff row.

- [ ] **Step 2: Update the docs.** Add the REFERENCE §Flags row: ``| `--merged` | `/builder:signoff`
  only: sign off and ship every feature already in the target — one list, one confirmation, one
  verdict (signoff §Signing off merged features) |``. Add a help-card row, and the CHANGELOG entry
  in the existing style.

- [ ] **Step 3: Add the preview stage.** Create the `signoff-merged` stage (source `skills/signoff/
  SKILL.md §Signing off merged features`): the user types `/builder:signoff --merged been using all
  three`, then the plan table with three `acme-certs` features, the picker, the apply lines and the
  footer. Add it to `paths.json` next to `signoff-already-merged`. Run `node preview/preview.mjs
  --check`, rewrite any other stale signoff stages, then `--stamp` them.

- [ ] **Step 4: Verify.** Run `node --test 'scripts/test/*.test.mjs'`; all should pass. Run `node
  preview/preview.mjs --check`, which should print `✔ all … stages match`. Run `claude plugin
  validate .`, which should pass.

- [ ] **Step 5: Commit.** Commit with `feat(signoff): --merged — sign off every merged feature at
  once`.

### Task 4: Release 6.5.0

- [ ] Follow RELEASING.md: bump `.claude-plugin/plugin.json` to `6.5.0`, turn the CHANGELOG entry into
  `## 6.5.0`, run `claude plugin validate .`, commit `release: builder 6.5.0 — /builder:signoff
  --merged signs off every merged feature at once`, then run `claude plugin tag --push`, the
  release notes and `gh release create`. Afterwards, run `/update-local` and remove merged branches
  and worktrees (the repo-hygiene memory). This task is done only on the owner's go-ahead to release.
