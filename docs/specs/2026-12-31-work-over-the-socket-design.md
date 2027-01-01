# The work records over the socket, as what changed

Status: designed 2026-12-31, not built. What was measured says to wait: see Is it worth it.

## Why

When any record changes, the socket says so and a page reads all the work again: 2.7 MB, for what was 2 of 10,376
stretches (584 bytes) over twenty seconds. The owner wants live data to come over the socket.

## The rule

- A page loads a feed once, over HTTP. Every change after that comes over the socket.
- Saving stays on HTTP: each needs an answer of its own.
- Small feeds (spend, daily bars, projects) keep "it changed, read it again". It is simpler, and costs them little.

Kubernetes and ElectricSQL work so: a whole copy first, then the changes after its number, and a new copy for who is
too far behind. The whole is not sent over the socket, where a large message holds up what comes after it.

## What is sent

`GET /api/view/work` also says `seq`, the number of the last change it has in it. A page then subscribes:

    page → monitor   { sub: ['work:rows'], since: seq }
    monitor → page   { topic: 'work:rows', seq, agents: { id: [stretch, …] }, fleets: [run, …], untimed }
                     { topic: 'work:rows', reset: true }   read it all again

- **By agent, not by stretch.** A stretch has no id of its own, and one agent may have many. All of an agent's are sent,
  and take the place of those the page has. An empty list: the agent is gone. So a message that comes twice does no harm.
- **Projects by id.** The whole has each stretch's project as a place in a list, and that order can differ from one
  build to the next. A change names the project by its id and name, and the page finds or adds the place.
- **Fleet runs** that changed, and every open one: the end of an open one is now.
- **What grows old** sends no change. The page drops stretches that ended before the 35 days, at each message.

## How

- **Monitor.** `live.mjs` has the ids in the changes it is told of. A new `workRows(db, agentIds)` in `feeds/views.mjs`
  reads those agents alone, with the same query as `workView`, so the two cannot differ. It is sent before the lines that
  say something changed. More than 200 agents at once (a first reading) is a reset.
- **Page.** The feed `work` in `stores/domain/feeds.js` says `rows: 'work:rows'`. `Resource` gets `patch(fn)`, which makes
  a new value. The feed is then no longer stale on a change. Views are told as now, and read the same shape: none of them
  changes.
- **Away and back.** It subscribes again from its last number. Too far behind, or a log cut off: a reset.
- **No socket, and the made-up records:** as now.

## How it is proven

- A test makes changes in any order (an agent grows, goes, is renamed, a fleet run opens and lands) and after each holds
  the patched records to a fresh `workView`. Equal, but for the order of projects.
- The same with messages lost, twice, and after a restart of the monitor.

## Is it worth it

Measured on the owner's records, 2026-12-31. When something changes and everything is built anew:

| Built by the monitor | Time | Size |
|---|---|---|
| Treemap totals (at most every 20 s) | 272 ms | 782 KB |
| KPIs | 112 ms | 27 KB |
| Activity, one project | 75 ms | 916 KB |
| Hours (at most every 20 s) | 62 ms | 63 KB |
| **Work** | **40 ms** | **2,650 KB** |
| Tokens | 29 ms | 25 KB |
| Per-run amounts | 14 ms | 489 KB |
| Fleet, spend, tokens a second | 7 to 9 ms each | 8 to 327 KB |

- The monitor does one thing at a time, so a page waited up to half a second for its answers. Work is about 6% of that.
- In the page, reading the work takes 3 ms, and each view's own copy 7 ms. This design saves the 3 and not the 7s.
- In ten minutes with agents at work, 40 of 120 five-second spells had a change.

So the download is large and costs little: it never leaves the machine. What costs is working out the treemap's totals
and the KPIs, which come over the socket already. Making those cheaper does more for less.

**Build this when** the monitor is read from another machine, or the work takes over 150 ms to build, or the per-view
copies are gone and the reading is what is left.

## Instead, first (built 2026-12-31)

1. **Treemap totals: 308 ms to 165 ms.** Nearly half was one query that added up all 230,000 tool calls anew. What each
   agent's came to is now kept, and read again only for agents whose calls were written (`feeds/calls.mjs`).
2. **KPIs: 117 ms to 100 ms.** Working them out again by period or project would not help: the periods take 6 ms of it.
   The rest is some fifteen small readings of the records, two of which were the same.
3. **The Session view's check** is now a state the socket sends, `sessions:now`, when it has moved.

Both totals were held to what the code before said, on a copy of the owner's records: the same, to the last digit, at
four moments and after writes, deletions and the hourly tidying.
