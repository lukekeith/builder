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

All six pass. Eval cost: $8.88.
