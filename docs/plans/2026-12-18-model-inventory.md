# Model inventory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The build hands each implementer task to the cheapest model the inventory trusts for that
kind of work and whose brief detail the task meets — Codex included — and learns trust for added
models from review results.

**Architecture:** A new `scripts/models.mjs` owns the user-level inventory (`models.json`), the
seed, the pick, detail and kind detection, versions and trust recompute. `dispatch.mjs`'s
implementer asks it for the model instead of `modelFor`; a Codex pick prints a shell call to a new
`scripts/codex-run.mjs` wrapper instead of an Agent call. `dispatch.mjs close` appends one history
line per reviewed task. A `/builder:models` skill shows and edits the inventory.

**Departs from the spec in one place:** the spec puts the history hook in `advance.mjs`; this plan
puts it in `dispatch.mjs close`, which is where a task's completion is already recorded and where the
task's model, rounds and findings file are all known. Same behavior, no second place to keep in step.

**Tech Stack:** Node ≥ 20 ESM, `node:test`, no dependencies (as the rest of `scripts/`).

**Spec:** `docs/specs/2026-12-18-model-inventory-design.md`

## Global Constraints

- With no `models.json` and no `executors:` key, every dispatch is byte-for-byte what it is today:
  `scripts/test/dispatch.test.mjs` passes unchanged.
- The inventory and history live in `<CLAUDE_CONFIG_DIR or ~/.claude>/builder/` — `models.json`,
  `model-history.jsonl` — never in the repo. Tests set `CLAUDE_CONFIG_DIR` to a temp dir.
- Kinds: `mechanical`, `implementation`, `ui`, `debugging`. Trust: `trusted`, `probation`,
  `untrusted`. Detail: `L1`, `L2`, `L3`. Reference model id: `opus`.
- Seeded models: `haiku` (cost 1), `sonnet` (cost 2), `opus` (cost 3), all `executor: claude`.
- Only the inventory routes implementers and fix rounds. Reviews, re-reviews, phase/final reviews,
  the walk and the final-fix wave keep `modelFor` unchanged and are never given a non-Claude model.
- Codex runs only when the repo's `.claude/builder.md` has `executors: codex` (list form allowed:
  `executors: [claude, codex]`). Default `[claude]`.
- Only entries without `seeded: true` move by evidence; the reference model is never demoted.
- Trust window: the last 10 history lines for (model id+version, kind). Promote `probation` →
  `trusted` at ≥ 8/10 first-round passes (proposed, applied on confirm). Demote one level when the
  window holds ≥ 5 lines and first-round passes < 50%, or on any `final-critical` line (applied at
  once).
- A new version starts one level below its predecessor per kind; detail copied unchanged.
- Minor release (6.6.0). Preview stages re-stamped where dispatch or plan output changes.

## Review Focus

1. **A hand-edited `models.json` that is malformed or names an unknown kind/trust** — dispatch must
   refuse with the file path and the bad key, never fall back silently (a silent fallback could send
   work to the wrong model). Test in Task 1.
2. **A repo that hasn't opted in while the inventory trusts Codex** — Codex is never picked, and the
   skip reason says `codex: not allowed in this repo`. Test in Task 2.
3. **Two fleet features running Codex at once** — each resume uses the session id recorded in its own
   feature's dispatch state, never `codex exec resume --last`. Test in Task 3.
4. **A resumed fix round whose model was removed from the inventory** — rounds 1–3 still name the
   model that ran (it is in dispatch state); round 4 escalates from it by cost order without
   throwing. Test in Task 2.
5. **A truncated or foreign line in `model-history.jsonl`** (a fleet process killed mid-write) — the
   recompute skips it and says how many it skipped. Test in Task 4.

---

### Task 1: The inventory — seed, load, pick, kind, detail, versions

**Files:**
- Create: `scripts/models.mjs`
- Test: `scripts/test/models.test.mjs`

