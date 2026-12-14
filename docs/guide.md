# builder — the guide

The details behind the [README](../README.md): installing and updating every way, the config, how
multi-app repos are handled, agent runs, the test plan, hooks, and what builder never does. The
skills themselves are the source of truth — `skills/resume/REFERENCE.md` says what the pipeline
does, and `.claude/builder.md` says what it does it to.

## Installing it

Zero dependencies: no other plugin, no `npm install`. Install once, then configure each repo.

```bash
# 1. add the marketplace and install the plugin — once per machine
claude plugin marketplace add lukekeith/builder
claude plugin install builder@claude-builder     # user scope: every repo on this machine
```

```
# 2. in each repo, inside a Claude session — writes .claude/builder.md from what the repo contains
/builder:init
```

`/builder:init` reads the workspace layout, the test suites, the CI workflow and `git log`, asks
only what it cannot tell (app roles, commit mode), and proves the result parses. Commit the file it
writes. `--update` fills the gaps in an existing config.

To make the plugin itself install for everyone who clones your repo, declare it in the project's
`.claude/settings.json` rather than relying on the machine-local install:

```json
{
  "enabledPlugins": { "builder@claude-builder": true },
  "extraKnownMarketplaces": {
    "claude-builder": { "source": { "source": "github", "repo": "lukekeith/builder" } }
  }
}
```

### A local copy inside the repo

Some repos won't take a plugin fetched from outside them — a settings entry naming this marketplace
gets a PR rejected. Vendor it instead: a copy inside the repo that names nothing outside it.

```
/builder:vendor            # inside a Claude session in that repo, with the plugin installed at user scope
```

or, from a clone of this repo, `node scripts/vendor.mjs <path to the repo>`. It copies only what runs
(`skills/`, `scripts/` without tests, `PROJECT.template.md`, the licences, and a `plugin.json` cut to
name, description, version and the host as author) into the folder the repo's own
`.claude-plugin/marketplace.json` names for `builder` — else `plugins/builder`, in a marketplace
named after the repo. It enables `builder@<that marketplace>` in `.claude/settings.json`, removes any
entry there naming this one, and switches the user-scope install off in the git-ignored
`.claude/settings.local.json` so the repo answers `/builder:*` from its own copy. It **refuses to write
anything** if the copy would name its source (this marketplace, repo, homepage or path), and scans
again after. **Updating is running it again**: the copy is replaced whole, and a file a newer version
dropped is deleted. `--dry-run` previews; `--check` proves an existing copy clean and says whether a
newer version is available. Project facts stay in `.claude/builder.md`, which it never touches.

### Updating

`/builder:update` in any Claude session does it: it refreshes the marketplace, updates the user-scope
install, summarises the changelog since your version, and names any project-scope install pinning an
older one in the repo you're in. `--check` only reports. By hand:

```bash
claude plugin marketplace update claude-builder   # re-read the marketplace from GitHub
claude plugin update builder                      # take the new version (restart to apply)
```

### Verifying an install

```bash
claude plugin list | grep builder                 # enabled?
claude plugin details builder@claude-builder      # its skills, and what it costs in context

# and from inside a Claude session, where $CLAUDE_PLUGIN_ROOT is set:
node "$CLAUDE_PLUGIN_ROOT/scripts/list-features.mjs"   # reads YOUR config
"$CLAUDE_PLUGIN_ROOT/scripts/workspace" --self-test
```

If a script says it cannot find `.claude/builder.md`, run `/builder:init` — the config is the one
thing the plugin deliberately does not ship.


## The four craft skills

Beside the pipeline skills, the plugin carries four that bind *how* work is done rather than what
the pipeline does next — `test-driven-development`, `systematic-debugging`, `receiving-code-review`
and `verification-before-completion`. They are invocable on their own (`/builder:<name>`), handed to
every implementer **by path**, and cited at the points where they bite: the plan's steps are written
in the TDD cycle, a fix round that stops converging gets the debugging skill, a review finding is
read through the review skill, and every claim that something passes answers to the verification skill's rule —
*a claim that something passes, is fixed or is done rests on a command run in this pass, with its
result quoted; without one, it says what is unverified.*

