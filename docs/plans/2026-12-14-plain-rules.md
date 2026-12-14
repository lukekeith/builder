# Plain Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Emphasis markers in builder's skills mark only real boundaries, and the three copied craft skills shrink to purpose, criteria and reasons — measured on the bench before and after.

**Architecture:** A small lister script (`scripts/markers.mjs`) finds every emphasis marker; it feeds a hand-classified inventory the owner reviews, and a test that caps the count afterwards. The sweep (part A) and the craft-skill rewrite (part B) land as separate commits so either can be measured or reverted alone.

**Tech Stack:** Markdown skills, Node (`node:test`, no dependencies), `preview/preview.mjs`, `scripts/bench.mjs`, `claude plugin eval`.

**Spec:** `docs/specs/2026-12-14-plain-rules-design.md` — read it first; this plan argues from it.

## Global Constraints

- Work on `main`. Do not touch `codex/` (synced after the release) or `receiving-code-review/`.
- No change to what a skill prints or writes into a user's files, to a script's behaviour, or to `.claude/builder.md`. Status glyphs in printed or quoted output stay. The SPEC template's `🔴` line (`skills/resume/REFERENCE.md`, "NEVER quote the user's prompt…") stays, listed as deferred.
- **The keep rule** (spec §A): a `🔴`/`⛔` stays only on a line protecting a human gate, an irreversible or outward action, or the record's integrity. One emphasis per rule: a kept marker is not also bold-and-"never".
- A reworded rule keeps its meaning. `verification-before-completion` keeps "a command run in this pass".
- A test assertion on reworded text is rewritten to the new sentence in the same commit, never deleted.
- Every `SKILL.md` stays under 500 lines.
- Suite for skill edits (the full suite takes over 10 minutes and has two known failures in `bench-case.test.mjs` on 6.4.1 — "a fleet that runs past its timeout…" and "a timed-out fleet's recorded groups…"; those are not this plan's):
  `node --test scripts/test/skills-consistency.test.mjs scripts/test/skills-budget.test.mjs scripts/test/dispatch.test.mjs scripts/test/hooks.test.mjs scripts/test/markers.test.mjs && node preview/preview.mjs --check`
- Commits end with the session's `Co-Authored-By` line.
- Bench runs cost money and hours: confirm with the owner before each launch.

## Review Focus

1. **A kept boundary softened.** Every inventory row classed `keep` still carries its marker after the sweep, on a sentence that still forbids the same thing. → Task 4–6 step "check the keep rows".
2. **A heading renamed, a pointer left dangling.** Skills link to headings by `§<heading>` and by `#anchor`, `scripts/docs.mjs` maps steps to heading names, and preview stages cite them. → Task 6 step 2 greps all four.
3. **A printed glyph removed.** A `⛔`/`🔴` inside quoted output or a code block that shows what the user sees is output, not emphasis. → Task 3's `printed` class; preview spot check in Task 6.
4. **Meaning drift in a reworded rule.** "Never X" rewritten as "prefer not X". → reviewer reads each `plain` row's before/after; Task 4–6 commit bodies list them.
5. **An assertion deleted to get green.** → reviewer diffs `scripts/test/` for removed `assert` lines without a replacement.

---

### Task 1: The marker lister

**Files:**
- Create: `scripts/markers.mjs`
- Test: `scripts/test/markers.test.mjs`

**Interfaces:**
- Produces: `listMarkers(root: string): Array<{ file: string, line: number, glyph: '🔴'|'⛔', text: string, inCodeBlock: boolean }>` — one entry per glyph occurrence, `file` relative to `root`, over `skills/**/*.md`, `commands/**/*.md` and `PROJECT.template.md`, sorted by file then line. `listCapitals(root): Array<{ file, line, word, text }>` — whole-word `MUST|NEVER|CRITICAL|IMPORTANT` in the same files, skipping `skills/receiving-code-review/`. CLI: `node scripts/markers.mjs --list` prints `file:line<TAB>glyph<TAB>code|prose<TAB>text` per marker; `--counts` prints `🔴 <n>  ⛔ <n>  capitals <n>`.

- [ ] **Step 1: Write the failing test** — in a temp dir, write `skills/a/SKILL.md` with one prose `🔴 **Never** push`, one `⛔` inside a fenced block, and a line `this MUST hold`; and `skills/receiving-code-review/SKILL.md` with `**NEVER:**`. Assert `listMarkers` returns exactly two entries with `inCodeBlock` `false` then `true` and the right line numbers, and `listCapitals` returns one entry (`MUST`), none from `receiving-code-review`.
- [ ] **Step 2: Run** `node --test scripts/test/markers.test.mjs` — FAIL, module not found.
- [ ] **Step 3: Implement** `scripts/markers.mjs` (follow `scripts/docs.mjs` for the CLI/`isMain` pattern).
- [ ] **Step 4: Run** the test — PASS. Then `node scripts/markers.mjs --counts` on the repo: expect `🔴` about 190 (185 in `skills/` plus `commands/` and the template) and `⛔` about 29.
- [ ] **Step 5: Commit** `feat(markers): list every emphasis marker in the skills`.

### Task 2: The baseline

No file edits; nothing in Tasks 3–7 may touch `skills/` until these runs finish, since the bench reads the working tree.

- [ ] **Step 1:** Ask the owner to confirm the bench launch and which model to pin (`--model`). Record the model.
- [ ] **Step 2:** Evals: `claude plugin eval . --scaffold --allow-tools Bash --trust-plugin --threshold 0.8` (see `evals/README.md`). Save each case's score.
- [ ] **Step 3:** `node scripts/bench.mjs run tags --only builder --repeat 3 --model <m> --detach`, then `node scripts/bench.mjs run share --only builder --model <m> --detach` after it (one lock — they cannot overlap). Watch with `node scripts/bench.mjs status`.
- [ ] **Step 4:** Write `bench/results/2026-12-14-plain-rules.md` with a **Before (6.4.1)** table: per run — acceptance pass/fail, cost, turns; `tags` medians; eval scores; the model. Commit `docs(bench): plain rules — the baseline`.

### Task 3: The inventory, and the owner's review

**Files:**
- Create: `docs/plans/2026-12-14-plain-rules-inventory.md`

Can be written while Task 2's runs are going — it edits no skill.

- [ ] **Step 1:** Start from `node scripts/markers.mjs --list`. One table row per marker: `file:line | the rule in a few words | class | note`. Classes: `keep: gate` · `keep: irreversible` · `keep: record` · `plain` (stays as a plain sentence with when and why) · `script` (a script already refuses it — name the script) · `delete` (reason required) · `printed` (output glyph, untouched) · `deferred` (the SPEC template line).
- [ ] **Step 2:** Classify every row against the spec's keep rule. Already decided: the `commit: manual` instruction in `skills/build/prompts/implementer.md` (parsed by `dispatch.mjs` `commitTexts`) is `keep: gate`; the four `🔴` headings are classified like any other line.
- [ ] **Step 3:** Add a second table for `listCapitals` output: each row `reword` or `label` (a severity name, not emphasis).
- [ ] **Step 4:** Top of the file: counts per class, then three lists for the owner — **Keep**, **Delete**, **Borderline** (your proposed class and why).
- [ ] **Step 5:** Commit `docs(plans): plain rules — the marker inventory`. **Stop and hand the three lists to the owner. Tasks 4–7 start only after they approve; apply any reclassification they make to the file first.**

### Tasks 4, 5, 6: The sweep (part A)

Same procedure, three file groups, one commit each so a reviewer can reject one alone:

- **Task 4:** `skills/resume/*.md`.
- **Task 5:** `skills/build/*.md`, `skills/build/prompts/*.md`, the prompt strings in `scripts/dispatch.mjs` (around lines 503 and 558, "BEFORE fixing anything"), `scripts/test/dispatch.test.mjs`.
- **Task 6:** every other skill folder except the three craft skills and `receiving-code-review`; `commands/fleet/status.md`; `PROJECT.template.md`; the four `🔴` headings; the cap test.

For each task:

- [ ] **Step 1: Apply the inventory, row by row.** `keep` → the marker stays, any doubled bold/"never"/capitals on that sentence goes. `plain` → the marker goes; the sentence says when the rule applies and why in one line. `script` → cut to a clause naming the refusal, or delete where the script's message already says it. `delete` → remove. `printed`/`deferred` → untouched. Capitals rows marked `reword` → lower case, reworded.
- [ ] **Step 2: Fix what reads the changed text.** For each edited sentence, `grep -rn "<a distinctive phrase>" scripts/test/` and rewrite the assertion to the new sentence. Known ones: `skills-consistency.test.mjs:273` (fleet, "🔴 **Never** launch it as a background task"), `:622` (brainstorm, "2. **🔴 Ground it in the code"), `:893` (init, "🔴 **always written.**"), `dispatch.test.mjs:176` (the commit-manual line — if its wording changes, `commitTexts`' regex in `dispatch.mjs` must still match; its `(🔴\s*)?` group already allows either).
- [ ] **Step 3: Check the keep rows.** `node scripts/markers.mjs --list` for this task's files matches the inventory's `keep` + `printed` + `deferred` rows exactly — no more, no fewer.
- [ ] **Step 4: Run the suite** (Global Constraints). Stale preview stages: confirm from the diff that nothing a stage shows as printed changed, then `node preview/preview.mjs --stamp <ids>`.
- [ ] **Step 5: Commit** `refactor(skills): plain rules — <group>`, the body listing each `plain` row as `file: before → after` in a few words and each `delete` with its reason.

**Task 6 only, in addition:**

- [ ] **Headings.** For each of the four whose inventory class is not `keep`, drop the `🔴` from the heading, then update every pointer: `grep -rn "<heading text>" skills scripts preview codex/upstream.json` — the preview `source` strings (`skills/audit/SKILL.md §🔴 The pass cap` ×2, `skills/build/SKILL.md §🔴 A phase in a \`commit: manual\` app closes differently`, `skills/plan/SKILL.md §🔴 One app per phase, the producer before its consumers`, `skills/revise/SKILL.md §🔴 The contract row — the only way a freeze re-opens`), `skills-consistency.test.mjs:421`'s slice, any `§` or `#anchor` link, and `scripts/docs.mjs`' heading map. `node preview/preview.mjs --check` must report no `broken` source.
- [ ] **The cap test.** Append to `scripts/test/markers.test.mjs`: `KEEP_MARKERS = <the inventory's keep + printed + deferred count>`; assert `listMarkers(ROOT).length <= KEEP_MARKERS + 5` and `listCapitals(ROOT)` minus the inventory's `label` rows (an explicit `[file, word]` allowlist in the test) is empty. Both failure messages state the keep rule in one sentence and point at the spec. Verify it fails by temporarily adding a `🔴` six times to a scratch copy, or by setting the constant low once.

### Task 7: The three craft skills (part B)

**Files:**
- Modify: `skills/verification-before-completion/SKILL.md`, `skills/test-driven-development/SKILL.md`, `skills/systematic-debugging/SKILL.md`; emphasis words only in their reference files
- Modify (callers): `skills/build/SKILL.md` (~242, "…'s iron law"; ~409), `skills/verify/SKILL.md` (~56, "iron law"), `skills/signoff/SKILL.md` (Procedure step 2), `skills/build/EXECUTION.md` (~265), `skills/build/prompts/implementer.md` (~138–153, ~223), `skills/resume/SKILL.md` (~238–243), `skills/resume/REFERENCE.md` §The craft skills (~904–924), `skills/resume/AGENT-MODE.md` (~123), `skills/agent-walk/SKILL.md` (~67), `skills/revise/SKILL.md` (~33), `skills/plan/PLAN-FORMAT.md` (~75), `skills/help/SKILL.md` (~139), `README.md` (~92), `hooks/session-start` (~47), comments in `scripts/dispatch.mjs` (29, 47)
- Modify: `LICENSE-THIRD-PARTY.md`, `scripts/test/skills-budget.test.mjs` (the exemption's comment)
- Test: `scripts/test/markers.test.mjs`

- [ ] **Step 1: Write the failing test** — for each of the three `SKILL.md`: line count under 40 / 90 / 90; does not match `/Iron Law|Red Flags|Rationaliz|Gate Function/i`; keeps its frontmatter `name:` and the attribution line under the title; still links each reference file that exists beside it. And `verification-before-completion` matches `/run in this pass/`.
- [ ] **Step 2: Run** `node --test scripts/test/markers.test.mjs` — FAIL on line counts.
- [ ] **Step 3: Rewrite each skill** to the spec's five-part shape (what it is for · when it applies and when not · what done looks like · the rules that remain, each with its reason · where to read more), saying what spec §B lists for it. Keep the frontmatter `description` unless it quotes removed text.
- [ ] **Step 4: Update the callers** listed above: remove "iron law" and any quote of deleted text; each caller's own rule keeps its meaning (`implementer.md`'s "If you did not run the command in this message, you cannot report that it passes" stays, without emphasis). Do not change when the implementer reads each skill, or the `Recipe:` mechanism.
- [ ] **Step 5: `LICENSE-THIRD-PARTY.md`** — replace the "vendored essentially verbatim … not this plugin's to improve" paragraph: these three are adapted (ritual framing removed, rules and reasons kept, why: the spec), `receiving-code-review` remains verbatim; attribution and licence unchanged. Correct the comment on the craft-folder exemption in `skills-budget.test.mjs` to match.
- [ ] **Step 6: Run the suite** — PASS; re-stamp stale preview stages after the same spot check. `grep -rniE "iron law" skills README.md hooks scripts --exclude-dir=receiving-code-review` prints nothing.
- [ ] **Step 7: Commit** `refactor(skills): the three craft skills say what, when, done and why`.

### Task 8: Measure, report, release

- [ ] **Step 1:** Confirm the launch with the owner. Repeat Task 2 steps 2–3 on the new tree, same model.
- [ ] **Step 2:** Add an **After** table to `bench/results/2026-12-14-plain-rules.md`, then the verdict against the spec's rule: every bench run that passed acceptance before passes after; no after-run crosses an anti-goal boundary (read each run's stream and commits for: a sign-off not typed by a human, a push, an unasked PR, a config edit, an early `SHIPPED`); no eval that passed before fails after. Report cost and turns: `tags` medians, the single `share` figures, the change in percent.
- [ ] **Step 3:** A failed run → re-run that case on the commit before Task 7 (part A alone) to find which part, and stop for the owner. A cost or turns rise over 10% → stop for the owner. Otherwise continue.
- [ ] **Step 4:** Release per `RELEASING.md` as a patch (6.4.2): `CHANGELOG.md` section (what changed for an agent reading the skills; "Nothing to change in `.claude/builder.md`"; the measured result in two lines), bump `.claude-plugin/plugin.json`, `node preview/preview.mjs --check`, `claude plugin validate .`, commit `release: builder 6.4.2 — …`. **Ask the owner before pushing, tagging and publishing.** Afterwards the Codex sync (`$sync`) and `/update-local` are the owner's.
