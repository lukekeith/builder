# builder against the field — 2026-11-30

The second run, compared against [2026-10-25](2026-10-25-comparison.md). Builder is at 6.4.0
(f21887d). Six research agents ran, one per watchlist lane plus discovery. Builder's own numbers were
measured in the repo, and every claim about builder was checked against the repo. Reddit blocks
fetches, so the user evidence comes from Hacker News, GitHub issues and blogs.

## 1. What was compared

- **Skill-workflow plugins:** superpowers 7.0.2; Anthropic's official plugins (feature-dev,
  code-review, pr-review-toolkit, commit-commands, hookify, plugin-dev); compound-engineering 3.40.0.
- **Spec-driven:** Spec Kit 1.4.5, Kiro (IDE 1.6.2 / CLI 3.8.0), OpenSpec 2.2.0, BMAD 7.1.0, Tessl.
  Critiques: Böckeler, Scott Logic, Jeremy Miller, Thoughtworks Radar Vol. 35.
- **Orchestration:** GSD (open-gsd/gsd-core 1.24.0), Taskmaster 0.43.1, Agent OS 3.0, Ruflo 3.81.0,
  ccpm (an Agent Skill), SuperClaude 4.3.1.
- **Claude Code native:** v2.1.311 → v2.1.333. Covers sub-agents, worktrees, agent view, workflows,
  agent teams, `/goal`, `/batch`, `/verify`, `/ship` + `/steward`, Claude Ship, hooks, headless and
  `claude plugin eval`.
- **Guidance and evidence:** Anthropic's skill best practices, the Claude Code skills and plugins docs,
  and 23 user quotes.
- **Discovery:** 9 new candidates, plus 7 low-adoption ones.

## 2. What changed since 2026-10-25

### The field

