# 2027-01-01-monitor-backend-structure — parked
parked: 2027-01-01 1caa3c0 · by build phase 1
kind: stuck
blocked: "the tests can't finish on this Mac: each program start waits on a macOS check, and one test file alone would take over an hour — next: set statusLine.refreshInterval to 30 in ~/.claude/settings.json, then /builder:agent"

## What is stuck
Phase 1 (tasks 1–4) is written and committed, but it cannot close: the verifier's phase run must finish every suite, and
`scripts` (57 files, the plugin's own tests) is cut off at 15 minutes, with no result. This branch changes nothing under
`scripts/`; the suite is run because `dev/package.json` changed.

Two things together make it slow. macOS checks programs as they start, in `syspolicyd`, and on this busy Mac each start
waits. And `scripts/test/fleet.test.mjs` is one file of 200 tests that run strictly in turn, each starting many programs.
To fit in 15 minutes they must average under 4.5 s each; the 9 sampled averaged 29 s.

## What was tried
- Commit tier at 1b01def and 82dbc43, phase tier twice at 9ed1771, and again at 6d56a04 — `scripts: timed out after 15m`
  each time. The verifier has no record of this suite ever finishing here.
- Each `scripts` file by itself, five at once, 240 s each: 63 of 69 passed; `fleet`, `dispatch`, `bench`, `bench-suite`
  and `bench-case` ran out of their 240 s; `hooks` failed on time, and passed 22 of 22 when run again.
- Third attempt, at 1caa3c0: the setting was still 2, so no phase run was asked for; the time went on the cause instead
  (below). Nothing was changed on the Mac: the status line is the owner's setting, outside this repo.

- Fourth attempt, at a8c5b1a: the cause found, and it is not the status line. A program started by name is tried in each
  folder of PATH, and macOS checks each try in one queue; eleven folders come before git's here. 30 runs of `git` made the
  next `node` wait 1.1-1.5 s, and 0.01-0.1 s with git's folder first. With git's and node's folders first, one fleet test
  took 2.6 s, not 8, and six at once 3.8 s, not 39. Put in `scripts/test/fixtures/quick-path.mjs`, and the fleet tests split
  into 14 files: 200 of 200 passed in 147 s, and the other 1218 in 137 s.

## Evidence
- Nine `fleet` tests spread over the file, up to four at a time: 29.0 s each by the clock, 1.9 s of processor time. At
  that rate the file takes about 97 minutes in turn, of which 6 are work. 8 passed; "a hung run with a grandchild holding
  stdout still times out" failed, and was not looked into or run again.
- The same workflow on GitHub, all suites together: 6–7 minutes, green on the last five commits of main it ran for.
- `node -e 0`: 0.03–0.05 s before; 1.0, 1.9 and 1.2 s with only the five slow files running.
- A script file macOS has not seen: 128–145 ms to start. The same file again: 6–10 ms. Read by `/bin/sh` instead of
  started itself: 7–14 ms. So the first check of a new file is the dear part.
- New processes: 130–190 a second with no test of this repo running, 320–360 with one `fleet` test.
- Of the starts that could be seen earlier, 70 of 87 a second came from 10 open Claude Code sessions.
  `~/.claude/settings.json` has `"refreshInterval": 2` on `statusLine`: each session draws it every two seconds, and each
  drawing starts `node` twice, then `bash` with `jq`, `awk` and `sed`.
- Before these attempts, by hand at 9ed1771: monitor and app 434 of 434, dev rules 10 of 10, `preview --check` clean.

## Where to dig
- `~/.claude/settings.json`, `statusLine.refreshInterval` — the largest steady source found. Not proven to be enough.
- `scripts/test/fleet.test.mjs` — one file is one queue, however many processors are free. Split into several files it
  would run side by side; that is a change to the plugin's tests, outside this feature, and needs the starts to be quicker too.
- Not yet ruled out: that the terminal lacking macOS's Developer Tools permission (System Settings → Privacy & Security)
  is why new files are checked so dearly; that `syspolicyd` is slow because the Mac has been up 47 days; who starts the
  processes too short to see; other projects' test runs, which share the Mac.

## Recommended next step
In `~/.claude/settings.json`, set `statusLine.refreshInterval` from 2 to 30. Then, before handing it back, time one test:
`time node --test --test-name-pattern='a spec committed off the target' scripts/test/fleet.test.mjs`
It took 14 s here. Under about 4 s, run `/builder:agent --path docs/specs/2027-01-01-monitor-backend-structure`: the build
asks for phase 1's run again, then goes on to task 5. Still slow: try the Developer Tools permission next, then a restart.
- `timeout: 45m` under `verify:` in `.claude/builder.md` is not enough by itself: the one file needs about 97 minutes now.
- Another retry with nothing changed will time out again.

## History
- 2027-01-01 parked — the scripts suite timed out in two phase runs
- 2027-01-01 unparked by the fleet — automatic retry 1 of 2
- 2027-01-01 parked — a third phase run timed out; the open sessions' status lines found as the largest standing load
- 2027-01-01 unparked by the fleet — automatic retry 2 of 2
- 2027-01-01 parked — the setting was unchanged; one test file alone found to need over an hour at the present speed
- 2027-01-01 unparked by a person — named to /builder:agent or /builder:fleet
- 2027-01-01 the cause no longer holds — with the fleet tests split and git's and node's folders first in PATH, every phase closed green; the phase run at 0949e37 took 343 s
