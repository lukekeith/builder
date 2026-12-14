---
name: systematic-debugging
description: Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes
---

# Systematic Debugging

> Adapted from superpowers (MIT — see [LICENSE-THIRD-PARTY.md](../../LICENSE-THIRD-PARTY.md)).
> The project's own commands come from `.claude/builder.md`.

## What it is for

Find the cause of a failure before changing code to make it go away. A fix aimed at a symptom you
haven't explained tends to move the bug, hide it, or add a second one on top of the first; finding the
cause is usually faster than trying fixes until one sticks.

## When it applies

- **Applies:** any test failure, bug, unexpected behaviour, performance problem, build failure or
  integration issue — and most of all when a quick fix looks obvious, when time is short, when a fix
  has already failed, or when you don't fully understand the problem. A simple-looking bug still has
  a cause.
- **Does not apply:** a first failure whose cause the error itself names and you have confirmed — a
  typo, a missing import. That is ordinary test-first work
  ([`test-driven-development`](../test-driven-development/SKILL.md)). Once a fix has failed, this
  skill applies.

## What done looks like

- You can say "X is the cause because Y", with the evidence that shows it.
- A failing test reproduces the bug, and one fix at the cause turns it green.
- The rest of the suite still passes, and the original symptom is gone — checked with a command run
  in this pass ([`verification-before-completion`](../verification-before-completion/SKILL.md)).

## How to find it

1. **Investigate.** Read the error, the warnings and the whole stack trace — line numbers, paths and
   codes often hold the answer. Reproduce it reliably; if you can't, gather more data rather than
   guess. Check what changed: the diff, recent commits, dependencies, config, environment. Where the
   failure crosses components (CI → build → signing, API → service → database), log what enters and
   leaves each boundary and run once to see which layer breaks before looking inside it. When the
   error is deep in a call stack, trace the bad value back to where it came from and fix it there
   ([root-cause-tracing.md](root-cause-tracing.md)).
2. **Compare.** Find similar code that works. When following a reference implementation, read all of
   it, not a skim. List every difference between working and broken, however small, and what each
   depends on — settings, environment, assumptions.
3. **Test one hypothesis.** Write it down: "I think X is the cause because Y". Make the smallest
   change that tests it, one variable at a time. If it was wrong, form a new hypothesis — don't add
   another change on top. If you don't know, say what you don't understand and ask or research.
4. **Fix the cause.** Write the failing test first (a one-off script where there is no test
   framework), then one fix at the cause — no "while I'm here" changes or bundled refactoring — then
   verify.

## The rules that remain

- **One change at a time.** Several changes at once can't tell you which one worked, and the ones
  that didn't stay behind as new bugs.
- **After three failed fixes, question the design, not the last patch.** Count your attempts. Below
  three, go back to step 1 with what the failure taught you. At three, stop fixing: when each fix
  uncovers new shared state or coupling somewhere else, needs a large refactor to work, or causes new
  symptoms elsewhere, the pattern itself is likely wrong. Take that to the human before a fourth fix —
  a subagent reports it as blocked.
- **The human's questions are evidence too.** "Is that not happening?", "will it show us…?", "stop
  guessing", "we're stuck?" mean you are fixing without understanding — go back to step 1.
- **"No root cause" needs proof.** If the investigation shows the cause really is environmental,
  timing-dependent or external, record what you investigated, handle it (a retry, a timeout, a clear
  error message) and add logging for next time. Most "no root cause" findings are investigations that
  stopped early.

## Read more

- [root-cause-tracing.md](root-cause-tracing.md) — tracing a bug back through the call stack to its
  original trigger, and `find-polluter.sh` for finding the test that leaves state behind.
- [defense-in-depth.md](defense-in-depth.md) — validation at several layers once the cause is found.
- [condition-based-waiting.md](condition-based-waiting.md) — replacing arbitrary timeouts with polling
  for the condition (`condition-based-waiting-example.ts` is a full implementation).
