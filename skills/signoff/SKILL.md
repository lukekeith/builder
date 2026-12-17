---
name: signoff
description: Records the human's own verdict after testing a built feature — it works, found problems, or works but hold. Typed by the human only, never by an agent.
disable-model-invocation: true
---

# `/builder:signoff` — spend the PR lock

**The record's authority comes from who typed it:** `disable-model-invocation` means the Skill tool
refuses it from the model, so a sign-off in the manifest and the SPEC header is proof the human ran
this command. An agent that writes one by hand ("recording what the user said earlier") is forging
the gate — any sign-off whose commit didn't come from this command is **void**, and the pipeline
re-offers the walk.

Invocation: **`/builder:signoff --path <folder> [--hold "<reason>"] <verdict in your own words>`** —
without the verdict it is taken by one question. **`/builder:signoff --merged [<verdict>]`** signs
off every feature already in the target at once — §Signing off merged features. Flags:
[REFERENCE](../resume/REFERENCE.md) §Flags.

**The docs this step reads, in one call:** `node <builder>/scripts/docs.mjs signoff` — ship §At
sign-off, REFERENCE §Condense, §Walk readiness, §The two-way footer, §Continuing on "go" and
`.claude/builder.md`.

**`--path` inside a fleet worktree** — an absolute path into a row's `worktree` in
`.builder/fleet/fleet.json`, as `/builder:resume`'s `waiting for your walk` row prints it — §A fleet
worktree.

**No `--path` = the picker:** run `node <builder>/scripts/list-features.mjs --json` and offer every
row whose manifest is `state: built` with `walk: none`; none eligible → say where each stands and
record nothing.

**SPEC header carries `✅ SHIPPED`** → run no step: print the header and stop.

## Procedure

1. **Read `<folder>/MANIFEST.md`** and route on it:

   | The manifest says | What this is |
   |---|---|
   | `state: built` · `walk: none` | the normal case — the walk sign-off below |
   | `walk: agent-pass …` (agent mode signed it off; a PR may be open) | the walk sign-off below. A human PASS **supersedes** the agent's — §What gets written, *Over an agent pass* |
   | `state: planned` · `go-ahead: none` | not a walk: the **build go-ahead** — §The go-ahead |
   | `walk:` set and a `- [ ] re-walk:` row under `## Fixes` | a **re-sign** — §Re-signing |
   | no `MANIFEST.md` | shipped, or a pre-builder layout — hand back to `/builder:resume`, stop |
   | anything else | report where the feature stands and record nothing |

   The walk script lives at `"$(<builder>/scripts/workspace <feature>)/walk.md"`. Re-resolve that
   path inline in every command: a shell variable does not survive between Bash calls. **Print the script when the human has not already walked it**; then
   take the verdict in the same sitting.

1b. 🔴 Walk readiness gates a PASS. The manifest's `ready:` is not `yes`, or it names a sha
   older than a commit that adds a migration → run the config's migration **status** against the dev
   database now. Pending migrations, or a `ready: pending` step still undone → **do not record a
   PASS**: say what the dev environment is missing, give the one command that fixes it, and offer
   **PROBLEMS** or **PARTIAL** instead. A walk of an app that wasn't running this build didn't test
   this build. (The human confirming a device-only `pending` step they did themselves clears it.)

2. **Report preconditions honestly, never silently:** manifest `head:` vs `git rev-parse HEAD` (is
   the verifier's latest verdict for this HEAD?); `git status --porcelain` (uncommitted changes — a
   phase in an app the config marks `commit: manual` often ends with its commits staged and
   unapproved, and that is expected, but it means the tree is dirty and the walk covered a build
   that is not committed: say so); anything new or least-exercised the walk may not have hit. **None
   of them block the recording** — the human tested the running app — but the record carries the
   caveat. This step is
   [`verification-before-completion`](../verification-before-completion/SKILL.md) pointed at the
   pipeline itself: the sign-off is the strongest completion claim the whole process makes, so the
   conditions it was made under are stated as evidence, and what they leave unverified is named —
   not summarised into a feeling.

