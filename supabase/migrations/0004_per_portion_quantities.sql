-- recipe_ingredients.quantity is the amount for ONE portion.
-- Shopping (mock and n8n) multiplies it by menus.portions. Decision D-02 in docs/journal/decisions.md.
--
-- Several seed/catalog recipes were written with whole-pot amounts (e.g. 400 ml stock per
-- portion of lentil stew). This rescales those rows. It only touches rows that still hold
-- the old value, so it is safe to re-run and never overwrites a later manual edit.

comment on column public.recipe_ingredients.quantity is
  'Amount for ONE portion. Shopping multiplies by menus.portions.';

update public.recipe_ingredients ri
set quantity = fix.new_qty
from (
  values
    ('lentil stew', 'red lentils', 180, 80),
    ('lentil stew', 'onion', 1, 0.5),
    ('lentil stew', 'carrot', 2, 1),
    ('lentil stew', 'vegetable stock', 400, 250),
    ('chickpea curry', 'chickpeas', 240, 120),
    ('chickpea curry', 'canned tomatoes', 400, 100),
    ('chickpea curry', 'rice', 150, 75),
    ('chickpea curry', 'curry powder', 8, 3),
    ('tofu stir fry', 'tofu', 250, 150),
    ('tofu stir fry', 'broccoli', 200, 120),
    ('tofu stir fry', 'soy sauce', 20, 15),
    ('tofu stir fry', 'rice', 150, 75),
    ('quinoa salad', 'quinoa', 140, 70),
    ('quinoa salad', 'cucumber', 1, 0.5),
    ('quinoa salad', 'tomato', 2, 1),
    ('quinoa salad', 'olive oil', 15, 10),
    ('bean chili', 'kidney beans', 240, 120),
    ('bean chili', 'bell pepper', 1, 0.5),
    ('bean chili', 'onion', 1, 0.5),
    ('bean chili', 'chili powder', 6, 2),
    ('baked salmon', 'lemon', 1, 0.5),
    ('tomato soup', 'canned tomatoes', 400, 200),
    ('tomato soup', 'tomato', 2, 1),
    ('tomato soup', 'garlic', 2, 1),
    ('rice and beans', 'rice', 150, 75),
    ('rice and beans', 'black beans', 200, 120),
    ('rice and beans', 'onion', 0.5, 0.25),
    ('veggie frittata', 'zucchini', 1, 0.5)
) as fix(recipe_name, ingredient_name, old_qty, new_qty)
join public.recipes r on lower(r.name) = fix.recipe_name
join public.ingredients i on i.name = fix.ingredient_name
where ri.recipe_id = r.id
  and ri.ingredient_id = i.id
  and ri.quantity = fix.old_qty;
