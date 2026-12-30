---
bump: minor
kind: added
---
- Spend shows work **while it is still going**. Claude Code records what a session cost only when it
  ends, so a fleet at work showed nothing until then. Now it is estimated from its tokens, at what
  each model came to in sessions that did record theirs, and replaced by the recorded cost at the
  end. Spend ridges draws the estimate lighter, marks its dollars with ≈, and moves on as records
  come in; the spend KPIs include it.
- A session's cost is shared out over its agents more fairly: a cache read counts for what it really
  costs on each model, not a flat tenth of an input token. Sessions already read keep the old split;
  no total changes.
