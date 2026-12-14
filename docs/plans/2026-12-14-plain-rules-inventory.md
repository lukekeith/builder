# Plain rules — the marker inventory

> The inventory [the spec](../specs/2026-12-14-plain-rules-design.md) §A asks for, written before any skill is edited.
> Source: `node scripts/markers.mjs --list` at `f605f43` (`--counts`: `🔴 187  ⛔ 29  capitals 9`) — 216 rows, every one below exactly once.
> Each row was classified from the surrounding lines of its file, not from the one-line text. The keep rule: a marker stays only on a line that protects **a human gate**, **an irreversible or outward action**, or **the record's integrity**; important procedure is `plain`.

## Counts

| Class | Rows |
|---|---|
| `keep: gate` | 19 |
| `keep: irreversible` | 12 |
| `keep: record` | 11 |
| `plain` | 147 |
| `script` | 14 |
| `delete` | 2 |
| `printed` | 10 |
| `deferred` | 1 |
| **total** | **216** |

Markers left after the sweep (`keep` + `printed` + `deferred`): **53** (42 kept, 10 printed, 1 deferred) — the cap test's `KEEP_MARKERS` (Task 6).
Capitals (Table 2): 9 rows — 7 `reword`, 1 `label`, 1 left with the deferred SPEC-template line.

## For the owner

### Keep (42)

**keep: gate** (19)

- `skills/agent-walk/SKILL.md:80` — between rounds, honour a `.pause` request and park. *the pause is the human's hold (`/builder:revise` on a feature agents are running)*
- `skills/agent/SKILL.md:42` — a `waiting for your walk` park is never unparked by agents. *protects the human walk*
- `skills/agent/SKILL.md:110` — the test plan is asked before the dry run. *the test plan (how much the human walks, where it lands) is taken with the go-ahead — see Borderline*
- `skills/brainstorm/CONVERSATION.md:329` — small path: in a `commit: manual` app, stage and stop. *a manual commit is the human's*
- `skills/build/SKILL.md:222` — under `--agent-walk`, honour a `.pause` request after each task. *the pause is the human's hold (as agent-walk:80)*
- `skills/build/SKILL.md:277` — heading “🔴 A phase in a commit: manual app closes differently”. *the section is the manual-commit gate; preview `source` cites it*
- `skills/build/SKILL.md:413` — build here: in a `commit: manual` app, stage and carry on. *a manual commit is the human's*
- `skills/build/prompts/implementer.md:216` — `commit: manual` — `git add` and stop, do not `git commit`. *decided in the brief; parsed by `dispatch.mjs` `commitTexts`, asserted by `dispatch.test.mjs:176`*
- `skills/resume/AGENT-MODE.md:54` — never edit the config — park as a human step. *the config is the human's to change*
- `skills/resume/REFERENCE.md:329` — a bare "approve?" with nothing summarized is not an approval. *protects every human approval — see Borderline*
- `skills/resume/SKILL.md:109` — `blocked:` set → `⛔ parked`, offer to unpark. *a park is a hold only the human lifts — see Borderline*
- `skills/resume/SKILL.md:243` — a fix in a `commit: manual` app is staged for the human. *a manual commit is the human's*
- `skills/resume/SKILL.md:303` — `--auto`: the walk is the terminal state. *the walk and sign-off*
- `skills/resume/SKILL.md:304` — `--auto`: never commit in a `commit: manual` app. *a manual commit is the human's*
- `skills/resume/SKILL.md:399` — print the PR body in full before asking. *PR approval: the human approves what the PR will say*
- `skills/resume/SKILL.md:439` — `commit: manual` — committing is an explicit user call. *a manual commit is the human's*
- `skills/revise/SKILL.md:134` — a fix in a `commit: manual` app is staged, not committed. *a manual commit is the human's*
- `skills/update/SKILL.md:58` — don't remove a project-scope install unasked. *it edits the repo's committed `.claude/settings.json` — the human's config*
- `skills/verify/SKILL.md:73` — `walk: none` → offer the walk, never READY. *the walk is the human's; nothing is READY that nobody looked at*

**keep: irreversible** (12)

- `skills/archive/SKILL.md:75` — never pushes, never deletes a folder's only docs, never `SHIPPED` an unsigned feature. *push and folder deletion; also guards `SHIPPED` (record)*
- `skills/build/EXECUTION.md:59` — on `base_branch`, dispatch and commit nothing. *work reaches the base branch only through a PR (landing on the target); no script refuses it (grep: `dispatch.mjs`/`advance.mjs` have no base-branch guard)*
- `skills/build/EXECUTION.md:371` — do not delete the workspace. *the workspace is git-ignored — deleting it loses the ledger, reports and `walk.md` the walk and sign-off read*
- `skills/build/SKILL.md:398` — do not delete the workspace. *as EXECUTION:371*
- `skills/resume/REFERENCE.md:517` — no dispatch or commit on `base_branch`. *work reaches the base only through a PR; no script refuses it*
- `skills/resume/REFERENCE.md:524` — the family never writes to the ticket system. *an outward action*
- `skills/resume/REFERENCE.md:1040` — pending dev-DB migrations: ask, don't assume or skip. *applying a migration to the human's dev database — see Borderline*
- `skills/resume/SKILL.md:401` — open the PR only on a sign-off, no hold, not the base; ask once. *opening a PR*
- `skills/ship/SKILL.md:62` — never delete a converted folder's existing docs. *deleting docs this pipeline did not write*
- `skills/ship/SKILL.md:190` — shipping does not update the ticket system. *an outward action, the human's to make*
- `skills/ship/SKILL.md:210` — do not delete a legacy folder's docs. *condensing destroys the only copy*
- `skills/tidy/SKILL.md:75` — never pushes, deletes a remote branch, drops a stash, or deletes unmerged work unasked. *push and branch deletion*

**keep: record** (11)

