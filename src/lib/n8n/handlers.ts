import "server-only";

import { DEMO_USER_ID } from "@/lib/constants";
import { uniqueNames } from "@/lib/menu-utils";
import { pickCatalogMeals } from "@/lib/n8n/catalog";
import { mulberry32, newVarietySeed, PICK_SALT } from "@/lib/variety";
import type { N8nPayload } from "@/lib/n8n/contracts";
import type { IngredientCategory } from "@/lib/types";
import {
  ensureMealRecipeForShopping,
  fillGeneratedSlots,
  getMenuMeals,
  getMenuSnapshot,
  getRecipeIngredients,
  getJobStatus,
  setJobStatus,
  setMenuStatus,
  upsertShoppingListForMenu,
} from "@/data/repo";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function processN8nJob(payload: N8nPayload) {
  await setJobStatus(payload.job_id, "running");
  await delay(700);

  try {
    // Dev/test knobs for the local mock only (R-05): simulate a slow LLM run
    // or a failing workflow.
    const extraDelay = Number(process.env.MOCK_N8N_DELAY_MS);
    if (Number.isFinite(extraDelay) && extraDelay > 0) await delay(extraDelay);
    if (process.env.MOCK_N8N_FAIL === "1") {
      throw new Error("Mock n8n failure (MOCK_N8N_FAIL=1)");
    }
    // Late-write guard (parity with n8n, N-04): the app may have failed this
    // job as stale while we were "thinking". Then write nothing.
    if ((await getJobStatus(payload.job_id)) !== "running") return;
    if (payload.action === "generate_menu") {
      await handleGenerateMenu(payload);
    } else if (payload.action === "regenerate_meals") {
      await handleRegenerate(payload);
    } else {
      await handleShopping(payload);
    }
    await setJobStatus(payload.job_id, "done", undefined, "running");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown job error";
    await setJobStatus(payload.job_id, "error", message, "running");
    throw error;
  }
}

// payload.instructions (F-15) and the F-11 themes/season are deliberately ignored:
// the mock has no LLM and picks from the fixed catalog. They are still stored in
// generation_jobs.request. Documented divergence, like the English catalog.
// F-11 parity that does apply: variety.avoid_names is skipped while anything else
// is left, and variety.seed drives a random pick (n8n: "Pick unique names").
async function handleGenerateMenu(
  payload: Extract<N8nPayload, { action: "generate_menu" }>,
) {
  const { meals } = await getMenuSnapshot(payload.menu_id, payload.user_id);
  const exclude = [
    ...payload.filled.map((item) => item.name),
    ...meals
      .map((meal) => meal.displayName)
      .filter((name): name is string => Boolean(name)),
  ];
  const assignments = [];
  const avoidNames = payload.variety?.avoid_names ?? [];
  const random = mulberry32(((payload.variety?.seed ?? newVarietySeed()) ^ PICK_SALT) >>> 0);

  for (const empty of payload.empty) {
    const current = meals.find(
      (meal) => meal.slot === empty.slot && meal.position === empty.position,
    );
    if (!current || current.source !== "empty") continue;
    const [catalogMeal] = pickCatalogMeals({
      slot: empty.slot,
      count: 1,
      excludeNames: exclude,
      dietTags: payload.diet_tags,
      avoidNames,
      random,
    });
    if (!catalogMeal) continue;
    exclude.push(catalogMeal.name);
    assignments.push({ mealId: current.id, catalogMeal });
  }

  await fillGeneratedSlots(assignments);
  await setMenuStatus(payload.menu_id, "review");
}

async function handleRegenerate(
  payload: Extract<N8nPayload, { action: "regenerate_meals" }>,
) {
  const exclude = [...payload.keep_names];
  const assignments = [];

  for (const target of payload.replace) {
    if (target.current_name) exclude.push(target.current_name);
    const [catalogMeal] = pickCatalogMeals({
      slot: target.slot,
      count: 1,
      excludeNames: exclude,
      dietTags: payload.diet_tags,
      note: payload.note,
    });
    if (!catalogMeal) continue;
    exclude.push(catalogMeal.name);
    assignments.push({ mealId: target.menu_meal_id, catalogMeal });
  }

  await fillGeneratedSlots(assignments);
  await setMenuStatus(payload.menu_id, "review");
}

async function handleShopping(
  payload: Extract<N8nPayload, { action: "generate_shopping" }>,
) {
  const meals = await getMenuMeals(payload.menu_id, payload.user_id);
  const aggregated = new Map<
    string,
    {
      name: string;
      category: IngredientCategory;
      quantity: number;
      unit: string;
      ingredientId: string | null;
      usedFor: string[];
    }
  >();

  for (const meal of meals) {
    if (!meal.displayName && !meal.recipeName) continue;
    const recipe = await ensureMealRecipeForShopping(meal);
    if (!recipe) continue;
    const mealName = meal.displayName ?? meal.recipeName ?? recipe.name;
    const ingredients = await getRecipeIngredients(recipe.id);
    for (const ingredient of ingredients) {
      const key = `${ingredient.name}|${ingredient.unit}`;
      const current = aggregated.get(key);
      const quantity = ingredient.quantity * payload.portions;
      if (current) {
        current.quantity += quantity;
        current.usedFor = uniqueNames([...current.usedFor, mealName]);
      } else {
        aggregated.set(key, {
          name: ingredient.name,
          category: ingredient.category,
          quantity,
          unit: ingredient.unit,
          ingredientId: ingredient.ingredientId,
          usedFor: uniqueNames([mealName]),
        });
      }
    }
  }

  await upsertShoppingListForMenu({
    menuId: payload.menu_id,
    userId: payload.user_id ?? DEMO_USER_ID,
    items: [...aggregated.values()],
  });
  await setMenuStatus(payload.menu_id, "shopping");
}
