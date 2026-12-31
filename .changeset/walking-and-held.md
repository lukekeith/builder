---
bump: patch
kind: fixed
---
- Fleet run and Pipeline say where each feature in flight stands in the fleet's own words, such as
  **walking**, **held** or **awaiting ship**. A run longer than a few minutes used to turn into "waiting", and
  so did a held feature. Both views draw again when only the status changes,
  and the Pipeline's times keep counting while a run is under way.