## What lives where

```
plugins/builder/
  PROJECT.template.md        the blank config a host repo fills in
  LICENSE-THIRD-PARTY.md     what is vendored, from where, and what the adaptation changed
  scripts/
    config.mjs               parses .claude/builder.md — the one thing that knows your project
    list-features.mjs        every feature and its next command; the picker's data source and /builder:status
    registry.mjs             the registry's layout: in-flight folders vs <registry>/_archive/, and how an archived one ended
    archive.mjs              /builder:archive — finished folders into <registry>/_archive/, each kept as its SPEC under its header
    check-obligations.mjs    the cross-section gate on a SPEC.md
    test-cost.mjs            where the test time went: the verifier's runs and the fleet's, from what they record
    test-bench.mjs           one verify: suite measured alone, at 1–4 runs at once, and file by file (E1–E3)
    verify/                  the verifier — a background test service: commit, phase and merge tiers,
                             each run in a clean checkout with its own database; the merge queue
    workspace                the git-ignored per-feature scratch directory (--remove at ship)
    task-brief               extracts one task's text for its implementer
    review-package           the diff a reviewer reads in one call
  skills/
    init/SKILL.md            writes .claude/builder.md for a repo
    brainstorm/SKILL.md      the exploration conversation; CONVERSATION.md is the mechanics it shares with intake
    intake/SKILL.md          verifies a worked-out spec, ticket or design ref against the code
    spec/SKILL.md            writes SPEC.md (§Idea first) + MANIFEST.md from the confirmed conversation
    status/SKILL.md          the table of in-progress work, with a paste-able command per row
    update/SKILL.md          takes the newest release of a plugin install (never vendored)
    <the pipeline skills>/SKILL.md
    test-driven-development/ · systematic-debugging/ · receiving-code-review/
    verification-before-completion/        the four craft skills — how work is DONE
    resume/REFERENCE.md      the family's fact sheet — what the pipeline DOES
    resume/SCOPE-SELECTION.md · SURFACE-CHECK.md    prototype-mode procedures
    build/EXECUTION.md       the task loop
    build/prompts/*.md       implementer · task-reviewer · re-review · final-reviewer
    plan/PLAN-FORMAT.md      the shape of PLAN.md
```

**The split that makes it portable:** `REFERENCE.md` says what the pipeline does; `.claude/builder.md`
says what it does it *to*. No skill names an app, a language, a framework or a command.

## Multi-app, and single-app

The config's `apps:` gives each unit a **role**:

- **`producer`** owns the contract. Its phases run first, and 🔴 **the contract FREEZES when its phase
  verifies** — consumers then code against a shape that cannot move under them.
- **`consumer`** codes against the frozen contract. Consumers parallelize when they don't import each
  other.
- **`tool`** is internal; it runs after whatever it reads.
- **`app`** is the only unit — a single-app repo. The freeze machinery stays quiet and everything else
  works identically, including the day the repo grows a second unit.

Two further flags earn their keep: `commit: manual` means **an agent never commits in that app** (it
stages and stops), and `released_artifact: true` means a shipped build cannot be hot-fixed, so any
contract change it reads is breaking until §Apps states the transition.

## Agent runs — the default

**With an `agent_walk:` block — and `/builder:init` always writes one — agents build, test and
merge a feature by default.** Saying "go" at the build go-ahead, or picking **Agent** on a hand-off,
hands the feature to agents: they build it in its own worktree, an agent tests it in the running app
(the *agent walk*), a one-call quick check reads the tests and the spec, and it is merged into the `merge_into` branch on your machine,
recorded as `🤖 AGENT SIGNED OFF — not human-tested`. Nothing is pushed and no PR is opened.