**Interfaces:**
- Produces:
  - `modelsDir(): string` — `<CLAUDE_CONFIG_DIR || ~/.claude>/builder`.
  - `SEED: Inventory` — `{ version: 1, models: Entry[] }`.
  - `Entry = { id, version, executor: 'claude'|'codex', cost: number, seeded?: true, predecessor?: string, trust: {[kind]: Trust}, detail: {[kind]: 'L1'|'L2'|'L3'} }`
  - `loadInventory(dir = modelsDir()): Inventory` — the file, else `SEED` (not written); throws
    `models.json: <what> — <path>` on bad JSON, unknown kind, trust or detail, or a duplicate id.
  - `saveInventory(inv, dir = modelsDir()): void` — atomic write, creates the dir.
  - `kindOf(block: string, round = 0): Kind` — `round >= 3` → `debugging`; else the block's
    `Work:` line; else `tiny` on `Recipe:` → `mechanical`; else `implementation`.
  - `detailOf(block: string): 'L1'|'L2'|'L3'` — `L3` when it has a non-empty `**Logic:**` and a
    non-empty `**Pattern:**`; `L2` with a non-empty Pattern; else `L1`.
  - `pick({ inv, kind, detail, executors, models = 'default', ran = null, round = 0 }): { id, executor, why, skipped: string[] }`
  - `addVersion(inv, { id, version, executor, cost, predecessor? }): Inventory` — without a
    predecessor every kind is `untrusted` at `L3`.

The seed (the values that reproduce `modelFor`):

| id | cost | mechanical | implementation | ui | debugging |
|---|---|---|---|---|---|
| haiku | 1 | trusted | untrusted | untrusted | untrusted |
| sonnet | 2 | trusted | trusted | trusted | trusted |
| opus | 3 | trusted | trusted | trusted | trusted |

All detail `L1`; all `seeded: true`; `version` = the concrete id (`claude-haiku-5-5`,
`claude-sonnet-5-5`, `claude-opus-5-5`).

The pick algorithm (the part the signature does not determine):

```
candidates = inv.models where executor ∈ executors, sorted by cost
if round ∈ 1..3 and ran: return ran                       // resume the same agent
if round ≥ 4: floor = cost of ran (or of the default pick); kind = 'debugging';
              return the cheapest candidate with cost > floor trusted for debugging, else 'opus'
if models === 'economy': return the cheapest claude candidate (ignores trust)
if models === 'strong' and kind ≠ 'mechanical': return 'opus'
return the first candidate whose trust[kind] ∈ {trusted, probation} and whose detail[kind] ≤ detail
every candidate passed over adds a reason to skipped: "<id>: <trust> for <kind>" |
  "<id>: needs <Ln>, block is <Lm>" | "<id>: not allowed in this repo"
```

- [ ] **Step 1: Write the failing tests** in `scripts/test/models.test.mjs`:

```js
test('the seed reproduces modelFor for every implementer case', () => {
  const cases = [[{}, 'sonnet'], [{ tiny: true }, 'haiku'], [{ round: 4 }, 'opus'], [{ tiny: true, round: 4 }, 'sonnet'],
    [{ models: 'economy' }, 'haiku'], [{ models: 'economy', round: 4 }, 'sonnet'], [{ models: 'strong' }, 'opus'],
    [{ models: 'strong', tiny: true }, 'haiku'], [{ models: 'strong', round: 4 }, 'opus']]
  for (const [o, want] of cases) {
    const kind = o.tiny ? 'mechanical' : 'implementation'
    const ran = o.round >= 4 ? modelFor({ kind: 'implementer', tiny: o.tiny, models: o.models }) : null
    assert.equal(pick({ inv: SEED, kind, detail: 'L1', executors: ['claude'], models: o.models, round: o.round ?? 0, ran }).id, want, JSON.stringify(o))
    assert.equal(modelFor({ kind: 'implementer', ...o }), want)
  }
})
test('a trusted codex entry wins when allowed and the block is detailed enough', /* codex cost 0, trusted implementation at L2:
  executors ['claude','codex'] + detail 'L2' → id 'codex-x'; detail 'L1' → 'sonnet', skipped includes 'codex-x: needs L2, block is L1' */)
test('probation is picked; untrusted is skipped with its reason')
test('kindOf: Work line, tiny, default, and round 3 is debugging')
test('detailOf: L1 for a plain block, L2 with Pattern, L3 with Pattern and Logic')
test('addVersion inherits one level down; without a predecessor everything is untrusted at L3')
test('loadInventory: missing file → SEED; bad JSON, unknown kind, unknown trust, duplicate id → throws naming models.json and the key') // Review Focus 1
```

