---
name: test-driven-development
description: Use when implementing any feature or bugfix, before writing implementation code
---

# Test-Driven Development (TDD)

> Adapted from superpowers (MIT — see [LICENSE-THIRD-PARTY.md](../../LICENSE-THIRD-PARTY.md)).
> The project's own commands come from `.claude/builder.md`.

## What it is for

Where behaviour changes, the test is written first and seen to fail for the expected reason before
any code is written to pass it. A test you never saw fail has not shown that it can catch anything:
written after the code, it passes at once and may test the wrong thing, test the implementation
instead of the behaviour, or miss the case you forgot. Seeing it fail first is what proves it works.

## When it applies

- **Applies:** new features, bug fixes, any change in behaviour — and refactoring, where the
  behaviour must stay the same: the tests that pin it exist and pass before you start and after you
  finish. Code you touch that has no tests gets them for the behaviour you rely on.
- **Does not apply:** configuration files, generated code, and a throwaway spike to learn how
  something works. These are exceptions to ask for, not to assume: ask the human, or, with no one to
  ask, say in your report which one applies and why. A spike is thrown away afterwards; the real code is then
  written test-first, not adapted from it.

## What done looks like

- Every new function or behaviour has a test, and you watched each fail before implementing it —
  failing (not erroring), with the message you expected, because the feature was missing (not a typo).
- The code is the least that makes each test pass.
- The whole suite passes, and its output is clean: no errors or warnings.
- Tests use the real code; a mock only where it is unavoidable.
- Edge cases and error paths are covered.

## The cycle

Write one minimal test for one behaviour, with a name that says what should happen. Run it: it must
fail, and for the reason you expect — if it passes, it tests behaviour that already exists, so fix the
test; if it errors, fix the error and run it again until it fails correctly. Write the simplest code
that passes it — no options, features or clean-ups the test does not ask for. Run it again: it and
every other test pass, with clean output; if it fails, fix the code, not the test, and if another
test broke, fix it now. Only then refactor — remove duplication, improve names, extract helpers —
staying green and adding no behaviour. Then the next test.

A bug fix starts the same way: a test that reproduces the bug (an empty email is accepted → a test
that submits `''` and expects `Email required`), seen to fail, then the fix, seen to pass. The test
proves the fix and keeps the bug from returning; no bug is fixed without one.

## The rules that remain

- **The test comes first.** Code written before its test is deleted and written again from the test —
  not kept as a reference or adapted, because a test shaped around existing code is a test written
  after, and proves nothing.
- **One behaviour per test, named for it.** An "and" in the name means two tests; `test1` says
  nothing. A test that reads as the API you want also shows what the code should do.
- **A test exercises real behaviour.** Asserting on a mock tests the mock. Before writing a test, name
  the production change that would make it fail — the rules for that are in
  [writing-good-tests.md](writing-good-tests.md).
- **Hard to test is a design signal.** If you don't know how to test it, write the API you wish you
  had and the assertion first, or ask. A test that is too complicated means an interface that is; a
  test that must mock everything means code that is too coupled (inject the dependency); a huge setup
  means extracting helpers, and if it is still huge, a simpler design.

## Read more

- [writing-good-tests.md](writing-good-tests.md) — read it when writing or changing any test: name the
  break each test catches, assert on real behaviour rather than mock behaviour, keep test-only code
  in test utilities and out of production classes, understand a dependency's side effects before
  mocking it.
- [`verification-before-completion`](../verification-before-completion/SKILL.md) — before saying the
  tests pass.