**To test it yourself instead**, either pick **In this session** on a hand-off before the build (it
builds in your session and stops for your walk and `/builder:signoff`; after your sign-off you
choose a quick check, no check, or the full `/builder:verify` — none is required, and the full verify
spends many tokens on what the build and your walk already checked), or at the go-ahead choose
*Change the test plan*, set the agent walk to the risky parts or all of it, and answer **Yes** to *Walk it
yourself before it lands?*.

**The walk env and the verifier.** While agents walk a feature, its walk env (`agent_walk.start`)
serves from the feature's worktree. Tests never touch it: the verifier runs every suite — e2e
included — in a clean checkout of its own, with its own database cloned from a template and its own
ports, so the walk env's database and the app the agent is walking stay out of the test runs.
Agents never change `.claude/builder.md`: a fix that needs it parks for you with the diff.

**Walks are batched.** With `agent_walk.start` set, the walk lane takes every feature waiting to
walk — up to `agent_walk.batch` (default 8) — into one walk branch, brings the env up once, and has
one agent walk them all, screen by screen. The quick check and ship run in the parallel lanes. A one-app
feature's walk is its verification script, once; a re-walk after a fix covers only what the fix
changed.

Several specs at once, or work in flight, can be handed over directly:

```
/builder:agent                  # pick unfinished features from a list
/builder:fleet --all            # or: every fresh spec, scripted — or name the features
/builder:fleet <feature>…       # while a fleet runs: the specs join its queue, no second fleet
```

Or build it yourself, without the ceremony: pick **In this session** on the handoff (or `/builder:resume --path <folder> --here`).
The audit and plan still run; then the session works the plan task by task, test first, with the phase tier at each
phase close, and stops at `built`. No fleet, no reviewer agents, no walk lock, and `/builder:resume` can finish it later.

Each spec gets its own worktree and `builder/<feature>` branch. Builds run in parallel; walks run one
at a time through your dev environment, done by an agent (`/builder:agent-walk`) that records evidence
per `walk.md` item and signs it off as the agent (`🤖 AGENT SIGNED OFF — not human-tested`). Then it
runs the quick check (never the full verify; its gaps are noted, not blocking), ships, and the verifier's **merge queue lands it on the `merge_into` branch** (default
`base_branch`, or `--into` for one run) — one merge commit per feature, tested exactly as it lands,
its worktree and branch removed — so a batch of five specs lands as five merges on one branch for you to
test. Nothing is pushed and no PR is opened. Every feature ends **merged**. Merge conflicts, red
verdicts, failed agent walks and a walk env that won't start are work the agents do, not reasons to
stop; a feature **parks** only when its spec leaves a product decision open, or on a step you reserve
to yourself (a `commit: manual` app, a `hold:`, your uncommitted change in the way of the merge). Nothing waits on a question: tests run in the verifier; a build waits only at phase close, and a
run is killed only after 30 minutes of silence.

With an `agent_walk:` block, **the plan's go-ahead hands every feature to agents.** Every go-ahead —
in chat or for agents — shows the plan as numbered slices, one per task, grouped by app, with what
each one tests, and the **test plan** with what it costs in reviews. Every test runs in the verifier whatever the
plan says — the commit tier beside the build, the phase tier at each phase close, every suite on the
merged result before it lands — so "go" takes the recommended plan; *Change the test plan* asks two
questions, recorded as `tests:` on the manifest:

| Question | Options (recommended first) |
|---|---|
| **Agent walk** | none — the merge tier runs every suite on the merged result · the risky parts in the running app · all of it: the whole walk script |
| **Review** | once at the end · once per app · after every slice |

**Measuring it.** `/builder:benchmark` runs one small feature (a notes CLI gaining tags) through
builder with the recommended test plan and with everything, and through superpowers and GSD,
unattended, and writes
`bench/results/<run>/REPORT.md`: wall time, time per step, what each step did, turns, tokens, cost,
and whether the feature passes acceptance tests the agent never saw. Configs run one at a time;
nothing in your Claude home changes. `/builder:benchmark --status` while it runs.

