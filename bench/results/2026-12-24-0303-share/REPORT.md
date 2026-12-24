# benchmark 2026-12-24-0303-share — share

builder 6.5.0+ff27687-dirty · superpowers 6.3.0 · gsd — · opus (claude-opus-5-6, claude-sonnet-5-6) · 2026-12-24T03:03:12.557Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 19m | 97 | 94k | $8.86 | 9/9 | 18/18 | /builder:resume 14m | 12.0m 62% · 6.5m 34% · 0.9m 5% |

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 2m | 14m | 1m | 1m | 14s |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 11 | 95 ⚠ 91 | 15 | 14 ⚠ 10 | 8 ⚠ 4 |

⚠ over the turn budget: builder /builder:resume 95 (budget 91) · builder builder:agent-walk 14 (budget 10) · builder builder:ship 8 (budget 4)

## builder

wall 19m · 97 turns · 94k tokens (in+out) · $8.86 · accept 9/9 · fixture 18/18
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0303-share/builder`

### brainstorm — 2m, 8 turns

split: orchestrator 2.0m (98%) · agents 0.0m (0%) · tools 0.0m (2%)

prompt: `/builder:brainstorm --auto Notes can be shared through the server: share a note,`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 2m, 11 turns, Bash 7
  - longest waits: 57s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat /User · 50s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat /User · 5s after Bash cd docs/features/note-sharing && sed -i '' 's/2026-12-24/2026-12-23/g' SPEC.md M · 3s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto · 2s after Bash cat > .builder/note-sharing/brainstorm.md <<'EOF'

### fleet 01 (build) — 1m, 12 turns

split: orchestrator 1.5m (96%) · agents 0.0m (0%) · tools 0.1m (4%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 4 turns, Bash 2
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 1m, 15 turns, Bash 7 · Skill 1
  - longest waits: 41s after Bash node "$BUILDER_DIR/scripts/check-obligations.mjs" docs/features/note-sharing; "$ · 20s after Bash T=$(mktemp -d); cat > $T/probe.mjs <<E · 7s after Bash node "$BUILDER_DIR/scripts/check-obligations.mjs" docs/features/note-sharing; "$ · 6s after Bash for f in apps/*/package.json apps/*/src/*.mjs apps/*/test/*.mjs test-support/slo · 5s after Bash cat > /tmp/ns_edit.py <<'E'

### fleet 02 (build) — 6m, 23 turns

split: orchestrator 6.7m (99%) · agents 0.0m (0%) · tools 0.1m (1%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 6m, 39 turns, Bash 22
  - longest waits: 2m after Bash cat .builder/note-sharing/audit-digest.md; sed -n 1,30p .claude/builder.md; grep · 1m after Bash cat .builder/note-sharing/audit-digest.md; sed -n 1,30p .claude/builder.md; grep · 21s after Bash cat > /tmp/gen-plan.py <<'PY' · 20s after Bash cat > /tmp/trim3.py <<'PY' · 19s after Bash sed -n '/^### Task 4/,/^### Task 6/p' docs/features/note-sharing/PLAN.md

### fleet 03 (build) — 7m, 30 turns

split: orchestrator 1.2m (16%) · agents 5.8m (76%) · tools 0.6m (8%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 7m, 42 turns, Bash 21 · Agent 8 · subagents' own tool calls 70
  - subagents: builder:implementer — Implement Task 1: Create a share and read it by code · builder:implementer — Implement Task 2: List and withdraw your own shares · builder:implementer — Implement Task 3: NOTES_NOW, the server's docs and the contract freeze · builder:implementer — Implement Task 4: Every CLI failure is one line · builder:implementer — Implement Task 5: The server client and the owner token · builder:implementer — Implement Task 6: `notes share` and `notes fetch` · builder:implementer — Implement Task 7: `notes shares` and `notes unshare` · builder:reviewer — Final review: note-sharing
  - longest waits: 1m after Agent builder:reviewer Final review: note-sharing · 55s after Agent builder:implementer Implement Task 1: Create a share and read it by code · 49s after Agent builder:implementer Implement Task 6: `notes share` and `notes fetch` · 40s after Agent builder:implementer Implement Task 7: `notes shares` and `notes unshare` · 37s after Agent builder:implementer Implement Task 3: NOTES_NOW, the server's docs and the contract freeze

### fleet 04 (walk) — 1m, 15 turns

split: orchestrator 0.4m (33%) · agents 0.8m (61%) · tools 0.1m (6%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 5s, 5 turns, Bash 4
  - longest waits: 1s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}"/scripts/handoff.mjs read doc · 1s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}"/scripts/handoff.mjs read doc · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; cat docs/features/note-sharing/MAN · 0s after Bash node "${BUILDER_DIR:-/Users/lukekeith/www/builder}"/scripts/handoff.mjs read doc · 0s after Bash cat .builder/note-sharing/walk.md; git status --short | head; git log --oneline 
- **builder:agent-walk** — 1m, 14 turns, Bash 7 · Skill 1 · Agent 1 · subagents' own tool calls 6
  - subagents: general-purpose — Agent walk round 1
  - longest waits: 46s after Agent general-purpose Agent walk round 1 · 6s after Bash node $BUILDER_DIR/scripts/condense.mjs docs/features/note-sharing --signoff agen · 3s after Skill builder:agent-walk · 2s after Bash F=docs/features/note-sharing; S=$BUILDER_DIR/scripts · 2s after Skill builder:agent-walk

### fleet 05 (build) — 20s, 9 turns

split: orchestrator 0.2m (84%) · agents 0.0m (0%) · tools 0.0m (16%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 4s, 5 turns, Bash 3
  - longest waits: 2s after Bash cat docs/features/note-sharing/MANIFEST.md; git diff; git status --short; git lo · 1s after Bash echo "BUILDER_DIR=$BUILDER_DIR FLEET=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Use · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash cat docs/features/note-sharing/MANIFEST.md; git diff; git status --short; git lo · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:ship** — 14s, 8 turns, Bash 3 · Skill 1
  - longest waits: 6s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-sharing --ship --int · 2s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config ship; sed -n 1,8p docs/feature · 2s after Skill builder:ship · 1s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config ship; sed -n 1,8p docs/feature · 1s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-sharing --ship --int

git log main:

```
02ce92b merge(note-sharing): agent-verified, not human-tested
b36c1c9 docs(note-sharing): note-sharing ready to land on main
bfc5869 docs(note-sharing): note-sharing agent signed off (not human-tested)
a64a345 chore(note-sharing): note-sharing — built, awaiting the walk
1ab0b53 chore(note-sharing): note-sharing — phases closed, awaiting the walk lane
da193c0 docs(note-sharing): note-sharing — SC# landed
9b1f2d1 feat(cli): notes shares and notes unshare
b25e0d8 feat(cli): notes share and notes fetch
0fe107c feat(cli): a client for the notes server and an owner token
c820576 fix(cli): every failure is one line on stderr
d91c661 docs(note-sharing): note-sharing — SC# landed
d3355e9 chore(note-sharing): note-sharing — contract frozen at phase 1
5983a43 feat(server): NOTES_NOW sets the server's clock
1061ac7 feat(server): list and delete your own shares
c124123 feat(server): create a share and read it by code
962d742 chore(note-sharing): note-sharing — go-ahead (risk · end)
6405fe3 docs(note-sharing): plan note-sharing
7f008b3 docs(note-sharing): note-sharing audited
f4a82f8 docs(note-sharing): design note-sharing
eec389f fixture
```
