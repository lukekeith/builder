---
project: builder
registry: docs/specs
base_branch: main

apps:
  - name: builder
    path: .
    role: app
    commit: auto

agent_walk:
  claude_args: --permission-mode auto
  setup: npm --prefix dev ci
  driver: Playwright, headless Chromium, from the repo's own dev tools (dev/) where they exist
  reset: rm -rf .builder/walk && mkdir -p .builder/walk
  start: CLAUDE_CONFIG_DIR="$PWD/.builder/walk" node monitor/serve.mjs 4599
  smoke: curl -sf localhost:4599/api/projects
  stop: node monitor/serve.mjs 4599 --stop

verify:
  workers: 2
  suites:
    scripts: { runner: node-test, files: "scripts/test/*.test.mjs" }
    monitor: { runner: node-test, files: "monitor/**/*.test.mjs" }
    pages: { runner: node-test, files: "app/**/*.test.mjs" }
    rules: { runner: node-test, files: "dev/*.test.mjs" }
  checks:
    preview: { run: "node preview/preview.mjs --check", tiers: [phase, merge] }
    workspace: { run: "scripts/workspace --self-test", tiers: [merge] }
---

# builder — builder config

This repo is the builder plugin (skills, agents, commands, `scripts/`) and its monitor: a local server
(`monitor/`) and the pages it serves (`app/`), in plain JavaScript with no build step and no runtime
dependency beyond what is vendored. They are released together under one version.

## Verification

Tests are run by the verifier from the `verify:` block above. No suite needs a database, a service or a port
that is already in use: tests make their own database in memory or in a temporary folder.

## Walk readiness

```
migrations: monitor/migrations
status:     none — the monitor applies its own migrations when it opens a database
apply:      none
apply_mode: human
start:      node monitor/serve.mjs 4599, with CLAUDE_CONFIG_DIR set to a folder of its own
smoke:      curl -sf localhost:4599/api/projects
```

- The monitor on port 4517 (`npm run dev:all`) belongs to the owner. Never start, restart or stop it.

## Global constraints

- **Your task touches ONE app.** Its `App:` line says which. Do not edit another app "while you are in there".
- **Run the tests for the code you change and the type-check, not the app's whole suite** — the verifier runs the rest on every commit, in the background. Run every command in the foreground. **Never kill a process you did not start in this task, and never `pkill`/`killall` by pattern**: other worktrees share this machine and their suites look like yours; wrap a command that may hang in `timeout`.
- The repo is public. Never write the name of any of the owner's other projects or features, a personal name, an email address or a home-folder path into code, tests, docs or commit messages. Examples use the invented names in `monitor/sample.mjs`.
- Never read or write the real monitor database, and never start a monitor without its own `CLAUDE_CONFIG_DIR`: opening a database applies its migrations.
- A dashboard someone made is theirs: never put one in git. Only the starters in `lib/grids.js` ship.
- A view's approval is the owner's alone: never add, remove or infer one.
- No runtime dependency and no build step. Development tools stay under `dev/` and nothing shipped imports them.
- Flat drawing: solids and transparency. No glow, bloom or large pulses. Right of now is a forecast.
- Every change a user would notice has a changeset in the same commit: `node scripts/changeset.mjs add <bump> <kind> <slug>`.
- Commits: **exactly one commit for this task** — code and tests together — `<area>: <what is true now>`, such as `monitor: …`. If review sends you back, each fix round is its own commit. **Never `git commit --amend`.**
- Never create a branch, a worktree or a ticket. Never open a PR. Never push.
- Report: status · commits · one-line test summary · concerns, under 15 lines; the detail goes to your report file.

## House rules

**monitor** — `app/README.md` says where each part is and how to add a view, a component or a KPI; `dev/rules.mjs` has the rules, which CI runs. Lint, format and types: `npm --prefix dev run lint`, `format`, `types`.

**builder** — `CLAUDE.md` for where documents and changesets go; `CONTRIBUTING.md` for the plugin; `RELEASING.md` for versions; `preview/README.md` when a skill's printed output changes.

## Environment landmines

- `npm run dev:all` watches `monitor/` in the main checkout and restarts on every save there; it also applies a new migration to the owner's real database at once.
- `CLAUDE_CONFIG_DIR` goes on the monitor's own command only, never in `agent_walk.env`: it is also where Claude Code keeps its login.
- An unknown flag to `monitor/serve.mjs` is ignored; a port already in use makes it exit 0 with "already running".

## Standing traps

- `scripts/test/fleet.test.mjs` has one test that fails now and then when the machine is busy.
- Timed tests across `scripts/test` (`bench-case`, `fleet-groups` and other bench and fleet files) can fail, or the suite be cut at 15 minutes, when the machine is busy: look at the load (`uptime`) before asking for a phase tier, run one at a time, and run the file alone before treating a red verdict as a regression. (2027-01-01-monitor-backend-structure, running-now, 2027-01-01)
