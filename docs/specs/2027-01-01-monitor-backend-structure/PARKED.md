# 2027-01-01-monitor-backend-structure — parked
parked: 2027-01-01 6d56a04 · by build phase 1
kind: stuck
blocked: "the tests can't finish on this Mac: 10 open Claude sessions redraw their status line every 2 s, which slows every program start — next: set statusLine.refreshInterval to 30 in ~/.claude/settings.json, then /builder:agent"

## What is stuck
Phase 1 (tasks 1–4) is written and committed, but it cannot close: the verifier's phase run must finish every suite, and
`scripts` (57 files, the plugin's own tests) is cut off at 15 minutes, with no result. This branch changes nothing under
`scripts/`; the suite is run because `dev/package.json` changed.

Why it is slow: macOS checks each program that isn't its own as it starts, one after another, in `syspolicyd`. Here it
got through about 250 a second and no more. The Mac already starts 150–240 processes a second without this suite; with
it, the line passes what `syspolicyd` can do, and every `node` start then waits seconds.

## What was tried
- Commit tier at 1b01def and 82dbc43, phase tier twice at 9ed1771 — `scripts: timed out after 15m` each time.
- Each `scripts` file by itself, five at once, 240 s each: 63 of 69 passed; `fleet`, `dispatch`, `bench`, `bench-suite`
  and `bench-case` ran out of their 240 s; `hooks` failed on time, and passed 22 of 22 when run again.
- Phase tier at 6d56a04 (mycum79c-60350f), asked for while `node -e 0` took 0.02 s — the same, after 911 s. So a quick
  `node` before the run is no sign that the run will finish.
- Nothing was changed on the Mac: the status line is the owner's setting, outside this repo.

## Evidence
- `node -e 0` by the clock: 0.02 s six times before the run; 2.2–39.8 s in 15 samples during it, as the load average
  fell from 20 to 6; 0.02–0.06 s just after it.
- `syspolicyd`: about 75% of a processor during the run, 27–30% after. Its log has 5603 programs checked in about 23 s.
- New processes: about 290 a second during the run, 156, 156 and 243 after it (by the process counter).
- Who starts them, 20 s with the suite not running: of 87 a second that could be seen, 70 came from 10 open Claude Code
  sessions in Herdr. The counter moved about 205 a second, so more than half were too short to see and have no known owner.
- `~/.claude/settings.json` has `"refreshInterval":2` on `statusLine`: each open session draws its status line every two
  seconds, and each drawing starts `node` twice, then `bash` with `jq`, `awk` and `sed`.
- Before this attempt, by hand at 9ed1771: monitor and app 434 of 434, dev rules 10 of 10, `preview --check` clean.

## Where to dig
- `~/.claude/settings.json`, `statusLine.refreshInterval` — the largest source found. Not proven to be enough: nobody has
  run the suite with it lowered.
- `~/.claude/builder/statusline.mjs` and `~/.claude/context-statusline.sh` — what each drawing starts.
- Not yet ruled out: that `syspolicyd` is slow per check because the Mac has been up 47 days; who starts the processes
  too short to see; that the five slow files would pass 15 minutes on a quiet Mac too.

## Recommended next step
In `~/.claude/settings.json`, set `statusLine.refreshInterval` from 2 to 30, then `/builder:agent --path docs/specs/2027-01-01-monitor-backend-structure`.
It is one number and stops nothing that is running. The build resumes by asking for phase 1's run again, then task 5.
Check the setting took effect in the open sessions (new processes a second should fall well under 150); if not, reopen them.
- Restarting the Mac closes the sessions too, but the same load returns with them.
- `timeout: 45m` in `.claude/builder.md` on main, under `verify:`, needs no change to the sessions, but every whole run
  stays slow, and it may still not be enough.

## History
- 2027-01-01 parked — the scripts suite timed out in two phase runs
- 2027-01-01 unparked by the fleet — automatic retry 1 of 2
- 2027-01-01 parked — a third phase run timed out; the open sessions' status lines found as the largest standing load
- 2027-01-01 unparked by the fleet — automatic retry 2 of 2