The recommended plan is the fast one; a breaking schema change, a migration or a released consumer raises only the walk, and
says why. *Other* reaches the rest (models, persistence, open choices), and an agent build that walks
the risky parts or all of it can add your own walk before it lands. Landing is always the local
merge; PR + CI landing is deferred, since the fleet never pushes. **The floor holds under every
plan:** the final whole-branch review (the `floors` that `profile.mjs --levers` prints).
An old `profile:` line on a manifest is still read, and `build_profile_default` in the config still
sets the project's default plan.

Needs an `agent_walk:` block in `.claude/builder.md` — `/builder:init --update` offers to add one when
the config has none. Headless runs need permissions set explicitly (`claude_args`), because nobody is
there to approve a prompt.

Add `agent_walk.start` (and `smoke`) to give the walk lane its own dev env, on other ports and its own
database, instead of the one you're using — the fleet starts it fresh after each `reset` and always
stops it after, and never restarts it mid-walk. `copy` brings along untracked files (a `.env`, local
certs) a fresh worktree wouldn't have, `setup` runs once per new worktree, and `env` reaches the walk
lane — its headless `claude` runs and the `reset`/`start`/`smoke`/`stop` hooks — with `{feature}`
filled in so each worktree's walk env can have its own port and database. Build-lane runs and `setup`
never see `env`, so parallel builds stay off the walk env. The verifier runs the
suites, each run in its own database cloned from a template — but an implementer still runs its own
task's tests in its worktree, and a fix round re-runs them. **`worktree_env`** reaches every run and
`setup` in a worktree with `{feature}` filled in — a `TEST_DATABASE_URL=…_{feature}` per worktree is
what makes `parallel` above 1 safe for those database-backed tests. Simpler, with a `verify.db`:
**`test_db_env: TEST_DATABASE_URL`** gives every worktree its own database on verify.db's server,
made and migrated with the worktree and dropped with it. A `verify.db` with neither builds one
feature at a time, and the fleet says why.

Every worktree is merged up to the branch the fleet runs from before each build run and before its
walk env starts, so features integrate as they land rather than all at ship; `sync` (an install plus
the test-DB migration) runs after a merge that brought new commits. Tests run in the
verifier (`scripts/verify/`): the commit tier runs beside the build on what each commit can reach,
the phase tier is the build's one wait, and the merge tier runs every suite on the feature merged
onto the target, lists a failure that also fails on the target as known rather than red, and lists
a flake automatically — the measured reason a typical feature spent 60% of its wall-clock in tests
was the same suite running about fourteen times.

### Group lanes — features that touch the same code

**Parallelism is across features; the tasks inside one feature still run one at a time.** Features
whose plans overlap — a shared path, an interface one makes and the other uses, or a declared
`Depends on` — form a **group** (at most `agent_walk.group_max`, default 3; a larger overlap is cut
into groups that land in order). Its members plan in parallel like any feature, then **build in one
lane, one after another, each stacked on the member before it**, so the second builds on the first's
code instead of meeting it as a conflict when it lands. The group walks once, in one batch, and
**lands as one merge** — `merge(a, b): …` through its last member, the only merge-tier run it needs.
A red result is bisected: the members before the one that broke it land, that one parks naming the
failing check, and the ones after it wait for it. A member signed off by you whose code moved under
it parks as your walk again, and the group waits. `/builder:fleet:status` shows one line per group
(`group g-a: a ✓ → b ▶ → c ·`).

