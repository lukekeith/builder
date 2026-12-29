-- The monitor's database, version 1. Times are epoch milliseconds. Names, paths, counts, times and costs only:
-- never the text of a transcript.
create table meta (key text primary key, value text) strict;

create table project (
  id text primary key, identity text not null unique, name text not null,
  untimed integer not null default 0, first_seen integer, last_seen integer
) strict;
-- where a project is on a machine: the same project is somewhere else on another
create table project_path (
  machine text not null, root text not null, project_id text not null references project(id),
  primary key (machine, root)
) strict, without rowid;

create table feature (
  id text primary key, project_id text not null references project(id), name text not null,
  open integer not null default 0, status text, picked_up integer, landed_at integer,
  size text, cost_usd real, fix_rounds integer, parks integer, walk text, extra text,
  pct real, label text
) strict;
create index feature_project on feature (project_id, picked_up);

-- a stretch a project's fleet was working: nothing writes one down, so it is always worked out
create table fleet_run (
  id text primary key, project_id text not null references project(id),
  a integer not null, b integer, open integer not null default 0, feats text,
  conf text not null default 'inferred' check (conf in ('recorded', 'inferred'))
) strict;
create index fleet_run_project on fleet_run (project_id, a);

create table run (
  id text primary key, feature_id text not null references feature(id), project_id text not null,
  n integer, lane text not null check (lane in ('build', 'walk')),
  stage text check (stage is null or stage in ('audit', 'plan', 'build', 'walk', 'ship', 'fixes')),
  a integer not null, b integer, open integer not null default 0,
  turns integer, cost_usd real, tokens text
) strict;
create index run_feature on run (feature_id, a);
create index run_project on run (project_id, a);

create table dispatch (
  run_id text not null references run(id), idx integer not null, kind text, task text, ms integer,
  model text, description text, tool_uses integer, test_runs integer,
  primary key (run_id, idx)
) strict, without rowid;

-- a transcript: a session a person ran, a headless run, or an agent either of them sent out
create table agent (
  id text primary key, project_id text not null references project(id), feature text,
  run_id text, parent_id text,
  kind text not null check (kind in ('session', 'run', 'agent')),
  role text check (role is null or role in ('orchestrator', 'audit', 'implement', 'review', 'fix', 'walk', 'other')),
  task text, what text, model text, a integer, b integer, calls integer not null default 0,
  fleet integer not null default 0, named text, priced integer,
  conf text not null default 'inferred' check (conf in ('recorded', 'inferred'))
) strict;
create index agent_project on agent (project_id, a);
create index agent_run on agent (run_id);
create index agent_parent on agent (parent_id);

-- a run of a transcript's lines with no gap over ten minutes, and its tool calls per half minute
create table stretch (
  agent_id text not null references agent(id), idx integer not null, a integer not null, b integer not null, n integer not null, bins text,
  primary key (agent_id, idx)
) strict, without rowid;
create index stretch_b on stretch (b);

create table call (
  agent_id text not null references agent(id), at integer not null,
  band text not null check (band in ('read', 'edit', 'shell', 'tests', 'agents', 'think')), ms integer not null default 0
) strict;
create index call_agent on call (agent_id, at);
create index call_at on call (at);
create table call_minute (
  agent_id text not null, minute integer not null,
  band text not null check (band in ('read', 'edit', 'shell', 'tests', 'agents', 'think')),
  n integer not null, ms integer not null,
  primary key (agent_id, minute, band)
) strict, without rowid;

create table stop (
  id text primary key, project_id text not null references project(id), feature text not null,
  at integer not null, status text not null, why text, next text
) strict;
create index stop_project on stop (project_id, at);

create table progress (
  feature_id text not null references feature(id), at integer not null, pct real, label text,
  primary key (feature_id, at)
) strict, without rowid;

-- what a kind of agent cost, by ten minutes, for one session and the agents it sent out
create table spend (
  agent_id text not null, step integer not null, role text not null, model text not null, usd real not null,
  primary key (agent_id, step, role, model)
) strict, without rowid;

create table change (
  seq integer primary key autoincrement, at integer not null, project_id text, topic text not null,
  entity text not null, id text not null, op text not null check (op in ('put', 'del')), data text
) strict;
create index change_topic on change (topic, seq);

create table dashboard (
  id text primary key, title text not null, position integer not null default 0,
  layout text not null, focus text, created integer, updated integer, rev integer not null default 1,
  by text -- the page that wrote it last, so that page can tell its own change from another's
) strict;
create table panel (
  id text primary key, dashboard_id text not null references dashboard(id) on delete cascade,
  viz text not null, title text, config text, picks text, memory text, tags text,
  pin_project_id text, fixed integer, clear integer not null default 0, bare integer not null default 0, by text
) strict;
create index panel_dashboard on panel (dashboard_id);

-- how much of each source has been read: a source that has not changed is not read again
create table source_pos (path text primary key, sig text not null) strict, without rowid;