3. **Capture the verdict** — their words verbatim, or ONE AskUserQuestion: *"You ran the
   walk-through — what's the verdict?"* → **PASS** / **PASS + HOLD the PR** / **PROBLEMS** /
   **PARTIAL**.

   🔴 Capture which apps were exercised. The manifest's `apps:` line says how many places this
   feature lives, and `walk.md` is written per app. An "it works" that covered one app and never
   opened another is **PARTIAL**, with the unexercised app's items named — not a PASS. Ask explicitly
   when the verdict does not say; a multi-app feature walked in one app is the commonest way a
   half-verified thing reaches a PR.

4. **Write** per §What gets written, then hand off. One commit — that commit IS the durable proof.

5. **On PASS, is the code already in the target?** When it is, the ship is taken here and the
   sign-off is the last step — §Already merged. Otherwise the footer offers the choice after sign-off
   (§Handoff).

## A fleet worktree

The feature is parked `waiting for your walk` (test plan `human=yes`), and the fleet's worktree
`<worktree>` holds the live copy — the main checkout's is stale. Everything happens there:
read and write `<worktree>/<registry>/<feature>/`, the walk script from
`cd <worktree> && <builder>/scripts/workspace <feature>`, every git command as `git -C <worktree> …`,
and the one commit is made there. Step 1b's migration **status** runs in `<worktree>` with the
config's `agent_walk.env` ({feature} filled in) — the walk env `/builder:resume` started for you.
Never write the main checkout's copy. `blocked:` is left as it is: the fleet clears it.

