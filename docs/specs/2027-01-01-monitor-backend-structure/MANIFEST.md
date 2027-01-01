size: lg
state: building
next: /builder:resume --path docs/specs/2027-01-01-monitor-backend-structure
head: 9ed1771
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
blocked: "tests can't finish on this Mac: starting a program takes seconds while builder's own scripts tests run, so they pass the 15-minute limit — next: restart the Mac, then /builder:agent --path docs/specs/2027-01-01-monitor-backend-structure"
agent-walk: on 2027-01-01
