-- Where a panel's title bar is: 'top' or 'bottom', in a strip of its own beside the view, or 'none'. It took the place of
-- two marks, clear (the view starts under the bar) and bare (no bar): a bar no longer lies over a view.
alter table panel add column bar text not null default 'top';
update panel set bar = 'none' where bare = 1;
alter table panel drop column clear;
alter table panel drop column bare;
update preset set look = json_set(look, '$.bar', case json_extract(look, '$.bar') when 'hidden' then 'none' else 'top' end) where json_extract(look, '$.bar') is not null;
