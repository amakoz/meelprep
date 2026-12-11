import type { IngredientCategory, MealSlot, MealsPerSlot } from "@/lib/types";

export const DEMO_USER_ID =
  process.env.DEMO_USER_ID ?? "00000000-0000-4000-8000-000000000001";

export const MEAL_SLOTS: MealSlot[] = ["breakfast", "dinner", "supper"];

/** F-15: longest wish text for one menu. Also a DB check and part of the webhook contract. */
export const MAX_INSTRUCTIONS_LENGTH = 300;

/** F-11: meals planned in the last N days are sent as `avoid_names` (favorites excepted). */
export const VARIETY_AVOID_DAYS = 7;
/** F-11: cap on `variety.avoid_names` (most recent first). Also part of the webhook contract. */
export const MAX_AVOID_NAMES = 40;
/** F-11: longest single name in `variety.avoid_names`, same cap n8n uses for meal names. */
export const MAX_MEAL_NAME_LENGTH = 120;

/** F-16: how classic or adventurous generated meals are. Index = `menus.variety_level`. */
export const VARIETY_LEVELS = [
  { label: "Classic", hint: "Familiar Polish home cooking" },
  { label: "Mostly classic", hint: "Mostly Polish, some European dishes" },
  { label: "Balanced", hint: "Polish favourites mixed with other cuisines" },
  { label: "Adventurous", hint: "Dishes from all over the world" },
  { label: "Wild", hint: "Surprising dishes, fusion and twists" },
] as const;
export const MAX_VARIETY_LEVEL = VARIETY_LEVELS.length - 1;
export const DEFAULT_VARIETY_LEVEL = 2;

export const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  dinner: "Dinner",
  supper: "Supper",
};

export const DEFAULT_PORTIONS = 4;

export const DEFAULT_MEALS_PER_SLOT: MealsPerSlot = {
  breakfast: 1,
  dinner: 1,
  supper: 1,
};

export const CATEGORY_ORDER: IngredientCategory[] = [
  "produce",
  "dairy",
  "meat",
  "bakery",
  "pantry",
  "frozen",
  "spices",
  "other",
];

export const CATEGORY_LABELS: Record<IngredientCategory, string> = {
  produce: "Produce",
  dairy: "Dairy",
  meat: "Meat & fish",
  bakery: "Bakery",
  pantry: "Pantry",
  frozen: "Frozen",
  spices: "Spices",
  other: "Other",
};
