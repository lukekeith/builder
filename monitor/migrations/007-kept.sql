-- Claude Code deletes a transcript some weeks after it was last written to (30 days, unless told otherwise), so each is
-- read in full once, whether or not anyone has opened it (collect/tally.mjs keep). 1: it was gone before that.
alter table agent add column lost integer;
