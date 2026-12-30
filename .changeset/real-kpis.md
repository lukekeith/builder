---
bump: minor
kind: added
---
- Every KPI in the monitor shows your own figures, each against the period before where the records go
  back that far (`GET /api/kpis`). Files, lines, test runs, failed steps and context switches are
  counted from the transcripts on disk, once, in the first minutes after the update.
- The real-time KPIs (agents working, tool calls a minute, tokens a second, spend rate, longest-running
  step) follow the transcripts as they are written (`GET /api/kpis/now`). Spend rate is an estimate and
  has sessions at the keyboard in it, which Spend does not.
- The Focus view shows where your time, spend and commits went (`GET /api/kpis/focus`).
- Figures reach the dashboard over the monitor's socket as they change; pages no longer ask for them.
  The monitor reads only what was added to a transcript, not the whole file again, so long sessions
  cost it far less.
