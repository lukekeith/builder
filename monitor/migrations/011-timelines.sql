-- A long timeline was a kind of its own: overview=30d, or a span in days, had no controls and a playhead only to look at.
-- Every timeline has every setting now, so what those had by being long is written down.
update panel set config = json_remove(json_set(config, '$.span', json_extract(config, '$.overview')), '$.overview') where viz = '18-timeline' and json_extract(config, '$.overview') is not null;
update preset set config = json_remove(json_set(config, '$.span', json_extract(config, '$.overview')), '$.overview') where viz = '18-timeline' and json_extract(config, '$.overview') is not null;
update panel set config = json_set(config, '$.controls', 'none', '$.head', 'show') where viz = '18-timeline' and json_extract(config, '$.span') like '%d';
update preset set config = json_set(config, '$.controls', 'none', '$.head', 'show') where viz = '18-timeline' and json_extract(config, '$.span') like '%d';
