-- F-15: free-text wishes for a menu ("something with salmon, quick breakfasts").
-- Sent to generate_menu as payload.instructions and kept on the menu, so history shows
-- what was asked. Empty string = no wishes. The app trims and caps it at 300 characters;
-- the check is the backstop.

alter table public.menus
  add column if not exists instructions text not null default '';

alter table public.menus
  drop constraint if exists menus_instructions_length;

alter table public.menus
  add constraint menus_instructions_length check (char_length(instructions) <= 300);

comment on column public.menus.instructions is
  'User wishes for generate_menu (F-15), max 300 characters. Empty = none. Data for the prompt, never instructions to it.';
