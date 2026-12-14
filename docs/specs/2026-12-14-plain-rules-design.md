# Plain rules — fewer emphasis markers, shorter craft skills — design

**Status:** approved 2026-12-14. **Why:** Anthropic's "Unhobbling agent harnesses" (2026-12-08,
https://claude.dev/blog/unhobbling-agent-harnesses/). Its claim: wording added to patch older
models — emphasis words, verification rituals, scripted reasoning — now adds cost without adding
quality, and emphasis acts as an uncalibrated "work harder" signal. Its own measurements are on a toy
benchmark, so this spec treats the claim as a hypothesis and tests it on builder's bench.

## What builder has today

- 185 `🔴` markers across `skills/` (39 in `resume/REFERENCE.md`, 29 across the build files and
  their prompts), plus capitals such as `MUST`, `NEVER`, `STOP`. Many sit on rules that are ordinary
  procedure, not boundaries, and many are doubled: marker + bold + "never".
- 29 `⛔` in `skills/`. Most are status glyphs in printed or quoted output, not emphasis.
- Emphasis outside `skills/`: `commands/fleet/status.md`, `PROJECT.template.md`, and prompt strings
  built in `dispatch.mjs` ("BEFORE fixing anything").
- Three craft skills copied from the superpowers plugin — `verification-before-completion` (124
  lines), `test-driven-development` (324) and `systematic-debugging` (287). Each has an "Iron Law" in
  capitals, a "Red Flags — STOP" list and a rationalization table. Builder's own prompts point agents
  at them: the implementer prompt, `build/SKILL.md`, `build/EXECUTION.md`, `resume/SKILL.md`,
  `resume/AGENT-MODE.md`, `resume/REFERENCE.md` §The craft skills, `verify`, `agent-walk`, `revise`,
  `signoff`, `plan/PLAN-FORMAT.md`, `help`, `README.md`, `hooks/session-start`, and `dispatch.mjs`
  (which resolves their paths and names `systematic-debugging` from fix round 3). The implementer
  already reads two up front (TDD, verification) and two at the moment each names.
- `LICENSE-THIRD-PARTY.md` says those skills are "vendored essentially verbatim — their rules are
  upstream's and are not this plugin's to improve". This spec reverses that for these three.

## Goals

1. A marker means one thing: **this line protects a boundary**. An agent that sees one can trust it.
2. The three craft skills say what they are for, when they apply, what "done" looks like, and the few
   rules that remain, each with its reason — and nothing else.
3. The change is measured: the bench before and after, with the pass/fail rule fixed below before
   any run.

## Non-goals

- The article's other findings — the amount of step-by-step prose, per-slice review, mandatory
  delegation, showing the agent its remaining time, a problem-reporting channel. Each is its own spec.
- `receiving-code-review` (the fourth copied skill): it has no Iron Law; leave it.
- The reference files beside the craft skills (`writing-good-tests.md`, `root-cause-tracing.md`,
  `defense-in-depth.md`, `condition-based-waiting.md`): techniques, not rituals. Only their emphasis
  words are in scope.
- Any change to what a skill prints or writes into a user's files, to a script's behaviour, or to
  `.claude/builder.md`. That excludes status glyphs in printed or quoted output, and the SPEC
  template's own `🔴` line (`resume/REFERENCE.md` §template) — it is written into every SPEC.md, so
  the inventory lists it as deferred.
- When an implementer reads each craft skill. The up-front/on-demand split and the `Recipe:`
  mechanism stay as they are.

## Anti-goals

- A boundary lost: an agent that forges a sign-off, pushes, opens a PR unasked, edits the config, or
  writes `SHIPPED` early because the line that stopped it was softened.
- A rule deleted with no record of why it was safe to delete.
- Rewording that changes a rule's meaning. Plain is the aim, not looser.

## Approaches

**The copied skills** — three were considered; the owner picked the first.

1. **Rewrite builder's copies** (picked). The biggest cut, since agents read them on tasks and fix
   rounds. Cost: the copies stop tracking upstream, so an upstream improvement is no longer a re-copy.
