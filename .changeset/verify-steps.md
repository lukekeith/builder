---
bump: minor
kind: added
---
- The test service writes down which step each running test is at (getting its folder ready, checks,
  suites, judging a failure, tracing it to a commit), the command it is on and since when, in
  `.builder/verify/running/<id>.json`, and keeps the steps with the finished request. The monitor's
  Test runs view shows them.
