# benchmark 2026-12-24-0227-tags — tags

builder 6.5.0+ff27687-dirty · superpowers 6.3.0 · gsd — · opus (claude-opus-5-6, claude-sonnet-5-6) · 2026-12-24T02:27:24.192Z

## Summary

| Config | Status | Wall | Turns | Tokens (in+out) | Cost | Accept | Fixture tests | Longest step | Orchestrator · Agents · Tools |
|---|---|---|---|---|---|---|---|---|---|
| builder | done | 5m (5m–6m) | 58 (57–66) | 26k (25k–29k) | $4.03 ($3.87–$4.34) | 7/7 | 4/4 | /builder:resume 3m | 3.2m 57% · 1.8m 31% · 0.6m 11% |

median (min–max) of 3 reps

## Time per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 55s (50s–59s) | 3m (3m–4m) | 28s (26s–28s) | 11s (11s–14s) | 12s (10s–12s) |

## Turns per step

| Config | /builder:brainstorm | /builder:resume | builder:audit | builder:agent-walk | builder:ship |
|---|---|---|---|---|---|
| builder | 11 | 44 | 10 | 11 ⚠ 6 | 6 ⚠ 4 |

⚠ over the turn budget: builder builder:agent-walk 11 (budget 6) · builder builder:ship 6 (budget 4)

## builder — rep 1

wall 5m · 58 turns · 26k tokens (in+out) · $4.03 · accept 7/7 · fixture 4/4
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0227-tags/builder-1`

### brainstorm — 1m, 8 turns

split: orchestrator 0.9m (96%) · agents 0.0m (0%) · tools 0.0m (4%)

prompt: `/builder:brainstorm --auto Notes can carry tags.`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 59s, 11 turns, Bash 7
  - longest waits: 33s after Bash /Users/lukekeith/www/builder/scripts/workspace note-tags; git status --short; da · 13s after Bash /Users/lukekeith/www/builder/scripts/workspace note-tags; git status --short; da · 5s after Bash set -e · 2s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto · 2s after Bash set -e

### fleet 01 (build) — 31s, 10 turns

split: orchestrator 0.4m (91%) · agents 0.0m (0%) · tools 0.0m (9%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 4 turns, Bash 2
  - longest waits: 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 26s, 11 turns, Bash 5 · Skill 1
  - longest waits: 9s after Bash cat -n src/cli.mjs; cat -n src/store.mjs; for f in $(git ls-files | grep -iE 'te · 8s after Bash cat -n src/cli.mjs; cat -n src/store.mjs; for f in $(git ls-files | grep -iE 'te · 3s after Bash sed -n 505,525p "$BUILDER_DIR/skills/resume/REFERENCE.md" · 2s after Skill builder:audit · 1s after Bash cd "$PWD"; F=docs/features/note-tags

### fleet 02 (build) — 1m, 9 turns

split: orchestrator 1.0m (93%) · agents 0.0m (0%) · tools 0.1m (7%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 13 turns, Bash 8
  - tests: cat -n src/cli.mjs; cat -n src/store.mjs; cat -n test/cli.test.mjs; cat -n READM
  - longest waits: 38s after Bash cat .builder/note-tags/audit-digest.md; sed -n 1,30p $BUILDER_DIR/skills/test-dr · 9s after Bash cat -n src/cli.mjs; cat -n src/store.mjs; cat -n test/cli.test.mjs; cat -n READM · 5s after Bash F=docs/features/note-tags · 3s after Bash cat docs/features/note-tags/MANIFEST.md docs/features/note-tags/SPEC.md; git ls- · 2s after Bash cat > docs/features/note-tags/PLAN.md <<'EOF'

### fleet 03 (build) — 2m, 15 turns

split: orchestrator 0.5m (21%) · agents 1.5m (68%) · tools 0.3m (12%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 2m, 19 turns, Bash 11 · Agent 3 · subagents' own tool calls 22
  - subagents: builder:implementer — Implement Task 1: `add --tag` stores a note's tags · builder:implementer — Implement Task 2: `list`, `show` and `tags` read the tags · builder:reviewer — Final review: note-tags
  - longest waits: 39s after Agent builder:implementer Implement Task 2: `list`, `show` and `tags` read the tags · 32s after Agent builder:implementer Implement Task 1: `add --tag` stores a note's tags · 18s after Bash node $BUILDER_DIR/scripts/docs.mjs section skills/build/EXECUTION.md "Finish"; n · 8s after Bash node $BUILDER_DIR/scripts/verify/verify.mjs wait my0y3x24-49105f; echo "exit $?" · 5s after Bash F=docs/features/note-tags; A=$BUILDER_DIR/scripts

### fleet 04 (walk) — 33s, 16 turns

split: orchestrator 0.4m (72%) · agents 0.0m (0%) · tools 0.1m (28%)

prompt: `/builder:resume --path docs/features/note-tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 7s, 8 turns, Bash 5
  - longest waits: 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash cat docs/features/note-tags/SPEC.md; cat src/cli.mjs src/store.mjs · 1s after Bash cat docs/features/note-tags/SPEC.md; cat src/cli.mjs src/store.mjs · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:agent-walk** — 11s, 9 turns, Bash 4 · Skill 1
  - longest waits: 3s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --signoff agent · 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --signoff agent · 2s after Skill builder:agent-walk · 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --signoff agent · 1s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config agent-walk; ls "${BUILDER_FLEE
