-- What an agent did, step by step, as its transcript tells it (agents/detail.mjs): what was asked and said, the files
-- changed and the lines in and out of them, what was run. Never the code itself. Written by the transcript reader for
-- the transcripts it reads in detail; agent.steps says how many it has (null: never read for its steps).
create table step (
  agent_id text not null references agent(id) on delete cascade, idx integer not null,
  at integer not null, ms integer not null default 0, kind text not null, text text,
  data text, -- the rest of the step, as JSON: file · added · removed · created · files · list · sub · failed · running · agent (the id of the agent it sent out)
  primary key (agent_id, idx)
) strict, without rowid;
alter table agent add column steps integer;
alter table agent add column title text;
