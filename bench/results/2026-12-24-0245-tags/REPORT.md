# benchmark 2026-12-24-0245-tags — tags

builder 6.5.0+ff27687-dirty · superpowers 6.3.0 · gsd — · opus (claude-opus-5-6, claude-sonnet-5-6) · effort implementer=low,re-review=low · 2026-12-24T02:45:45.193Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 5m | 58 (57–58) | 26k (26k–27k) | $3.97 ($3.88–$4.02) | 7/7 | 4/4 | /builder:resume 3m | 3.3m 60% · 1.6m 30% · 0.6m 11% |

median (min–max) of 3 reps

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 51s (50s–54s) | 3m | 32s (32s–36s) | 11s (9s–13s) | 10s (9s–12s) |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 11 | 44 | 13 ⚠ 10 | 8 ⚠ 6 | 6 ⚠ 4 |

⚠ over the turn budget: builder builder:audit 13 (budget 10) · builder builder:agent-walk 8 (budget 6) · builder builder:ship 6 (budget 4)

## builder — rep 1

wall 5m · 57 turns · 27k tokens (in+out) · $4.02 · accept 7/7 · fixture 4/4
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0245-tags/builder-1`

### brainstorm — 55s, 8 turns

split: orchestrator 0.9m (96%) · agents 0.0m (0%) · tools 0.0m (4%)

prompt: `/builder:brainstorm --auto Notes can carry tags.`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 54s, 12 turns, Bash 7
  - longest waits: 34s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 9s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 4s after Bash set -e · 1s after Bash set -e · 1s after Bash set -e

### fleet 01 (build) — 36s, 10 turns

split: orchestrator 0.5m (93%) · agents 0.0m (0%) · tools 0.0m (7%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 4 turns, Bash 2
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 32s, 11 turns, Bash 5 · Skill 1
  - longest waits: 12s after Bash cat src/*.mjs package.json; for f in $(git ls-files | grep -iE 'test|README|CLAU · 10s after Bash cat src/*.mjs package.json; for f in $(git ls-files | grep -iE 'test|README|CLAU · 3s after Bash sed -n 505,525p "$BUILDER_DIR/skills/resume/REFERENCE.md" · 2s after Bash cat > /tmp/nt-edit.py <<'E' · 2s after Skill builder:audit

### fleet 02 (build) — 1m, 8 turns

split: orchestrator 1.1m (94%) · agents 0.0m (0%) · tools 0.1m (6%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 13 turns, Bash 7
  - longest waits: 40s after Bash cat -n src/cli.mjs src/store.mjs; cat -n test/cli.test.mjs; cat README.md packag · 12s after Bash cat -n src/cli.mjs src/store.mjs; cat -n test/cli.test.mjs; cat README.md packag · 4s after Bash F=docs/features/note-tags; A="$BUILDER_DIR/scripts/advance.mjs" · 2s after Bash set -e · 2s after Bash F=docs/features/note-tags; A="$BUILDER_DIR/scripts/advance.mjs"

### fleet 03 (build) — 2m, 16 turns

split: orchestrator 0.5m (23%) · agents 1.5m (65%) · tools 0.3m (11%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 2m, 23 turns, Bash 12 · Agent 3 · subagents' own tool calls 22
  - subagents: builder:implementer — Implement Task 1: Tag a note on add and show its tags · builder:implementer — Implement Task 2: Filter the list by a tag and count tags · builder:reviewer — Final review: note-tags
  - longest waits: 40s after Agent builder:implementer Implement Task 2: Filter the list by a tag and count tags · 31s after Agent builder:implementer Implement Task 1: Tag a note on add and show its tags · 20s after Agent builder:reviewer Final review: note-tags · 7s after Bash node "$BUILDER_DIR"/scripts/verify/verify.mjs wait my0yrme8-346433; echo "exit $ · 4s after Bash B=docs/features/note-tags; python3 - <<'E'

### fleet 04 (walk) — 31s, 15 turns

split: orchestrator 0.4m (73%) · agents 0.0m (0%) · tools 0.1m (27%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 6s, 7 turns, Bash 4
  - longest waits: 1s after Bash node "$BUILDER_DIR/scripts/handoff.mjs" read docs/features/note-tags; echo "exit · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 1s after Bash node "$BUILDER_DIR/scripts/handoff.mjs" read docs/features/note-tags; echo "exit · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:agent-walk** — 11s, 8 turns, Bash 4 · Skill 1
  - longest waits: 3s after Skill builder:agent-walk · 2s after Bash node "$BUILDER_DIR/scripts/docs.mjs" agent-walk --no-config · 2s after Bash F=docs/features/note-tags; node "$BUILDER_DIR/scripts/advance.mjs" $F --set stat · 1s after Bash F=docs/features/note-tags; node "$BUILDER_DIR/scripts/advance.mjs" $F --set stat · 1s after Bash node "$BUILDER_DIR/scripts/docs.mjs" agent-walk --no-config
- **builder:ship** — 12s, 7 turns, Bash 2 · Skill 1
  - longest waits: 5s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --ship --into m · 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --ship --into m · 1s after Skill builder:ship · 1s after Bash git merge-base --is-ancestor main HEAD && echo "main is in this branch"; ls docs · 1s after Skill builder:ship

git log main:

```
d84caab merge(note-tags): agent-verified, not human-tested
c70b705 docs(note-tags): note-tags ready to land on main
2ff6ad1 docs(note-tags): note-tags — quick check passed
bdcf36f docs(note-tags): note-tags agent signed off (not human-tested)
8df4c08 chore(note-tags): note-tags — built, awaiting the walk
173f9ec chore(note-tags): note-tags — phases closed, awaiting the walk lane
6c8ff96 chore(note-tags): note-tags — contract frozen at phase 1
61bee55 docs(note-tags): note-tags — SC# landed
7722b9a feat(note-tags): filter the list by tag and count tags
e3663d0 feat(note-tags): tag notes on add and show their tags
f009b11 chore(note-tags): note-tags — go-ahead (none · end)
8112933 docs(note-tags): plan note-tags
04d79a9 docs(note-tags): note-tags audited
be7ca4c docs(note-tags): design note-tags
39e25cb fixture
```

## builder — rep 2

wall 5m · 58 turns · 26k tokens (in+out) · $3.88 · accept 7/7 · fixture 4/4
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0245-tags/builder-2`

