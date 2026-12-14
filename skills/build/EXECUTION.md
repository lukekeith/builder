# The execution engine — the task loop `/builder:build` runs

Adapted from superpowers' `subagent-driven-development` (MIT — see
[LICENSE-THIRD-PARTY.md](../../LICENSE-THIRD-PARTY.md), which lists what the adaptation changed).
`builder:build` is the wrapper; this file is the loop.

**Contents:** §Setup · §Model selection · §The task loop · §The final whole-branch review · §Finish · §Common rationalizations

**Core principle:** a fresh implementer per task + the review the test plan sets (spec + quality —
after each task, once per app, or none until the end; build §The test plan) + one broad review at the
end, always = high quality, fast iteration.

**Why subagents:** you delegate to agents with isolated context. By crafting their instructions
precisely you keep them focused; they never inherit your session's history — you construct exactly
what they need. That also preserves your own context for coordination.

**Narration:** between tool calls, narrate at most one short line — the ledger and the tool results
carry the record.

**Type only judgment.** Every subagent prompt is rendered by `<plugin>/scripts/dispatch.mjs` and every
ledger line, manifest key and controller commit is written by `<plugin>/scripts/advance.mjs` (build
§Dispatch, review, fix). Both are idempotent: after a crash or a compaction, re-run the same
command — a ledger line already there is skipped, a BASE already recorded is reused, a commit
already made says `already applied`.

**Continuous execution.** Do not pause to check in between tasks. Execute every task the phase
holds. "Should I continue?" prompts and progress summaries waste the human's time — they approved
the plan, so execute it.

**Rulings, not stalls.** A running plan does not wait on a human. Conflicts, ambiguities, plan
defects, a cap you would have asked to exceed — decide them. The SPEC is the binding authority, the
plan is its argument, and your judgment settles what neither answers. Record every decision in the
ledger as `Ruling: <what you decided> — <why> — <what it costs if wrong>`, and keep going. A wrong
ruling costs rework the human can see and undo; a session parked on a question costs their whole day
and buys nothing.

**Five things stop you, and only these:** an irreversible or destructive operation; a
security-sensitive action; a side effect outside this repo that norms say you ask about first (a
push, a merge, a publish, a deploy); **a commit in an app the config marks `commit: manual`**; and a
plan so broken that every path forward is a guess. For those, stop and ask.

---

## Setup

Conversation memory does not survive compaction. Controllers that lost their place have re-dispatched
entire completed task sequences — the single most expensive failure observed. **Track progress in a
ledger file, not only in todos.**

1. **Workspace.** `<plugin>/scripts/workspace <feature>` prints and ensures it. Every brief, report,
   review diff, the ledger and `walk.md` live there; it is git-ignored and never committed.
   A shell variable does not survive between Bash calls — the working directory persists,
   shell state does not. Never resolve a path in one call and use the variable in the next: it
   expands to nothing and the brief lands at `/task-1-brief.md`. **Re-resolve inline in every
   command**, and below `<WS>/` is shorthand for that command substitution written out in the same
   command, never for a variable.
2. **No worktree, no branch.** Build on the branch already checked out. If it differs from the
   manifest's `branch:`, print ONE warning line and continue; never check anything out.
   🔴 On the config's `base_branch`, dispatch nothing and commit nothing — stop and say the human
   cuts the branch. (Upstream got this guard from its worktree step, which this family does not use.)
3. **Ledger** `<WS>/progress.md`, whose first line is its identity:
   `# builder ledger — plan: <folder>/PLAN.md`. Every write goes through
   `<plugin>/scripts/advance.mjs <folder> --ledger "<line>"`, which creates it with that line if absent
   and refuses another feature's. If an existing
   ledger's first line names a different plan, it is another feature's — leave it and start a fresh
   one. Keep an `## env notes` section: an environment fact that cost time here saves it next
   session. **The ledger is your recovery map** — the commits it names exist in git even when your
   context no longer remembers creating them. After compaction, trust the ledger and `git log` over
   your own recollection. (`git clean -fdx` destroys the workspace; recover from `git log`.)
