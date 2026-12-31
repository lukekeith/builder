-- A panel and a preset keep the id of their view, which was the name of the folder it was written in. It is an id of its
-- own now (app/views/<name>/view.js), so a folder can be called anything.
create temp table view_id (was text primary key, id text not null) strict;
insert into view_id values
  ('02-river', '21a1eca6-ca9a-4525-be50-ded6896bfd7f'),
  ('06-ridges', 'a0ec8890-5e59-4bc6-aa77-025b54d6542f'),
  ('10-radar', '01f852af-ae86-4e4c-9dec-90f7bd2590f7'),
  ('11-equalizer', '27d850d0-b74a-4190-a303-5cb690fa2e1e'),
  ('16-run', '2dc573f1-4841-4aa7-a329-d711201eb52e'),
  ('17-tunnel', '7cf90e0d-1678-4b14-85e5-a07631e140bb'),
  ('18-timeline', '25fccdb4-1f0e-4e86-9b75-11b7a73149a1'),
  ('19-agent-timeline', 'f9fc4d21-d523-4402-8695-9674883ff1df'),
  ('20-trends', 'ea907618-e0f4-426c-b924-9f5fe5c48b2e'),
  ('21-worklist', '3033e6a6-26b8-407d-8609-afa073e08d72'),
  ('22-session', 'ec247920-a8fd-4977-8a73-9e66882a7e9d'),
  ('23-run', '78cbd083-276e-4137-9c9c-58e91f5d9ce5'),
  ('24-detail', '30fdb164-c798-4071-aa43-d11545f25318'),
  ('25-kpis', 'be4cfb05-144a-4a22-b2ed-fe9c675cac80'),
  ('26-focus', 'fb941f56-2f1b-42c3-b1c0-0c3877f620aa'),
  ('27-chart', 'a5d69c73-942e-407e-8ae8-14cf9f6d99c9'),
  ('28-tokens', 'cef00f3d-5787-4d85-aaae-f4734c0bb4fe'),
  ('29-token-heatmap', '61a6a968-1a0d-4526-b43d-5f28496a0cae');
update panel set viz = (select id from view_id where was = viz) where viz in (select was from view_id);
update preset set viz = (select id from view_id where was = viz) where viz in (select was from view_id);
drop table view_id;