- **builder:ship** — 12s, 5 turns, Bash 2 · Skill 1
  - longest waits: 6s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --ship --into m · 2s after Skill builder:ship · 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/note-tags --ship --into m · 1s after Bash B="$BUILDER_DIR"; F=docs/features/note-tags; ls docs/features/_archive 2>/dev/nu · 1s after Skill builder:ship

git log main:

```
48f055b merge(note-tags): agent-verified, not human-tested
2fc43fb docs(note-tags): note-tags ready to land on main
dc7fbf6 docs(note-tags): note-tags — quick check passed
094cfa9 docs(note-tags): note-tags — SC1 landed
9a6c983 docs(note-tags): note-tags agent signed off (not human-tested)
405f801 chore(note-tags): note-tags — built, awaiting the walk
0e1b4ef chore(note-tags): note-tags — phases closed, awaiting the walk lane
a1408e0 feat(note-tags): list, show and tags read a note's tags
e452416 feat(note-tags): add --tag stores tags on a note
0064901 chore(note-tags): note-tags — go-ahead (none · end)
d8aa931 docs(note-tags): plan note-tags
59b2c86 docs(note-tags): note-tags audited
faa3c7c docs(note-tags): design note-tags
9e0c2ad fixture
```

## builder — rep 2

wall 6m · 66 turns · 29k tokens (in+out) · $4.34 · accept 7/7 · fixture 4/4
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0227-tags/builder-2`

### brainstorm — 52s, 8 turns

split: orchestrator 0.8m (96%) · agents 0.0m (0%) · tools 0.0m (4%)

prompt: `/builder:brainstorm --auto Notes can carry tags.`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 50s, 11 turns, Bash 7
  - longest waits: 30s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 10s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 4s after Bash git add docs/features/tags && git commit -qm "docs(tags): design tags · 1s after Bash set -e · 1s after Bash git ls-files; cat package.json src/* test/*; ls -a . .builder; cat README* CLAUD

### fleet 01 (build) — 33s, 12 turns

split: orchestrator 0.5m (91%) · agents 0.0m (0%) · tools 0.0m (9%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 5 turns, Bash 3
  - longest waits: 2s after Bash cat docs/features/tags/MANIFEST.md; ls -la docs/features/tags .builder 2>&1; git · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash cat docs/features/tags/MANIFEST.md; ls -la docs/features/tags .builder 2>&1; git · 0s after Bash cat docs/features/tags/MANIFEST.md; ls -la docs/features/tags .builder 2>&1; git
- **builder:audit** — 28s, 10 turns, Bash 6 · Skill 1
  - longest waits: 9s after Bash git ls-files | grep -v '^docs/'; cat package.json README* CLAUDE.md 2>/dev/null; · 8s after Bash git ls-files | grep -v '^docs/'; cat package.json README* CLAUDE.md 2>/dev/null; · 3s after Bash node "$BUILDER_DIR/scripts/docs.mjs" section skills/resume/REFERENCE.md 'Under ` · 2s after Bash F=docs/features/tags · 1s after Skill builder:audit

