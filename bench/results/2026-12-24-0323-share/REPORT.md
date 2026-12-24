# benchmark 2026-12-24-0323-share — share

builder 6.5.0+ff27687-dirty · superpowers 6.3.0 · gsd — · opus (claude-opus-5-6, claude-sonnet-5-6) · effort implementer=low,re-review=low · 2026-12-24T03:23:11.316Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 23m | 97 | 109k | $9.39 | 9/9 | 18/18 | /builder:resume 17m | 13.5m 59% · 7.8m 34% · 1.6m 7% |

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 1m | 17m | 1m | 1m | 17s |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 13 | 90 | 19 ⚠ 16 | 12 ⚠ 10 | 9 ⚠ 4 |

⚠ over the turn budget: builder builder:audit 19 (budget 16) · builder builder:agent-walk 12 (budget 10) · builder builder:ship 9 (budget 4)

## builder

wall 23m · 97 turns · 109k tokens (in+out) · $9.39 · accept 9/9 · fixture 18/18
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0323-share/builder`

### brainstorm — 1m, 10 turns

split: orchestrator 1.7m (98%) · agents 0.0m (0%) · tools 0.0m (2%)

prompt: `/builder:brainstorm --auto Notes can be shared through the server: share a note,`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 1m, 13 turns, Bash 9
  - longest waits: 48s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2 · 41s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2 · 4s after Bash git add docs/features/note-sharing && git commit -qm "docs(note-sharing): design · 2s after Bash mkdir -p docs/features/note-sharing .builder/note-sharing · 2s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto; /Users/lukekeith/w

### fleet 01 (build) — 1m, 13 turns

split: orchestrator 1.7m (97%) · agents 0.0m (0%) · tools 0.1m (3%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 4 turns, Bash 2
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 1m, 19 turns, Bash 8 · Skill 1
  - longest waits: 46s after Bash cat -n apps/cli/src/cli.mjs; cat -n apps/cli/src/store.mjs; for f in apps/*/test · 27s after Bash node "$BUILDER_DIR/scripts/docs.mjs" config-key verify; node "$BUILDER_DIR/scrip · 6s after Bash node "$BUILDER_DIR/scripts/docs.mjs" config-key verify; node "$BUILDER_DIR/scrip · 5s after Bash git diff --stat; git diff | grep '^-' ; node "$BUILDER_DIR/scripts/check-obligat · 5s after Bash cat -n apps/cli/src/cli.mjs; cat -n apps/cli/src/store.mjs; for f in apps/*/test

### fleet 02 (build) — 8m, 16 turns

split: orchestrator 8.1m (99%) · agents 0.0m (0%) · tools 0.1m (1%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 8m, 28 turns, Bash 15
  - longest waits: 2m after Bash cat .builder/note-sharing/audit-digest.md; cd "$BUILDER_DIR"; grep -rn "walk.md" · 1m after Bash cat > /tmp/ns_head.md <<'EOF' · 1m after Bash for f in apps/cli/package.json apps/cli/src/*.mjs apps/cli/test/*.mjs; do echo " · 36s after Bash cat .builder/note-sharing/audit-digest.md; cd "$BUILDER_DIR"; grep -rn "walk.md" · 25s after Bash cat > /tmp/ns_head.md <<'EOF'

### fleet 03 (build) — 9m, 33 turns

split: orchestrator 1.4m (16%) · agents 6.6m (72%) · tools 1.2m (13%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 9m, 47 turns, Bash 23 · Agent 9 · subagents' own tool calls 79
  - subagents: builder:implementer — Implement Task 1: Create a share · builder:implementer — Implement Task 2: Fetch a share by its code · builder:implementer — Implement Task 3: List and delete shares · builder:implementer — Implement Task 4: NOTES_NOW and restarts · builder:implementer — Implement Task 5: One-line CLI failures · builder:implementer — Implement Task 6: The HTTP client · builder:implementer — Implement Task 7: notes share and fetch · builder:implementer — Implement Task 8: notes shares and unshare · builder:reviewer — Final review: note-sharing
  - longest waits: 1m after Agent builder:implementer Implement Task 5: One-line CLI failures · 58s after Agent builder:implementer Implement Task 8: notes shares and unshare · 53s after Bash B="$BUILDER_DIR"; F=docs/features/note-sharing; node $B/scripts/walk-script.mjs  · 42s after Agent builder:implementer Implement Task 4: NOTES_NOW and restarts · 42s after Agent builder:implementer Implement Task 6: The HTTP client

### fleet 04 (walk) — 1m, 15 turns

split: orchestrator 0.4m (20%) · agents 1.3m (71%) · tools 0.2m (9%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 5s, 6 turns, Bash 5
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; cat docs/features/note-sharing · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; cat docs/features/note-sharing · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "PORT=$PORT"; export PORT=${PORT:-4917}; curl -s -i localhost:$PORT/health; · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; cat docs/features/note-sharing
- **builder:agent-walk** — 1m, 12 turns, Bash 6 · Skill 1 · Agent 1 · subagents' own tool calls 7
  - subagents: general-purpose — Agent walk round 1
  - longest waits: 1m after Agent general-purpose Agent walk round 1 · 6s after Bash cd "$(git rev-parse --show-toplevel)" && node "$BUILDER_DIR/scripts/condense.mjs · 4s after Bash node "$BUILDER_DIR/scripts/docs.mjs" agent-walk --no-config | head -c 28000 · 3s after Bash node "$BUILDER_DIR/scripts/profile.mjs" --levers docs/features/note-sharing; ls  · 2s after Bash cat "$BUILDER_FLEET_DIR/logs/note-sharing-start.log"; F=docs/features/note-shari

### fleet 05 (build) — 25s, 10 turns

split: orchestrator 0.3m (78%) · agents 0.0m (0%) · tools 0.1m (22%)

prompt: `/builder:resume --path docs/features/note-sharing --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 5s, 5 turns, Bash 3
  - longest waits: 2s after Bash cat docs/features/note-sharing/MANIFEST.md; git diff; git log --oneline -8; git  · 1s after Bash cat docs/features/note-sharing/MANIFEST.md; git diff; git log --oneline -8; git  · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; echo "BUILDER_DIR=$BUILDER_DIR · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash cat docs/features/note-sharing/MANIFEST.md; git diff; git log --oneline -8; git 
