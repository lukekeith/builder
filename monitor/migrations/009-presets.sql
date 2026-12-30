-- A view set up a way worth keeping, under a name: its options (config), the title bar and Live button it goes with
-- (look), and what the view itself asked to have kept (memory). A panel given one takes a copy.
create table preset (
  id text primary key, viz text not null, name text not null, config text not null default '{}', look text not null default '{}', memory text,
  created integer not null, updated integer not null
) strict;
create unique index preset_name on preset (viz, name collate nocase);