### fleet 02 (build) — 1m, 8 turns

split: orchestrator 1.2m (96%) · agents 0.0m (0%) · tools 0.1m (4%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 10 turns, Bash 7
  - longest waits: 47s after Bash cat src/cli.mjs src/store.mjs test/*.mjs README.md package.json; ls -R .builder; · 18s after Bash cat src/cli.mjs src/store.mjs test/*.mjs README.md package.json; ls -R .builder; · 2s after Bash cat docs/features/tags/SPEC.md · 2s after Bash F=docs/features/tags · 1s after Bash cat > docs/features/tags/PLAN.md <<'EOF'

### fleet 03 (build) — 3m, 21 turns

split: orchestrator 0.8m (22%) · agents 2.2m (66%) · tools 0.4m (12%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3m, 30 turns, Bash 15 · Agent 5 · subagents' own tool calls 38
  - subagents: builder:implementer — Implement Task 1: Add a note with tags · builder:implementer — Implement Task 2: Print tags in list and show · builder:implementer — Implement Task 3: Filter the list by one tag · builder:implementer — Implement Task 4: List the tags in use · builder:reviewer — Final review: tags
  - longest waits: 31s after Agent builder:implementer Implement Task 4: List the tags in use · 31s after Agent builder:implementer Implement Task 3: Filter the list by one tag · 27s after Agent builder:implementer Implement Task 1: Add a note with tags · 25s after Agent builder:implementer Implement Task 2: Print tags in list and show · 20s after Bash node "$BUILDER_DIR"/scripts/docs.mjs section skills/build/EXECUTION.md "Finish"

### fleet 04 (walk) — 34s, 17 turns

split: orchestrator 0.4m (76%) · agents 0.0m (0%) · tools 0.1m (24%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 10s, 9 turns, Bash 5
  - longest waits: 2s after Bash git status --short; git log --oneline -3; git diff --stat main...HEAD; cat .buil · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/handoff.mjs"  · 1s after Bash git status --short; git log --oneline -3; git diff --stat main...HEAD; cat .buil · 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/handoff.mjs"  · 1s after Bash set -e; export NOTES_FILE=$(mktemp -d)/notes.json
- **builder:agent-walk** — 11s, 11 turns, Bash 5 · Skill 1
  - longest waits: 1s after Bash node "$BUILDER_DIR/scripts/verify-quick.mjs" docs/features/tags --max-wait 540;  · 1s after Bash ls .builder/tags; head -40 .builder/tags/final-review.md; grep -hiE 'final|Rulin · 1s after Bash ls .builder/tags; head -40 .builder/tags/final-review.md; grep -hiE 'final|Rulin · 1s after Bash cat docs/features/tags/SPEC.md; ls "$BUILDER_FLEET_DIR/requests" 2>/dev/null · 1s after Bash cat docs/features/tags/SPEC.md; ls "$BUILDER_FLEET_DIR/requests" 2>/dev/null
- **builder:ship** — 12s, 7 turns, Bash 2 · Skill 1
  - longest waits: 5s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/tags --ship --into main;  · 2s after Bash node "$BUILDER_DIR/scripts/condense.mjs" docs/features/tags --ship --into main;  · 1s after Skill builder:ship · 1s after Skill builder:ship · 1s after Bash cat .builder/tags/progress.md; ls docs/features/_archive 2>/dev/null; grep -l 'c

git log main:

```
810f87b merge(tags): agent-verified, not human-tested
01b4a9f docs(tags): tags ready to land on main
9c406b5 docs(tags): tags — quick check passed
25cb28b docs(tags): tags agent signed off (not human-tested)
21c9188 chore(tags): tags — built, awaiting the walk
984fe83 chore(tags): tags — phases closed, awaiting the walk lane
d8ce6b5 docs(tags): tags — SC# landed
95f397f chore(tags): tags — contract frozen at phase 2
47f0412 feat(tags): add notes tags
68135b2 feat(tags): filter notes list by tag
11cea9d feat(tags): show tags in notes list and notes show
9cfc91a feat(tags): store tags given to notes add
e94bef3 chore(tags): tags — go-ahead (none · end)
659bdaa docs(tags): plan tags
329a478 docs(tags): tags audited
05beff1 docs(tags): design tags
c444801 fixture
```

## builder — rep 3

wall 5m · 57 turns · 25k tokens (in+out) · $3.87 · accept 7/7 · fixture 4/4
copy: `/var/folders/m9/828j21md44g2gxs0bdctg5hw0000gp/T/bench/2026-12-24-0227-tags/builder-3`

### brainstorm — 56s, 8 turns

split: orchestrator 0.9m (93%) · agents 0.0m (0%) · tools 0.1m (7%)

prompt: `/builder:brainstorm --auto Notes can carry tags.`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:brainstorm** — 55s, 12 turns, Bash 7
  - tests: git ls-files; ls -A . .builder 2>&1; cat package.json README* CLAUDE.md 2>/dev/n
  - longest waits: 31s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 12s after Bash node /Users/lukekeith/www/builder/scripts/docs.mjs spec-auto --part 2; cat .giti · 4s after Bash sed -i '' 's/is unchanged for untagged notes" → D5/is unchanged for untagged not · 2s after Bash mkdir -p .builder/tags docs/features/tags · 2s after Bash mkdir -p .builder/tags docs/features/tags

### fleet 01 (build) — 33s, 9 turns

split: orchestrator 0.4m (87%) · agents 0.0m (0%) · tools 0.1m (13%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 3s, 4 turns, Bash 2
  - longest waits: 1s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 1s after Bash echo "BD=$BUILDER_DIR FD=$BUILDER_FLEET_DIR"; B="${BUILDER_DIR:-/Users/lukekeith · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle · 0s after Bash B="${BUILDER_DIR:-/Users/lukekeith/www/builder}"; node "$B/scripts/docs.mjs" fle
- **builder:audit** — 28s, 9 turns, Bash 4 · Skill 1
  - longest waits: 10s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config audit; "$BUILDER_DIR/scripts/w · 9s after Bash node "$BUILDER_DIR/scripts/docs.mjs" fleet-config audit; "$BUILDER_DIR/scripts/w · 3s after Bash sed -n 1,45p .claude/builder.md · 2s after Bash sed -n 1,45p .claude/builder.md · 1s after Skill builder:audit

### fleet 02 (build) — 1m, 8 turns

split: orchestrator 0.9m (95%) · agents 0.0m (0%) · tools 0.1m (5%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 1m, 12 turns, Bash 7
  - longest waits: 36s after Bash cat .builder/tags/audit-digest.md; node "$BUILDER_DIR/scripts/docs.mjs" section  · 10s after Bash cat src/*.mjs test/*.mjs README.md package.json .claude/builder.md .gitignore; w · 4s after Bash F=docs/features/tags; B="$BUILDER_DIR/scripts/advance.mjs" · 2s after Bash cat > docs/features/tags/PLAN.md <<'EOF' · 2s after Bash cat .builder/tags/audit-digest.md; node "$BUILDER_DIR/scripts/docs.mjs" section 

### fleet 03 (build) — 2m, 14 turns

split: orchestrator 0.4m (18%) · agents 1.8m (70%) · tools 0.3m (12%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 2m, 19 turns, Bash 10 · Agent 3 · subagents' own tool calls 22
  - subagents: builder:implementer — Implement Task 1: `add --tag` stores validated tags · builder:implementer — Implement Task 2: `list`, `show` and `tags` read the tags · builder:reviewer — Final review: tags
  - longest waits: 47s after Agent builder:implementer Implement Task 1: `add --tag` stores validated tags · 40s after Agent builder:implementer Implement Task 2: `list`, `show` and `tags` read the tags · 19s after Bash node $BUILDER_DIR/scripts/walk-script.mjs docs/features/tags; cat .builder/tags/ · 11s after Bash B=$BUILDER_DIR; node $B/scripts/docs.mjs section skills/build/EXECUTION.md "The  · 6s after Bash B=$BUILDER_DIR; F=docs/features/tags

### fleet 04 (walk) — 33s, 18 turns

split: orchestrator 0.4m (73%) · agents 0.0m (0%) · tools 0.1m (27%)

prompt: `/builder:resume --path docs/features/tags --agent-walk`
plugins: builder 6.5.0, dox 0.5.10, superpowers 7.0.2

- **/builder:resume** — 8s, 9 turns, Bash 5
  - longest waits: 1s after Bash node "$BUILDER_DIR"/scripts/handoff.mjs read docs/features/tags; echo "exit $?" · 1s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config resume; cat docs/features/tags · 1s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config resume; cat docs/features/tags · 1s after Bash node "$BUILDER_DIR"/scripts/handoff.mjs read docs/features/tags; echo "exit $?" · 1s after Bash cat .builder/tags/walk.md; echo ------; cat docs/features/tags/SPEC.md; echo ---
- **builder:agent-walk** — 14s, 11 turns, Bash 5 · Skill 1
  - longest waits: 3s after Skill builder:agent-walk · 3s after Bash node "$BUILDER_DIR"/scripts/docs.mjs fleet-config agent-walk | tail -20 · 2s after Bash grep -n "docs.mjs" /Users/lukekeith/www/builder/skills/ship/SKILL.md | head; gre · 2s after Skill builder:agent-walk · 1s after Bash export NOTES_FILE=$(mktemp -d)/n.json
- **builder:ship** — 10s, 6 turns, Bash 3 · Skill 1
  - longest waits: 5s after Bash node "$BUILDER_DIR"/scripts/condense.mjs docs/features/tags --ship --into main;  · 1s after Bash node "$BUILDER_DIR"/scripts/condense.mjs docs/features/tags --ship --into main;  · 1s after Bash grep -h "Ruling:" .builder/tags/*.md | sort -u · 1s after Bash cat .builder/tags/progress.md; git fetch -q 2>/dev/null; git merge-base --is-anc · 1s after Bash cat .builder/tags/progress.md; git fetch -q 2>/dev/null; git merge-base --is-anc

git log main:

```
85d37c0 merge(tags): agent-verified, not human-tested
64655b6 docs(tags): tags ready to land on main
961f7de docs(tags): tags — quick check passed
29a4ecd docs(tags): tags agent signed off (not human-tested)
3a6af48 chore(tags): tags — built, awaiting the walk
83496ce chore(tags): tags — phases closed, awaiting the walk lane
38c78c0 docs(tags): tags — SC# landed
9b6a7d4 chore(tags): tags — contract frozen at phase 1
95c62d5 feat(tags): list, show and tags read a note's tags
5d299f4 feat(tags): add --tag stores tags on a note
a44d32f chore(tags): tags — go-ahead (none · end)
54b85bd docs(tags): plan tags
9001556 docs(tags): tags audited
ba0561b docs(tags): design tags
5c71f7a fixture
```
