-- Waits the person has said are no matter: a feature that stopped (parked, failed) and is not to be counted as waiting
-- on them. It holds for the stop it was said of: one that happens later than `at` counts again.
create table ignored (
  feature_id text primary key, at integer not null
) strict, without rowid;
