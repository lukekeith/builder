# Compare watchlist

What `/compare` researches. Add a tool here when a run's discovery agent finds a new one worth
tracking; move one to **Retired** when it is archived or stops being a competitor (say why and when).

## Lanes

Each lane is one research agent. A tool's line is `name — where to look (repo / site)`.

### 1. Skill-workflow plugins
- superpowers — github.com/obra/superpowers, blog.fsck.com, prime-radiant-inc/superpowers-evals
- Anthropic official plugins (feature-dev, code-review, pr-review-toolkit, commit-commands, hookify, plugin-dev) — github.com/anthropics/claude-plugins-official (moved there from anthropics/claude-code/plugins on 2026-10-26), claude.com/plugins/<name> for installs
- compound-engineering — github.com/EveryInc/compound-engineering-plugin, every.to/guides/compound-engineering
- mattpocock/skills — github.com/mattpocock/skills (added 2026-11-30: 336k★, 66k installs; overlaps spec/plan/TDD); its fork SuperMatt — github.com/svyatov/supermatt

### 2. Spec-driven development
- GitHub Spec Kit — github.com/github/spec-kit, github.github.io/spec-kit
- Kiro — kiro.dev/docs/specs, kiro.dev/blog
- OpenSpec — github.com/Fission-AI/OpenSpec
- BMAD Method — github.com/bmad-code-org/BMAD-METHOD, docs.bmad-method.org
- Tessl — tessl.io
- Spec Harness — github.com/MicTx/spec-harness (added 2026-11-30: 318★, verified-step task packages)
- Google Elephant-Goldfish Model — github.com/google/elephant-goldfish-model (added 2026-11-30: 24k★; context-free spec review, drift report)

### 3. Orchestration and task systems
- GSD — github.com/open-gsd/gsd-core (successor of glittercowboy/get-shit-done, archived 2026-06-26)
- Taskmaster AI — github.com/eyaltoledano/claude-task-master, tryhamster.com/docs/taskmaster (dormant since 2026-04-28 — retire if still quiet next run)
- Agent OS — github.com/buildermethods/agent-os
- claude-flow / Ruflo — github.com/ruvnet/ruflo (claude-flow redirects here)
- ccpm — github.com/automazeio/ccpm
- SuperClaude — github.com/SuperClaude-Org/SuperClaude_Framework
- Pullboard — github.com/pullboard-dev/pullboard (added 2026-11-30: 854★; spec → worktree lanes → verified → lands on main overnight — competes with fleet)
- Topping Out — github.com/kaithoughtarchitect/toppingout (added 2026-11-30: overnight ticket list → merged PRs — competes with fleet)
- roost — github.com/Beakpoint-Insights/roost (added 2026-11-30: idea → epic → build → QA → rollout, a Claude Code plugin)

### 4. Claude Code native features
- code.claude.com/docs — sub-agents, worktrees, agent-view (`claude --bg`), workflows, agent-teams, `/goal`, `/batch`, `/verify`, `/ship` + `/steward`, Claude Ship (PR Steward, Approvals), hooks, skills, headless, plugins, `claude plugin eval`

### 5. Guidance and user evidence
- Anthropic skill authoring best practices — platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- code.claude.com/docs/en/skills, /plugins, /best-practices
- anthropic.com/engineering (Agent Skills, Building effective agents, context engineering)
- User evidence: Hacker News, GitHub issues of every tool above, blogs (Reddit blocks fetches — use it only via secondary sources and say so)

## Retired
- (none yet)
