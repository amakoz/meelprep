-- N-06: shopping list writes for n8n, as two RPCs (first slice of R-06).
--
-- n8n calls them over PostgREST with the service role:
--   1. mp_shopping_plan(meals)            which meals already have stored ingredients (cache hits)
--   2. (n8n asks Gemini for one-portion ingredients of the misses only)
--   3. mp_write_shopping_list(job, meals) one transaction: recipes, ingredients, links,
--                                          aggregated list, manual items renumbered, statuses
--
-- Why SQL and not n8n table nodes: delete + insert + renumber must be atomic (a failure
-- must not leave an empty list), PostgREST can't upsert on the lower(name) index of
-- recipes, and the late-write guard (D-10) is exact under a row lock.
-- Rules: docs/journal/02-n8n-layer.md -> generate_shopping. Quantities are per portion (D-02).

-- Category order of the list. Must equal CATEGORY_ORDER in src/lib/constants.ts.
create or replace function public.mp_category_rank(p_category public.ingredient_category)
returns int
language sql
immutable
set search_path = public
as $$
  select array_position(
    array['produce', 'dairy', 'meat', 'bakery', 'pantry', 'frozen', 'spices', 'other']::public.ingredient_category[],
    p_category
  );
$$;

-- Input:  [{menu_meal_id, recipe_id, display_name, slot}] (generate_shopping payload.meals)
-- Output: one object (never a bare array: n8n would split it into items, and none on empty)
--   {meals:  same order, [{menu_meal_id, display_name, slot, recipe_id, cached}],
--    misses: [{menu_meal_id, display_name, slot}] the meals that need ingredients generated}
--   cached=true:  recipe_id is a recipe with stored ingredients whose name equals the
--                 meal name (case/space-insensitive). The linked recipe wins, else any.
--   cached=false: generate ingredients. A linked recipe with another name (the meal was
--                 renamed: "dirty") is never reused.
create or replace function public.mp_shopping_plan(p_meals jsonb)
returns jsonb
language sql
stable
set search_path = public
as $$
  with meals as (
    select
      e.meal ->> 'menu_meal_id' as menu_meal_id,
      btrim(coalesce(e.meal ->> 'display_name', '')) as display_name,
      e.meal ->> 'slot' as slot,
      nullif(e.meal ->> 'recipe_id', '') as linked_recipe_id,
      e.ord
    from jsonb_array_elements(coalesce(p_meals, '[]'::jsonb)) with ordinality as e(meal, ord)
  )
  , planned as (
    select m.*, hit.id as hit_id
    from meals m
    left join lateral (
      select r.id
      from public.recipes r
      where r.has_ingredients
        and lower(btrim(r.name)) = lower(m.display_name)
        and exists (select 1 from public.recipe_ingredients ri where ri.recipe_id = r.id)
      order by (r.id::text = m.linked_recipe_id) desc, r.created_at
      limit 1
    ) hit on true
    where m.display_name <> ''
  )
  select jsonb_build_object(
    'meals', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'menu_meal_id', p.menu_meal_id,
          'display_name', p.display_name,
          'slot', p.slot,
          'recipe_id', p.hit_id,
          'cached', p.hit_id is not null
        )
        order by p.ord
      ),
      '[]'::jsonb
    ),
    'misses', coalesce(
      jsonb_agg(
        jsonb_build_object('menu_meal_id', p.menu_meal_id, 'display_name', p.display_name, 'slot', p.slot)
        order by p.ord
      ) filter (where p.hit_id is null),
      '[]'::jsonb
    )
  )
  from planned p;
$$;

