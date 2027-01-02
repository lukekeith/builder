-- What is happening now, for the real-time KPIs (agents/pace.mjs): the last minutes of each transcript being written,
-- put here by the transcript reader as lines are added, and let go of again once they are too old to be shown.
create table live_reply (agent_id text not null, id text not null, at integer not null, out integer not null, usd real not null, primary key (agent_id, id)) strict, without rowid;
create table live_call (agent_id text not null, at integer not null, n integer not null, primary key (agent_id, at)) strict, without rowid;
create table live_turn (agent_id text not null, a integer not null, b integer, primary key (agent_id, a)) strict, without rowid; -- b null: still at it
create table live_step (agent_id text not null, use text not null, at integer not null, primary key (agent_id, use)) strict, without rowid; -- asked for, no result yet
create table live_agent (id text primary key, session text not null, heard integer not null) strict, without rowid;
create table live_session (id text primary key, busy integer not null, since integer not null) strict, without rowid; -- the Claude sessions open on this machine (agents/sessions.mjs)