- [ ] **Step 2: Run** `node --test scripts/test/models.test.mjs` — Expected: FAIL, `Cannot find module '../models.mjs'`.
- [ ] **Step 3: Implement `scripts/models.mjs`** with the Interfaces above. Import `modelFor` is test-only; `models.mjs` must not import `dispatch.mjs` (dispatch imports it).
- [ ] **Step 4: Run** `node --test scripts/test/models.test.mjs` — Expected: all pass.
- [ ] **Step 5: Commit** — `feat(models): the inventory — seed, pick, kind, detail, versions`

### Task 2: Dispatch picks from the inventory

**Files:**
- Modify: `scripts/dispatch.mjs` (`implementer`, `emit`, `next` `--after-implement`)
- Modify: `scripts/config.mjs` (new `executors` key)
- Test: `scripts/test/dispatch-models.test.mjs` (new; `dispatch.test.mjs` stays unchanged)

**Interfaces:**
- Consumes: Task 1's `loadInventory`, `pick`, `kindOf`, `detailOf`.
- Produces:
  - `cfg.executors: string[]` — `['claude']` by default; `executors: codex` → `['claude','codex']`.
  - Dispatch state per task: `rec.model` (entry id, as today) and `rec.executor`.
  - Render field `executor`. For `codex`, `emit` prints in place of the Agent line:
    `Shell call — run in the background, then read the report: node <builder>/scripts/codex-run.mjs <folder> --task N [--round R] · model: <id> (<why>)`
  - The dispatch line's `why` lists skipped reasons after the pick: `default — skipped: codex-x: needs L3, block is L2`.
  - `next --after-implement N`: when `rec.model` is not a seeded entry, render the task review
    whatever the `review` lever says.

- [ ] **Step 1: Write the failing tests** on the `leanRepo` fixture with `CLAUDE_CONFIG_DIR` set to a temp dir:
  - `no models.json, no executors: the implementer line is today's` (`model: sonnet (default)`).
  - `a trusted codex entry and executors: codex → a Shell call line naming codex-run.mjs and the task`.
  - `a trusted codex entry without executors: codex → sonnet, why says codex-x: not allowed in this repo` (Review Focus 2).
  - `a codex-built task under review=end still gets its task review from next --after-implement`.
  - `round 2 after a codex task names codex again; round 4 escalates to the next trusted for debugging`.
  - `a round 2 whose model was removed from models.json still names it; round 4 escalates without throwing` (Review Focus 4).
  - `--model still only raises, measured in cost order`.
- [ ] **Step 2: Run** `node --test scripts/test/dispatch-models.test.mjs` — Expected: FAIL on the codex and review cases.
- [ ] **Step 3: Implement.** In `implementer`, replace the `modelFor`/`tierUp` block with one `pick(...)` call (`ran` = `rec.model`, `round`), keep `raiseOnly` but compare by inventory cost; set `rec.executor`. Keep `modelFor` exported and untouched for the other kinds.
- [ ] **Step 4: Run** `node --test scripts/test/dispatch-models.test.mjs scripts/test/dispatch.test.mjs` — Expected: all pass, `dispatch.test.mjs` with no edits.
- [ ] **Step 5: Commit** — `feat(dispatch): implementers go to the cheapest model the inventory trusts`

### Task 3: The Codex runner

**Files:**
- Create: `scripts/codex-run.mjs`
- Test: `scripts/test/codex-run.test.mjs`

**Interfaces:**
- Consumes: the dispatch file and state Task 2 writes (`dispatch-implementer-task-N[-round-R].md`, `rec.model`).
- Produces: `node codex-run.mjs <folder> --task N [--round R]`:
  - round 0 / ≥ 4: `codex exec --json -C <root> -m <id> -s workspace-write -o <ws>/task-N-codex-last.md -` with the dispatch file on stdin; the session id from the JSON event stream (the first event carrying one) is saved as `rec.codexSession`.
  - rounds 1–3: `codex exec resume <rec.codexSession> -` (never `--last`).
  - Exit 0 and prints `codex: done — report <path>` when the task's report file grew; exit 2 with `codex: no report — re-dispatch with --exclude codex` otherwise; exit 3 with `codex: not installed` when `codex` is not on PATH.
- `dispatch.mjs implementer --exclude <executor>` drops that executor from the pick (the fallback), and the why says `codex excluded: <reason>`.

