size: lg
state: building
next: /builder:resume --path docs/specs/2027-01-01-monitor-backend-structure
head: 6d56a04
ticket: none
branch: builder/2027-01-01-monitor-backend-structure
pr: none
apps: builder
contract: none
hold: none
go-ahead: auto (recommended) 2027-01-01
tests: walk=risk review=end human=yes
target: main
walk: none
verify: none
ready: none
auto: on 2027-01-01
blocked: "the tests can't finish on this Mac: 10 open Claude sessions redraw their status line every 2 s, which slows every program start — next: set statusLine.refreshInterval to 30 in ~/.claude/settings.json, then /builder:agent"
agent-walk: on 2027-01-01
