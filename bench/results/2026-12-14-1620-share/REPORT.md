# benchmark 2026-12-14-1620-share — share

builder 6.4.1+065781c-dirty · superpowers 6.3.0 · gsd — · opus · 2026-12-14T22:20:09.013Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 21m | 88 | 68k | $7.92 | 9/9 | 18/18 | /builder:resume 16m | 10.4m 49% · 9.9m 47% · 0.7m 4% |

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 1m | 16m | 1m | 1m | 11s |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 18 | 131 ⚠ 91 | 12 | 14 ⚠ 10 | 7 ⚠ 4 |

⚠ over the turn budget: builder /builder:resume 131 (budget 91) · builder builder:agent-walk 14 (budget 10) · builder builder:ship 7 (budget 4)

## builder

wall 21m · 88 turns · 68k tokens (in+out) · $7.92 · accept 9/9 · fixture 18/18
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-1620-share/builder`

### brainstorm — 1m, 11 turns

split: orchestrator 1.9m (99%) · agents 0.0m (0%) · tools 0.0m (1%)

prompt: `/builder:brainstorm --auto Notes can be shared through the server: share a note,`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 1m, 18 turns, Bash 9 · Write 1
  - files: docs/features/note-sharing/SPEC.md
  - longest waits: 55s after Bash cat > .builder/note-sharing/brainstorm.md <<'EOF' · 25s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2 · 7s after Bash git add docs/features/note-sharing && git commit -q -m "docs(note-sharing): desi · 6s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2 · 2s after Bash cat > docs/features/note-sharing/MANIFEST.md <<EOF

### fleet 01 (build) — 1m, 10 turns

split: orchestrator 1.4m (98%) · agents 0.0m (0%) · tools 0.0m (2%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 5s, 4 turns, Bash 2
  - longest waits: 2s after Bash node "$BUILDER_DIR"/scripts/docs.mjs resume-agent; echo ======; node "$BUILDER_D · 1s after Bash echo "BUILDER_DIR=$BUILDER_DIR"; cat .claude/builder.md 2>/dev/null | head -5; c · 1s after Bash node "$BUILDER_DIR"/scripts/docs.mjs resume-agent; echo ======; node "$BUILDER_D · 1s after Bash echo "BUILDER_DIR=$BUILDER_DIR"; cat .claude/builder.md 2>/dev/null | head -5; c · 0s after Bash node "$BUILDER_DIR"/scripts/docs.mjs resume-agent; echo ======; node "$BUILDER_D
- **builder:audit** — 1m, 12 turns, Bash 5 · Skill 1
  - longest waits: 42s after Bash for f in apps/server/src/*.mjs apps/server/test/helpers.mjs apps/server/test/err · 16s after Bash for f in apps/server/src/*.mjs apps/server/test/helpers.mjs apps/server/test/err · 9s after Bash cd docs/features/note-sharing && python3 - <<'EOF' · 7s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-162 · 2s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config audit | sed -n '/^## /,$p'; ec

### fleet 02 (build) — 3m, 14 turns

split: orchestrator 3.7m (99%) · agents 0.0m (0%) · tools 0.0m (1%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3m, 27 turns, Bash 12 · Write 1
  - files: /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-1620-share/builder.fleet/note-sharing/docs/features/note-sharing/PLAN.md
  - longest waits: 2m after Bash cd "$BUILDER_DIR"; grep -n "frozen" skills/build/SKILL.md skills/build/EXECUTION · 32s after Bash cd "$BUILDER_DIR"; grep -n "frozen" skills/build/SKILL.md skills/build/EXECUTION · 13s after Bash cat .builder/note-sharing/audit-digest.md; for f in apps/server/src/*.mjs apps/s · 9s after Bash F=docs/features/note-sharing; wc -c $F/PLAN.md; grep -n "^### Task\|^App:\|^Phas · 8s after Bash cd docs/features/note-sharing && python3 - <<'EOF'

### fleet 03 (build) — 11m, 25 turns

split: orchestrator 2.2m (19%) · agents 9.0m (76%) · tools 0.6m (5%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 11m, 72 turns, Bash 33 · Agent 10 · ToolSearch 1 · SendMessage 1 · subagents' own tool calls 91
  - subagents: builder:implementer — Implement Task 1: POST /shares · builder:implementer — Implement Task 2: GET /shares/:code · builder:implementer — Implement Task 3: NOTES_NOW clock · builder:implementer — Implement Task 4: GET /shares · builder:implementer — Implement Task 5: DELETE /shares/:code · builder:implementer — Implement Task 6: harness, api(), share · builder:implementer — Implement Task 7: notes fetch · builder:implementer — Implement Task 8: notes shares · builder:implementer — Implement Task 9: notes unshare · builder:reviewer — Final review: note-sharing
  - longest waits: 4m after Agent builder:implementer Implement Task 3: NOTES_NOW clock · 1m after Agent builder:reviewer Final review: note-sharing · 39s after Agent builder:implementer Implement Task 1: POST /shares · 35s after Agent builder:implementer Implement Task 6: harness, api(), share · 30s after Agent builder:implementer Implement Task 4: GET /shares

### fleet 04 (walk) — 1m, 19 turns

split: orchestrator 0.9m (49%) · agents 0.9m (49%) · tools 0.0m (2%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 26s, 19 turns, Bash 11
  - longest waits: 4s after Bash grep -n "function owner" -A8 apps/server/src/app.mjs | head -12 · 2s after Bash cd /tmp && P=localhost:4917; H='x-owner-token: smoke-ready' · 2s after Bash echo "BUILDER_DIR=$BUILDER_DIR FLEET=$BUILDER_FLEET_DIR"; ls .claude/builder.md; · 2s after Bash node "$BUILDER_DIR"/scripts/handoff.mjs read docs/features/note-sharing; echo "e · 1s after Bash cd /tmp && P=localhost:4917; H='x-owner-token: smoke-ready'
- **builder:agent-walk** — 1m, 14 turns, Bash 4 · Skill 1 · Agent 1 · subagents' own tool calls 6
  - subagents: general-purpose — Agent walk round 1
  - longest waits: 54s after Agent general-purpose Agent walk round 1 · 11s after Agent general-purpose Agent walk round 1 · 7s after Bash node "$BUILDER_DIR"/scripts/condense.mjs docs/features/note-sharing --signoff ag · 2s after Skill builder:agent-walk · 2s after Bash node "$BUILDER_DIR"/scripts/dispatch.mjs agent-walk docs/features/note-sharing

### fleet 05 (build) — 23s, 9 turns

split: orchestrator 0.3m (92%) · agents 0.0m (0%) · tools 0.0m (8%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 11s, 9 turns, Bash 4
  - longest waits: 3s after Bash node "$BUILDER_DIR/scripts/verify-quick.mjs" docs/features/note-sharing --max-wa · 2s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config resume · 2s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; ls .claude/builder.md; cat docs/fe · 1s after (start) · 1s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config resume
- **builder:ship** — 11s, 7 turns, Bash 2 · Skill 1
  - longest waits: 6s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-sharing --ship --int · 2s after Skill builder:ship · 1s after Bash cd docs/features/note-sharing; head -5 SPEC.md; ls; grep -n "build-time risk\|^# · 1s after Skill builder:ship · 1s after Bash cd docs/features/note-sharing; head -5 SPEC.md; ls; grep -n "build-time risk\|^#

git log main:

```
50cc07a merge(note-sharing): agent-verified, not human-tested
f562767 docs(note-sharing): note-sharing ready to land on main
399a767 docs(note-sharing): note-sharing agent signed off (not human-tested)
38fa2a9 chore(note-sharing): note-sharing — built, awaiting the walk
0850bc5 chore(note-sharing): note-sharing — phases closed, awaiting the walk lane
1eaeeec feat(cli): notes unshare takes a share back
01e790e feat(cli): notes shares lists what you have out
27dd357 feat(cli): notes fetch copies a shared note
15e6641 feat(cli): notes share puts a note on the server
6d46e09 docs(note-sharing): note-sharing — SC1, SC2 landed
212d159 chore(note-sharing): note-sharing — contract frozen at phase 2
23b06e2 feat(server): DELETE /shares/:code withdraws a share
e8e3058 feat(server): GET /shares lists the owner's live shares
69437a0 feat(server): NOTES_NOW sets the server clock
ec87b26 feat(server): GET /shares/:code fetches a share until it expires
69c51e3 feat(server): POST /shares creates a share
9c0ad63 chore(note-sharing): note-sharing — go-ahead (risk · end)
7175211 docs(note-sharing): plan note-sharing
b72e8f5 docs(note-sharing): note-sharing audited
e7cd7a5 docs(note-sharing): design note-sharing
```