**Overlaps found while running.** Before each build run the fleet checks the branch's changes
against every other group's footprint. A feature that hasn't started building joins the group it now
touches (when there's room); one that has waits for that group to land. Either way a note names the
shared paths. An agent whose ruling reaches beyond its feature's planned files records it —
`node <builder>/scripts/fleet-ruling.mjs <feature> <path>… -- <ruling>` — and those paths join the
feature's footprint. A spec edit that lands on the target while a feature still plans or builds
pauses it for `/builder:revise`. When two grouped features share only a few paths
(`split_max_paths`, default 10), a note suggests a prerequisite feature that takes the shared change,
so they could build in parallel; it's advice, nothing more.

**Generated files.** A top-level `generated: { paths, command }` names files a build regenerates — a
lockfile, codegen output. At every merge the fleet makes, a conflict in them alone is settled by
running the command, not by an agent, and only those paths are committed; a landing takes the target
first, so a lockfile never lands as a text merge. A commit of generated files alone is not new code
after a sign-off. `agent_walk.after_land` runs in your checkout after each landing (a reinstall, say).

**While it runs.** On macOS the fleet keeps the Mac awake (`caffeinate`) until it ends —
`BUILDER_CAFFEINATE=0` turns that off. A row's **Time** in the status is wall-clock since its first
run started, queueing and parks included.

**Where the test time went.** `node <builder>/scripts/test-cost.mjs [--since 7d] [--json]`, run in
the repo or any of its worktrees, reports it from what the fleet and the verifier already record. It
gives four numbers, then each verifier run and each feature:
- **verification share**: the time runs spent blocked on the verifier or a gate job, as a share of
  their wall time;
- **no-verdict minutes**: runs that ended env-broken or cancelled;
- **duplicate minutes**: code already running or already green, run again;
- **retry minutes**: code whose last run was env-broken, run again.

Each verdict also records each suite's own run and judging time, so the report can show which suite
the time went to. Measuring before changing anything is the point
([docs/specs/2026-11-23-test-efficiency-bench-design.md](specs/2026-11-23-test-efficiency-bench-design.md)).

`node <builder>/scripts/test-bench.mjs floor|contention|serial --suite <name>` measures one suite
the way the verifier runs it: same setup, database template and runner command, in its own
checkouts (`<repo>-bench/co/<n>`), at the target's tip, with no agents.
- `floor` runs it alone N times and reports the spread and any flaky tests.
- `contention` runs 1, 2, 3 and 4 copies at once and reports the slowdown, the tests starved of
  database connections, and peak connections. The largest n that stays within 1.2× of one run is
  what `verify.workers` and `db.max` can safely be.
- `serial` runs each file alone against the whole suite run normally. A ratio near 1 means the
  files run one at a time.

It refuses while the repo's verifier or fleet is busy, because their load would be measured too.
Each run appends a row to `.builder/bench/test-bench.jsonl`.

## Nothing left behind

Finished features merge into one branch — `merge_into` in `.claude/builder.md`, defaulting to
`base_branch` — whatever you have checked out, and `--into <branch>` picks another for one run.
`merge_into: current` is the opt-out for a feature-branch workflow: the target is the branch checked
out when the fleet launches, so agent work merges back into the branch you are on. When you are asked
**Land on?**, a feature branch you have checked out is the recommendation either way.
A merged feature's worktree and branch are removed; a parked one keeps only its branch, with why and
the next step. **A park or failure always asks you**: the fleet raises a desktop notification
(macOS, or Linux with `notify-send`; `BUILDER_NOTIFY=0` turns it off), the session watching the run
wakes on it, the next session's brief raises it in the first reply, and `/builder:fleet:status`
gives every parked or failed feature one picker — do its next step and retry, retry with agents, dig
in yourself, or leave it. **A landing and the fleet's end are announced the same way:** a desktop
notification naming the repo, what landed (and what parked or failed), and to open
`/builder:fleet:status` there, which gives the report, what to test and the wrap-up. `/builder:status` and every fleet report end with a `repo:` line — `repo: clean`, or
what is left over — and **`/builder:tidy`** takes a repo back to clean: one table of every branch and
worktree, one OK for everything safe (delete what's merged, remove dead worktrees, merge what's
signed off — shipped on its branch first, so the target gets the archived SPEC), one question each for
the rest. It never pushes and never loses uncommitted work. **`/builder:archive`** does the same for
the registry: one table of the folders it judges finished — shipped but never moved, signed off and
merged with no ship, merged but never walked, and (only if you say so) abandoned ones and old docs —
and one OK moves them into `<registry>/_archive/`, each kept as its SPEC under a `SHIPPED`,
`CLOSED — not walked` or `DROPPED — <reason>` header, in one commit. A dropped feature never satisfies
a program dependency; a closed one does, since its code is merged.

## Live progress in the status line

`/builder:statusline` adds builder's progress to the end of your Claude Code status line while
builder is working — one bar for everything running, then what each part is doing:

    Opus 5.5 │ my-app ██░░░░░░░░ 21% │ builder ▓▓▓▓▓░░░░░ 52% · ⚙ fleet 2/4 · cover-sheet build 4/9 · verify merge builder/notes ⏱ 3m

It shows a running fleet, a build in the chat (while its ledger has moved in the last five minutes)
and the verifier's running requests, refreshes every two seconds, and reads `builder ░░░░░░░░░░ idle` when
nothing runs. A fleet landing that waits on your answer leads the line —
`⛔ <feature> needs you: <why> — /builder:fleet:status` — with the why cut to fit and the command never. A plugin
can't set the status line itself, so the skill writes the `statusLine` key of your user settings: it
points at a small launcher in `<config>/builder/` that runs your previous status line first and finds
the current builder on every refresh — so updates need no re-run (a release that changes the launcher
itself says so; `/builder:statusline` refreshes it). `/builder:statusline --off` puts your
previous setting back exactly.

## Hooks

The plugin ships two hooks (`hooks/hooks.json`), and both are silent in any repo without
`.claude/builder.md` — builder is installed for every repo, so the others pay nothing.

- **A session brief** (SessionStart, on startup, `/clear` and compaction) — a dozen lines telling
  Claude builder is set up here: new work starts with `/builder:brainstorm`, `/builder:status` and
  `/builder:resume` for work in flight, the features in flight (up to five) with their next step,
  and that in this repo builder's skills take precedence over their superpowers twins (brainstorm,
  plan and build, test-driven-development, systematic-debugging, verification-before-completion,
  receiving-code-review). What the fleet landed or parked since you last looked comes first; a
  landing your uncommitted changes are in the way of reads `⛔ <feature> needs you — <why> —
  /builder:fleet:status to choose`; any other park or failure reads `⛔ <feature> parked, waiting on
  you — <why> — next: <step> — /builder:fleet:status to choose`. Claude says so in its first reply,
  then raises each one's picker. Skipped under unattended runs.