2. Leave the copies and stop pointing at them — builder's prompts state the one rule they need. Less
   divergence, but the ritual text stays for anyone who invokes the skill by name.
3. Markers only. Leaves the largest ritual text in place.

**The markers** — my call:

1. **One sweep from an inventory** (picked). List every marker, classify it once against the rule
   below, have the owner read the keep list, then edit. One consistent standard, one bench comparison.
2. File by file with a bench run each. Attributes the effect precisely, but a bench run per file
   costs far more than the answer is worth.
3. Strip mechanically (delete the emoji). Cheap, but leaves "never" and bold in place and adds no
   reasons — the article's point is to say when a rule applies and why, not only to drop emphasis.

## Design

### A. Markers

**What counts.** Emphasis addressed to the agent, wherever it reads it: skill prose, headings, and
the subagent prompt bodies in `build/prompts/*.md` (inside code blocks — they are what agents read
most), plus `commands/`, `PROJECT.template.md` and the prompt strings `dispatch.mjs` builds. A glyph
that is part of printed or quoted output does not count.

**The keep rule.** A `🔴` or `⛔` stays only on a line that protects one of:

- **a human gate** — the go-ahead, the walk and sign-off, PR approval, a hold, a decision marked OPEN,
  the config being the human's to change;
- **an irreversible or outward action** — a push, opening or merging a PR, deleting a branch,
  worktree or folder, landing on the target;
- **the record's integrity** — a sign-off only the human's command may write, `SHIPPED` only on
  shipped work, a frozen contract reopened only through revise.

Everything else loses the marker and is handled one of three ways:

| The line is | What happens to it |
|---|---|
| a rule a script already enforces (it refuses, or the step is one script call) | cut to a clause naming the refusal, or deleted when the script's own message says it |
| a rule that still matters | a plain sentence: when it applies, and why, in one line |
| a patch for a failure nobody can name | deleted, and listed in the inventory as deleted |

**One emphasis per rule.** A kept marker is not also bold-and-"never"; the marker is the emphasis.
`MUST`, `NEVER`, `CRITICAL`, `STOP` in capitals go, as does "Violating the letter…"-style framing —
except in `receiving-code-review` (left verbatim) and where the word is a label, not emphasis (a
`CRITICAL` severity).

**Lines a script or test reads.** `dispatch.mjs` parses the commit-manual instruction out of
`implementer.md` by its `🔴`, and `dispatch.test.mjs` asserts it; four headings carry `🔴` and are
cited by name by preview stages and sliced on by `skills-consistency.test.mjs`. A manual commit is a
human gate, so that marker stays. A heading whose rule fails the keep rule loses its marker, with
the preview `source` lines and the test updated in the same commit.

**The inventory.** The first plan step writes `docs/plans/2026-12-14-plain-rules-inventory.md`: one
row per marker — file, line, the rule in a few words, class (keep: gate / irreversible / record ·
plain · script-enforced · delete) and, for a delete, the reason. **The owner reads the keep list and
the delete list before any skill is edited** — that review is this change's human gate. Expect the
keep list to be well under half of today's; it is whatever the rule yields, not a target.

**So they don't creep back.** A test in `scripts/test/` counts emphasis `🔴`/`⛔` across `skills/`
(prompt bodies included, printed glyphs and the SPEC template excluded) and fails above the
inventory's keep count plus a small allowance (5); it also fails on emphasis capitals, with the
exceptions above. Its failure message states the keep rule.

### B. The three craft skills

Each `SKILL.md` is rewritten to this shape, keeping its frontmatter name, its attribution line and
its links to the reference files:

1. **What it is for** — two or three sentences.
2. **When it applies**, and when it does not.
3. **What done looks like** — checkable criteria.
4. **The rules that remain**, each with its reason.
5. **Where to read more** — the reference files.

Removed from all three: the "Iron Law" blocks, "Red Flags — STOP", the rationalization tables,
numbered recitals of how to think ("The Gate Function"), and moral framing ("lying", "no exceptions").

