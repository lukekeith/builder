# Releasing

1. **Make the change, and write its changeset in the same commit** — `node scripts/changeset.mjs add
   <patch|minor|major> <added|changed|fixed> <slug>`, then fill in the bullets as the changelog
   should read ([.changeset/README.md](.changeset/README.md)). This covers the plugin and the monitor
   alike: both are released under the one version. If the change alters what a skill prints, bring
   the response preview along: `node preview/preview.mjs --check`, refresh the stale stages, `--stamp`
   them (see [preview/README.md](preview/README.md)). **Default the bump to a patch** — most are one:
   - **Patch** (`x.y.Z`) — how an existing skill behaves: a new or changed rule, better prompts or
     question format, a fix, a stricter check, a script improvement, docs; and any change to the monitor.
   - **Minor** (`x.Y.0`) — a new capability a user reaches for by name: a new skill or command, a
     new flag, a new optional config key, a substantially new mode (the scale of `/builder:fleet`).
   - **Major** (`X.0.0`) — **only** when a consumer must act to keep working: a required change to
     `.claude/builder.md`, or a MANIFEST / record / folder format the new version can no longer
     read. A redesigned flow that still reads old folders and configs is not a major.

   When unsure between two, take the smaller.
2. **To release, roll the changesets up** — `node scripts/changeset.mjs status` shows what is waiting
   and the version it makes; `node scripts/changeset.mjs release` writes that version's section at
   the top of `CHANGELOG.md`, bumps `version` in `.claude-plugin/plugin.json` and clears the entries.
   Read the section over and give it a lead line if the release has a theme.
3. **Validate** — this checks the manifests, and the skills, agents and commands in the tree:

   ```bash
   claude plugin validate .
   ```

4. **Commit, push `main`, and wait for CI to pass.** Tag only when the `test` run for this exact
   commit is green. If it is red, fix it first, even when the failure is an old one:

   ```bash
   git push origin main
   gh run list --workflow test.yml --commit "$(git rev-parse HEAD)"   # the run's ID; it can take a few seconds to appear
   gh run watch <run-id> --exit-status                                # non-zero when the run fails
   ```

5. **Tag and push the tag:**

   ```bash
   claude plugin tag --push -m "builder %s"
   ```

   It creates `builder--v<version>`, and **refuses unless `plugin.json` and the marketplace entry
   agree** — which is the check that stops a release where one says 2.1.0 and the other 2.0.0. Add
   `--dry-run` first to see what it would tag.

6. **Publish the release notes** — every release gets a GitHub release whose body is its CHANGELOG
   section (no project names):

   ```bash
   V=$(node -p "require('./.claude-plugin/plugin.json').version")
   node scripts/release-notes.mjs "$V" > /tmp/builder-notes.md   # refuses if the section is missing or empty
   gh release create "builder--v$V" --title "builder $V" --notes-file /tmp/builder-notes.md --verify-tag
   ```

   A Codex release gets its page from `codex/scripts/release.mjs --publish` (below).

## What consumers do

```bash
claude plugin marketplace update claude-builder   # re-read the marketplace from GitHub
claude plugin update builder                      # take the new version (restart to apply)
```

🔴 **A release that changes what `.claude/builder.md` must contain is a breaking change.** The
plugin reads that file from the host repo; if a new version expects a key that an existing config
doesn't have, every consumer breaks on update. Either keep reading the old shape, or make it a major
version and say in the changelog exactly what a consumer must add.

## Codex release (Claude-first)

Claude remains the source of new capabilities. Release Claude first as above, then run `$sync` in Codex in this repository. The sync skill migrates changed behavior, verifies it and publishes Codex; `$sync --no-release` stops before publication. It never treats version equality as feature parity.

The reviewed adaptation baseline and package digest live in `codex/upstream.json`. `node codex/scripts/sync.mjs plan --ref main` produces the upstream diff and disposition template. After semantic adaptation and independent review, `finish --ref <pinned-sha> --report <decisions.json>` aligns the version and runs all Codex tests. Commit the verified package, catalog, baseline and evidence and merge locally into main. Then:

```sh
node codex/scripts/release.mjs --dry-run
node codex/scripts/release.mjs --publish
```

The publisher re-runs tests, requires a clean main, rejects source/package drift and colliding tags, packages an installable archive, and atomically pushes main plus `builder-codex--v<version>` to origin before creating the GitHub release. It can resume a partial publication only when the existing tag points to the same HEAD. Never force/reuse a version tag for different content. `--pack` produces only the verified archive in `dist/`.

Codex consumers install `lukekeith/builder` as a marketplace and `builder@builder-codex` as the plugin. Update with `codex plugin marketplace upgrade builder-codex` then `codex plugin add builder@builder-codex`, and start a new session. `$update-local` rolls it out on this machine using the maintainer's project list and protected runtime vendoring. Consumer project configuration remains authoritative. See [codex/README.md](codex/README.md) for installation, sync evidence, runtime exclusions and local rollout.
