# Model inventory — the build hands each task to the cheapest model it can trust

> **Parked, 2026-12-20 — not merged.** Built and reviewed on branch `feat/model-inventory` (Codex and
> Grok executors, per-entry Codex reasoning effort, bake-off results and the build ledger in its
> commits). The owner's goal was to stretch the weekly Claude limit. In the `tags` bake-off,
> building was only ~5–10% of a feature's Claude usage; most of it is Opus running the brainstorm,
> spec, plan, orchestration and walk. Handing builders to Codex therefore saves too little. Next
> idea worth measuring: the build orchestrator on Sonnet (a bake-off, no code). Builder stays
> Claude-only.

## Why

Opus 5.5 finds problems and writes code that works with few rounds. Other models are faster or
cheaper — Codex especially — but their results are lower quality unless the work is tightly
specified and checked. The owner wants builder to keep Opus in charge (orchestration, review,
judgment) and pass building work to whichever model can be trusted with it, with the task described
in as much detail as that model needs to deliver what Opus would.

Builder already has a fixed version of this: `scripts/dispatch.mjs` `modelFor` picks Haiku for a
`tiny` task, Sonnet otherwise, Opus under the `strong` lever or for the final review and walk, and
moves one tier up at fix rounds 4–5. What it lacks: models outside Claude, any notion of how much a
model can be trusted with a kind of work, any check that a task's brief is detailed enough for the
model it goes to, and any learning from how each model's work fares in review.

This is project 1 of 2. Project 2 — a lead-developer agent that answers open questions and a rule
for who decides what — builds on it and is designed separately.

## Goals

- **An inventory of models**, shared by every repo on the machine: each model and version, the
  kinds of work it is trusted with, and how detailed a brief it needs.
- **Opus 5.5 is the reference.** Every other model's trust means "delivers what Opus would, for this
  kind of work, given a brief this detailed".
- **The build picks per task:** the cheapest model trusted for the task's kind of work whose
  required detail the task's plan block meets.
- **Codex as a builder**, run through `codex exec` in the task's worktree, its work reviewed by the
  same Claude review as any implementer's.
- **Trust that moves with evidence:** a starting level set by hand (or the benchmark), then adjusted
  from how each model's tasks fare in review.
- **New versions start one level below their predecessor** and earn the rest back.

## Non-goals

- The lead developer, decision routing and a decision log beyond today's `Ruling:` lines (project 2).
- A web portal, a central task broker, work spread across repos.
- Non-Claude models in any judging role: task reviews, re-reviews, phase and final reviews, the walk,
  the orchestrator. Those keep today's Claude tiers.
- Gemini or other CLIs. The executor interface allows them later; Codex is the only one built.

## Anti-goals

- **A cheaper model shipping worse code.** Every task a non-reference model builds is reviewed per
  task, whatever the test plan's review cadence says, until that model is trusted for that kind of
  work.
- **Sending a project's code to another vendor without the owner choosing it.** Codex runs only in
  a repo whose `.claude/builder.md` opts in. Client repos stay Claude-only unless the owner says so.
- **Trust that only goes up.** Failing reviews lowers it, automatically.
- **A routing decision nobody can see.** Every dispatch prints the model it picked and why
  (trust level, detail met, cheaper ones skipped and why).

## Approaches

1. **Grow today's build loop (picked).** The inventory is a data file; `dispatch.mjs` reads it in
   place of `modelFor`'s fixed table; a Codex task is a printed `codex exec` command instead of an
   Agent call; review results feed a history that recomputes trust. Least new machinery, and every
   result still passes the existing review gate.
2. A separate long-running broker handing tasks to model workers across repos. More reach, much
   bigger, duplicates the fleet. Possible later.
3. Hand building to an outside multi-model orchestrator; builder only packages. Least code, but gives
   up control of the quality checks, which is the point.

## Design

### The inventory