- `skills/agent-walk/SKILL.md:22` — the agent's sign-off is never the human's — no `✅ SIGNED OFF`, no `/builder:signoff`. *a sign-off only the human's command may write*
- `skills/prototype/SKILL.md:81` — after the go-ahead the design layer is frozen — change via revise. *the frozen contract (the design is the contract) reopened only through revise*
- `skills/resume/REFERENCE.md:784` — the contract freezes; only `/builder:revise` reopens it. *a frozen contract reopened only through revise*
- `skills/resume/REFERENCE.md:1112` — a prior pipeline's "verified" is not our sign-off. *writing a sign-off any other way forges the gate*
- `skills/resume/SKILL.md:155` — conversion: don't delete old docs, don't translate "verified" into a sign-off. *a sign-off only the human's command may write*
- `skills/revise/SKILL.md:77` — heading `## 🔴 The contract row — the only way a freeze re-opens`. *a frozen contract reopened only through revise; preview `source` cites it*
- `skills/ship/SKILL.md:36` — no PASS → no condense. *the condense writes the sign-off header; an unwalked feature loses its plan*
- `skills/ship/SKILL.md:95` — never `SHIPPED` with no PR or no sign-off. *`SHIPPED` only on shipped work (`condense.mjs --ship` also refuses both)*
- `skills/ship/SKILL.md:116` — archive collision check first (feature and program). *only half is script-enforced: `condense.mjs:228` throws on a feature collision before writing, but on a program collision `condense.mjs:304–305` flips PROGRAM.md to `✅ SHIPPED` and `:307` then skips the archive move silently — the half-shipped tree the line warns about. The sweep keeps the program clause; the feature half may shrink to "`condense.mjs --ship` refuses it"*
- `skills/signoff/SKILL.md:49` — walk readiness gates a PASS. *a PASS on an app that wasn't running is a false sign-off — see Borderline*
- `skills/signoff/SKILL.md:71` — capture which apps were exercised — one app is PARTIAL. *a PASS that covered one of two apps is a false sign-off — see Borderline*

### Delete (2)

- `skills/resume/AGENT-MODE.md:89` — go-ahead row: "a go-ahead is never a reason to park". **Why it is safe:** duplicate of AGENT-MODE.md:16. The sweep removes the whole sentence `🔴 **A go-ahead is never a reason to park**, however many decisions were auto-ruled on the way to it: handing the feature to agents was the go-ahead.` from the table cell; the cell keeps "as `--auto`: the recommendation, recorded `auto (recommended)`." and "A run that wrote `blocked: "no human go-ahead …"` misread this table".
- `skills/resume/SKILL.md:48` — building outranks recording (pointer). **Why it is safe:** duplicate of REFERENCE.md:20 (§The first principle), which resume reads. The sweep removes the whole line `🔴 **Building the feature outranks recording it** (REFERENCE §The first principle).` and the blank line after it.

No line was found that is a patch for a failure nobody can name: every other marker names its reason, so it is kept or made `plain`. Each delete is a duplicate of a line the same reader already reads; the bullet says exactly what the sweep removes.

### Borderline (proposed class, and why)

