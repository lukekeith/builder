# benchmark 2026-12-25-0110-share — share

builder 6.5.0+9d5d8b3-dirty · superpowers 6.3.0 · gsd — · opus (claude-opus-5-6, claude-sonnet-5-6) · 2026-12-25T01:10:22.120Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 23m | 100 | 91k | $9.31 | 9/9 | 18/18 | /builder:resume 18m | 11.5m 49% · 10.1m 43% · 1.8m 8% |

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 1m | 18m | 1m | 48s | 13s |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 12 | 101 ⚠ 91 | 18 ⚠ 16 | 10 | 7 ⚠ 4 |

⚠ over the turn budget: builder /builder:resume 101 (budget 91) · builder builder:audit 18 (budget 16) · builder builder:ship 7 (budget 4)

## builder

wall 23m · 100 turns · 91k tokens (in+out) · $9.31 · accept 9/9 · fixture 18/18
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-25-0110-share/builder`

### brainstorm — 1m, 9 turns

split: orchestrator 1.8m (96%) · agents 0.0m (0%) · tools 0.1m (4%)

prompt: `/builder:brainstorm --auto Notes can be shared through the server: share a note,`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 1m, 12 turns, Bash 8
  - longest waits: 49s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-25-011 · 43s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 9s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 4s after Bash git add docs/features/share-notes && git commit -q -m "docs(share-notes): design · 2s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto

### fleet 01 (build) — 1m, 13 turns

split: orchestrator 1.4m (84%) · agents 0.0m (0%) · tools 0.3m (16%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 4s, 4 turns, Bash 2
  - longest waits: 2s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}/scripts/docs.mjs" fleet-confi · 1s after Bash echo "BD=$BUILDER_DIR"; env | grep ^BUILDER; node "${BUILDER_DIR:-/Users/lukekei · 1s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}/scripts/docs.mjs" fleet-confi · 0s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}/scripts/docs.mjs" fleet-confi · 0s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}/scripts/docs.mjs" fleet-confi
- **builder:audit** — 1m, 18 turns, Bash 8 · Skill 1
  - longest waits: 36s after Bash node "$BUILDER_DIR/scripts/check-obligations.mjs" docs/features/share-notes; ech · 23s after Bash mkdir -p .builder/share-notes; git check-ignore .builder/share-notes; ls -la .bu · 13s after Bash mkdir -p .builder/share-notes; git check-ignore .builder/share-notes; ls -la .bu · 7s after Bash cat > /tmp/sn-edit.py <<'E' · 5s after Bash node "$BUILDER_DIR/scripts/check-obligations.mjs" docs/features/share-notes; ech

### fleet 02 (build) — 6m, 17 turns

split: orchestrator 5.9m (97%) · agents 0.0m (0%) · tools 0.2m (3%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 6m, 28 turns, Bash 15 · Write 1
  - files: /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-25-0110-share/builder.fleet/share-notes/docs/features/share-notes/PLAN.md
  - longest waits: 2m after Bash node -e " · 1m after Bash cat .builder/share-notes/audit-digest.md; wc -c docs/features/share-notes/SPEC.m · 17s after Bash node -e " · 13s after Bash F=docs/features/share-notes; wc -c $F/PLAN.md; node "$BUILDER_DIR/scripts/plan-s · 8s after Bash F=docs/features/share-notes; wc -c $F/PLAN.md; node "$BUILDER_DIR/scripts/plan-s

### fleet 03 (build) — 12m, 37 turns

split: orchestrator 1.7m (14%) · agents 9.5m (78%) · tools 1.0m (8%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 12m, 54 turns, Bash 25 · Agent 11 · subagents' own tool calls 100
  - subagents: builder:implementer — Implement Task 1: Request bodies arrive intact · builder:implementer — Implement Task 2: NOTES_NOW fixes the clock · builder:implementer — Implement Task 3: Create a share and read it by code · builder:implementer — Implement Task 4: List and delete an owner's shares · builder:implementer — Implement Task 5: Every CLI failure is one line · builder:implementer — Implement Task 6: notes share · builder:implementer — Implement Task 7: notes fetch · builder:implementer — Implement Task 8: notes shares, notes unshare and the README · builder:reviewer — Final review: share-notes · builder:implementer — Fix the final review's findings: share-notes · builder:reviewer — Re-review the final review's fix wave
  - longest waits: 1m after Agent builder:implementer Implement Task 6: notes share · 1m after Agent builder:implementer Implement Task 7: notes fetch · 1m after Agent builder:implementer Implement Task 5: Every CLI failure is one line · 1m after Bash node "$BUILDER_DIR/scripts/docs.mjs" section skills/build/EXECUTION.md "Finish" · 51s after Agent builder:implementer Implement Task 8: notes shares, notes unshare and the README

### fleet 04 (walk) — 1m, 15 turns

split: orchestrator 0.4m (37%) · agents 0.5m (51%) · tools 0.1m (12%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 16s, 10 turns, Bash 7
  - longest waits: 5s after Bash cat docs/features/share-notes/SPEC.md · 2s after Bash P=$(lsof -ti tcp:4917 -sTCP:LISTEN); lsof -a -p $P -d cwd | tail -1; ps -o lstar · 2s after Bash cat docs/features/share-notes/SPEC.md · 2s after Bash cat docs/features/share-notes/MANIFEST.md; node "$BUILDER_DIR"/scripts/handoff.m · 1s after Bash P=$(lsof -ti tcp:4917 -sTCP:LISTEN); lsof -a -p $P -d cwd | tail -1; ps -o lstar
- **builder:agent-walk** — 48s, 10 turns, Bash 4 · Skill 1 · Agent 1 · subagents' own tool calls 6
  - subagents: general-purpose — Agent walk round 1
  - longest waits: 33s after Agent general-purpose Agent walk round 1 · 6s after Bash node "$BUILDER_DIR"/scripts/condense.mjs docs/features/share-notes --signoff age · 1s after Bash cd .builder/share-notes/agent-walk/round-1 && ls -la && cat report.md; cd - >/de · 1s after Agent general-purpose Agent walk round 1 · 1s after Skill builder:agent-walk

### fleet 05 (build) — 18s, 9 turns

split: orchestrator 0.2m (82%) · agents 0.0m (0%) · tools 0.0m (18%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 5 turns, Bash 3
  - longest waits: 2s after Bash cat docs/features/share-notes/MANIFEST.md; git diff; git status --short; git log · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash cat docs/features/share-notes/MANIFEST.md; git diff; git status --short; git log · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; echo "$BUILDER_DIR | $BUILDER_ · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:ship** — 13s, 7 turns, Bash 3 · Skill 1
  - longest waits: 6s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/share-notes --ship --into · 2s after Bash cat docs/features/share-notes/SPEC.md; WS=$("$BUILDER_DIR/scripts/workspace" sha · 2s after Skill builder:ship · 1s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/share-notes --ship --into · 1s after Bash cat "$BUILDER_DIR/scripts/docs.mjs" | head -5; node "$BUILDER_DIR/scripts/docs.m

git log main:

```
317fa1c merge(share-notes): agent-verified, not human-tested
24525b8 docs(share-notes): share-notes ready to land on main
460faca docs(share-notes): share-notes agent signed off (not human-tested)
4d77101 chore(share-notes): share-notes — built, awaiting the walk
7d2b21b chore(share-notes): share-notes — phases closed, awaiting the walk lane
ded0f4e fix(share-notes): final review findings
1c698a0 feat(cli): notes shares and notes unshare
ff530e0 feat(cli): notes fetch
5b988c3 docs(share-notes): share-notes — SC2 landed
bef36b8 feat(cli): notes share
7144651 feat(cli): every failure is one line on stderr
291a9d1 docs(share-notes): share-notes — SC1 landed
70f386b chore(share-notes): share-notes — contract frozen at phase 2
08f48eb feat(server): list and delete an owner's shares
014c853 feat(server): create a share and read it by code
12c6de7 feat(server): NOTES_NOW fixes the clock
dd2a2bd fix(server): read request bodies whole and as UTF-8
1bcdbb6 chore(share-notes): share-notes — go-ahead (risk · end)
f59c89b docs(share-notes): plan share-notes
273fa74 docs(share-notes): share-notes audited
```