- **The PR lock** (PreToolUse on Bash) — `gh pr create` on a builder feature's branch is denied
  until the feature has been walked and signed off (`walk: none` → "🔒 walk it, then
  `/builder:signoff`"); an agent's sign-off passes only in agent mode. A PR on any other branch is
  never touched, and any error in the hook lets the command through.

`/hooks` lists them (labelled with the plugin) and shows what each runs; it is read-only. Claude
Code has no switch for one plugin's hooks: `"disableAllHooks": true` in your settings turns off every
hook (builder's included), and disabling the builder plugin turns them off with the rest of builder.

## What it never does

- **Open a PR before a human has walked the feature.** The PR lock is spent by `/builder:signoff`,
  which is `disable-model-invocation` — an agent cannot type it, and a sign-off written any other way
  is void. Agent mode — the default for a build, and `/builder:agent`, `/builder:fleet` — never
  opens a PR at all: its sign-off is the agent's, labelled 🤖 *not human-tested*, and it lands the
  feature by a local merge into `merge_into`. It never writes your sign-off and never pushes.
- **Write your design system.** Prototype mode *reads* a design as requirements and routes every gap
  to the command your config says owns it.
- **Write to your ticket system, or deploy.** Both are explicit commands of yours.
- **Create a branch, a worktree or a ticket**, or commit on the base branch.