- `skills/agent/SKILL.md:110` (the test plan is asked before the dry run) — **proposed `keep: gate`.** The test plan is the human's choice of how much they walk and where the work lands (*Walk it yourself before it lands?*), and plan takes it together with the go-ahead. The case for `plain`: it is an ordering rule inside `/builder:agent`, and the picks are still asked if the order slips.
- `skills/resume/REFERENCE.md:329` (a bare "approve?" with nothing summarized is not an approval) and `skills/spec/SKILL.md:61` (never "Right / Change something" for an open decision) — **proposed `keep: gate` for REFERENCE:329 and `plain` for spec:61.** REFERENCE:329 is what makes every approval point, the go-ahead included, mean something. spec:61 is about the picker's shape: the decision is recorded either way, and its OPEN row still blocks the go-ahead (the SPEC template's comment says so). The case for `keep` on spec:61: an approve-style picker on an OPEN decision lets a ruling be taken without the human actually choosing. REFERENCE:325 (how the review is shown) is `plain`.
- `skills/resume/SKILL.md:109` (`blocked:` set → `⛔ parked`, offer to unpark) — **proposed `keep: gate`.** A park is a hold that only the human lifts, through the picker the line requires. The glyph also works as the state label the status tables print, so `plain` (dropping it as a label) is also defensible.
- `skills/resume/REFERENCE.md:1040` (pending dev-DB migrations: ask, don't assume) — **proposed `keep: irreversible`.** Applying a migration to the human's dev database is an outward action that can't be taken back, and `apply_mode` is the config's (the human's) setting. The case for `plain`: it is the dev database, not production.
- `skills/signoff/SKILL.md:49` (walk readiness gates a PASS), `:71` (one app walked of two is PARTIAL) and `skills/resume/SKILL.md:207` (never print the walk or name `/builder:signoff` over pending readiness), all the same readiness rule — **proposed `keep: record` for signoff:49 and :71, `plain` for resume:207.** The signoff lines stop a PASS from going into the sign-off record when it isn't true. resume:207 runs earlier and only decides what to print, and the record can't be written without passing signoff:49. The case for `plain` on the signoff pair: the human is present and gives the verdict, so the gate holds either way. The case for `keep` on resume:207: it is where the human is first sent to walk a build that isn't running. `verify/SKILL.md:110` and `revise/SKILL.md:139` are `plain`.
- `skills/resume/SKILL.md:107`, `skills/revise/SKILL.md:16` and `skills/signoff/SKILL.md:30` (a `SHIPPED` header → run no step) — **proposed `plain`.** These are routing: the record they protect is written by ship alone, and `ship/SKILL.md:95` keeps its marker. The case for `keep: record`: running signoff or revise on shipped work would rewrite a shipped record.
- `skills/brainstorm/SKILL.md:271` (never look outside the repo unasked) — **proposed `plain`.** An outside search needs consent, but it is neither irreversible nor one of the outward actions the spec names (push, PR, landing). If you count sending the project's terms to a search as outward, it becomes `keep: irreversible`.
- `skills/ship/SKILL.md:116` (archive collision check) — **proposed `keep: record`** (was `script` in the first draft). The line guards the record ("has it shipped?" answering for the wrong feature, a half-shipped tree). `condense.mjs --ship` refuses only the feature half (`:228`). On a program collision it flips PROGRAM.md to `✅ SHIPPED` (`:304–305`) and then quietly skips the archive move (`:307`), so the line is the only guard for the program half. The case for splitting it: `script` for the feature clause, and the program clause kept as its own sentence.
- `skills/resume/REFERENCE.md:730`, **capitals table** (`NEVER` in the SPEC template's §Decisions comment) — **proposed: leave it with its `deferred` 🔴 line.** It is neither `reword` nor `label`. Rewording it would change what is written into every SPEC.md, which is a non-goal. The cap test's capitals allowlist (Task 6) must list it beside the `label` row.
- `skills/verify/SKILL.md:118` (staged-but-unapproved manual commits are not landed; say so, it is the human's call) — **proposed `plain`**, alongside the `commit: manual` gate rows (implementer:216, build:277/:413, CONVERSATION:329, resume:243/:304/:439, revise:134), which are all `keep: gate`. verify:118 tells verify how to *report* the staged state; it stops no commit. The case for `keep: gate`: a verify that reads staged work as a failure might push the agent to commit it to make it "landed".

## Table 1 — every 🔴 / ⛔

`where` is the lister's hint (`code` = inside a fence). Prompt bodies in `build/prompts/` are fenced and count as emphasis.

| file:line | glyph | where | the rule in a few words | class | note |
|---|---|---|---|---|---|
| `PROJECT.template.md:157` | 🔴 | prose | the constraints block is pasted verbatim into every brief | `plain` | a writing instruction for the block; `dispatch.mjs` does the pasting |
| `commands/fleet/status.md:19` | 🔴 | prose | every `## Parked` entry gets a picker | `plain` | presentation of choices the human already owns; the park itself is the gate, not this line |
| `skills/agent-walk/SKILL.md:19` | 🔴 | prose | the scripts are idempotent — re-run after a crash | `script` | `advance.mjs` / `condense.mjs` / `dispatch.mjs` look before writing and print `already applied` / `already condensed` |
| `skills/agent-walk/SKILL.md:22` | 🔴 | prose | the agent's sign-off is never the human's — no `✅ SIGNED OFF`, no `/builder:signoff` | `keep: record` | a sign-off only the human's command may write |
| `skills/agent-walk/SKILL.md:54` | 🔴 | prose | the walk subagent runs in the foreground | `plain` | a headless run exits when its turn ends |
| `skills/agent-walk/SKILL.md:80` | 🔴 | prose | between rounds, honour a `.pause` request and park | `keep: gate` | the pause is the human's hold (`/builder:revise` on a feature agents are running) |
| `skills/agent-walk/SKILL.md:119` | 🔴 | prose | the walker runs no tests and no build | `plain` | a build rewrites what the walk env serves; tests are the verifier's |
| `skills/agent-walk/SKILL.md:217` | ⛔ | prose | `📍 … ⛔ parked …` footer | `printed` | inside the footer block the step prints |
| `skills/agent/SKILL.md:42` | 🔴 | prose | a `waiting for your walk` park is never unparked by agents | `keep: gate` | protects the human walk |
| `skills/agent/SKILL.md:49` | 🔴 | prose | `inSession` / `sharedWith` rows never offered | `script` | `fleet.mjs` pre-flight refuses both (`… is being built in a session right now`, `… is on <branch> with …`) |
| `skills/agent/SKILL.md:78` | ⛔ | prose | `⛔ <feature> — parked …` row | `printed` | inside the printed dry-run block |
| `skills/agent/SKILL.md:110` | 🔴 | prose | the test plan is asked before the dry run | `keep: gate` | the test plan (how much the human walks, where it lands) is taken with the go-ahead — see Borderline |
| `skills/align/SKILL.md:30` | 🔴 | prose | align writes to the feature folder and nothing else | `plain` | the design source belongs to the `design.owned_by` commands |
| `skills/align/SKILL.md:56` | 🔴 | prose | read owner notes with the configured tool | `plain` | reading by eye misses a pending note |
| `skills/align/SKILL.md:83` | 🔴 | prose | trace to every in-scope consumer | `plain` | two consumers diverge silently |
| `skills/archive/SKILL.md:75` | 🔴 | prose | never pushes, never deletes a folder's only docs, never `SHIPPED` an unsigned feature | `keep: irreversible` | push and folder deletion; also guards `SHIPPED` (record) |
| `skills/audit/SKILL.md:52` | 🔴 | prose | heading `## 🔴 The pass cap` | `plain` | procedure, not a boundary; no script counts passes. Heading pointers updated in Task 6 (preview `source` ×2, `skills-consistency.test.mjs:421`) |
| `skills/audit/SKILL.md:62` | ⛔ | prose | pass 3+ — `⛔ never` | `plain` | table cell of the pass cap; the cell keeps "never" |
| `skills/audit/SKILL.md:85` | 🔴 | prose | item 3, the cross-app contract audit | `plain` | the line already says why (its misses ship) |
| `skills/audit/SKILL.md:102` | 🔴 | prose | an unresolved `contract:` finding blocks the plan | `plain` | written as a `blocked:` row; the plan precondition reads it |
| `skills/audit/SKILL.md:126` | 🔴 | prose | a surface exists once per consumer | `plain` | inventory every copy |
| `skills/audit/SKILL.md:136` | 🔴 | prose | every design open question gets a disposition | `plain` | an undisposed one is a mid-build surprise |
| `skills/audit/SKILL.md:144` | 🔴 | prose | never start/stop a server or build a design item | `plain` | that is the design pipeline's work |
| `skills/audit/SKILL.md:168` | 🔴 | prose | run `check-obligations.mjs` in written-spec mode too | `plain` | its obligations are not prototype-specific |
| `skills/audit/SKILL.md:178` | 🔴 | prose | this step never writes the design | `plain` | routes to `design.owned_by` |
| `skills/benchmark/SKILL.md:62` | 🔴 | prose | never launch the suite as a background task | `plain` | the session ending kills it; `bench-suite.mjs` refuses `run` without `--detach`, not `run_in_background` |
| `skills/benchmark/SKILL.md:128` | 🔴 | prose | never launch `bench.mjs` as a background task | `plain` | same reason as :62 |
| `skills/brainstorm/CONVERSATION.md:89` | 🔴 | prose | settled rows keep their Why, rejected options their reason | `plain` | the spec is written from these columns |
| `skills/brainstorm/CONVERSATION.md:126` | 🔴 | prose | self-check: no question about a term not yet located in code | `plain` | asking the user to define their own codebase's word is the failure |
| `skills/brainstorm/CONVERSATION.md:156` | 🔴 | prose | every question that waits on the user is a picker | `plain` | presentation rule |
| `skills/brainstorm/CONVERSATION.md:183` | 🔴 | prose | one menu per screen | `plain` | presentation rule |
| `skills/brainstorm/CONVERSATION.md:195` | 🔴 | prose | one question per turn | `plain` | presentation rule |
| `skills/brainstorm/CONVERSATION.md:217` | 🔴 | prose | the briefing explains, the picker chooses | `plain` | presentation rule |
| `skills/brainstorm/CONVERSATION.md:329` | 🔴 | prose | small path: in a `commit: manual` app, stage and stop | `keep: gate` | a manual commit is the human's |
| `skills/brainstorm/SKILL.md:82` | 🔴 | prose | ground every term in the code before the first reply | `plain` | cited by `skills-consistency.test.mjs:622` |
| `skills/brainstorm/SKILL.md:271` | 🔴 | prose | never look outside the repo unasked | `plain` | consent for an outside search — see Borderline |
| `skills/brainstorm/SKILL.md:300` | 🔴 | prose | discovery is answered by picking | `plain` | restates CONVERSATION §Ways on for discovery |
| `skills/build/EXECUTION.md:22` | 🔴 | prose | scripts are idempotent — re-run after a crash | `script` | `advance.mjs` / `dispatch.mjs` print `already applied` and skip recorded lines |
| `skills/build/EXECUTION.md:52` | 🔴 | prose | a shell variable does not survive between Bash calls | `plain` | the brief lands at `/task-1-brief.md` |
| `skills/build/EXECUTION.md:59` | 🔴 | prose | on `base_branch`, dispatch and commit nothing | `keep: irreversible` | work reaches the base branch only through a PR (landing on the target); no script refuses it (grep: `dispatch.mjs`/`advance.mjs` have no base-branch guard) |
| `skills/build/EXECUTION.md:87` | 🔴 | prose | scan row: a task whose Files leave its `App:` | `script` | `plan-slices.mjs --scan` prints this row (its header: "a task's Files outside its App") |
| `skills/build/EXECUTION.md:117` | 🔴 | prose | always name the model on every dispatch | `script` | `dispatch.mjs` prints the Agent call with its `model` (`modelFor`); build §Dispatch says send it as printed. Nothing refuses a call sent without a model, so the sweep keeps the one-clause why: an omitted model inherits the session's, often the most expensive |
| `skills/build/EXECUTION.md:130` | 🔴 | prose | batch only within one app | `plain` | the one-app phase |
| `skills/build/EXECUTION.md:203` | 🔴 | prose | never ignore an escalation or retry unchanged | `plain` | upstream rule; the reasons are the assess list above it |
| `skills/build/EXECUTION.md:229` | 🔴 | prose | do not pre-judge findings | `plain` | the line names the tell |
| `skills/build/EXECUTION.md:289` | 🔴 | prose | never fix findings in the controller | `plain` | controller fixes skip review |
| `skills/build/EXECUTION.md:371` | ⛔ | prose | do not delete the workspace | `keep: irreversible` | the workspace is git-ignored — deleting it loses the ledger, reports and `walk.md` the walk and sign-off read |
| `skills/build/SKILL.md:43` | 🔴 | prose | scripts are idempotent — re-run after a crash | `script` | `advance.mjs` / `dispatch.mjs` / `walk-script.mjs` / `handoff.mjs` print `already applied` or rewrite identically |
| `skills/build/SKILL.md:76` | 🔴 | prose | a red verdict is a stop wherever it is read | `plain` | fix dispatch against the introducing task |
| `skills/build/SKILL.md:92` | ⛔ | prose | never hand back to the plan step for the go-ahead | `plain` | routing; the go-ahead itself is taken in the same row |
| `skills/build/SKILL.md:109` | 🔴 | prose | re-resolve the workspace path inline | `plain` | restates EXECUTION:52 for this skill's command |
| `skills/build/SKILL.md:142` | 🔴 | prose | §Contract in every brief, with its frozen status | `script` | `dispatch.mjs` writes `## §Contract — <status>` verbatim into every brief |
| `skills/build/SKILL.md:163` | 🔴 | prose | every dispatch is rendered by `dispatch.mjs`, never typed | `script` | the step is one `dispatch.mjs` call |
| `skills/build/SKILL.md:215` | 🔴 | prose | batch only within one app | `plain` | restates EXECUTION:130 |
| `skills/build/SKILL.md:222` | 🔴 | prose | under `--agent-walk`, honour a `.pause` request after each task | `keep: gate` | the pause is the human's hold (as agent-walk:80) |
| `skills/build/SKILL.md:241` | 🔴 | prose | *fresh* — the verdict names the sha it ran at | `plain` | the craft skill's rule; "iron law" wording goes with Task 7 |
| `skills/build/SKILL.md:244` | ⛔ | prose | no cross-app walk at the phase close | `plain` | the merge tier and the walk cover it |
| `skills/build/SKILL.md:246` | 🔴 | prose | a red phase does not close | `plain` | fix dispatch, then the tier again |
| `skills/build/SKILL.md:248` | 🔴 | prose | an env-broken verdict does not close either | `plain` | the tests never ran |
| `skills/build/SKILL.md:262` | 🔴 | prose | the producer's phase close freezes the contract | `plain` | writing the freeze is procedure (one `advance.mjs` call); reopening it is what the record rule guards (revise:77) |
| `skills/build/SKILL.md:277` | 🔴 | prose | heading “🔴 A phase in a commit: manual app closes differently” | `keep: gate` | the section is the manual-commit gate; preview `source` cites it |
| `skills/build/SKILL.md:350` | 🔴 | prose | walk readiness before the walk script | `plain` | a green verdict is not a walkable app |
| `skills/build/SKILL.md:372` | 🔴 | prose | the walk script is per app | `plain` | one app named = half a sign-off |
| `skills/build/SKILL.md:398` | ⛔ | prose | do not delete the workspace | `keep: irreversible` | as EXECUTION:371 |
| `skills/build/SKILL.md:413` | 🔴 | prose | build here: in a `commit: manual` app, stage and carry on | `keep: gate` | a manual commit is the human's |
| `skills/build/prompts/final-reviewer.md:58` | 🔴 | code | cross-app consistency check | `plain` | prompt body; the line says why (no per-task review saw two apps) |
| `skills/build/prompts/implementer.md:73` | 🔴 | code | do not run the app's whole suite | `plain` | prompt body; the verifier runs it on commit |
| `skills/build/prompts/implementer.md:216` | 🔴 | prose | `commit: manual` — `git add` and stop, do not `git commit` | `keep: gate` | decided in the brief; parsed by `dispatch.mjs` `commitTexts`, asserted by `dispatch.test.mjs:176` |
| `skills/build/prompts/implementer.md:224` | 🔴 | prose | craft skills passed as paths, not pasted | `script` | `dispatch.mjs` fills `[TDD_PATH]`… with `skillPath(...)` absolute paths |
| `skills/build/prompts/task-reviewer.md:71` | 🔴 | code | a change outside [APP] is a finding | `plain` | prompt body; the phase is one app's |
| `skills/check/SKILL.md:14` | 🔴 | prose | stateless: writes nothing but the punch list | `plain` | the design belongs to `design.owned_by` |
| `skills/check/SKILL.md:50` | 🔴 | prose | read owner notes with the configured tool | `plain` | a pending note is an unreflected ruling |
| `skills/check/SKILL.md:62` | 🔴 | prose | states enumerated from an instance, not the source | `plain` | a whole variant axis is invisible |
| `skills/check/SKILL.md:91` | 🔴 | prose | roles are the axis designs skip | `plain` | ask explicitly |
| `skills/check/SKILL.md:153` | 🔴 | prose | every design-changing option is a `design.owned_by` command | `plain` | this family proposes, it does not edit |
| `skills/fleet/SKILL.md:146` | ⛔ | prose | status line keeps `⛔ <feature> needs you` | `printed` | quotes the status line |
| `skills/fleet/SKILL.md:168` | 🔴 | prose | a stop never reaches the user as a line to act on — raise each picker | `plain` | as commands/fleet/status.md:19 |
| `skills/fleet/SKILL.md:185` | ⛔ | prose | status line keeps `⛔ <feature>` | `printed` | quotes the status line |
| `skills/fleet/SKILL.md:246` | 🔴 | prose | never launch the fleet as a background task | `plain` | the session's end kills it mid-run; cited by `skills-consistency.test.mjs:273` |
| `skills/fleet/SKILL.md:256` | ⛔ | prose | watcher output led by `⛔ waiting on you: …` | `printed` | quotes the watcher's output |
| `skills/fleet/SKILL.md:309` | ⛔ | prose | status line reads `⛔ <feature>: <why>` | `printed` | quotes the status line |
| `skills/fleet/SKILL.md:312` | ⛔ | prose | status line `⛔ <feature> needs you: …` | `printed` | quotes the status line |
| `skills/fleet/SKILL.md:313` | ⛔ | prose | the brief says `⛔ <feature> needs you — …` | `printed` | quotes the session brief |
| `skills/fleet/SKILL.md:336` | 🔴 | prose | never just relay a park — raise its picker | `plain` | as fleet:168 |
| `skills/init/SKILL.md:75` | 🔴 | prose | the `agent_walk` block is always written | `plain` | without it there is no agent mode; cited by `skills-consistency.test.mjs:893` |
| `skills/init/SKILL.md:144` | 🔴 | prose | `--update`: a missing `agent_walk:` block is the biggest gap | `plain` | same reason as :75 |
| `skills/intake/SKILL.md:128` | 🔴 | prose | this step never edits the design | `plain` | routes to `design.owned_by` |
| `skills/plan/PLAN-FORMAT.md:68` | 🔴 | prose | a task touches exactly one app | `plain` | the verifier waits on one app per phase |
| `skills/plan/PLAN-FORMAT.md:74` | 🔴 | prose | the steps follow the TDD cycle | `plain` | the failing test is what makes it worth having |
| `skills/plan/PLAN-FORMAT.md:197` | 🔴 | prose | nothing between task blocks or after the last | `plain` | `task-brief` hands stray text to a task; it does not refuse it |
| `skills/plan/PLAN-FORMAT.md:234` | 🔴 | prose | behaviour coverage by reading, never by running code | `plain` | planning writes no code |
| `skills/plan/SKILL.md:65` | ⛔ | prose | a `build-time risk` row is no blocker and no reason for another pass | `plain` | the cap is spent |
| `skills/plan/SKILL.md:85` | 🔴 | prose | heading `## 🔴 One app per phase, the producer before its consumers` | `plain` | derivation rule, not a boundary; no script refuses a two-app phase. Pointers (preview `source`) updated in Task 6 |
| `skills/plan/SKILL.md:101` | 🔴 | prose | the producer's close is the freeze | `plain` | as build:262 |
| `skills/plan/SKILL.md:104` | 🔴 | prose | the cross-app E2E walk is last | `plain` | ordering rule |
| `skills/plan/SKILL.md:134` | 🔴 | prose | merging never crosses an app boundary | `plain` | the one-app phase |
| `skills/plan/SKILL.md:156` | 🔴 | prose | this step never parks under `--agent-walk` | `plain` | handing to agents was the go-ahead |
| `skills/plan/SKILL.md:199` | 🔴 | prose | verify the one-app rule mechanically | `plain` | self-review item |
| `skills/plan/SKILL.md:207` | 🔴 | prose | nothing follows the last task block | `plain` | `task-brief` reads to end of file |
| `skills/plan/SKILL.md:381` | 🔴 | prose | `--auto` / `--agent-walk` never ask | `plain` | nobody is there to answer |
| `skills/prototype/SKILL.md:15` | 🔴 | prose | this skill writes nothing | `plain` | it routes into the `design.owned_by` commands |
| `skills/prototype/SKILL.md:42` | 🔴 | prose | read notes with the configured tool, never as test data | `plain` | a reading by eye misses one |
| `skills/prototype/SKILL.md:54` | 🔴 | prose | states from the source component, never an instance | `plain` | as check:62 |
| `skills/prototype/SKILL.md:81` | ⛔ | prose | after the go-ahead the design layer is frozen — change via revise | `keep: record` | the frozen contract (the design is the contract) reopened only through revise |
| `skills/resume/AGENT-MODE.md:16` | 🔴 | prose | a go-ahead is never a reason to park | `plain` | handing to agents was the go-ahead |
| `skills/resume/AGENT-MODE.md:19` | 🔴 | prose | never call AskUserQuestion or ExitPlanMode headless | `plain` | nobody answers; the run hangs. No script blocks the tools (grep: no `disallowedTools` in `fleet.mjs`) |
| `skills/resume/AGENT-MODE.md:22` | 🔴 | prose | nothing runs in the background, no turn ends waiting | `plain` | a headless run exits when its turn ends |
| `skills/resume/AGENT-MODE.md:40` | 🔴 | prose | agent mode builds to done, does not park on work | `plain` | parks are for open product decisions |
| `skills/resume/AGENT-MODE.md:54` | 🔴 | prose | never edit the config — park as a human step | `keep: gate` | the config is the human's to change |
| `skills/resume/AGENT-MODE.md:89` | 🔴 | prose | go-ahead row: "a go-ahead is never a reason to park" | `delete` | duplicate of AGENT-MODE.md:16. The sweep removes the whole sentence `🔴 **A go-ahead is never a reason to park**, however many decisions were auto-ruled on the way to it: handing the feature to agents was the go-ahead.` from the table cell; the cell keeps "as `--auto`: the recommendation, recorded `auto (recommended)`." and "A run that wrote `blocked: "no human go-ahead …"` misread this table" |
| `skills/resume/AGENT-MODE.md:104` | 🔴 | prose | a fresh context per stage under `--no-dev-env` | `plain` | the run ends at the audit and go-ahead commits |
| `skills/resume/REFERENCE.md:8` | 🔴 | prose | the plugin knows nothing about your project | `plain` | read the config first |
| `skills/resume/REFERENCE.md:20` | 🔴 | prose | building the feature outranks recording it | `plain` | git history is the record |
| `skills/resume/REFERENCE.md:42` | 🔴 | prose | a shell variable does not survive between Bash calls | `plain` | as EXECUTION:52 |
| `skills/resume/REFERENCE.md:56` | 🔴 | prose | prefer `$CLAUDE_PLUGIN_ROOT` | `plain` | portable across install shapes |
| `skills/resume/REFERENCE.md:66` | 🔴 | prose | `${CLAUDE_CONFIG_DIR:-$HOME/.claude}`, never `~/.claude` | `plain` | the config dir moves |
| `skills/resume/REFERENCE.md:69` | 🔴 | prose | no bare `…/plugins/*/…` glob | `plain` | zsh aborts on an unmatched glob |
| `skills/resume/REFERENCE.md:70` | 🔴 | prose | `sort -V \| tail -1`, not `head -1` | `plain` | picks the newest version |
| `skills/resume/REFERENCE.md:83` | 🔴 | prose | `verify.mjs` is the only way tests are run | `plain` | table cell; the verifier section says why |
| `skills/resume/REFERENCE.md:99` | 🔴 | prose | every script is idempotent — re-run it | `script` | `advance.mjs` / `condense.mjs` print `already applied` / `already condensed` / `already shipped` |
| `skills/resume/REFERENCE.md:132` | 🔴 | prose | a one-app command or route is not md on its own | `plain` | sizing rule |
| `skills/resume/REFERENCE.md:138` | 🔴 | prose | a slice is shippable only if usable alone | `plain` | sizing rule |
| `skills/resume/REFERENCE.md:149` | 🔴 | prose | in a multi-app repo, rule 4 bites | `plain` | contracts, not file count |
| `skills/resume/REFERENCE.md:211` | ⛔ | prose | `⛔ parked` row of the "go" table | `printed` | names the status glyph the user sees, in backticks |
| `skills/resume/REFERENCE.md:305` | 🔴 | prose | the text above a picker explains, never a second menu | `plain` | presentation rule |
| `skills/resume/REFERENCE.md:325` | 🔴 | prose | no approval asks anyone to read a file | `plain` | what an approval shows; the gate itself is :329 |
| `skills/resume/REFERENCE.md:329` | 🔴 | prose | a bare "approve?" with nothing summarized is not an approval | `keep: gate` | protects every human approval — see Borderline |
| `skills/resume/REFERENCE.md:364` | 🔴 | prose | the last part ends with the step's ways on | `plain` | presentation rule |
| `skills/resume/REFERENCE.md:484` | 🔴 | prose | no review printed under `--auto` / `--agent-walk` | `plain` | nobody reads it |
| `skills/resume/REFERENCE.md:517` | 🔴 | prose | no dispatch or commit on `base_branch` | `keep: irreversible` | work reaches the base only through a PR; no script refuses it |
| `skills/resume/REFERENCE.md:524` | 🔴 | prose | the family never writes to the ticket system | `keep: irreversible` | an outward action |
| `skills/resume/REFERENCE.md:730` | 🔴 | code | SPEC template: never quote the prompt as the ruling | `deferred` | the §Decisions comment copied into every SPEC.md |
| `skills/resume/REFERENCE.md:762` | 🔴 | prose | every config app gets a §Apps row | `script` | `check-obligations.mjs` fails on a missing row ("§Apps has no row for …") |
| `skills/resume/REFERENCE.md:784` | 🔴 | prose | the contract freezes; only `/builder:revise` reopens it | `keep: record` | a frozen contract reopened only through revise |
| `skills/resume/REFERENCE.md:819` | 🔴 | prose | nothing between task blocks | `plain` | restates PLAN-FORMAT:197 ("the two rules worth repeating") |
| `skills/resume/REFERENCE.md:821` | 🔴 | prose | one app per task and per phase | `plain` | restates PLAN-FORMAT:68 |
| `skills/resume/REFERENCE.md:838` | 🔴 | prose | program children ordered by the contract | `plain` | the phase rule one level up |
| `skills/resume/REFERENCE.md:841` | 🔴 | prose | children cut by value, never by layer | `plain` | every child costs a full pipeline |
| `skills/resume/REFERENCE.md:890` | 🔴 | prose | this family never writes the design | `plain` | the design belongs to the configured commands; capitals `NEVER` reworded |
| `skills/resume/REFERENCE.md:899` | 🔴 | prose | never report an unbuilt item as built | `plain` | as SCOPE-SELECTION:90 |
| `skills/resume/REFERENCE.md:915` | 🔴 | prose | verification-before-completion is what the verifier enforces | `plain` | craft-skill pointer |
| `skills/resume/REFERENCE.md:922` | 🔴 | prose | TDD outranks a contradicting plan step | `plain` | report the defect, don't follow it |
| `skills/resume/REFERENCE.md:941` | 🔴 | prose | no config section → say so and stop, don't guess | `plain` | missing-config rule |
| `skills/resume/REFERENCE.md:1002` | 🔴 | prose | a green verdict is not a walkable app | `plain` | readiness before anyone walks |
| `skills/resume/REFERENCE.md:1021` | 🔴 | prose | under the fleet, never run `start` or restart | `plain` | the fleet owns the walk env process |
| `skills/resume/REFERENCE.md:1032` | 🔴 | prose | under the fleet, walk migrations hit the walk DB, not dev | `script` | `fleet.mjs` `migrateAfterLanding` applies them to the dev DB only after landing (apply_mode agent, additive) |
| `skills/resume/REFERENCE.md:1040` | 🔴 | prose | pending dev-DB migrations: ask, don't assume or skip | `keep: irreversible` | applying a migration to the human's dev database — see Borderline |
| `skills/resume/REFERENCE.md:1058` | 🔴 | prose | an error on a changed surface is a defect, not a walk item | `plain` | fix dispatch, then readiness again |
| `skills/resume/REFERENCE.md:1094` | 🔴 | prose | the manifest is the discriminator | `plain` | legacy-layout routing |
| `skills/resume/REFERENCE.md:1104` | 🔴 | prose | conversion: do not rewrite the content | `plain` | the old analysis stays; git keeps it either way |
| `skills/resume/REFERENCE.md:1112` | 🔴 | prose | a prior pipeline's "verified" is not our sign-off | `keep: record` | writing a sign-off any other way forges the gate |
| `skills/resume/SCOPE-SELECTION.md:72` | 🔴 | prose | read the contract in full | `plain` | an unread open question is a mid-build surprise |
| `skills/resume/SCOPE-SELECTION.md:90` | 🔴 | prose | never report an unbuilt item as built | `plain` | honest reporting of the scope, not a pipeline record |
| `skills/resume/SKILL.md:27` | 🔴 | prose | scripts are idempotent — re-run after a crash | `script` | `advance.mjs` prints `already applied` |
| `skills/resume/SKILL.md:48` | 🔴 | prose | building outranks recording (pointer) | `delete` | duplicate of REFERENCE.md:20 (§The first principle), which resume reads. The sweep removes the whole line `🔴 **Building the feature outranks recording it** (REFERENCE §The first principle).` and the blank line after it |
| `skills/resume/SKILL.md:107` | ⛔ | prose | `✅ SHIPPED` → `⛔ DONE — run no step` | `plain` | routing; `SHIPPED` is written only by ship (ship:95 keeps) — see Borderline |
| `skills/resume/SKILL.md:109` | ⛔ | prose | `blocked:` set → `⛔ parked`, offer to unpark | `keep: gate` | a park is a hold only the human lifts — see Borderline |
| `skills/resume/SKILL.md:117` | ⛔ | prose | §Findings `blocked:` row → name it; the plan refuses | `plain` | routing; the plan precondition reads it (the fleet's `planReady` in `fleet-core.mjs`, not the session plan step) |
| `skills/resume/SKILL.md:155` | 🔴 | prose | conversion: don't delete old docs, don't translate "verified" into a sign-off | `keep: record` | a sign-off only the human's command may write |
| `skills/resume/SKILL.md:176` | 🔴 | prose | never quote the user's words as the ruling | `plain` | operationalize it |
| `skills/resume/SKILL.md:203` | ⛔ | prose | `⛔ not the merge tier` | `plain` | the merge tier runs beside the walk |
| `skills/resume/SKILL.md:205` | 🔴 | prose | walk readiness before the walk | `plain` | as REFERENCE:1002 |
| `skills/resume/SKILL.md:207` | ⛔ | prose | never print the walk or name `/builder:signoff` over pending readiness | `plain` | readiness procedure; the sign-off record rule is signoff:49 — see Borderline |
| `skills/resume/SKILL.md:236` | 🔴 | prose | the craft skills bind in `## Fixes` work | `plain` | no brief carries them here |
| `skills/resume/SKILL.md:243` | 🔴 | prose | a fix in a `commit: manual` app is staged for the human | `keep: gate` | a manual commit is the human's |
| `skills/resume/SKILL.md:283` | 🔴 | prose | children ordered by the contract | `plain` | restates REFERENCE:838 |
| `skills/resume/SKILL.md:303` | ⛔ | prose | `--auto`: the walk is the terminal state | `keep: gate` | the walk and sign-off |
| `skills/resume/SKILL.md:304` | ⛔ | prose | `--auto`: never commit in a `commit: manual` app | `keep: gate` | a manual commit is the human's |
| `skills/resume/SKILL.md:331` | ⛔ | prose | `⛔ <feature> needs you — <why>` | `printed` | the line the step prints |
| `skills/resume/SKILL.md:399` | 🔴 | prose | print the PR body in full before asking | `keep: gate` | PR approval: the human approves what the PR will say |
| `skills/resume/SKILL.md:401` | 🔴 | prose | open the PR only on a sign-off, no hold, not the base; ask once | `keep: irreversible` | opening a PR |
| `skills/resume/SKILL.md:439` | 🔴 | prose | `commit: manual` — committing is an explicit user call | `keep: gate` | a manual commit is the human's |
| `skills/resume/SKILL.md:448` | 🔴 | prose | then keep going | `plain` | continue unless a real decision is pending; capitals `KEEP GOING` lower-cased |
| `skills/resume/SURFACE-CHECK.md:19` | 🔴 | prose | a surface exists once per consumer | `plain` | as audit:126 |
| `skills/revise/SKILL.md:16` | ⛔ | prose | a `SHIPPED` header is DONE — run no step | `plain` | as resume:107 — see Borderline |
| `skills/revise/SKILL.md:34` | 🔴 | prose | a revision that hides a symptom without a cause | `plain` | debugging rule |
| `skills/revise/SKILL.md:39` | 🔴 | prose | check the premise in every app it names | `plain` | producer and consumers |
| `skills/revise/SKILL.md:70` | 🔴 | prose | never edit the design here | `plain` | routes to `design.owned_by`; the freeze is prototype:81 / revise:77 |
| `skills/revise/SKILL.md:77` | 🔴 | prose | heading `## 🔴 The contract row — the only way a freeze re-opens` | `keep: record` | a frozen contract reopened only through revise; preview `source` cites it |
| `skills/revise/SKILL.md:83` | 🔴 | prose | does it break a released build? | `plain` | a check the step makes; the line says why |
| `skills/revise/SKILL.md:94` | 🔴 | prose | name every consumer task to re-check when reopening | `plain` | part of the reopen procedure; the heading carries the record rule |
| `skills/revise/SKILL.md:113` | 🔴 | prose | a new task block names one app | `plain` | as PLAN-FORMAT:68 |
| `skills/revise/SKILL.md:134` | 🔴 | prose | a fix in a `commit: manual` app is staged, not committed | `keep: gate` | a manual commit is the human's |
| `skills/revise/SKILL.md:139` | 🔴 | prose | a change voids the sign-off for that app only | `plain` | scopes the re-walk |
| `skills/ship/SKILL.md:36` | ⛔ | prose | no PASS → no condense | `keep: record` | the condense writes the sign-off header; an unwalked feature loses its plan |
| `skills/ship/SKILL.md:41` | 🔴 | prose | the §Plan cut is keyed on the heading | `plain` | cutting by position takes later sections |
| `skills/ship/SKILL.md:62` | 🔴 | prose | never delete a converted folder's existing docs | `keep: irreversible` | deleting docs this pipeline did not write |
| `skills/ship/SKILL.md:95` | ⛔ | prose | never `SHIPPED` with no PR or no sign-off | `keep: record` | `SHIPPED` only on shipped work (`condense.mjs --ship` also refuses both) |
| `skills/ship/SKILL.md:116` | ⛔ | prose | archive collision check first (feature and program) | `keep: record` | only half is script-enforced: `condense.mjs:228` throws on a feature collision before writing, but on a program collision `condense.mjs:304–305` flips PROGRAM.md to `✅ SHIPPED` and `:307` then skips the archive move silently — the half-shipped tree the line warns about. The sweep keeps the program clause; the feature half may shrink to "`condense.mjs --ship` refuses it" |
| `skills/ship/SKILL.md:137` | 🔴 | prose | remove the workspace with `workspace --remove`, never `rm -rf` | `script` | `scripts/workspace --remove`; the harness refuses the `rm -rf` form |
| `skills/ship/SKILL.md:190` | 🔴 | prose | shipping does not update the ticket system | `keep: irreversible` | an outward action, the human's to make |
| `skills/ship/SKILL.md:210` | 🔴 | prose | do not delete a legacy folder's docs | `keep: irreversible` | condensing destroys the only copy |
| `skills/signoff/SKILL.md:30` | ⛔ | prose | `✅ SHIPPED` → run no step | `plain` | as resume:107 — see Borderline |
| `skills/signoff/SKILL.md:45` | 🔴 | prose | re-resolve the walk path inline | `plain` | shell state does not persist |
| `skills/signoff/SKILL.md:49` | 🔴 | prose | walk readiness gates a PASS | `keep: record` | a PASS on an app that wasn't running is a false sign-off — see Borderline |
| `skills/signoff/SKILL.md:57` | 🔴 | prose | staged manual-commit work is expected — say the tree is dirty | `plain` | a reporting note, not the commit gate itself |
| `skills/signoff/SKILL.md:62` | 🔴 | prose | this step is verification-before-completion | `plain` | craft-skill pointer |
| `skills/signoff/SKILL.md:71` | 🔴 | prose | capture which apps were exercised — one app is PARTIAL | `keep: record` | a PASS that covered one of two apps is a false sign-off — see Borderline |
| `skills/signoff/SKILL.md:86` | 🔴 | prose | in a fleet worktree everything happens there | `plain` | the main checkout's copy is stale |
| `skills/signoff/SKILL.md:163` | 🔴 | prose | never offer the after-sign-off choice when nothing is left | `plain` | ship in the same sitting |
| `skills/signoff/SKILL.md:240` | 🔴 | prose | one app's change does not void another's sign-off | `plain` | as revise:139 |
| `skills/spec/SKILL.md:43` | 🔴 | prose | no section-by-section approvals | `plain` | the review at §3 is the approval |
| `skills/spec/SKILL.md:61` | 🔴 | prose | never "Right / Change something" for a decision | `plain` | a decision is not an approval — see Borderline |
| `skills/spec/SKILL.md:114` | 🔴 | prose | program children ordered by the contract | `plain` | as REFERENCE:838 |
| `skills/tidy/SKILL.md:75` | 🔴 | prose | never pushes, deletes a remote branch, drops a stash, or deletes unmerged work unasked | `keep: irreversible` | push and branch deletion |
| `skills/update/SKILL.md:58` | 🔴 | prose | don't remove a project-scope install unasked | `keep: gate` | it edits the repo's committed `.claude/settings.json` — the human's config |
| `skills/verify/SKILL.md:33` | 🔴 | prose | re-resolve the path inline; read the merge tier, never re-run it | `plain` | shell state does not persist |
| `skills/verify/SKILL.md:41` | 🔴 | prose | under `--agent-walk` the verdict is written in this run | `plain` | a headless run exits |
| `skills/verify/SKILL.md:56` | 🔴 | prose | this skill is verification-before-completion | `plain` | craft-skill pointer; "iron law" wording goes with Task 7 |
| `skills/verify/SKILL.md:73` | 🔴 | prose | `walk: none` → offer the walk, never READY | `keep: gate` | the walk is the human's; nothing is READY that nobody looked at |
| `skills/verify/SKILL.md:90` | 🔴 | prose | the cross-app walk is not automatic on re-verify | `plain` | scope rule |
| `skills/verify/SKILL.md:110` | 🔴 | prose | a multi-app feature needs a walk of each app | `plain` | verify reads the sign-off's PARTIAL; the record rule is signoff:71 |
| `skills/verify/SKILL.md:118` | 🔴 | prose | staged-but-unapproved manual commits are not landed | `plain` | a reporting note; the gate is the stage-and-stop rows — see Borderline |
| `skills/verify/SKILL.md:135` | 🔴 | prose | the migration re-applies on a clean database | `plain` | local-state-only migrations fail in production |
| `skills/verify/SKILL.md:137` | 🔴 | prose | consumer parity against the frozen contract | `plain` | the check the multi-app repo exists for |
| `skills/verify/SKILL.md:197` | 🔴 | prose | run `check-obligations.mjs` in written-spec mode too | `plain` | as audit:168 |

## Table 2 — capitals (`listCapitals`)

Read with `node --input-type=module -e "import {listCapitals} from './scripts/markers.mjs'; …"` — 9 rows (`receiving-code-review` is excluded by the lister).

| file:line | word | text | class | note |
|---|---|---|---|---|
| `skills/resume/REFERENCE.md:730` | NEVER | 🔴 NEVER quote the user's prompt as the ruling | `deferred` | in the SPEC template's §Decisions comment, copied into every SPEC — left untouched with its 🔴 line; goes on the cap test's allowlist (see Borderline) |
| `skills/resume/REFERENCE.md:890` | NEVER | 🔴 **This family NEVER writes the design.** | `reword` | lower case, with the row's `plain` rewrite |
| `skills/resume/SURFACE-CHECK.md:52` | CRITICAL | … is architecture — CRITICAL; … drift — LOW | `label` | a severity name, paired with LOW |
| `skills/systematic-debugging/SKILL.md:50` | MUST | You MUST complete each phase before proceeding to the next. | `reword` | goes with the craft-skill rewrite (Task 7) |
| `skills/systematic-debugging/SKILL.md:180` | MUST | - MUST have before fixing | `reword` | goes with the craft-skill rewrite (Task 7) |
| `skills/systematic-debugging/root-cause-tracing.md:141` | NEVER | "NEVER fix just the symptom" (graphviz node) | `reword` | reference file: only its emphasis words are in scope; the node label and its edge at :145 change together |
| `skills/systematic-debugging/root-cause-tracing.md:145` | NEVER | -> "NEVER fix just the symptom" (graphviz edge) | `reword` | same node name as :141 |
| `skills/systematic-debugging/root-cause-tracing.md:154` | NEVER | **NEVER fix just where the error appears.** | `reword` | lower case |
| `skills/verification-before-completion/SKILL.md:88` | MUST | Run (MUST FAIL) | `reword` | goes with the craft-skill rewrite (Task 7) |

Counts: `reword` 7 · `label` 1 · `deferred` 1. Cap-test allowlist (`[file, word]`): `['skills/resume/SURFACE-CHECK.md', 'CRITICAL']`, `['skills/resume/REFERENCE.md', 'NEVER']` (line 730 only; line 890's goes).
