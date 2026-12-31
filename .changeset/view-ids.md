---
bump: patch
kind: changed
---
- A panel and a preset keep their view by an id of its own, not by the name of a folder: the numbers are gone from the views' folders and from the catalog's addresses (`/catalog#kpis`), and a view can be renamed without a dashboard noticing. Dashboards and presets already saved are brought over the first time the monitor starts; a catalog link with a number in it opens the first view.
