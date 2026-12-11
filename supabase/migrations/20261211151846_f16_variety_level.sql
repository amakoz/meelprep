-- F-16: how classic or adventurous generated meals should be, per menu.
-- 0 Classic · 1 Mostly classic · 2 Balanced · 3 Adventurous · 4 Wild.
-- Sent to generate_menu as payload.variety.level. It steers the app's theme draw
-- (share of Polish cuisine themes, unusual ingredients, twists) and a style line
-- in the n8n prompt. New drafts copy the level of the user's latest menu.

alter table public.menus
  add column if not exists variety_level smallint not null default 2;

alter table public.menus
  drop constraint if exists menus_variety_level_range;

alter table public.menus
  add constraint menus_variety_level_range check (variety_level between 0 and 4);

comment on column public.menus.variety_level is
  'F-16: 0 Classic, 1 Mostly classic, 2 Balanced (default), 3 Adventurous, 4 Wild. Steers generate_menu themes and prompt.';