`~/.claude/builder/models.json` (user-level; the directory already holds the statusline's state).
Missing → created from a seed shipped in the plugin, which reproduces today's `modelFor` behavior
exactly, so a repo that never touches it builds as it does now.

Each entry:

- `id` — what the executor is given (`opus`, `sonnet`, `haiku` for Claude; the `-m` value for
  Codex), plus `version` — the concrete model it named when recorded (e.g. `claude-sonnet-5-5`).
- `executor` — `claude` or `codex`.
- `cost` — a relative rank used to pick the cheapest; set by hand.
- `trust` — per kind of work: `trusted`, `probation` or `untrusted`.
- `detail` — per kind of work, the brief level it needs (below).
- `predecessor` — for a new version, the entry it inherits from.

The reference model (`opus`) is `trusted` at the lowest detail level for every kind of work and is
never demoted.

### Kinds of work

A plan task carries `Work: <kind>` beside its `Recipe:` line:

- `mechanical` — the block determines the body (today's `tiny` and more).
- `implementation` — multi-file, integration, state and its mutations.
- `ui` — screens and interaction.
- `debugging` — assigned by the build, not the plan: fix rounds from 3 on.

Judging work (reviews, the walk, the final review) is not routed through the inventory.
A plan without `Work:` lines builds as today: `tiny` → `mechanical`, else `implementation`.

### Detail levels

What the task's plan block must carry for a model at that level. Checked mechanically from the
block's sections (PLAN-FORMAT already names them):

Today's PLAN-FORMAT is the floor: plans never get thinner for strong models (my call — the plan is
written by Opus once and is cheap next to a build that goes wrong).

- **L1** — today's required sections: Files, Interfaces, Behaviour, Tests as fenced code, Steps.
  Enough for every Claude model.
- **L2** — L1 plus a Pattern (an existing file to copy the shape of).
- **L3** — L2 plus a `Logic:` section: the algorithm in numbered steps for any behaviour that isn't
  a direct call. Detection checks the section is present and non-empty; it cannot judge whether
  every algorithm is covered, and the per-task review catches what it misses.

The plan step writes each task to the level the cheapest allowed model for its kind needs in this
repo, so the detail is there when the build needs it.

### Picking the model

Per implementer dispatch, `dispatch.mjs`:

1. takes the task's kind;
2. lists entries trusted or on probation for that kind, whose executor the repo allows, cheapest
   first (probation entries are picked, or they could never earn trust);
3. picks the first whose detail level the block meets;
4. prints the pick, why, and any cheaper entry skipped and why ("codex: needs L3, block is L2").

The seed marks Haiku `trusted` for `mechanical` and `untrusted` for the rest, Sonnet `trusted`
for all — which reproduces today's default. The `models` lever keeps its meaning: `strong` → the
reference model for everything; `economy` → the cheapest Claude model, ignoring trust (today's
Haiku-everywhere; an owner's explicit choice). `--model` still only raises.

Fix rounds 1–3 resume the same agent (or Codex session); from round 3 the history labels them
`debugging`. Rounds 4–5 go to the next model up the cost order that is trusted for `debugging`,
ending at the reference model.

Every task built by a model outside the seeded Claude three is reviewed per task, whatever the test
plan's review cadence says. That is also what makes its evidence: a task with no review of its own
produces no history line.

### Codex as a builder

For a Codex pick, the dispatch prints one shell command in place of the Agent call: `codex exec`
with the dispatch file on stdin, the task's worktree as its directory, the entry's model, and a
workspace-write sandbox. The implementer prompt is the same file a Claude implementer reads; it
writes the same report file. Fix rounds 1–3 resume the same Codex session (`codex exec resume`).

If Codex is not installed, not allowed in the repo, or exits without a report, the task goes to the
next model in the order and the reason is recorded.

### Trust from evidence

Today a review's verdict exists only as the reviewer's findings file and the ledger's
`Task N: complete (… review clean)` / fix-round lines. A new `advance.mjs` step, run where the build
records a task review, reads the findings file's Critical/Important/Minor headings and appends one
line to `~/.claude/builder/model-history.jsonl`: date, repo, feature, task, kind, model id and version,
round, pass/fail, and the reviewer's severity counts.

A script recomputes trust from the history over each entry's recent window:

- `probation` → `trusted` after enough first-round passes;
- `trusted` → `probation`, or `probation` → `untrusted`, when the first-round pass rate drops
  below a floor, or a Critical finding gets through to the final review.

**Only added models move by evidence** (the owner's decision). Codex and every new version earn
and lose trust from the history. The seeded Claude models (Opus, Sonnet, Haiku) change only when the
owner sets them by hand; their history is still recorded and `/builder:models` shows their pass
rates, so the owner can see when to. A repo that never opts in therefore builds exactly as today.

For added models, changes are proposed with their evidence and applied when the owner confirms, except demotions,
which apply at once. The benchmark (`bench/`) can seed a new model's starting level by running its
features with that model building.

### A new version

Adding an entry with a `predecessor` copies the predecessor's trust one level down per kind
(`trusted` → `probation`, `probation` → `untrusted`) and its detail levels unchanged.

### What the owner sees and runs

`/builder:models` (new skill, maintainer-facing but shipped):
- shows the inventory as a table — model, version, executor, per-kind trust and detail, recent
  pass rate;
- adds a model or version, sets trust or detail by hand, and applies proposed changes;
- runs nothing by itself.

## Constraints

- A repo that never opts in and never edits the inventory builds exactly as today (the seed
  reproduces `modelFor`), proven by the existing dispatch tests passing unchanged.
- `.claude/builder.md` gains one optional key (Codex opt-in); no existing config needs editing.
  RELEASING.md: a minor release.
- The inventory and history live outside the repo and never enter a commit.
- Preview stages change where the dispatch line and the plan block print.

## Left to the builder (my calls)

- File and key names; the exact `codex exec` flags (`--sandbox`, approval, `--cd`, `-m`) and how a
  session id is captured for resume.
- The trust window size and thresholds (proposed: last 10 tasks of a kind; promote at 8/10 first-round
  passes; demote below 5/10 or on one Critical reaching the final review).
- How the block's detail level is detected from its sections.
- How a Claude alias's concrete version is recorded, and noticing when it moves.
- Tests: dispatch picks (seed equals today; probation forces per-task review; detail short → skipped
  with reason; Codex missing → fallback), history append, trust recompute, version inheritance, the
  repo opt-in.
