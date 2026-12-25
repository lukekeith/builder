# benchmark 2026-12-25-0139-share — share

builder 6.5.0+9d5d8b3-dirty · superpowers 6.3.0 · gsd — · opus (claude-opus-5-6, claude-sonnet-5-6) · 2026-12-25T01:39:08.173Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 21m | 87 | 77k | $8.17 | 9/9 | 18/18 | /builder:resume 15m | 9.7m 47% · 9.6m 46% · 1.5m 7% |

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 1m | 15m | 2m | 52s | 17s |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 13 | 68 | 23 ⚠ 16 | 11 ⚠ 10 | 9 ⚠ 4 |

⚠ over the turn budget: builder builder:audit 23 (budget 16) · builder builder:agent-walk 11 (budget 10) · builder builder:ship 9 (budget 4)

## builder

wall 21m · 87 turns · 77k tokens (in+out) · $8.17 · accept 9/9 · fixture 18/18
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-25-0139-share/builder`

### brainstorm — 1m, 10 turns

split: orchestrator 1.8m (98%) · agents 0.0m (0%) · tools 0.0m (2%)

prompt: `/builder:brainstorm --auto Notes can be shared through the server: share a note,`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 1m, 13 turns, Bash 9
  - longest waits: 58s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2 · 42s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2 · 4s after Bash set -e · 2s after Bash set -e · 2s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto; cat .gitignore; no

### fleet 01 (build) — 2m, 16 turns

split: orchestrator 2.0m (91%) · agents 0.0m (0%) · tools 0.2m (9%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 5s, 4 turns, Bash 2
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 2m, 23 turns, Bash 11 · Skill 1
  - longest waits: 47s after Bash for f in apps/cli/package.json apps/cli/src/*.mjs apps/cli/test/*.mjs; do echo " · 30s after Bash M=$(dirname $BUILDER_FLEET_DIR); cat $M/share-notes/brainstorm.md · 8s after Bash grep -n -A1 "gains that" docs/features/share-notes/SPEC.md | cat -vet · 6s after Bash D=$(mktemp -d); cat > $D/p.mjs <<EOF · 6s after Bash rm -f /tmp/sn_edit.py; F=docs/features/share-notes; node "$BUILDER_DIR/scripts/a

### fleet 02 (build) — 4m, 8 turns

split: orchestrator 4.1m (99%) · agents 0.0m (0%) · tools 0.1m (1%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 4m, 11 turns, Bash 7
  - longest waits: 2m after Bash ls -la . .builder 2>/dev/null; find . -name 'audit-digest.md' -not -path './node · 1m after Bash ls -la . .builder 2>/dev/null; find . -name 'audit-digest.md' -not -path './node · 10s after Bash cat > /tmp/sn-plan.md <<'EOF' · 3s after Bash cat > /tmp/sn-plan.md <<'EOF' · 3s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config plan

### fleet 03 (build) — 11m, 26 turns

split: orchestrator 1.0m (9%) · agents 9.0m (81%) · tools 1.1m (10%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 11m, 36 turns, Bash 18 · Agent 7 · subagents' own tool calls 65
  - subagents: builder:implementer — Implement Task 1: Request reading that survives large, split and malformed reque · builder:implementer — Implement Task 2: The four /shares routes · builder:implementer — Implement Task 3: NOTES_NOW, the README and the contract freeze · builder:implementer — Implement Task 4: One-line failures and the CLI test helpers · builder:implementer — Implement Task 5: notes share, the owner token and the server client · builder:implementer — Implement Task 6: notes fetch, shares and unshare · builder:reviewer — Final review: share-notes
  - longest waits: 3m after Agent builder:implementer Implement Task 1: Request reading that survives large, split and malformed reque · 1m after Agent builder:implementer Implement Task 5: notes share, the owner token and the server client · 1m after Agent builder:reviewer Final review: share-notes · 59s after Agent builder:implementer Implement Task 4: One-line failures and the CLI test helpers · 58s after Agent builder:implementer Implement Task 6: notes fetch, shares and unshare

### fleet 04 (walk) — 1m, 16 turns

split: orchestrator 0.4m (37%) · agents 0.6m (54%) · tools 0.1m (9%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 15s, 12 turns, Bash 7
  - longest waits: 5s after Bash cat docs/features/share-notes/SPEC.md · 1s after Bash cat docs/features/share-notes/SPEC.md · 1s after Bash cat docs/features/share-notes/MANIFEST.md; node "$BUILDER_DIR"/scripts/handoff.m · 1s after Bash U=http://localhost:4917; S=$(mktemp -d); H='x-owner-token: ready-smoke' · 1s after Bash cat docs/features/share-notes/MANIFEST.md; node "$BUILDER_DIR"/scripts/handoff.m
- **builder:agent-walk** — 52s, 11 turns, Bash 5 · Skill 1 · Agent 1 · subagents' own tool calls 6
  - subagents: general-purpose — Agent walk round 1
  - longest waits: 37s after Agent general-purpose Agent walk round 1 · 5s after Bash grep -rh "Ruling:" .builder/share-notes/*.md | sort -u | cut -c1-400 · 2s after Bash F=docs/features/share-notes; node "$BUILDER_DIR"/scripts/docs.mjs fleet-config a · 2s after Bash W=.builder/share-notes/agent-walk/round-1; cat $W/report.md; ls -la $W; git stat · 2s after Agent general-purpose Agent walk round 1

### fleet 05 (build) — 22s, 11 turns

split: orchestrator 0.3m (84%) · agents 0.0m (0%) · tools 0.1m (16%)

prompt: `/builder:resume --path docs/features/share-notes --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 5 turns, Bash 3
  - longest waits: 1s after Bash cat docs/features/share-notes/MANIFEST.md; git diff; git status --short; git log · 1s after Bash echo "$BUILDER_DIR | $BUILDER_FLEET_DIR"; node "$BUILDER_DIR"/scripts/docs.mjs r · 0s after Bash cat docs/features/share-notes/MANIFEST.md; git diff; git status --short; git log · 0s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config resume · 0s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config resume
