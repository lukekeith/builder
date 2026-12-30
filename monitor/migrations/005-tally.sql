-- What a transcript's steps come to, by ten minutes, for the KPIs that count them (kpis.mjs): kept for every transcript,
-- where the steps themselves (step) are kept only for those read in detail. agent.tallied: 1 done, 2 done but it has grown since,
-- 0 its file is gone, null still to do (collect/tally.mjs).
create table tally (
  agent_id text not null references agent(id) on delete cascade, step integer not null,
  steps integer not null default 0, failed integer not null default 0, tests integer not null default 0, added integer not null default 0,
  primary key (agent_id, step)
) strict, without rowid;
create table touched (
  agent_id text not null references agent(id) on delete cascade, step integer not null, file text not null,
  primary key (agent_id, step, file)
) strict, without rowid;
create table asked (
  agent_id text not null references agent(id) on delete cascade, at integer not null,
  primary key (agent_id, at)
) strict, without rowid;
alter table agent add column tallied integer;