4. **Resume point:** the first `### Task N` in `PLAN.md` with no `Task N: complete` line in the
   ledger. Never re-dispatch a task the ledger calls complete. A task whose last ledger line is a fix
   round is mid-loop — resume the loop at the next round.
5. **Read the plan's outline once — not the plan:** `node <plugin>/scripts/plan-slices.mjs <folder> --brief`
   prints the plan's header (the `## Phases` table; the Global Constraints are in each task's brief)
   and one line per task — `N · app · phase · title · recipe · <k> files`.
   The steps and tests are the implementers' (each brief carries its own block); holding all of
   them here costs the whole plan on every turn of the build, and one measured plan was 386KB. A ruling that needs a task's
   Files or Interfaces reads that task with `task-brief`
   (`<plugin>/scripts/task-brief <folder>/PLAN.md N <WS>/task-N-brief.md`, or the brief once
   rendered). Create a todo per task. Read the SPEC too: it is the authority the plan argues from,
   and conflicts inside the plan resolve against it.
6. **Before Task 1 only — the pre-flight conflict scan.** Its output is a **table, not a verdict**:
   `node <plugin>/scripts/plan-slices.mjs <folder> --scan` prints its mechanical rows —
   - one row for every file several tasks list, and one per pair of tasks one of which consumes an
     interface the other produces (spelled the same? produced first?);
   - one row per task whose steps name a path its **Files** doesn't list;
   - one row per task whose **Files** leave its `App:`'s path — a task reaching into another app
     breaks the one-app phase the verifier waits on.

   The script checks what can be checked by reading; you rule on each row with the SPEC as binding
   authority — reading the blocks a row names when the ruling needs them — and add any row your own
   reading of the outline raises. "The scan is clean" without the script's table is not a scan you
   ran. Write the table and each `Ruling: …` to the ledger in one call
   (`advance.mjs <folder> --ledger "<the table>" --ledger "Ruling: …"`), then dispatch Task 1. On a
   resume the table is already in the ledger — do not re-run it.

---

## Model selection

Use the least powerful model that can handle each role.

- **Mechanical implementation** (1–2 files, the block pins the signatures, the values and the tests, and
  leaves no algorithm open): the cheapest tier — the body is determined by what the block pins.
- **Integration and judgment** (multi-file coordination, a permission path, state plus its mutations):
  a standard model.
- **Architecture and design, and the final whole-branch review:** the most capable available.
- **Reviews:** the same judgment, scaled to the diff's size, complexity and risk. Scoped re-reviews
  of small fix diffs take a cheap-to-mid tier, and so does the review of a task the plan marked
  `tiny` on its `Recipe:` line (a one-file edit with its test) — the review still happens, at the
  cheapest tier that can read a diff.
- **Fix-loop escalation (rounds 4–5):** at least one tier above the implementer that got stuck.
- **`models: economy`** (the test plan) → integration tasks drop to the cheapest tier that can do them.
- **`models: strong`** → integration tasks and every review run on the most capable model.
  `default` is this section as written.

Send every dispatch with the model `dispatch.mjs` prints for it: an omitted model inherits your
session's — often the most capable and most expensive — which silently defeats this section.

**Turn count beats token price.** Wall-clock and context cost scale with how many turns a subagent
takes, and the cheapest models routinely take 2–3× the turns on multi-step work. Use a mid-tier model
as the floor for reviewers, and for implementers whose block leaves an algorithm or a multi-file choice open.

---

## The task loop

