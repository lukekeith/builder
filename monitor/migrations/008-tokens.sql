-- The tokens of every transcript, by the minute and the model: what each agent wrote (out), and what it was given —
-- new to it (input), put in the cache (written) and read back from it (read). Claude Code deletes a transcript after some
-- weeks; this stays (collect/tokens.mjs). After two days the minutes are folded into tens. agent.counted: 1 its tokens
-- are here, 0 its file was gone before that, null still to do.
create table tokens (
  agent_id text not null references agent(id) on delete cascade, minute integer not null, model text not null,
  out integer not null, input integer not null default 0, written integer not null default 0, read integer not null default 0,
  primary key (agent_id, minute, model)
) strict, without rowid;
create index tokens_minute on tokens (minute);
alter table agent add column counted integer;