After the commit, stop the walk env `/builder:resume` started — end its `agent_walk.start` process,
then `agent_walk.stop` in `<worktree>` with the same env — since the fleet's walk lane starts its own.
Then, whatever the verdict, hand it back to the fleet from the main checkout:
`node <builder>/scripts/fleet.mjs <feature> --detach --into <target>` (the manifest's `target:`) —
on PASS it quick-checks and lands it; on PROBLEMS or PARTIAL the agents work the `## Fixes`, re-walk, and
park it for your walk again. The footer is
`📍 <feature>: <verdict> — handed back to the fleet — next: /builder:status`.

## What gets written

| Outcome | MANIFEST.md | SPEC.md | Commit subject |
|---|---|---|---|
| **PASS** | `walk: <name YYYY-MM-DD>` · `state: signed-off` · `head: <sha>` · `hold: none` · `verify: none` — a pre-walk verdict is stale · `next: /builder:resume --path <folder>` (the choice after sign-off) | the header line; the §Plan index stripped and `PLAN.md` removed — §The condense | `docs(<key>): <feature> signed off` |
| **PASS + HOLD** | the same, with `hold: "<reason>"` and `next: 🛑 held — local steps only: /builder:resume --path <folder>` | the header line **plus** the `🛑 PR HELD` line | `docs(<key>): <feature> signed off` |
| **PROBLEMS** | `state` and `walk:` unchanged · `next: /builder:resume --path <folder>` | each finding a `- [ ]` under `## Fixes`, in their words, **each naming the app it is in** | `docs(<key>): <feature> — walk found <n> problems` |
| **PARTIAL** | the same as PROBLEMS | each unexercised item a `- [ ]` under `## Fixes`, **grouped by app**; **no header line** | `docs(<key>): <feature> — walk partial, <n> items owed` |

`<key>` is `--ticket` when given, else the manifest's `ticket:`, else the feature name. `## Fixes` is
the SPEC's last section and the only one written after sign-off. **A failed walk is a normal outcome —
record it without spin.**

What was exercised **on which app**, what was skipped and every caveat from step 2 go in the **commit
body** and in one ledger line; the header line stays one line.

**Each row is one script call** — the manifest keys, the ledger line, the SPEC and the commit
together; after a crash, re-run the same command — it finishes what's missing or says
`already applied` (REFERENCE §The scripts):

```bash
# PASS / PASS + HOLD — the condense (§The condense) does the SPEC; the manifest keys ride along
node <builder>/scripts/condense.mjs <folder> --signoff human --name "<name>" --words "<their words, verbatim>" \
  [--hold "<reason>"] --set "walk=<name YYYY-MM-DD>" --set state=signed-off --set hold=none \
  --set verify=none --set "next=/builder:resume --path <folder>" --head \
  --ledger "<what was exercised on which app>" --commit "docs({key}): {feature} signed off" --body "<step 2's caveats>"
# PROBLEMS / PARTIAL — the ## Fixes rows written to SPEC.md first
node <builder>/scripts/advance.mjs <folder> --set "next=/builder:resume --path <folder>" \
  --ledger "<…>" --add <folder>/SPEC.md --commit "docs({key}): {feature} — walk found <n> problems" --body "<…>"
```

Under HOLD, `--set 'hold="<reason>"'` and the held `next:` replace `hold=none` and the plain one.

**Over an agent pass.** `walk:` becomes the human line (the `agent-pass` value is replaced, not kept
beside it), `agent-walk:` becomes `off` — the rest of the way is the human's, asked, not unattended —
and the SPEC's `> 🤖 AGENT SIGNED OFF …` (or older `> 🤖 AGENT-VERIFIED …`) header line is replaced
by the sign-off line — the folder is already condensed, so there is nothing more to strip. If
`verify: READY` or `QUICK …` was recorded at the current HEAD, keep it — it marks a draft PR ready,
after asking, or takes an open one to ship. Otherwise set `verify: none`: the code moved since the
agent's check, so the choice after sign-off is offered again. `next: /builder:resume --path <folder>` either way.

## The condense

**On PASS, held or not, condense in the same sitting** — run [`builder:ship`](../ship/SKILL.md)
§At sign-off: it strips the §Plan index by its `## Plan` heading, runs `git rm <folder>/PLAN.md`, and
writes the header line(s). Fold it into the one commit above — `condense.mjs --signoff human`, as
§What gets written shows, does all three and that commit in one call. What stays yours is the
judgment: that this IS a PASS, the human's name and their words verbatim, and — over an agent pass —
whether a `verify: READY` or `QUICK` still stands at HEAD (pass `--set verify=…` accordingly,
and `--set agent-walk=off`). The walk is the moment the plan stops
earning its keep: the feature is built, a human has accepted it, and everything the remaining steps
need is in the SPEC, the manifest, the ledger and `git log`.

**The line itself is REFERENCE §Condense's sign-off row.** This step supplies the fields: `<name>` is
the human who typed this command, `<words>` their verdict verbatim on one line, never paraphrased.

**PROBLEMS and PARTIAL do not condense** — `PLAN.md` still holds the task blocks the `## Fixes` work
runs against, and the §Plan index still points at them; both stay.

## Already merged

A feature built on the target (`build: here`), merged by hand, or whose PR merged before the walk has
nothing left after a PASS: no check to choose, no PR to open. Never offer the choice after
sign-off for it — ship it in the same sitting and stop. Not in a fleet worktree (the fleet lands
it), and not under `--hold` (below).

**The test, after the sign-off commit.** The target is the config's `merge_into` (default
`base_branch`); `git fetch --quiet origin <target>` first, then use `origin/<target>` when it is
ahead of the local one. The code is in the target when **no commit on this branch outside the target
touches anything but the registry** — `git log <target>..HEAD --format=%h -- . ':(exclude)<registry>'`
prints nothing — or when the manifest's `pr:` reads `MERGED` in `gh pr view <pr> --json state`.
Anything printed → not merged: the normal footer.

**The commit that brought it in** (`<sha>`): the PR's `mergeCommit` when there is one; else the
manifest's `head` when it is on the target's first-parent line (`build: here`, a fast-forward); else
the first commit of `git rev-list --first-parent --reverse --ancestry-path <head>..<target>` — the
merge.

**Then ship it on the target** — ship §At ship, *Already merged, never shipped*:

1. On a feature branch, move to the target: its worktree when `git worktree list` shows it checked
   out elsewhere, else `git switch <target>`. A dirty tree here (step 2's staged `commit: manual`
   work) → stop and say so: the sign-off stands, and `/builder:ship --path <folder>` run on the
   target finishes it.