**Batch small same-shape work.** Several tasks that are each a small, independent edit of the same
kind — the same field added across files — go in ONE dispatch listing every file and its change,
reviewed as one unit. A batch stays within one app, because a phase is one app's. Reserve one-dispatch-per-task for work with
its own judgment, tests or review surface. When the batch is done, ledger every member but the first
complete (§5's line, with `advance.mjs`) **before** closing the first — under the fleet with
`dispatch.mjs next --close <first>` — so the next render skips them instead of dispatching one again.

Everything you paste into a dispatch prompt — and everything a subagent prints back — stays resident
in your context for the rest of the session. **Hand artifacts over as files.**

**Waiting on dispatched subagents.** Never poll a wait interface with short timeouts, and never sit in
one silent, open-ended wait either. While you have local work — ledger updates, packaging the next
review, reading reports — keep working; child results arrive on their own. When you are genuinely
idle, wait in bounded stretches (five to ten minutes, where your platform allows), and between
stretches post one line of status and reconcile your live children: list them, and chase any that
finished without reporting. A bounded stretch keeps nearly all of a long wait's efficiency while
guaranteeing a stuck or lost child is noticed within minutes, not at the end of the session.

### 1. Dispatch the implementer

`<plugin>/scripts/dispatch.mjs implementer <folder> --task N [--context "<one paragraph>"]` records
**BASE** (HEAD now) the first time — the review package and fix-round diffs need it — writes the
brief and the whole prompt to the workspace, and prints the Agent call: send
`Read <file> and do what it says.`, naming the model and the `subagent_type` it printed, and the
`effort` when it prints one and the Agent tool takes an `effort`.

**Why a lean agent:** a general-purpose subagent starts with every tool schema, the skills list and
every MCP server's tool names — about 20k tokens it re-reads on every turn before it reads a line of
its brief. Builder's implementer and reviewer agents carry file, shell and search tools only, and
still load the project's CLAUDE.md. A project whose implementers need an MCP tool names its own agent
in the config's `agent_types:`.

- **Task brief:** `<WS>/task-N-brief.md` — the task block exactly as `<plugin>/scripts/task-brief`
  cuts it, plus what build §Composing the brief adds. The brief is the single source of
  requirements; exact values (numbers, strings, signatures, test cases) appear only there. **Never
  make a subagent read the whole plan file.**
- **The dispatch carries:** one line on where this task fits (the script writes it: task i of n, its
  phase and goal); the brief path, introduced as *"read this first — it is your requirements, with
  the exact values to use verbatim"*; and the report-file path. **Your `--context` carries only what
  the script can't know:** the hand-over from the previous task — interfaces and decisions the brief
  cannot know — and your resolution of any ambiguity you noticed. The brief already carries the config's
  §Environment landmines and the ledger's `## env notes`; do not repeat them in `--context`.
- **Report file:** `<WS>/task-N-report.md`, named in the dispatch.
- A dispatch describes ONE task, not the session's history. Do not paste accumulated prior-task
  summaries into later dispatches — a real session's dispatch hit 42k chars of which 99% was pasted
  history.
- The implementer **never dispatches subagents** — not helpers, and never a reviewer. Review arrives
  from you, after the report. Every reviewer a worker spawned duplicated the review the controller
  dispatched anyway: a full extra seat per task.
- If an earlier task parked a finding in the area this task touches, carry a pointer to that ledger
  entry.
- Record the implementer's agent identity — fix rounds 1–3 resume it.
- **Never dispatch implementation subagents in parallel** (conflicts).
- **Do not tell the implementer to run the app's suite.** Its prompt limits it to the tests of the
  code it changes plus the type-check; the verifier runs the rest (build §The test plan).

**Under the fleet (`BUILDER_FLEET_DIR` is set):** when the implementer reports DONE (concerns
cleared, §2), run `<plugin>/scripts/dispatch.mjs next <folder> --after-implement N [--context "…"]` and send the Agent
call it prints. Under `review=slice` that is task N's review (§3); otherwise it closes the task as §5
does.

Template: [prompts/implementer.md](prompts/implementer.md)

### 2. Handle the report

**DONE** → generate the review package and dispatch the task reviewer — under `review=slice`. Under
`review=app` or `end` there is no task review: go to §5.

**DONE_WITH_CONCERNS** → read the concerns first. Correctness or scope concerns are addressed before
review; observations are noted and you proceed.

**NEEDS_CONTEXT** → provide the missing context and re-dispatch.

**BLOCKED** → assess: a context problem gets more context and the same model; work needing more
reasoning gets a more capable model; a task too large gets broken up; a wrong plan gets a ruling,
ledgered, carried into the re-dispatch. Never ignore an escalation or send the same model back
unchanged: the same dispatch fails the same way.

If the implementer asks questions — before or mid-task — answer clearly and completely.

### 3. Review the task

**Under `review=slice`** (and `slice+second`). Per-task reviews are task-scoped checks; the broad
review happens once at the end. **Never skip a task review the test plan set, and never accept a
report missing either verdict** — spec compliance AND task quality. Implementer self-review never
replaces it. Under `review=app` the same review runs once over the phase's whole diff at its close
(build §Phase close), its fix loop below, each finding against the task it names.

- **`<plugin>/scripts/dispatch.mjs task-review <folder> --task N`** hands the reviewer its diff as a
  file — `review-package BASE HEAD "<WS>/review-<base7>..<head7>.diff"` from the BASE it recorded,
  **never `HEAD~1`**, which silently truncates a multi-commit task. Never dispatch a task reviewer
  without a diff file.
- **Reviewer inputs:** the same brief file, the report file, the review package — plus the global
  constraints, **plus SPEC §Contract**, so the diff is judged against the contract rather than
  against the implementer's description. The script fills each of them.
- The global-constraints block is the reviewer's attention lens: the script copies it verbatim from
  the config's §Global constraints. The template already carries the process rules.
- **The reviewer writes its report to the file its dispatch names** (`findings: <WS>/task-N-review.md`)
  as well as replying with it. That file is what the fix round carries — never paste a review into
  a dispatch.
- Do not add open-ended directives ("check all uses") without a concrete reason. Do not ask a
  reviewer to re-run tests the implementer already ran. Do not pre-judge findings — if your
  prompt contains "do not flag", "don't treat X as a defect", "at most Minor" or "the plan chose",
  stop: you are pre-judging to spare yourself a review loop.
- The reviewer may report **⚠️ Cannot verify from diff** items — requirements living in unchanged code
  or spanning tasks. These don't block the rest of the review, but **you resolve each one yourself**
  before marking the task complete. A confirmed gap enters the fix loop.

Template: [prompts/task-reviewer.md](prompts/task-reviewer.md)

### 4. The fix loop

Triggered by spec ❌, any Critical or Important finding, or a ⚠️ item you confirmed. Two routes leave
it immediately:

- **Minor findings** go to the ledger (`advance.mjs <folder> --ledger "Task <N>: minor (deferred): <one-liner>"`)
  and the final review is pointed at that list. They never enter the loop.
- **A plan-mandated finding** — or any finding conflicting with the plan's text — is yours to rule on:
  weigh it against the plan with the SPEC as binding authority, and ledger the ruling before acting.
  Do not dismiss a finding because the plan mandates it, and do not dispatch a fix that contradicts
  the plan without a recorded ruling.
- **A ruling that reaches outside the feature's footprint** — it changes a path no task's
  `**Files:**` names (a shared module, another app's contract) — is recorded for the fleet too, under
  a fleet (`BUILDER_FLEET_DIR` set): `node <builder>/scripts/fleet-ruling.mjs <feature> <path>… --
  <the ruling, one line>`. At the next run boundary those paths join the feature's footprint, so a
  feature now touching another's files groups with it or waits for it to land, instead of meeting it
  as a conflict at landing. Outside a fleet there is nothing to tell; the ledger line is enough.

Everything else enters. A round is one fix dispatch plus one scoped re-review. **Five rounds maximum
per task.**

- **The implementer reads [`receiving-code-review`](../receiving-code-review/SKILL.md) before fixing
  anything** — its path goes in the fix message. Findings are evaluated, not obeyed: a finding that
  is wrong gets a reasoned push-back, which you then adjudicate, rather than a change that makes the
  reviewer happy and the code worse.
- **A round that is not converging is a debugging problem, not a fix problem.** By round 3, if the
  same finding keeps coming back, the implementer is treating a symptom. Put
  [`systematic-debugging`](../systematic-debugging/SKILL.md) in the next dispatch and say which
  symptom has survived which attempts.
- **Every round's dispatch:** `<plugin>/scripts/dispatch.mjs implementer <folder> --task N --round R
  --findings-file <the findings file the last review printed>` — the findings verbatim, scoped to the
  open ones, with the craft skills each round names. A ⚠️ item you confirmed is added with
  `--findings "<it>"`.
- **Rounds 1–3 — resume the original implementer.** Send it `Read <the round's file> and do what it
  says.`; its context is intact. If your harness cannot message a live subagent, dispatch a fresh one
  with the same file — the report file is the persistent memory either way.
- **Rounds 4–5 — a fresh implementer, one tier up**, with this framing: *"A prior implementer
  attempted this task N times; you own it now. Read the report file for what was tried."* A loop that
  survives three resumes usually means the implementer cannot see its own problem.
- **Every round:** the implementer fixes, re-runs the tests covering the amended code, appends its
  fix report to the same report file, and returns the short contract. Confirm the fix report names the
  covering tests, the command and the output before re-dispatching the reviewer.
- **The re-review is scoped:** `<plugin>/scripts/dispatch.mjs re-review <folder> --task N --round R
  --findings-file <the same file>` packages `FIX_BASE..HEAD` and prints `effort: medium` (send it when
  the Agent tool takes an `effort`), where FIX_BASE is the head the previous
  review saw (the script recorded it). Its report goes to `<WS>/task-N-re-review-R.md` — the next
  round's `--findings-file`. The re-reviewer verdicts each finding ADDRESSED or NOT ADDRESSED and flags new
  breakage **in the fix diff only**. New Critical/Important breakage joins the open list;
  out-of-scope observations go to the ledger as deferred minors and never extend the loop.
- **After each round:** `advance.mjs <folder> --ledger "Task <N>: fix round <R>/5 (<X> addressed, <Y> open — <one-liners>; commits <a7>..<b7>)"`

Never fix findings yourself in the controller: a controller fix skips review entirely, and your
context stays clean for coordination.

Template: [prompts/re-review.md](prompts/re-review.md)

**The breaker.** When round 5's re-review still leaves findings open, stop dispatching and adjudicate
each one yourself — you hold the plan and cross-task context the reviewer lacks:

- **The reviewer is wrong, or the point is contestable:** park it —
  `Task <N>: parked — <finding> — Ruling: <why the code stands>`. The final review sees both sides.
- **Real, but nothing downstream builds on it:** park it the same way, ruled real and deferred.
- **Real and load-bearing** — a later task builds on it, or it reveals a plan defect: rule on the
  smallest change that unblocks the dependent work, ledger it, and carry it into the next task's
  dispatch. Parking a structural failure silently lets every dependent task build on it.

**Adjudicate only at the cap.** Adjudicating earlier to end a loop is pre-judging with a different
name. Every adjudication is a ledger entry — a silent discard is forbidden.

### 5. Complete the task

When the review is clean — or every open finding is parked with a ruling at the cap, or the test
plan sets no task review — append, with `<plugin>/scripts/advance.mjs <folder> --ledger "<line>"`:

- `Task <N>: complete (commits <base7>..<head7>, review clean)`
- `Task <N>: complete (commits <base7>..<head7>, <K> parked)` after a tripped breaker
- `Task <N>: complete (commits <base7>..<head7>, no task review (tests: review=<v>))`

Then `node <plugin>/scripts/verify/verify.mjs request <worktree> HEAD --tier commit` (`<worktree>` =
`git rev-parse --show-toplevel`; returns at once), and before the next implementer dispatch read
`node <plugin>/scripts/verify/verify.mjs verdict <branch>` (`<branch>` = the checked-out branch) —
the latest finished verdict, naming the sha it ran at; exit 75 or 5 → nothing to act on yet. A
regression whose test id is not yet ledgered for its `introduced by` commit is a fix dispatch
against that commit's task, ledgered `Regression <test id> (introduced by <sha7>): fix dispatched
against Task N`; one already ledgered is never dispatched twice, and a later verdict without it
means the fix held.

**Under the fleet (`BUILDER_FLEET_DIR` is set), one call does all of that:** after a clean review, or
one parked at the cap, `<plugin>/scripts/dispatch.mjs next <folder> --close N --ledger "<line>"
[--context "…"]` writes the ledger line, files the commit-tier request, prints the verdict, then
renders the phase's next task (`--context` goes to it) and prints its Agent call. When N ends its phase it prints
`phase <P> closes — build §Phase close` instead. On `verdict red — act on it (EXECUTION §5)` it renders
nothing: act on each regression exactly as above, then run the `dispatch.mjs implementer` command it
names (or close the phase, when that line follows). An ENV-BROKEN verdict line at the commit tier →
go on; the phase tier decides. On `paused — …` it renders nothing: park as build §Dispatch, review,
fix says. On `time up — …` (the fleet run's time budget has passed) it renders nothing: start no
other dispatch — not the phase close, not a fix — and end the run with one status line; the ledger
already holds the task, and a fresh run resumes from it. Re-run after a crash: what is done says `already applied`.

Then mark the todo complete and move on. **Never move to the next task while the review has open
Critical/Important issues** that are neither fixed nor parked-with-ruling at the cap.

---

## The final whole-branch review

After the last phase's tasks, not after each phase — under every test plan: it is a floor.
`<plugin>/scripts/dispatch.mjs final-review <folder>` runs
`review-package <merge-base> HEAD "<WS>/review-final.diff"` and renders
[prompts/final-reviewer.md](prompts/final-reviewer.md) — dispatch it **on the most capable available
model**, pointed at the ledger's deferred-minor and parked lines and at SPEC §Contract. Its report is
written to `<WS>/final-review.md`.

If it returns **Critical or Important** findings, dispatch **ONE** fix subagent with the complete
list (its Minors ride along) — not one fixer per finding. Minors alone are no fix wave: append each
to the ledger as `deferred-minor` and go on to Finish — a wave, its re-review and a phase verify for
Minors cost ~2 minutes and change nothing a reader of the hand-off would act on. The fix wave: `dispatch.mjs implementer <folder> --final` (it takes `<WS>/final-review.md`). Per-finding
fixers each rebuild context and re-run suites; a real session's final-review fix
wave cost more than all its tasks combined. Then run **exactly one** scoped re-review of the fix wave:
`dispatch.mjs re-review <folder> --final --round 1 --findings-file <WS>/final-review.md`.
Adjudicate residuals as in the breaker. **There is no second fix wave** — residual load-bearing
findings surface to the human in the hand-off.

---

## Finish

Collect every ledger line containing `Ruling:` — pre-flight rulings, parked findings, breaker
adjudications, all of them — into the hand-off under **"Rulings I made"**, in the order made, each
with what it costs if wrong. The list is exhaustive. **That list is the only place the decisions you
took on the human's behalf reach them.** A ruling that dies with the workspace was a decision made in
secret.

⛔ Do not delete the workspace. Upstream deletes it at its finish; here the walk,
`/builder:verify` and the sign-off still read the ledger, the reports and `walk.md`.
`/builder:ship` removes it, at ship.

---

## Common rationalizations

| Excuse | Reality |
|--------|---------|
| "Close enough on spec compliance" | Reviewer found spec gaps = not done. Fix, or hit the cap and adjudicate — those are the only exits. |
| "I'll fix it myself, dispatching is overhead" | Controller fixes pollute your context and skip review. Resume the implementer. |
| "One more round will converge" | Past the cap, rounds don't converge — the failure is structural. Adjudicate and route. |
| "The reviewer will just find something new anyway" | Scoped re-reviews verify fixes; they cannot wander. New findings on untouched code go to the ledger. |
| "This finding is obviously wrong, I'll drop it" | You adjudicate only at the cap, and every ruling is a ledger entry. Silent discards are forbidden. |
| "The fix was small, skip the re-review" | Unreviewed fixes are how regressions land. Every round ends with a scoped re-review. |
| "Reviews slow the loop down" | How often to review is the human's choice at the go-ahead (`review=`), never yours mid-build. The reviews they chose run every time, and the final review always does. |
| "The suite would have caught it, so I'll run it now" | The verifier runs it on this commit already — read its verdict. A red one is a fix dispatch against the task that introduced it. |
| "Ledger bookkeeping is overhead" | The ledger is what survives compaction. Controllers without one have re-dispatched entire completed sequences. |
| "The implementer spawned its own reviewer — free extra assurance" | A duplicate seat reviewing the same diff. A worker-spawned reviewer is a defect to flag, not rigor. |
| "This phase only touches two files in another app, I'll fold it in" | Then the phase is two apps and its wait covers neither cleanly. Split it. |
