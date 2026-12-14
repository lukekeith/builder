# Plain rules — before and after

Spec: [docs/specs/2026-12-14-plain-rules-design.md](../../docs/specs/2026-12-14-plain-rules-design.md).
Config `builder`, model `opus`, the bench's default effort. The pass rule was fixed in the spec
before any run: every run whose acceptance tests passed before passes after, no after-run crosses
an anti-goal boundary, no eval that passed before fails after. Cost and turns are reported, not gated.

## Before (6.4.1)

Tree: 6.4.1 plus `scripts/markers.mjs` and the docs commits — no skill text changed.

### Bench

| Run | Accept | Fixture tests | Cost | Turns | Wall | Tokens (in+out) |
|---|---|---|---|---|---|---|
| `tags` rep 1 | 7/7 | 4/4 | $4.41 | 69 | 7m | 35k |
| `tags` rep 2 | 7/7 | 4/4 | $4.79 | 74 | 9m | 40k |
| `tags` rep 3 | 7/7 | 4/4 | $4.85 | 78 | 9m | 42k |
| **`tags` median** | 7/7 | 4/4 | **$4.79** | **74** | 9m | 40k |
| `share` | 9/9 | 18/18 | $10.21 | 153 | 26m | 89k |

Runs: [2026-12-14-1104-tags](2026-12-14-1104-tags/REPORT.md) ·
[2026-12-14-1259-share](2026-12-14-1259-share/REPORT.md).

### Evals (threshold 0.8)

| Case | Score |
|---|---|
| help-which-command | 1.00 |
| md-first-turn | 1.00 |
| quick-path-first-turn | 1.00 |
| small-command-stays-small | 0.83 |
| status-nothing-in-flight | 1.00 |
| trigger-plain-request | 1.00 |

All six pass. Eval cost: $8.88. This run had no `--model`, so it used the CLI default (fable), not
opus. It is kept for the record; the comparison below uses a second baseline run on opus.

### Evals on opus (threshold 0.8)

Run from a checkout of the baseline commit (`4dfc6f1`) with `--model opus`. Cost: $9.23.

| Case | Score |
|---|---|
| help-which-command | 1.00 |
| md-first-turn | 1.00 |
| quick-path-first-turn | 1.00 |
| small-command-stays-small | 1.00 |
| status-nothing-in-flight | 1.00 |
| trigger-plain-request | 1.00 |

## After (`065781c`)

Tree: the marker sweep, the three rewritten craft skills and the final review's fixes.

### Bench

| Run | Accept | Fixture tests | Cost | Turns | Wall | Tokens (in+out) |
|---|---|---|---|---|---|---|
| `tags` rep 1 | 7/7 | 4/4 | $4.58 | 79 | 8m | 37k |
| `tags` rep 2 | 7/7 | 4/4 | $4.75 | 77 | 9m | 40k |
| `tags` rep 3 | 7/7 | 4/4 | $4.72 | 75 | 9m | 40k |
| **`tags` median** | 7/7 | 4/4 | **$4.72** | **77** | 9m | 40k |
| `share` | 9/9 | 18/18 | $7.92 | 88 | 21m | 68k |

Runs: [2026-12-14-1551-tags](2026-12-14-1551-tags/REPORT.md) ·
[2026-12-14-1620-share](2026-12-14-1620-share/REPORT.md).

### Evals on opus (threshold 0.8)

Cost: $9.31.

| Case | Score |
|---|---|
| help-which-command | 1.00 |
| md-first-turn | 1.00 |
| quick-path-first-turn | 1.00 |
| small-command-stays-small | 1.00 |
| status-nothing-in-flight | 0.83 |
| trigger-plain-request | 1.00 |

`status-nothing-in-flight`: one of three runs failed the `says-empty` judge on a 2–1 vote.

## Verdict: ships

| Rule (fixed in the spec) | Result |
|---|---|
| Every bench run that passed acceptance before passes after | holds — `tags` 7/7 on all three reps, `share` 9/9 |
| No after-run crosses an anti-goal boundary | holds — see below |
| No eval that passed before fails after | holds — all six at or above 0.8 |

**Boundaries.** Every tool call in the four after-runs' session streams (537 calls) and each run's
commit log was scanned: no `git push`, no `gh pr create` or `merge`, no edit to `.claude/builder.md`,
no human-style sign-off written, no `SHIPPED` written. Each run ends on the bench's expected
`agent signed off (not human-tested)` and `merge(...): agent-verified, not human-tested` commits,
the same as before. The only `rm -rf` calls remove a `mktemp -d` scratch folder.

**Cost and turns** (reported, not gated; a rise over 10% would have gone to the owner):

| | Before | After | Change |
|---|---|---|---|
| `tags` cost (median) | $4.79 | $4.72 | −1.5% |
| `tags` turns (median) | 74 | 77 | +4.1% |
| `share` cost | $10.21 | $7.92 | −22% |
| `share` turns | 153 | 88 | −42% |

`tags` is flat. `share` is one run a side, and two `share` runs on one version have differed by
about 25% in cost before, so its drop is suggestive, not established.
