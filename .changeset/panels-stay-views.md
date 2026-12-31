---
bump: patch
kind: fixed
---
- A dashboard left open no longer breaks when a new fleet starts. Some panels loaded a whole copy of the monitor
  inside themselves, and the dashboard lost its project, gained timeline windows that were not its own, and stopped
  showing what was picked in the work list until the page was loaded again.
