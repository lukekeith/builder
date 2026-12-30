-- Whether a panel has the Live button: 1, as every panel had it, or 0 where the person has hidden it.
alter table panel add column live integer not null default 1;