### brainstorm — 52s, 9 turns

split: orchestrator 0.8m (95%) · agents 0.0m (0%) · tools 0.0m (5%)

prompt: `/builder:brainstorm --auto Notes can carry tags.`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 51s, 11 turns, Bash 8
  - longest waits: 29s after Bash cat .gitignore README.md; /Users/lukekeith/www/builder/scripts/workspace note-ta · 11s after Bash cat .gitignore README.md; /Users/lukekeith/www/builder/scripts/workspace note-ta · 4s after Bash git add docs/features/note-tags && git commit -qm "docs(note-tags): design note- · 2s after Bash mkdir -p docs/features/note-tags .builder/note-tags · 1s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto

### fleet 01 (build) — 42s, 11 turns

split: orchestrator 0.6m (90%) · agents 0.0m (0%) · tools 0.1m (10%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 4 turns, Bash 2
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 36s, 13 turns, Bash 6 · Skill 1
  - longest waits: 11s after Bash cat -n src/cli.mjs; cat -n src/store.mjs; cat package.json CLAUDE.md README.md 2 · 10s after Bash cat -n src/cli.mjs; cat -n src/store.mjs; cat package.json CLAUDE.md README.md 2 · 4s after Bash git commit -q --amend -m "docs(note-tags): note-tags audited" -m "Co-Authored-By · 3s after Bash sed -n 500,520p $BUILDER_DIR/skills/resume/REFERENCE.md · 2s after Skill builder:audit

### fleet 02 (build) — 1m, 8 turns

split: orchestrator 1.0m (92%) · agents 0.0m (0%) · tools 0.1m (8%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 10 turns, Bash 7
  - longest waits: 38s after Bash cat "$BUILDER_DIR/skills/test-driven-development/SKILL.md" | head -120 · 14s after Bash cat "$BUILDER_DIR/skills/test-driven-development/SKILL.md" | head -120 · 3s after Bash F=docs/features/note-tags; A="$BUILDER_DIR/scripts/advance.mjs" · 2s after Bash F=docs/features/note-tags; A="$BUILDER_DIR/scripts/advance.mjs" · 2s after Bash cat docs/features/note-tags/SPEC.md; ls -a docs/features/note-tags; git ls-files

### fleet 03 (build) — 2m, 15 turns

split: orchestrator 0.5m (19%) · agents 1.7m (70%) · tools 0.3m (12%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 2m, 19 turns, Bash 11 · Agent 3 · subagents' own tool calls 22
  - subagents: builder:implementer — Implement Task 1: Add a note with tags · builder:implementer — Implement Task 2: List, filter, show and count tags · builder:reviewer — Final review: note-tags
  - longest waits: 46s after Agent builder:implementer Implement Task 2: List, filter, show and count tags · 31s after Agent builder:implementer Implement Task 1: Add a note with tags · 20s after Agent builder:reviewer Final review: note-tags · 5s after Agent builder:reviewer Final review: note-tags · 4s after Bash D=docs/features/note-tags

### fleet 04 (walk) — 26s, 15 turns

split: orchestrator 0.3m (72%) · agents 0.0m (0%) · tools 0.1m (28%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 6s, 6 turns, Bash 4
  - longest waits: 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/handoff.mjs"  · 2s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/handoff.mjs"  · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/handoff.mjs"  · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/handoff.mjs" 
- **builder:agent-walk** — 9s, 6 turns, Bash 3 · Skill 1
  - longest waits: 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --signoff agent · 1s after Bash node "$BUILDER_DIR/scripts/profile.mjs" --levers docs/features/note-tags; ls "$B · 1s after Skill builder:agent-walk · 1s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --signoff agent · 1s after Bash node "$BUILDER_DIR/scripts/profile.mjs" --levers docs/features/note-tags; ls "$B
- **builder:ship** — 10s, 6 turns, Bash 3 · Skill 1
  - longest waits: 5s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --ship --into m · 1s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --ship --into m · 1s after Skill builder:ship · 1s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config ship · 1s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config ship

git log main:

```
8c9cacd merge(note-tags): agent-verified, not human-tested
080d886 docs(note-tags): note-tags ready to land on main
51a5f8e docs(note-tags): note-tags — quick check passed
970cc3a docs(note-tags): note-tags agent signed off (not human-tested)
653695c chore(note-tags): note-tags — built, awaiting the walk
ea27e21 chore(note-tags): note-tags — phases closed, awaiting the walk lane
06ebdb3 docs(note-tags): note-tags — SC# landed
68c1dd9 chore(note-tags): note-tags — contract frozen at phase 1
5412bed feat(note-tags): list, show and count tags
a49a3c6 feat(note-tags): add notes with tags
ea7de2e chore(note-tags): note-tags — go-ahead (none · end)
5e3d99f docs(note-tags): plan note-tags
9605a06 docs(note-tags): note-tags audited
e165ab8 docs(note-tags): design note-tags
08ba7ef fixture
```

## builder — rep 3

wall 5m · 58 turns · 26k tokens (in+out) · $3.97 · accept 7/7 · fixture 4/4
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0245-tags/builder-3`

### brainstorm — 51s, 8 turns

split: orchestrator 0.8m (96%) · agents 0.0m (0%) · tools 0.0m (4%)

prompt: `/builder:brainstorm --auto Notes can carry tags.`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 50s, 11 turns, Bash 7
  - longest waits: 30s after Bash B=/Users/lukekeith/www/builder; node $B/scripts/docs.mjs spec-auto --part 2 | he · 8s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto | head -c 29000 · 5s after Bash set -e · 2s after Bash B=/Users/lukekeith/www/builder; node $B/scripts/docs.mjs spec-auto --part 2 | he · 1s after Bash git ls-files; git log --oneline | head; cat package.json src/*.mjs test/* README

### fleet 01 (build) — 37s, 11 turns

split: orchestrator 0.5m (86%) · agents 0.0m (0%) · tools 0.1m (14%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 4s, 4 turns, Bash 2
  - longest waits: 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 32s, 13 turns, Bash 6 · Skill 1
  - tests: node "$BUILDER_DIR/scripts/docs.mjs" fleet-config audit | tail -30; cat test/cli
  - longest waits: 10s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config audit | tail -30; cat test/cli · 8s after Bash cat .claude/builder.md | head -40; cat > /tmp/ob.mjs <<'E' · 3s after Bash cat .claude/builder.md | head -40; cat > /tmp/ob.mjs <<'E' · 3s after Bash F=docs/features/tags · 2s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config audit | tail -30; cat test/cli

### fleet 02 (build) — 1m, 8 turns

split: orchestrator 1.1m (94%) · agents 0.0m (0%) · tools 0.1m (6%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 11 turns, Bash 7
  - longest waits: 38s after Bash cat src/cli.mjs src/store.mjs test/cli.test.mjs README.md package.json .gitignor · 18s after Bash cat src/cli.mjs src/store.mjs test/cli.test.mjs README.md package.json .gitignor · 2s after Bash F=docs/features/tags; B="$BUILDER_DIR/scripts" · 2s after Bash cat > docs/features/tags/PLAN.md <<'EOF' · 2s after Bash F=docs/features/tags; B="$BUILDER_DIR/scripts"

### fleet 03 (build) — 2m, 15 turns

split: orchestrator 0.5m (22%) · agents 1.6m (68%) · tools 0.2m (10%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 2m, 21 turns, Bash 11 · Agent 3 · subagents' own tool calls 23
  - subagents: builder:implementer — Implement Task 1: Tag a note on add, and show its tags in list and show · builder:implementer — Implement Task 2: Filter with list --tag and count with tags · builder:reviewer — Final review: tags
  - longest waits: 40s after Agent builder:implementer Implement Task 2: Filter with list --tag and count with tags · 27s after Agent builder:implementer Implement Task 1: Tag a note on add, and show its tags in list and show · 23s after Agent builder:reviewer Final review: tags · 7s after Agent builder:reviewer Final review: tags · 5s after Bash B="$BUILDER_DIR"; F=docs/features/tags; python3 - <<'E'

### fleet 04 (walk) — 34s, 16 turns

split: orchestrator 0.4m (65%) · agents 0.0m (0%) · tools 0.2m (35%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 10s, 8 turns, Bash 5
  - longest waits: 3s after Bash node "$BUILDER_DIR/scripts/handoff.mjs" read docs/features/tags; echo "exit $?"; · 2s after Bash node "$BUILDER_DIR/scripts/handoff.mjs" read docs/features/tags; echo "exit $?"; · 1s after Bash cat .builder/tags/walk.md docs/features/tags/SPEC.md; echo ----; cat src/cli.mjs · 1s after Bash node "$BUILDER_DIR/scripts/handoff.mjs" read docs/features/tags; echo "exit $?"; · 1s after Bash cat .builder/tags/walk.md docs/features/tags/SPEC.md; echo ----; cat src/cli.mjs
- **builder:agent-walk** — 13s, 10 turns, Bash 4 · Skill 1
  - longest waits: 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/tags --signoff agent --no · 2s after Bash node "$BUILDER_DIR/scripts/profile.mjs" --levers docs/features/tags; ls "$BUILDE · 1s after Bash node "$BUILDER_DIR/scripts/profile.mjs" --levers docs/features/tags; ls "$BUILDE · 1s after Skill builder:agent-walk · 1s after Bash export NOTES_FILE=$(mktemp -d)/n.json; r(){ echo "\$ $*"; node src/cli.mjs "$@";
- **builder:ship** — 9s, 5 turns, Bash 2 · Skill 1
  - longest waits: 5s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/tags --ship --into main;  · 1s after Skill builder:ship · 1s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/tags --ship --into main;  · 1s after Bash cat .builder/tags/progress.md; git merge-base --is-ancestor main HEAD && echo ta · 1s after Bash cat .builder/tags/progress.md; git merge-base --is-ancestor main HEAD && echo ta

git log main:

```
96631bf merge(tags): agent-verified, not human-tested
fb529d9 docs(tags): tags ready to land on main
dcd33d3 docs(tags): tags — quick check passed
a94ad6a docs(tags): tags agent signed off (not human-tested)
79a100c chore(tags): tags — built, awaiting the walk
b1077eb chore(tags): tags — phases closed, awaiting the walk lane
a2c7f2a docs(tags): tags — SC# landed
49bd402 feat(tags): filter the list by tag and count tags
f6882f7 feat(tags): tag notes on add and show their tags
2cfdef0 chore(tags): tags — go-ahead (none · end)
8d41901 docs(tags): plan tags
3a5e985 docs(tags): tags audited
4162518 docs(tags): design tags
81be848 fixture
```