2. Bring the local target up to `origin/<target>` with `git merge --ff-only` when it is behind; a
   target that has diverged from origin → stop and say so, the same way.
3. `git merge --no-edit <branch>` — it carries only the registry commits (the sign-off), since the
   code is already there. Already on the target → skip it.
4. `node <builder>/scripts/condense.mjs <folder> --ship --merged <sha>` — the header flips to
   `✅ SHIPPED <date> — merged <sha> · …`, the manifest and workspace go, the folder is archived, one
   commit. After a crash, re-run the same command.

Nothing is pushed: say the target is ahead of `origin/<target>` and that the push is theirs, and that
`/builder:tidy` removes the merged branch and its worktree. Ship's one-lesson check (§At ship) runs
before step 4, as it does for any human ship.

**Under `--hold`**, record the sign-off and the hold, ship nothing, and say the code is already in the
target — the hold has no PR left to hold; `/builder:ship --path <folder>` ships it when they lift it.

## Signing off merged features

`--merged` is for features whose code is already in the target: merged by hand, built with `build:
here`, or merged before anyone walked them. The human has been using them and puts their name on all
of them in one sitting, instead of one `--path` each. It records PASS only: with `--path` or
`--hold` beside it, say that and stop — a merged feature has no PR left to hold, and a verdict about
one feature belongs on that feature.

1. `node <builder>/scripts/signoff-merged.mjs plan` — print its output verbatim. It runs on the
   target with a clean tree only, and fast-forwards the target from origin first; a refusal (another
   branch, uncommitted changes, a target that has diverged from origin) is printed as is, and you
   stop. `📍 nothing merged waiting on a sign-off` → stop.
2. One confirmation, above it REFERENCE §Before a picker in plain words: **what is being decided** —
   a sign-off in your name and a ship, for each listed feature; **your options** — **Sign off all**,
   **Not now**, or reply naming the features you want; **why it matters** — the record carries your
   name and words like any sign-off, and each commit body says no walk ran and walk readiness and
   per-app coverage were not checked. One AskUserQuestion: **Sign off all** (Recommended) ·
   **Not now**. A row marked *signed off by you — ship only* is one you signed off earlier; it only
   ships.
3. No verdict in the invocation → ask for it in one open question. The words are recorded verbatim
   on every feature, never paraphrased.
4. `node <builder>/scripts/signoff-merged.mjs apply <name…> --name "<name>" --words "<their words,
   verbatim>"` — print its lines. Each feature is one sign-off commit and one ship commit, through
   the same scripts as a single sign-off; ship's one-lesson check does not run for a batch, so say
   so in one line. A `✗` line is reported and the rest carry on: the failed feature is put back to
   its last commit, and re-running the same command finishes it.

The walk script is not printed and step 1b's walk readiness does not run: these features are
already in the target and in use, and the record says so rather than claiming a walk — each
sign-off line ends `· batch, no walk`, and the `✅ SHIPPED` header keeps it.

## The go-ahead

A manifest at `state: planned` with `go-ahead: none` is not a walk: it is the **build go-ahead**,
recorded here because the same "a human typed it" rule applies. Written exactly as `/builder:plan`
writes it: `go-ahead: <name YYYY-MM-DD>`, `head`, `next: /builder:resume --path <folder>`, commit
`chore(<ticket-or-feature>): <feature> — go-ahead` — `node <builder>/scripts/advance.mjs <folder>
--set "go-ahead=<name YYYY-MM-DD>" --set "next=/builder:resume --path <folder>" --head --commit
"chore({key}): {feature} — go-ahead"`. Label it **GO-AHEAD (build)** wherever printed,
**never as a sign-off**: no header line, no condense, the PR lock untouched.

```
Full spec: <folder>/SPEC.md
Pick up where you left off any time: /builder:resume --path <folder>
  (if this session ends, or to spec several features before building any of them)

📍 <feature>: go-ahead recorded — how do you want it built?
   1. Agent — sent to agents who build, walk, sign off and verify it, and merge it on their own; you get the review of what landed
   2. Step by step — carry on here one step at a time (next: the build), pausing for you at each decision and for your walk
   3. In this session — build it right here in this session, without the agents or the extra review rounds
   Reply 1, 2 or 3 — "go" is 1.
```