-- Input: p_meals = [{menu_meal_id, display_name, recipe_id?, ingredients?}]
--   recipe_id:   a cache hit from mp_shopping_plan, or null
--   ingredients: for misses, ONE portion: [{name, quantity, unit, category}]
-- Writes nothing unless the job is generate_shopping and still running.
-- Returns {written, reason?, shopping_list_id, items, manual_items, cached, generated, skipped}.
create or replace function public.mp_write_shopping_list(p_job_id uuid, p_meals jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_job public.generation_jobs%rowtype;
  v_menu public.menus%rowtype;
  v_list_id uuid;
  v_meal jsonb;
  v_ord bigint;
  v_name text;
  v_meal_id uuid;
  v_recipe_id uuid;
  v_has_ingredients boolean;
  v_rows int;
  v_links jsonb := '[]'::jsonb;
  v_items int := 0;
  v_manual int := 0;
  v_cached int := 0;
  v_generated int := 0;
  v_skipped int := 0;
begin
  -- Late-write guard (D-10). The lock makes the app's stale-fail wait for this
  -- transaction instead of racing it.
  select * into v_job from public.generation_jobs where id = p_job_id for update;
  if not found then
    return jsonb_build_object('written', false, 'reason', 'job not found');
  end if;
  if v_job.status <> 'running' then
    return jsonb_build_object('written', false, 'reason', 'job is ' || v_job.status);
  end if;
  if v_job.type <> 'generate_shopping' then
    raise exception 'job % is %, not generate_shopping', p_job_id, v_job.type;
  end if;

  select * into v_menu from public.menus where id = v_job.menu_id;

  for v_meal, v_ord in
    select e.meal, e.ord
    from jsonb_array_elements(coalesce(p_meals, '[]'::jsonb)) with ordinality as e(meal, ord)
  loop
    v_name := btrim(coalesce(v_meal ->> 'display_name', ''));
    v_meal_id := nullif(v_meal ->> 'menu_meal_id', '')::uuid;
    if v_name = '' or v_meal_id is null or not exists (
      select 1 from public.menu_meals where id = v_meal_id and menu_id = v_menu.id
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- 1. Cache hit: still a recipe with ingredients and the same name.
    v_recipe_id := null;
    if nullif(v_meal ->> 'recipe_id', '') is not null then
      select r.id into v_recipe_id
      from public.recipes r
      where r.id = (v_meal ->> 'recipe_id')::uuid
        and r.has_ingredients
        and lower(btrim(r.name)) = lower(v_name);
      if v_recipe_id is not null then
        v_cached := v_cached + 1;
      end if;
    end if;

    -- 2. Miss: store the generated one-portion ingredients on the recipe of that name.
    if v_recipe_id is null
      and jsonb_typeof(v_meal -> 'ingredients') = 'array'
      and jsonb_array_length(v_meal -> 'ingredients') > 0
    then
      insert into public.recipes (name, slot, created_by, has_ingredients)
      values (
        v_name,
        (select slot from public.menu_meals where id = v_meal_id),
        v_menu.user_id,
        false
      )
      on conflict ((lower(name))) do nothing;

      select r.id, r.has_ingredients into v_recipe_id, v_has_ingredients
      from public.recipes r
      where lower(btrim(r.name)) = lower(v_name)
      order by r.has_ingredients desc, r.created_at
      limit 1;

      if v_has_ingredients then
        -- Filled meanwhile (another menu, same name): keep the stored recipe.
        v_cached := v_cached + 1;
      else
        delete from public.recipe_ingredients where recipe_id = v_recipe_id;

        with raw as (
          select
            lower(btrim(coalesce(i ->> 'name', ''))) as name,
            coalesce(nullif(btrim(i ->> 'unit'), ''), 'pcs') as unit,
            case
              when i ->> 'category' = any (enum_range(null::public.ingredient_category)::text[])
                then (i ->> 'category')::public.ingredient_category
              else 'other'::public.ingredient_category
            end as category,
            case
              when btrim(i ->> 'quantity') ~ '^[0-9]+([.][0-9]+)?$' then btrim(i ->> 'quantity')::numeric
            end as quantity,
            x.ord
          from jsonb_array_elements(v_meal -> 'ingredients') with ordinality as x(i, ord)
          where jsonb_typeof(i) = 'object'
        ),
        valid as (
          select * from raw where name <> '' and quantity > 0
        ),
        -- One row per ingredient (primary key recipe_id + ingredient_id): keep the
        -- first unit the model used for a name and sum the lines in that unit.
        first_unit as (
          select distinct on (name) name, unit, category from valid order by name, ord
        ),
        merged as (
          select f.name, f.unit, f.category, sum(v.quantity) as quantity
          from first_unit f
          join valid v on v.name = f.name and v.unit = f.unit
          group by f.name, f.unit, f.category
        ),
        new_ingredients as (
          insert into public.ingredients (name, category, default_unit)
          select name, category, unit from merged
          on conflict (name) do nothing
          returning id, name
        )
        insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit)
        select v_recipe_id, coalesce(n.id, existing.id), m.quantity, m.unit
        from merged m
        left join new_ingredients n on n.name = m.name
        left join public.ingredients existing on existing.name = m.name;
        get diagnostics v_rows = row_count;

        if v_rows = 0 then
          v_recipe_id := null; -- nothing usable came back for this meal
        else
          update public.recipes set has_ingredients = true where id = v_recipe_id;
          v_generated := v_generated + 1;
        end if;
      end if;
    end if;

    if v_recipe_id is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    update public.menu_meals
    set recipe_id = v_recipe_id,
        source = case when source = 'empty' then 'manual'::public.meal_source else source end
    where id = v_meal_id;

    v_links := v_links || jsonb_build_array(
      jsonb_build_object('ord', v_ord, 'name', v_name, 'recipe_id', v_recipe_id)
    );
  end loop;

  insert into public.shopping_lists (menu_id, user_id, status)
  values (v_menu.id, v_menu.user_id, 'ready')
  on conflict (menu_id) do update set status = 'ready'
  returning id into v_list_id;

  -- Re-runs replace the generated items instead of appending to them (G-05).
  delete from public.shopping_list_items
  where shopping_list_id = v_list_id and not is_manual;

  with links as (
    select (l ->> 'ord')::bigint as ord, l ->> 'name' as meal_name, (l ->> 'recipe_id')::uuid as recipe_id
    from jsonb_array_elements(v_links) as l
  ),
  per_meal as (
    select ri.ingredient_id, i.name, i.category, ri.unit, links.meal_name,
           min(links.ord) as ord,
           sum(ri.quantity * v_menu.portions) as quantity
    from links
    join public.recipe_ingredients ri on ri.recipe_id = links.recipe_id
    join public.ingredients i on i.id = ri.ingredient_id
    group by ri.ingredient_id, i.name, i.category, ri.unit, links.meal_name
  ),
  aggregated as (
    select ingredient_id, name, category, unit,
           sum(quantity) as quantity,
           array_agg(meal_name order by ord) as used_for
    from per_meal
    group by ingredient_id, name, category, unit
  )
  insert into public.shopping_list_items
    (shopping_list_id, ingredient_id, name, category, quantity, unit, is_manual, sort_order, used_for)
  select v_list_id, ingredient_id, name, category, quantity, unit, false,
         (row_number() over (
           order by public.mp_category_rank(category), name collate "und-x-icu", unit
         ) - 1)::int,
         used_for
  from aggregated;
  get diagnostics v_items = row_count;

  -- Manual items keep their relative order and go after the generated ones.
  update public.shopping_list_items s
  set sort_order = v_items + m.rn - 1
  from (
    select id, row_number() over (order by sort_order, created_at, id) as rn
    from public.shopping_list_items
    where shopping_list_id = v_list_id and is_manual
  ) m
  where s.id = m.id;
  get diagnostics v_manual = row_count;

  -- Idempotent; never revive a menu the user archived meanwhile.
  update public.menus set status = 'shopping'
  where id = v_menu.id and status in ('approved', 'shopping');

  return jsonb_build_object(
    'written', true,
    'shopping_list_id', v_list_id,
    'items', v_items,
    'manual_items', v_manual,
    'cached', v_cached,
    'generated', v_generated,
    'skipped', v_skipped
  );
end;
$$;

-- Processor-only: n8n (service role). Not callable with the publishable key.
revoke all on function public.mp_shopping_plan(jsonb) from public, anon, authenticated;
revoke all on function public.mp_write_shopping_list(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mp_shopping_plan(jsonb) to service_role;
grant execute on function public.mp_write_shopping_list(uuid, jsonb) to service_role;

comment on function public.mp_shopping_plan(jsonb) is
  'N-06: classify shopping meals into cache hits (recipe with stored ingredients, same name) and misses.';
comment on function public.mp_write_shopping_list(uuid, jsonb) is
  'N-06: write a generated shopping list in one transaction (recipes, ingredients, links, items, statuses). Only while the job is running.';