- **builder:ship** — 17s, 9 turns, Bash 5 · Skill 1
  - longest waits: 7s after Bash cd "$(git rev-parse --show-toplevel)" && node "$BUILDER_DIR"/scripts/condense.mj · 2s after Bash WS=$("$BUILDER_DIR"/scripts/workspace share-notes); echo "$WS"; ls "$WS"; cat "$ · 2s after Bash cd .builder/share-notes; grep -niE "timeout|10 ?s|never answers|F9" task-5-repor · 2s after Skill builder:ship · 1s after Bash cd "$(git rev-parse --show-toplevel)" && node "$BUILDER_DIR"/scripts/condense.mj

git log main:

```
d039261 merge(share-notes): agent-verified, not human-tested
0a7e18a docs(share-notes): share-notes ready to land on main
a8693b8 docs(share-notes): share-notes agent signed off (not human-tested)
024d355 chore(share-notes): share-notes — built, awaiting the walk
d8e7744 chore(share-notes): share-notes — phases closed, awaiting the walk lane
feff392 docs(share-notes): share-notes — SC# landed
be4ffb8 feat(cli): notes fetch, shares and unshare
d8ae5ef feat(cli): notes share
7a1c24a fix(cli): every failure is one line on stderr
f77e275 docs(share-notes): share-notes — SC# landed
dbf85a9 chore(share-notes): share-notes — contract frozen at phase 1
30771d5 feat(server): NOTES_NOW sets the clock
3affdec feat(server): share notes by code under /shares
ab31238 fix(server): read split, oversized and malformed requests safely
a0d87db chore(share-notes): share-notes — go-ahead (risk · end)
53f315f docs(share-notes): plan share-notes
52d9246 docs(share-notes): share-notes audited
9843d9e docs(share-notes): design share-notes
4a038d7 fixture
```
