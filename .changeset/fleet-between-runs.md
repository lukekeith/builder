---
bump: patch
kind: fixed
---
- A fleet run stays on the monitor's list of what is running while the fleet is between two runs, such as
  getting a walk's environment ready. It used to disappear until the next run started. The work list says
  **between runs** meanwhile.
