# benchmark 2026-12-14-1259-share — share

builder 6.4.1+5b65206-dirty · superpowers 6.3.0 · gsd — · opus · 2026-12-14T18:59:31.648Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 26m | 153 | 89k | $10.21 | 9/9 | 18/18 | /builder:resume 19m | 12.8m 48% · 12.6m 48% · 1.1m 4% |

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 2m | 19m | 2m | 2m | 18s |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 22 | 173 ⚠ 91 | 27 ⚠ 16 | 22 ⚠ 10 | 9 ⚠ 4 |

⚠ over the turn budget: builder /builder:resume 173 (budget 91) · builder builder:audit 27 (budget 16) · builder builder:agent-walk 22 (budget 10) · builder builder:ship 9 (budget 4)

## builder

wall 26m · 153 turns · 89k tokens (in+out) · $10.21 · accept 9/9 · fixture 18/18
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-1259-share/builder`

### brainstorm — 2m, 13 turns

split: orchestrator 2.2m (99%) · agents 0.0m (0%) · tools 0.0m (1%)

prompt: `/builder:brainstorm --auto Notes can be shared through the server: share a note,`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 2m, 22 turns, Bash 10 · Read 1 · Write 1
  - files: /Users/lukekeith/.claude/projects/-private-var-folders-m9-828j21md44g2gxs0bdctg5hw0000gp-T-bench-2026-12-14-1259-share-builder/2f84d35f-d396-4c7e-8b49-a4285ba73d16/tool-results/buoat1icr.txt, docs/features/share-notes/SPEC.md
  - longest waits: 1m after Bash mkdir -p /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12- · 28s after Bash mkdir -p .builder/share-notes && cat > .builder/share-notes/brainstorm.md <<'EOF · 10s after Bash git status --short --ignored; ls -a; cat package.json 2>/dev/null; cat test-supp · 6s after Bash git add docs/features/share-notes && git commit -q -m "docs(share-notes): design · 4s after Bash cat README.md apps/server/src/*.mjs apps/server/package.json apps/cli/src/*.mjs 

### fleet 01 (build) — 2m, 18 turns

split: orchestrator 2.0m (98%) · agents 0.0m (0%) · tools 0.0m (2%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 6s, 5 turns, Bash 2
  - longest waits: 3s after Bash node "$BUILDER_DIR"/scripts/docs.mjs resume-agent; echo ======; node "$BUILDER_D · 1s after Bash echo "B=$BUILDER_DIR"; ls .claude/builder.md; cat docs/features/share-notes/MANI · 1s after Bash echo "B=$BUILDER_DIR"; ls .claude/builder.md; cat docs/features/share-notes/MANI · 1s after Bash node "$BUILDER_DIR"/scripts/docs.mjs resume-agent; echo ======; node "$BUILDER_D · 1s after (start)
- **builder:audit** — 2m, 27 turns, Bash 13 · Skill 1
  - longest waits: 35s after Bash for f in apps/server/src/*.mjs apps/server/test/helpers.mjs apps/server/test/not · 15s after Bash cd docs/features/share-notes && python3 - <<'EOF' · 10s after Bash grep -n "^## \|Findings" docs/features/share-notes/SPEC.md; sed -n '/^## Finding · 9s after Bash sed -n '136,140p' SPEC.md && python3 - <<'EOF' · 9s after Bash node -v; cat -n apps/cli/test/store.test.mjs apps/server/test/store.test.mjs app

### fleet 02 (build) — 3m, 13 turns

split: orchestrator 3.4m (99%) · agents 0.0m (0%) · tools 0.0m (1%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3m, 21 turns, Bash 11 · Write 1
  - files: /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-1259-share/builder.fleet/share-notes/docs/features/share-notes/PLAN.md
  - longest waits: 2m after Bash cd "$BUILDER_DIR"; grep -rn "walk.md" skills/resume/REFERENCE.md skills/build/*. · 36s after Bash cd "$BUILDER_DIR"; grep -rn "walk.md" skills/resume/REFERENCE.md skills/build/*. · 10s after Write /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-1259-share/builder.fleet/share-notes/docs/features/share-notes/PLAN.md · 4s after Bash F=docs/features/share-notes; node "$BUILDER_DIR"/scripts/advance.mjs $F --set "g · 3s after Write /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-1259-share/builder.fleet/share-notes/docs/features/share-notes/PLAN.md

### fleet 03 (build) — 14m, 57 turns

split: orchestrator 2.3m (16%) · agents 11.1m (79%) · tools 0.7m (5%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 14m, 82 turns, Bash 43 · Agent 13 · subagents' own tool calls 98
  - subagents: builder:implementer — Implement Task 1: Share codes and POST /shares · builder:implementer — Implement Task 2: GET /shares/:code and GET /shares · builder:implementer — Implement Task 3: DELETE /shares/:code and restart · builder:implementer — Implement Task 4: NOTES_NOW in server.mjs · builder:implementer — Implement Task 5: CLI test harness · builder:implementer — Implement Task 6: owner token in notes file · builder:implementer — Implement Task 7: notes share and server helper · builder:implementer — Implement Task 8: notes fetch · builder:implementer — Implement Task 9: notes shares · builder:implementer — Implement Task 10: notes unshare · builder:reviewer — Final review: share-notes · builder:implementer — Fix final review findings: share-notes · builder:reviewer — Re-review the final review's fix wave
  - longest waits: 4m after Agent builder:implementer Fix final review findings: share-notes · 1m after Agent builder:implementer Implement Task 4: NOTES_NOW in server.mjs · 1m after Agent builder:reviewer Final review: share-notes · 51s after Agent builder:implementer Implement Task 10: notes unshare · 33s after Agent builder:implementer Implement Task 7: notes share and server helper

### fleet 04 (walk) — 1m, 14 turns

split: orchestrator 0.7m (44%) · agents 0.9m (54%) · tools 0.0m (2%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 18s, 13 turns, Bash 7
  - longest waits: 4s after Bash export PORT=4917; curl -sf localhost:$PORT/health; echo " exit=$?"; sed -n '/^## · 2s after Bash node "$BUILDER_DIR"/scripts/handoff.mjs read docs/features/share-notes; echo "ex · 1s after Bash echo "BUILDER_DIR=$BUILDER_DIR"; cat .claude/builder.md | head -5; cat docs/feat · 1s after Bash node "$BUILDER_DIR"/scripts/advance.mjs docs/features/share-notes --set state=bu · 1s after Bash export PORT=4917; B=localhost:$PORT
- **builder:agent-walk** — 1m, 11 turns, Bash 3 · Skill 1 · Agent 1 · subagents' own tool calls 8
  - subagents: general-purpose — Agent walk round 1
  - longest waits: 55s after Agent general-purpose Agent walk round 1 · 7s after Bash cat >> docs/features/share-notes/SPEC.md <<'EOF' · 6s after Agent general-purpose Agent walk round 1 · 4s after Bash WS="$("$BUILDER_DIR"/scripts/workspace share-notes)"; cat "$WS/agent-walk/round- · 3s after Bash WS="$("$BUILDER_DIR"/scripts/workspace share-notes)"; cat "$WS/agent-walk/round-

### fleet 05 (build) — 1m, 14 turns

split: orchestrator 1.0m (88%) · agents 0.0m (0%) · tools 0.1m (12%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 31 turns, Bash 13
  - longest waits: 8s after Bash sed -n 195,240p docs/features/share-notes/SPEC.md; sed -n 60,80p apps/cli/test/s · 6s after Bash node "$BUILDER_DIR"/scripts/handoff.mjs write docs/features/share-notes 2>&1 | t · 6s after Bash W=.builder/share-notes/walk.md · 6s after Bash grep -n -i "expir\|410" apps/server/test/shares-api.test.mjs apps/server/test/no · 5s after Bash node "$BUILDER_DIR"/scripts/verify/verify.mjs wait mxnnvkfv-1dbe05 2>&1 | tail -

### fleet 06 (walk) — 1m, 13 turns

split: orchestrator 0.7m (52%) · agents 0.6m (46%) · tools 0.0m (3%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 20s, 12 turns, Bash 6
  - longest waits: 3s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125 · 2s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125 · 2s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125 · 2s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125 · 2s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125
- **builder:agent-walk** — 57s, 11 turns, Bash 3 · Skill 1 · Agent 1 · subagents' own tool calls 5
  - subagents: general-purpose — Agent walk round 2
  - longest waits: 35s after Agent general-purpose Agent walk round 2 · 7s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125 · 5s after Bash cd /private/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-14-125 · 3s after Skill builder:agent-walk · 2s after Agent general-purpose Agent walk round 2

### fleet 07 (build) — 32s, 11 turns

split: orchestrator 0.5m (93%) · agents 0.0m (0%) · tools 0.0m (7%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.4.1, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 14s, 9 turns, Bash 4
  - longest waits: 3s after Bash node "$BUILDER_DIR"/scripts/docs.mjs resume-agent; echo ======; node "$BUILDER_D · 2s after Bash git log --oneline -1; git status --short; node "$BUILDER_DIR"/scripts/verify-qui · 2s after Bash echo "BUILDER_DIR=$BUILDER_DIR"; cat .claude/builder.md 2>/dev/null | head -5; c · 1s after Bash git log --oneline -1; git status --short; node "$BUILDER_DIR"/scripts/verify-qui · 1s after Bash git diff --stat 8236950 ca57085; node "$BUILDER_DIR"/scripts/advance.mjs docs/fe
- **builder:ship** — 18s, 9 turns, Bash 4 · Skill 1
  - longest waits: 6s after Bash git status --short; git log --oneline -3; head -3 docs/features/_archive/share-n · 3s after Bash grep -n '^| F1[0-9] \|^## ' docs/features/share-notes/SPEC.md · 2s after Bash git merge-base --is-ancestor main HEAD && echo "main merged"; head -5 docs/featu · 2s after Skill builder:ship · 1s after Bash python3 - <<'EOF'

git log main:

```
f0e4b10 merge(share-notes): agent-verified, not human-tested
46e87dd docs(share-notes): share-notes ready to land on main
0ccee46 docs(share-notes): share-notes — quick check PASS
ca57085 docs(share-notes): share-notes agent signed off (not human-tested)
04b208d chore(share-notes): share-notes — walk readiness: smoke and share surfaces pass on the fleet's env
8236950 docs(share-notes): share-notes — walk round 1 fixes: expiry ruled covered by the verifier (F12)
f4d2baf chore(share-notes): share-notes — phases closed, awaiting the walk lane
fcee1cf docs(share-notes): share-notes — agent walk round 1: 2 fixes
91621e8 chore(share-notes): share-notes — built, awaiting the walk
b005470 chore(share-notes): share-notes — phases closed, awaiting the walk lane
b4e2c72 fix(share-notes): final review findings
6e51d16 docs(share-notes): share-notes — SC# landed
bd7d878 feat(cli): notes unshare
25a1e68 feat(cli): notes shares
9a8d7fb feat(cli): notes fetch
8a72873 feat(cli): notes share
dbe2ae4 feat(cli): an owner token in the notes file
68a1240 test(cli): run the CLI against the real server
6113965 chore(share-notes): share-notes — contract frozen at phase 2
98483e3 feat(server): fixed clock from NOTES_NOW
```
