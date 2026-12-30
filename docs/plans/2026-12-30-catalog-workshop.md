# Plan: the catalog as a workshop

Spec: [2026-12-30-catalog-workshop-design.md](../specs/2026-12-30-catalog-workshop-design.md) · built in one session, on `main`

**Part one — the catalog** (shown before part two starts)
1. `lib/catalog/sizes.js` and its test.
2. `monitor/approval.mjs`, the two `/dev/approval` routes, and the test on a copy of `scenes.js`.
3. `lib/feeds.js` and `feeds.test.mjs`, against the sample database.
4. `docs/<id>.js` for the 25 views and `docs.test.mjs`.
5. `lib/catalog/`: state, shell, list, top bar, stage, docs panel, meter; `catalog.html` mounts it. The example bars of
   Run detail, KPIs and KPI chart go.
6. In the browser: every view, both list forms, both modes, docs, an approval on and off.

**Part two — the player**
7. `lib/player/clock.js` and its test, then `player.js`.
8. `flat.js`, then `kit.js`; every view of each looked at.
9. Needs-you radar, Time tunnel, Time trends: Live and replay through the clock.
10. Master timeline.
11. Grid's frames on one clock. The whole browser pass again, a throwaway dashboard with it.

Each part ends with all tests green, a changeset, and the spec's status brought up to date.