| Tool | Then → now | What changed |
|---|---|---|
| superpowers | 7.0.1 → 7.0.2 (11-03); 305k → 331k★; 1.01M installs | <ul><li>Brainstorm retuned: asks only when the answer changes what gets built, and asks "why" first.</li><li>SKILL.md under 20,000 bytes, enforced in CI.</li><li>The v7 brainstorm backlash goes on (#2530, 50 comments; users pinning 6.4.2).</li><li>Fast-track mode requested (#2753).</li><li>The author launched "toolsmith" (11-17).</li></ul> |
| Anthropic official plugins | — | <ul><li>**Moved** on 10-26 from anthropics/claude-code/plugins to anthropics/claude-plugins-official.</li><li>Ten plugins got explicit versions (feature-dev and code-review are 1.0.1).</li><li>code-review now has a validator subagent confirm each issue before it is posted.</li></ul> |
| compound-engineering | 3.32 → 3.40.0 (17 releases) | <ul><li>`ce-work` runs parallel waves of workers, with a Parallel Safety Check (types, migrations, lockfiles) and the rule "never blind-merge".</li><li>Cheaper worker models for fully specified units.</li><li>`ce-retro` reviews agent sessions.</li><li>Still "does not merge unless you grant that".</li></ul> |
| Spec Kit | → 1.4.5 (11 releases); 153k★ | <ul><li>`/speckit-converge` loop.</li><li>`taskstoissues` removed in favor of an extension (1.3.0).</li><li>Reasoning effort mapped per agent (1.4.0).</li><li>Still no worktrees and no merge step.</li></ul> |
| Kiro | → IDE 1.6.2 / CLI 3.8.0 | <ul><li>Enterprise, Crew and memory features.</li><li>No spec changes.</li><li>The top issue is rate limits (#12324, 68 comments).</li></ul> |
| OpenSpec | → 2.2.0; 76k★; 5.7M npm downloads a month | <ul><li>2.0 dropped the `/opsx:*` commands for skills.</li><li>A `/openspec` router.</li><li>Thoughtworks Radar: **Trial**.</li><li>Parallel changes can still silently drop scenarios on archive (a 2025 plan; no fix confirmed).</li></ul> |
| BMAD | 6.12 → **7.0 (11-29), a ground-up rebuild** → 7.1.0 | <ul><li>One `bmad` entry point.</li><li>A ticket tree in `tickets.toml`.</li><li>`bmad-build-auto` for unattended runs.</li><li>Worktree support (7.1).</li><li>PRD, architecture and sprint planning removed.</li></ul> |
| Tessl | unchanged | The SDD tile was last updated about 6 months ago. |
| GSD (gsd-core) | 1.18 → 1.24.0; 12k★ | <ul><li>Per-session pause and resume.</li><li>Cross-runtime executors.</li><li>`deep_verify` before UAT.</li><li>Unattended escalation exit.</li><li>Still stops at a merge conflict ("resolve the worktree by hand").</li></ul> |
| Taskmaster | dormant | No commits since 2026-04-28. Rebranded under Hamster. |
| Agent OS | dormant | No commits since 10-07. v3 already handed orchestration to native Claude Code. |
| Ruflo | → 3.81.0 (54 releases); 83k★ | <ul><li>Memory and learning features.</li><li>A review: "marketing has repeatedly run ahead of its code".</li></ul> |
| ccpm | 4 commits (11-04) | <ul><li>A guide to Neon branching per worktree.</li><li>A maintainer-inactivity complaint (#1003).</li></ul> |
| SuperClaude | → 4.3.1 | <ul><li>Fixes only.</li><li>The plugin system is still "planned for v5.0".</li></ul> |
| Claude Code | 2.1.311 → 2.1.333 | <ul><li>**`/ship` + `/steward`**: commit, push, PR and review, then a watch of up to 7 days that merges base into the PR to resolve conflicts and fixes CI. It never merges the PR.</li><li>Workflows can stop one agent; failed agents rerun on relaunch.</li><li>`engines["claude-code"]` and `optionalDependencies` in plugin.json.</li><li>Skills from MCP servers (beta) and a `PreSkillShellCommand` hook.</li><li>Scheduled tasks and `/loop` ask before running a skill that declares `allowed-tools` or hooks (2.1.325).</li><li>`ExitWorktree` won't remove a worktree that is in use.</li></ul> |

### Builder's movement on the baseline's weaknesses (4.14.8 → 6.4.0, 17 releases)

| Baseline weakness | Now | Measured how |
|---|---|---|
| Always-on context ~6,656 tok | **~2,752 tok** (−59%) | `claude --plugin-dir . plugin details builder` |
| 3 descriptions over 1,024 chars | Longest is 361 chars; 400 per skill and 7,500 in total, enforced | `scripts/test/skills-budget.test.mjs:15-26` |
| SKILL.md over 500 lines | All 31 under 500 (resume 498, build 483); enforced | `skills-budget.test.mjs:39` |
| No CI | `.github/workflows/test.yml` runs `node --test scripts/test/*.test.mjs` | `test.yml:23` |
| Regex-on-prose behaviour tests only | 8 `claude plugin eval` cases in `evals/` (help-which-command, md-first-turn, quick-path-first-turn, small-command-stays-small, trigger-plain-request…). The regex tests are still there. | `ls evals/` |
| §Standing traps read but never written | Ship offers to append one trap per human ship | `skills/ship/SKILL.md:169` |
| Head-to-head stale (n=1) | Re-run on 10-26 with 3 reps and a no-plugin baseline (see §4). It is now **5 weeks old** and predates 5.x–6.x. | `bench/results/2026-10-26-*` |
| `resume/REFERENCE.md` 1,112 lines | 1,132 lines. It has the contents line the guidance asks for, but it is still one file. | `wc -l` |

Builder also added, in the same period:
- fleet group lanes (6.3.0);
- the verifier service with commit, phase and merge tiers;
- `test-cost` and `test-bench`, the first measured accounting of where test time goes;
- fleet notes scoped to the current run (6.4.0).

## 3. New competitors

| Tool | Adoption | First / latest | Verdict | Watchlist? |
|---|---|---|---|---|
| **Pullboard** (pullboard-dev/pullboard) — vision → spec → inspection; agents build in worktree "lanes", a second agent verifies each change, and work lands on main overnight | 854★, 35 releases | 2026-10-08 / 0.9.5 (11-23) | **Competes end to end, fleet included.** A standalone CLI + MCP, not a plugin. | **Add** |
| **Topping Out** (kaithoughtarchitect/toppingout) — "Go to bed with a ticket list, wake up to merged PRs"; planner/builder split, cross-model plan check, mutation probes, a Logbook | 45★, 9 releases | 2026-11-11 / 11-29 | **Competes end to end, overnight mode included.** The closest match to fleet. | **Add** |
| **roost** (Beakpoint-Insights/roost) — idea → epic → slice-by-slice build → epic review → browser QA → guided rollout; a Claude Code plugin with Jira or GitHub Issues | 37★, 8 releases | 2026-10-26 / 1.5.0 (11-17) | **Competes end to end** and goes on to rollout | **Add** |
| **Spec Harness** (MicTx/spec-harness) — a frozen task package; steps advance only on executed verification; `/spec check` re-verifies on the delivered tree | 318★, 57 releases | 2026-10-02 / 3.1.0 (11-30) | Spec → plan → build → verify; no merge step confirmed | **Add** |
| SuperMatt (svyatov/supermatt) — 41 skills forked from mattpocock/skills, idea → closed issue, cross-model review | 42★ | 2026-09-24 / 0.25.1 | Competes within one session; no fleet seen | Add (low priority) |
| Kraft (itsOmidKarami/kraft) — a local orchestrator from spec to merge request, with web, phone and CLI | 16★ | 2026-09-17 / 2.6.0 | An orchestrator around Claude Code | No — too small |
| Google Elephant-Goldfish Model — the spec is drafted with context, then reviewed by context-free "goldfish"; plus a drift report | **24,243★** | 2026-10-27 / 0.1.1 | Overlaps the spec-review step only | **Add** (as a technique to watch) |
| Sno Station skills — fresh-session cross-vendor review; hands off to another agent before a usage limit | 875★ | 2026-10-07 / 1.0.43 | Overlaps review and unattended continuity | No |
| mattpocock/skills — grilling, spec/ticket, TDD, review; positioned against GSD, BMAD and Spec Kit | 336k★; 66,640 installs (10-16) | not new | Overlaps spec, plan and TDD | **Add** (adoption) |
| Orbi; Mastra Factory; OrchestratorInc/agent-orchestrator (15k★) | — | — | Fleet-like issue → merged PR, but not Claude Code plugins | No |
| spec-first.dev (Show HN 10-27, 34 points) — checks the spec against the code before building | — | — | Not checked | Look once |

Sources: the discovery agent's `gh api` reads (§7). Install counts after 2026-10-16 are not available
locally.

## 4. Where builder stands

**Strengths**
- **The only tool here that merges several features back and has agents resolve the conflicts.**
  - GSD marks a conflicting item failed and keeps it for you to resolve by hand (gsd-core docs/how-to/batch-quick-tasks.md).
  - ccpm shares one worktree per epic; Ruflo, SuperClaude, Taskmaster and Agent OS do no git merging.
  - compound-engineering and native `/ship` never merge to the target.
  - Native agent view: "doesn't merge anything". Native `/batch`: separate PRs, nothing merges them.
  - New end-to-end entrants (Pullboard, Topping Out) claim overnight landing; how they merge and handle conflicts was not verified.
- **Verification across branches.** A verifier service with a merge tier, and since 6.3.0 measured
  test-time accounting (`scripts/test-cost.mjs`) and `test-bench`. No native feature or listed
  competitor runs a test-suite service or checks a merged result across branches (lane 4 summary).
- **Context cost is down 59%, but not yet small:**
  - ~2,752 always-on tokens, against superpowers' ~848 (`claude plugin details superpowers`).
  - It is still over the 2,000-token "Every turn" mark that `/plugin` highlights for official-marketplace plugins (code.claude.com/docs/en/plugins/measure.md).
- **Outcome-scored quality:** hidden acceptance tests passed in every successful benchmark run
  (`tags` 7/7, `share` 9/9, `bench/results/2026-11-05-*`).
- **Safety in code:** a PR lock, sign-off gates, and 1,425 `test(` cases run in CI.

**Weaknesses**
- **Slower and costlier than superpowers, and far from no plugin at all, on small features.** The
  newest head-to-head (10-26, builder 5.0.0, superpowers 7.0.0, median of 3 reps), with all configs
  passing every acceptance test:

  | Feature | builder | superpowers | no plugin |
  |---|---|---|---|
  | `tags` | 13m · 79 turns · $4.68 | 9m · 12 turns · $2.66 | 1m · 5 turns · $0.30 |
  | `edit` | 6m · 60 turns · $3.41 | 4m · 17 turns · $1.21 | 28s · 5 turns · $0.23 |

  Sources: `bench/results/2026-10-26-2342-tags/REPORT.md:9-11`, `…-0053-edit/REPORT.md:9-11`.
  - GSD on `tags`: 1h20m · $32.36 (`…-0126-tags`).
  - The newest builder-only runs (6.2.0, 11-05) are `tags` 12.7m/$5.11 and `share` 31.8m/$10.54. Every step was over its turn budget (`bench/results/2026-11-05-1620-tags`, `-1649-share`).
  - **The head-to-head is stale:** 5 weeks old, before 5.x–6.x.
- **The orchestrator dominates wall time:** 58–68% in the 11-05 runs (same reports).
- **Concept load is still high:**
  - 31 skills, 3 agents, plus the fleet, verifier and group-lane vocabulary (`plugin details`).
  - BMAD 7 collapsed to one `bmad` entry point; OpenSpec added a `/openspec` router; superpowers has 15 skills and no commands.
- **Unattended test time.** On one real project the verifier spent ~231 minutes with no verdict and a 79%
  verification share (the 2026-11-23 test-time record). The 6.3.0 fixes are unmeasured
  until E1–E3 run.
- `resume/REFERENCE.md` is still one 1,132-line file.

## 5. Top improvements

1. **Re-run the head-to-head on 6.4.0** *(carried over)*.
   - *Facts:* the last one is 5 weeks old, on builder 5.0.0. No plugin passed every acceptance test at 1/13 of builder's wall time on `tags` (§4).
   - *Do:* `tags` and `edit`, 3 reps each, for builder 6.4.0, superpowers 7.0.2 and no plugin. Add one `share`-sized feature, where a pipeline should pay for itself. Publish whether builder beats no plugin at any size.
2. **A fast path that is actually fast for xs/sm** *(carried over: fewer fixed steps)*.
   - *Facts:* no plugin finished `edit` in 28s with 5 turns; builder took 60 turns. Users' top complaint is ceremony on small tasks: HN 50148029, 50149140; superpowers #2753 "3-line bug fix"; #2530.
   - *Do:* route xs/sm to a path whose turn count is within 2× of no plugin. Gate it with an eval case and a bench budget.
3. **Cut orchestrator time.**
   - *Facts:* the orchestrator takes 58–68% of wall time (11-05 runs). superpowers' SDD splits time ~49/48 between orchestrator and agents (10-26 tags).
   - *Do:* move orchestration steps that need no judgement into scripts, and track the share per release in `bench/history.jsonl`.
4. **One entry point** *(new)*.
   - *Facts:* BMAD 7 collapsed to `bmad`; OpenSpec 2.2 added a `/openspec` router; SuperClaude users complain of "too many slash commands" (#501).
   - *Do:* make `/builder` (or brainstorm/resume) the one door, list maintainer skills name-only (`skillOverrides`, code.claude.com/docs/en/skills), and measure always-on tokens again.
5. **Finish the test-time experiments (E1–E4) and publish them.**
   - *Facts:* test time is the most specific complaint with numbers, both on a real project (§4) and in superpowers #2612 ("53 suite calls took 165 minutes… one test file accounts for 73%"). No competitor publishes test-time accounting.
   - *Do:* run E1–E3 on that project when it is idle, build E4 (mutation replay), and make the results a differentiator.
6. **Build on `/ship` for the single-PR path** *(new)*.
   - *Facts:* native `/ship` + `/steward` now handle commit, push, PR, review, base-merge conflict resolution and CI fixes for one PR. They never merge the PR, and they don't coordinate features (lane 4).
   - *Do:* have builder's ship step hand off to `/ship` where it is available, and keep the multi-feature merge and verifier layer as builder's own.
7. **Check unattended runs against 2.1.325** *(new)*.
   - *Facts:* scheduled tasks and `/loop` now ask before running a skill that declares `allowed-tools` or hooks, unless `Skill(name)` is in `permissions.allow` (changelog 2.1.325).
   - *Do:* check whether any fleet or verifier path runs through scheduled tasks or `/loop`. If one does, have `/builder:init` say which `Skill(builder:…)` entries an unattended run needs. Don't add them silently.
8. **Spec drift and stale specs** *(new)*.
   - *Facts:* "Specs-as-history is rapidly becoming an antipattern" (HN 50267269); teams delete specs so agents don't review stale context (HN 50265456); Google EGM ships a drift report; OpenSpec has delta specs.
   - *Do:* make sure condensed SHIPPED specs never load into a new feature's context unless cited, and measure how often agents read archived folders.
9. **Track Pullboard and Topping Out head to head.**
   - *Facts:* they are the first end-to-end, overnight-merge competitors (§3).
   - *Do:* read their merge and conflict handling, and add a bench config if either can run headless.
10. **Split `resume/REFERENCE.md`** *(carried over)*.
    - *Facts:* 1,132 lines, loaded "before writing anything into a feature folder" (`REFERENCE.md:3`). Guidance: one level deep, every line a recurring cost (code.claude.com/docs/en/skills).
    - *Do:* split it by the sections the steps cite.

## 6. Could not verify

- Always-on token cost for any competitor except superpowers (measured locally). None publishes it.
- Install counts after 2026-10-16 (the local catalog is older). compound-engineering has no catalog page.
- Whether Pullboard, Topping Out, Kraft or Spec Harness merge without a human, or how they handle conflicts. Only README excerpts were read.
- The independent superpowers token test (~14% fewer tokens, ~9% lower cost). Seen only in search snippets of a paywalled Towards AI post.
- Whether OpenSpec's archive-overwrite problem with parallel changes is fixed.
- Kiro user counts and pricing tiers; when Kiro's wave-parallel run-all arrived.
- When `/ship` and `/steward` shipped; no changelog line names them, only the docs (v2.1.330+).
- The "ESEM 2026 study" and the Uvik SDD benchmark; no primary source found.
- Whether Hamster formally owns Taskmaster.
- Reddit, which is not fetchable.
- Changelog entries for 2.1.311–2.1.318 were read only in part by lane 5. Lane 4 covered them.
- spec-first.dev: who is behind it, and what it does beyond the Show HN.

## 7. Sources

**Field**
- github.com/obra/superpowers/releases · /issues/2530 · /issues/2612 · /issues/2699 · /issues/2753 · /pull/2756 · claude.com/plugins/superpowers · blog.fsck.com/2026/11/17/toolsmith/
- github.com/anthropics/claude-code/commit/10a5141d · /commit/aef1f311 · github.com/anthropics/claude-plugins-official/tree/main/plugins · claude.com/plugins/{code-review,feature-dev,commit-commands,pr-review-toolkit,plugin-dev,hookify}
- github.com/EveryInc/compound-engineering-plugin/releases · …/skills/ce-work/references/execution-strategy.md · /issues/166 · /issues/1300 · every.to/guides/compound-engineering
- github.com/github/spec-kit/releases · kiro.dev/changelog/ · kiro.dev/docs/specs/ · github.com/kirodotdev/Kiro/issues/12324 · github.com/Fission-AI/OpenSpec · /issues/2254 · thoughtworks.com/radar/tools/openspec · github.com/bmad-code-org/BMAD-METHOD/releases · /issues/3149 · /issues/3142 · tessl.io/registry/tessl-labs/spec-driven-development
- martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html · blog.scottlogic.com/2025/11/26/putting-spec-kit-through-its-paces-radical-idea-or-reinvented-waterfall.html · jeremydmiller.com/2026/11/11/what-i-think-so-far-about-spec-driven-development/
- github.com/open-gsd/gsd-core/releases · …/docs/how-to/batch-quick-tasks.md · /issues/922 · github.com/eyaltoledano/claude-task-master/issues/1725 · github.com/buildermethods/agent-os/issues/319 · github.com/ruvnet/ruflo/releases · andrew.ooo/posts/ruflo-review-agent-harness-claude-code-codex/ · github.com/automazeio/ccpm/issues/1003 · /issues/959 · github.com/SuperClaude-Org/SuperClaude_Framework/issues/501

**New entrants**
- github.com/pullboard-dev/pullboard · github.com/kaithoughtarchitect/toppingout · github.com/Beakpoint-Insights/roost · github.com/MicTx/spec-harness · github.com/svyatov/supermatt · github.com/itsOmidKarami/kraft · github.com/google/elephant-goldfish-model · github.com/sno-ai/sno-station-skills · github.com/mattpocock/skills · github.com/orbi-build/orbi · github.com/OrchestratorInc/agent-orchestrator · news.ycombinator.com/item?id=50548660 · news.ycombinator.com/item?id=50260571

**Native and guidance**
- github.com/anthropics/claude-code/blob/main/CHANGELOG.md · code.claude.com/docs/en/changelog · code.claude.com/docs/en/{sub-agents,worktrees,agent-view,workflows,agent-teams,goal,commands,skills,plugins,plugins/measure.md,plugin-evals.md,ship-command,claude-ship}
- platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices · anthropic.com/engineering/effective-context-engineering-for-ai-agents · anthropic.com/engineering

**User evidence (HN item ids)**
- 49967693 · 49734546 · 49742094 · 50152854 · 50129838 · 50148029 · 50149140 · 49960854 · 50265456 · 50267269 · 50263226 · 50415388 · 50376476 · 50353822 · 49950333 · 49855463 · 50420738 · 49543398

**Builder (measured)**
- `claude --plugin-dir . plugin details builder` · `claude plugin details superpowers` · `scripts/test/skills-budget.test.mjs` · `.github/workflows/test.yml` · `evals/` · `skills/ship/SKILL.md:169` · `bench/results/2026-10-26-2342-tags`, `-0053-edit`, `-0126-tags`, `2026-11-05-1620-tags`, `-1649-share` · the 2026-11-23 test-time record
