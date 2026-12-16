# `/builder:signoff --merged` — sign off every merged feature at once

## Why

Features whose code is already in the target pile up at `built` — merged by hand, built with `build:
here`, or landed by the fleet with an agent sign-off. The owner has been using them and will put their
name on them, but today each one needs its own `/builder:signoff --path <folder>`. `--merged` signs
off and ships all of them in one sitting.

## Goals

- One command finds every feature that is `built` and already in the target, shows them, takes one
  confirmation and one verdict, and signs off and ships each one.
- The record is the same as a single sign-off on an already-merged feature: the `✅ SIGNED OFF` line in
  the owner's words, then `✅ SHIPPED — merged <sha>`, then the folder in the archive.

## Non-goals

- PROBLEMS, PARTIAL, re-signs, the build go-ahead and `--hold`. `--merged` records PASS only, and
  `--hold` is refused alongside it, because a merged feature has no PR left to hold.
- Features in a fleet worktree (the fleet lands those) and programs.
- Pushing. As with today's already-merged path, the push stays the owner's.

## Anti-goals

- **A sign-off an agent could start.** `--merged` lives in the signoff skill, which keeps
  `disable-model-invocation`. It is not added to `/builder:archive`, which agents can run.
- **A record that claims more than happened.** No walk script is printed, and the walk-readiness gate
  and the per-app PARTIAL check do not run. Each feature's commit body and ledger line say that: `batch
  sign-off (--merged) of <n> merged features — no walk run; walk readiness and per-app coverage not
  checked`.
- **Signing off code that isn't in the target.** Eligibility uses signoff's own §Already merged test,
  not archive's weaker "the folder is on the target" check.

## Approaches

1. **A script that lists, then applies (picked).** `scripts/signoff-merged.mjs plan|apply`, shaped
   like `archive.mjs`. It is mechanical and cheap, copies a pattern the repo already uses, and gives a
   single list to confirm.
2. A loop the model runs over list-features in the skill. Rejected: many turns per feature and more
   room for a step to drift.
3. An option in `/builder:archive`. Rejected: archive can be invoked by an agent, so a sign-off there
   could be forged.

## Design

**Invocation:** `/builder:signoff --merged [<verdict in your own words>]`. Refused with `--path` or
`--hold`. If the verdict is missing, it is asked for once, after the confirmation.

**Eligible:** a registry folder with a `MANIFEST.md` at `state: built`, with `walk: none` or
`walk: agent-pass …`, not a program, folder clean, not running in the fleet or in a session (archive
already has these exclusions). Its code must be in the target by signoff §Already merged: `git log
<target>..<branch> -- . ':(exclude)<registry>'` prints nothing (for a missing branch, the manifest's
`head` is an ancestor of the target), or the manifest's `pr:` reads `MERGED`. The merge sha is
resolved the way that section says.

**Preconditions** (any failure stops the run and nothing is written): the current branch is the
target (`merge_into`, default `base_branch`); the working tree is clean; `git fetch` has run and the
local target is fast-forwarded to `origin/<target>`. A target that has diverged from origin stops
the run.

**`plan`** prints one markdown table: feature · apps · in target via (sha or PR #) · walk (`none` /
`agent-pass`). Below it, a `Left alone:` line names `built` features that are not in the target,
each with the reason. No rows → `📍 nothing merged waiting on a sign-off` and stop.

**One confirmation** (AskUserQuestion): **Sign off all** (Recommended) · **Not now**. A reply that
names features signs off exactly those.

**`apply <names…> --name <n> --words "<verdict>"`**, per feature in order:
`condense.mjs --signoff human …` (the same keys as a single PASS, with `agent-walk=off` over an agent
pass), then `condense.mjs --ship --merged <sha>`. That is two commits per feature, from the existing
scripts. If one feature fails, it is reported and the rest carry on. Re-running finishes whatever is
missing, because both scripts are already idempotent. Output is one `✓`/`✗` line per feature.

**Footer:** `📍 <n> signed off + shipped — already in <target>; nothing left to do`, plus the line
naming the push and `/builder:tidy`. There is no numbered footer.

## Left to the builder (my calls)

- Whether eligibility reuses `archive.mjs`'s exclusion helpers or the §Already merged test moves into
  a shared module.
- Ship's one-lesson check is skipped in the batch, with one line saying so.
- Docs: REFERENCE §Flags, the help card, the preview stages (`node preview/preview.mjs --check` /
  `--stamp`), CHANGELOG, and a minor release (6.5.0).
- Tests: `scripts/test/signoff-merged.test.mjs` on fixture repos covering eligible, not-in-target,
  agent-pass, PR-merged, wrong-branch, diverged, and one feature failing mid-batch.
