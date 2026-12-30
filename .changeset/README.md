# Changesets

One file per change that a user of builder — or of this repo's monitor — would notice, written in the
same commit as the change. `node scripts/changeset.mjs release` rolls them into `CHANGELOG.md` and
bumps the version ([RELEASING.md](../RELEASING.md)).

```bash
node scripts/changeset.mjs add patch fixed plan-size-limit   # → .changeset/plan-size-limit.md, to fill in
node scripts/changeset.mjs status                            # what is waiting, and the version it makes
```

An entry is a `bump:` (`patch`, `minor` or `major` — RELEASING.md says which) and a `kind:` (`added`,
`changed` or `fixed`) between `---` lines, then the bullets the changelog gets, as they will read there:

```markdown
---
bump: patch
kind: fixed
---
- `/builder:plan` no longer refuses a plan between 2× and 3× its SPEC.
```

No project names in an entry: it becomes a public release note. A change nobody outside would notice —
a refactor, a test, a mockup still in the workshop — needs no entry.