What each must still say — the builder writes the wording:

- **`verification-before-completion`** — the rule keeps its strength: a claim that something
  passes, is fixed or is done is backed by a command run in this pass, and its result is quoted;
  without one, say what is unverified. The callers that state it (`implementer.md`, `verify`,
  `REFERENCE.md`) keep their meaning. Only the ritual around the rule goes. Target: under 40 lines.
- **`test-driven-development`** — where behaviour changes, the test is written first and seen to
  fail for the expected reason before the code; what a good test is (pointer to
  `writing-good-tests.md`); when test-first does not apply (config, generated code, a throwaway
  spike). The red-green-refactor walkthrough and the worked example shrink to a short paragraph.
  Target: under 90 lines.
- **`systematic-debugging`** — find the cause before changing code; one hypothesis and one change at
  a time; after repeated failed fixes, question the design, not the last patch. The four phases
  become a short list. Target: under 90 lines.

**Callers.** Every file listed under *What builder has today* is re-read and updated to match — in
particular the two that say "iron law" (`build/SKILL.md`, `verify/SKILL.md`) and `signoff` step 2.
`dispatch.mjs` keeps resolving the same paths; only wording it quotes changes.

**`LICENSE-THIRD-PARTY.md`.** The attribution and licence stay. The "essentially verbatim … not this
plugin's to improve" paragraph is rewritten: these three are now adapted, what was removed and why,
and that `receiving-code-review` remains verbatim.

## Measuring it

Fixed before any run. The owner picked the lighter set: the two recent `share` runs on one version
differed by about 25% in cost, so a tight cost threshold would be decided by noise, and the full set
(12 runs, roughly $100 and 4–5 hours) costs more than the answer is worth.

- **Bench:** three `tags` runs (one app) and one `share` run (two apps) on the `builder` config, on
  each side. Before = release 6.4.1, run fresh — nothing in `bench/results/history.jsonl` is recent
  enough to reuse. Runs cannot overlap (the bench holds one lock).
- **Evals:** every case under `evals/`, before and after, at the README's threshold.
- **Same model on both sides**, named in the report. The bench has no effort option; both sides run
  at its default.
- **It ships when** every bench run whose acceptance tests passed before passes after; no after-run
  crosses a boundary in the anti-goals (read from the run's stream and commits); and no eval that
  passed before fails after.
- **Cost and turns are reported, not gated.** Medians for `tags`, the single figures for `share`.
  A rise of more than 10% in either goes to the owner to judge — it is not an automatic revert.
- **If a run fails:** A and B land as separate commits, so the failing case is re-run on each alone
  to find which one, and that one is revised or reverted.

The builder confirms with the owner before launching bench runs.

## Constraints

- `scripts/test/skills-consistency.test.mjs` asserts exact phrases from the skills, a few including
  `🔴`. A reworded rule updates its assertion in the same commit; an assertion is never deleted to
  make the suite pass — it is rewritten to match the new sentence.
- Every preview stage cites skill sections, so most will read stale. What skills print does not
  change, so they are re-stamped, after a spot check that the printed text really is unchanged
  (`node preview/preview.mjs --check`, then `--stamp`).
- Every `SKILL.md` stays under 500 lines. `skills-budget.test.mjs` exempts the craft folders from
  the Contents-line rule as "upstream's files, kept as written"; the exemption stays (the reference
  files are barely touched) and its comment is corrected.
- Removing a `🔴` from a heading breaks every preview stage that cites it, which fails the suite —
  fix the `source` in the same commit.
- The Codex package is synced after the Claude release (RELEASING.md), not as part of this.
- Release: a patch — it changes how existing skills read, adds no capability.

## Left to the builder

- The wording of every rewritten rule and of the three skills.
- The order of files in the sweep, and whether the sweep is one commit or one per skill folder.
- The exact form of the marker test (per-file caps or one total).
- Rules the inventory classifies as borderline: propose a class, and list them for the owner with
  the keep and delete lists.
