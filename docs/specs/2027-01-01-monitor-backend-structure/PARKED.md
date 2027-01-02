# 2027-01-01-monitor-backend-structure — parked
parked: 2027-01-01 9e5d77d · by agent-walk round 2
kind: human-step
blocked: "waiting for your walk — next: /builder:resume --path docs/specs/2027-01-01-monitor-backend-structure"

## What is stuck
Nothing is broken. The test plan keeps the last look for the owner (`human=yes`; SPEC §Testing, "The owner's look, before it
lands"). An agent has walked the finished build and passed it; that is not a human test.

## What was tried
- Agent walk round 1, at eadb618 — 8 of 9 steps passed. A growing transcript took 2.6 to 14.5 s to show when `projects/`
  was made after the monitor started.
- The fix, 0949e37 — watching that folder is tried every second until it holds.
- Agent walk round 2, at 9e5d77d — passed, 9 of 9: five walked again, four carried from round 1 (the dashboard's starters,
  a panel, a preset, the catalog). Only the `[risk]` item was in scope.

## Evidence
- `.builder/2027-01-01-monitor-backend-structure/agent-walk/round-2/report.md`, in this worktree — "verdict: PASS".
  The step that had failed: "eight timed appends in the API after 0.05 to 0.60 s; on the page after 0.50 to 0.89 s in the
  nine appends the page could be timed". Stopping with a page open: "exited with code 0, 225 ms after `--stop` was begun,
  and printed nothing".
- `agent-walk/round-1/` beside it — the pictures for the four carried steps.

## Where to dig
- `.builder/2027-01-01-monitor-backend-structure/walk.md` — the steps to walk, and how to start it on a folder of its own.
- Round 2 opened a session in the Run panel only; the separate Session run panel was last opened in round 1.
- Seen in both rounds, not counted as a failure: with no fleet or session on record, panels show
  "Error: No fleet has run in this project yet …" with a stack trace. Not compared with main.

## Your choices
1. Walk it yourself now — `/builder:resume --path docs/specs/2027-01-01-monitor-backend-structure`
2. Leave it for now

## Recommended next step
`/builder:resume --path docs/specs/2027-01-01-monitor-backend-structure` — it shows what was built and the walk; your
`/builder:signoff` then lets it land.

## History
- 2027-01-01 parked — the scripts suite timed out in two phase runs
- 2027-01-01 unparked by the fleet — automatic retry 1 of 2
- 2027-01-01 parked — a third phase run timed out; the open sessions' status lines found as the largest standing load
- 2027-01-01 unparked by the fleet — automatic retry 2 of 2
- 2027-01-01 parked — the setting was unchanged; one test file alone found to need over an hour at the present speed
- 2027-01-01 unparked by a person — named to /builder:agent or /builder:fleet
- 2027-01-01 the cause no longer holds — with the fleet tests split and git's and node's folders first in PATH, every phase closed green; the phase run at 0949e37 took 343 s
- 2027-01-01 parked — agent walk round 2 passed; waiting for the owner's walk