- **builder:ship** — 17s, 9 turns, Bash 4 · Skill 1
  - longest waits: 7s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-sharing --ship --int · 2s after Bash cat docs/features/note-sharing/SPEC.md; WS=$("$BUILDER_DIR/scripts/workspace" no · 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-sharing --ship --int · 2s after Skill builder:ship · 1s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-sharing --ship --int

git log main:

```
96fa8d6 merge(note-sharing): agent-verified, not human-tested
49d3ccb docs(note-sharing): note-sharing ready to land on main
df874a0 docs(note-sharing): note-sharing agent signed off (not human-tested)
511387c chore(note-sharing): note-sharing — built, awaiting the walk
64f8a8d chore(note-sharing): note-sharing — phases closed, awaiting the walk lane
1ac5680 docs(note-sharing): note-sharing — SC# landed
2ac0646 feat(cli): add notes shares and notes unshare
15bc9a8 feat(cli): add notes share and notes fetch
d334fea feat(cli): add the shares HTTP client
d0740ac fix(cli): report every failure as one line
2f2a39a chore(note-sharing): note-sharing — contract frozen at phase 2
da2475a docs(note-sharing): note-sharing — SC# landed
7864a76 feat(server): NOTES_NOW sets the clock
f661af7 feat(server): list and delete one's own shares
385ee9f feat(server): fetch a share by its code
61e3be7 feat(server): create shares with a code and an expiry
c274474 chore(note-sharing): note-sharing — go-ahead (risk · end)
3dc5cf2 docs(note-sharing): plan note-sharing
0dc2a79 docs(note-sharing): note-sharing audited
9f43a29 docs(note-sharing): design note-sharing
```
