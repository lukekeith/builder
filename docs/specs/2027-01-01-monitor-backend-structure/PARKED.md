# 2027-01-01-monitor-backend-structure — parked
parked: 2027-01-01 9ed1771 · by build phase 1
kind: stuck
blocked: "tests can't finish on this Mac: starting a program takes seconds while builder's own scripts tests run, so they pass the 15-minute limit — next: restart the Mac, then /builder:agent --path docs/specs/2027-01-01-monitor-backend-structure"

## What is stuck
Phase 1 (tasks 1–4) is written and committed, but it cannot close: the verifier's phase run must finish every suite, and
`scripts` (57 files, the plugin's own tests) is cut off at 15 minutes. It gives no result, so it is neither a pass nor
a failure. This branch changes nothing under `scripts/`; the suite is run because `dev/package.json` changed.

## What was tried
- Commit tier at 1b01def and at 82dbc43 — `scripts: timed out after 15m` both times.
- Phase tier at 9ed1771 (myct0a4n-3a28de) — the same.
- Each `scripts` file timed by itself, five at once, 240 s each: 63 of 69 passed. `fleet`, `dispatch`, `bench`,
  `bench-suite` and `bench-case` ran out of their 240 s; `hooks` failed, and passed 22 of 22 when run again.
- Phase tier again at 9ed1771 (mycu0uz8-5c1717), nothing else of this build running — the same.

## Evidence
- `node -e 0` by the clock: 0.03–0.12 s just before the last phase run, then 3.71, 30.39, 6.45, 7.53 and 8.00 s during
  it, with the load average falling to 4.86 on 14 cores. It used 0.01 s of processor time: it waits, it does not work.
- `/usr/libexec/syspolicyd` (macOS's check of a program as it starts) was at 80% of a processor; the Mac has been up 47
  days. The verifier had green answers from everything else.
- Run by hand at 9ed1771: monitor and app 434 of 434, dev rules 10 of 10, `preview --check` clean.
- `hooks` failed on time: "fast path took 207.7 ms".

## Where to dig
- `syspolicyd` — the likely cause, by the numbers above, not proven. The scripts tests start very many programs.
- Not yet ruled out: that the five files cut at 240 s are slow for a reason of their own; whether the suite fits in
  15 minutes on this Mac after a restart.

## Recommended next step
Restart the Mac when the other projects' runs are done, then `/builder:agent --path docs/specs/2027-01-01-monitor-backend-structure`. The build resumes
by asking for phase 1's run again, then task 5. Check first that `node -e 0` takes well under 0.2 s.
- Otherwise, a longer limit in `.claude/builder.md` on main, under `verify:`, beside `workers: 2`: `timeout: 45m`.
  It needs no restart, but every whole run stays slow, and it may still not be enough.

## History
- 2027-01-01 parked — the scripts suite timed out in two phase runs
- 2027-01-01 unparked by the fleet — automatic retry 1 of 2
