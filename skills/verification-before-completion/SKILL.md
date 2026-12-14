---
name: verification-before-completion
description: Use when about to claim work is complete, fixed, or passing, before committing or creating PRs - requires running verification commands and confirming output before making any success claims; evidence before assertions always
---

# Verification Before Completion

> Adapted from superpowers (MIT — see [LICENSE-THIRD-PARTY.md](../../LICENSE-THIRD-PARTY.md)).
> The project's own commands come from `.claude/builder.md`.

**What it is for.** A report that something works is worth only the evidence behind it. Whoever reads
it — the human, the next agent, the verifier — acts on it as fact, so each such claim rests on a
command run in this pass, with its result quoted.

**When it applies.** Before any claim, in any words or by implication, that something passes, is
fixed or is done — a test run, a build, a bug fix, a finished task or phase, an agent's hand-off — and
before committing, opening a PR or moving on because of it. Not to a plan or a question; a guess about
the state is reported as a guess.

**What done looks like.**
- Each claim names the command that proves it, run in full in this pass after the last change to what
  it checks, and quotes its result — exit code and counts (`34/34 pass`), not "looks good".
- Whatever was not run is called unverified, in those words. Nothing is left to be inferred.

**The rules that remain**
- An earlier run — an earlier message, tree or agent's — is not evidence now; quote it only as a quote,
  saying which run on which tree. A remembered green hides the regression a fresh run would show.
- Check the thing the claim is about, not a neighbour of it. A clean linter is not a passing build;
  passing tests are not the requirements met (re-read them and check each one); changed code is not a
  fixed bug (re-run the original symptom).
- A regression test counts once it has gone red and green: it passes with the fix, fails with the fix
  reverted, and passes again restored. A test that has only ever passed may not catch the bug.
- An agent's "done" is a claim, not evidence. Read its diff and run the check before passing it on —
  the agent may have misread the task or stopped short.
- When the output contradicts the claim, report the actual state with that output. "Should pass" or
  "probably fixed" in place of a run is an unverified claim: run the command, or say it is unverified.

**Read more.** [`test-driven-development`](../test-driven-development/SKILL.md) for the red-green cycle.
