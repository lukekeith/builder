---
bump: minor
kind: added
---
- The monitor reads every transcript in full once and keeps what it needs, so its figures and each
  session's steps are still there after Claude Code deletes the transcript (30 days by default). The
  first time takes a few minutes in the background, and the database grows.
- Spend has only headless runs in it, as it says; some finished sessions at the keyboard were counted
  too. Headless runs outside a fleet that had never been opened are now counted.
- The database is kept small: the change log goes back two days, and tool calls older than 90 days are
  kept as a count per minute (`node monitor/cli.mjs rollup` still does it on demand).