- [ ] **Step 1: Write the failing tests** with a fake `codex` script first on PATH that records its argv and stdin to a file, prints a JSON event with a session id, and appends to the report file (or not, per test):
  - `round 0 runs codex exec with the dispatch file, records the session`.
  - `round 2 resumes by the recorded id`.
  - `two features' runs keep separate sessions` (Review Focus 3).
  - `no report → exit 2`; `no codex on PATH → exit 3`.
  - `dispatch --exclude codex picks the next model with the reason`.
- [ ] **Step 2: Run** `node --test scripts/test/codex-run.test.mjs` — Expected: FAIL, module missing.
- [ ] **Step 3: Implement** with `spawnSync`; parse stdout lines as JSON, ignoring non-JSON lines.
- [ ] **Step 4: Run** the test file — Expected: all pass.
- [ ] **Step 5: Commit** — `feat(codex): run a task through codex exec, resume its own session`

### Task 4: History and trust from evidence

**Files:**
- Modify: `scripts/dispatch.mjs` (`close`, `finalReview`'s close path)
- Modify: `scripts/models.mjs` (`appendHistory`, `recompute`, CLI)
- Test: `scripts/test/models-history.test.mjs`

**Interfaces:**
- Produces:
  - `appendHistory(line, dir = modelsDir())` — one JSON line: `{ date, repo, feature, task, kind, id, version, rounds, pass, critical, important, minor, finalCritical? }`.
  - `dispatch close`: when the task had a task review (a `task-N-review` findings file exists) append a line — `pass` = no fix round recorded for the task; counts from the findings file's `Critical`/`Important`/`Minor` headings. A task with no review appends nothing.
  - After the final review: each Critical finding naming `Task N` appends `{ ..., finalCritical: true }` for that task's model.
  - `recompute(inv, history): { inv, proposals: string[], applied: string[], skippedLines: number }` — the Global Constraints thresholds; seeded entries never change.
  - CLI: `node models.mjs show | recompute [--apply] | add <id> --version v --executor e --cost n [--predecessor p] | set <id> <kind> <trust|Ln>`.

- [ ] **Step 1: Write the failing tests:**
  - `a reviewed task appends one line with its model, kind and pass`; `an unreviewed task appends none`.
  - `a fix round makes pass false`.
  - `8 of 10 first-round passes proposes probation → trusted; --apply writes it`.
  - `3 of 6 passes demotes at once`; `one finalCritical demotes at once`.
  - `seeded models never change, however bad their history`.
  - `a truncated line is skipped and counted` (Review Focus 5).
- [ ] **Step 2: Run** `node --test scripts/test/models-history.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it with `dispatch.test.mjs` and `dispatch-models.test.mjs` — Expected: all pass.
- [ ] **Step 5: Commit** — `feat(models): review results feed trust for added models`

### Task 5: The skill, the plan format and the docs

**Files:**
- Create: `skills/models/SKILL.md` (`/builder:models` — show, add, set, recompute; runs `models.mjs`; one AskUserQuestion to apply proposals)
- Modify: `skills/plan/PLAN-FORMAT.md` (`Work:` line beside `Recipe:`; `**Logic:**` section; the levels), `skills/plan/SKILL.md` (write each task to the level the cheapest allowed model for its kind needs: `models.mjs show --for <kind> --repo`)
- Modify: `skills/build/SKILL.md` + `EXECUTION.md` §Model selection (the inventory picks implementers; the Shell call line: run it in the background, wait, read the report; exit 2/3 → re-dispatch with `--exclude codex`)
- Modify: `PROJECT.template.md` (repo root) and `skills/init` (the optional `executors:` key, off by default), `skills/help/SKILL.md`, `CHANGELOG.md` `## Unreleased`
- Modify: preview stages whose output changed; `node preview/preview.mjs --check` then `--stamp`
- Test: `scripts/test/docs.test.mjs` additions — the skill exists with frontmatter, PLAN-FORMAT names `Work:` and `**Logic:**`, the build skill names `codex-run.mjs`

- [ ] **Step 1: Write the failing docs tests.**
- [ ] **Step 2: Run** `node --test scripts/test/docs.test.mjs` — Expected: the new tests fail.
- [ ] **Step 3: Write the docs and the skill**; refresh the preview.
- [ ] **Step 4: Run** `node --test scripts/test/docs.test.mjs && node preview/preview.mjs --check && claude plugin validate .` — Expected: pass, all stages match.
- [ ] **Step 5: Commit** — `feat(models): /builder:models, the plan's Work and Logic, docs`