REFERENCE §The two-way footer: no `/builder:*` command on an option line; without a config
`agent_walk:` block there is no **Agent** and the rest renumber.

## Re-signing

§Sha binding voids a sign-off for the surface a later commit changed, and `/builder:revise` writes
`- [ ] re-walk: <surface> (<app>) — voided by <sha>` under `## Fixes` when the human declines to
re-walk right then. When they do walk it, this command **appends a second `> ✅ SIGNED OFF …` line
under the first** — the header is a stack of dated lines, never an overwrite — ticks that row, and
sets `walk:` to the new date. (`condense.mjs` replaces the header, so the appended line is written by
hand; the manifest and commit still go through `advance.mjs <folder> --set "walk=<name YYYY-MM-DD>"
--head --add <folder>/SPEC.md --commit "docs({key}): {feature} re-signed"`.)

## Sha binding

The sign-off covers the app **as tested** (the recorded HEAD). Docs-only commits don't void it; any
commit changing behaviour on a signed-off surface voids it **for that surface** — say so plainly
("your sign-off predates the fix to X — please re-check X") and re-offer that part of the walk.
A change in one app does not void the sign-off for another. Name which app's walk is voided, so
a re-walk is a minute rather than a morning. The ship step quotes the header line in the PR
description, and the SPEC header carries it from then on.

## Handoff

| Outcome | Footer |
|---|---|
| PASS | the `Full spec:` and `Pick up where you left off` lines, `📍 <feature>: signed off + condensed — what next?`, then REFERENCE §The two-way footer's signed-off row: `1. Agent — sent to agents who quick-check it and merge it on their own; you get the review of what landed` · `2. Step by step — carry on here (next: you choose — a quick check, ship it as is, or a full verify — then the PR), pausing for you before the PR opens` (Step by step runs `/builder:resume --path <folder>`, which opens with that choice) · `Reply 1 or 2 — "go" is 1.` Without an `agent_walk:` block there is no footer to pick from: the `Full spec:` and `Pick up` lines, then resume §After sign-off right away — its three choices explained, then its one picker (**Quick check (Recommended)** · **Ship it** · **Full verify**); none is required |
| PASS, already merged (§Already merged) | the `Full spec:` line at its archived path, then `📍 <feature>: signed off + shipped — it was already in <target>; nothing left to do` and the one line naming the push and `/builder:tidy`. **No numbered footer, no `Pick up` line** — the feature is DONE |
| `--merged` | the `apply` lines, then `📍 <n> signed off + shipped — already in <target>; nothing left to do` and one line saying the target is ahead of `origin/<target>`, that the push is theirs, and that `/builder:tidy` removes the merged branches and worktrees. **No numbered footer, no `Pick up` line.** Any `✗` line → name it and the re-run command above the `📍` line |
| PASS + HOLD | the same as PASS, with `— 🛑 held; local steps only —` in the `📍` line: whichever is picked runs locally, and the PR waits for the hold to lift |
| PROBLEMS / PARTIAL | the `Full spec:` and `Pick up where you left off` lines, `📍 <feature>: <n> fixes owed — what next?`, then REFERENCE §The two-way footer's fixes-owed row: `1. Agent — sent to agents who fix what was found, re-check it and merge it on their own; you get the review of what landed` · `2. Step by step — fix them here one at a time, then re-walk what they touched` (Step by step runs `/builder:resume --path <folder>`) · `Reply 1 or 2 — "go" is 1.` |

**Continuing:** a bare "go", "yes" or "proceed" in reply runs the footer's command yourself — on a
numbered footer, option 1 (Agent, where it is offered) — never ask the human to paste it. REFERENCE
§Continuing on "go" has the exceptions.

On a hold, name the local-only steps that remain open and that the PR stays parked until the human
lifts it. The condense's own line names what it removed: `§Plan index stripped · PLAN.md removed`.
