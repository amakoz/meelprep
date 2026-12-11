import { MAX_INSTRUCTIONS_LENGTH } from "@/lib/constants";
import type { MealSlot } from "@/lib/types";

export type FilledSlot = {
  slot: MealSlot;
  position: number;
  name: string;
  recipe_id: string | null;
};

export type EmptySlot = {
  slot: MealSlot;
  position: number;
};

export type GenerateMenuPayload = {
  job_id: string;
  menu_id: string;
  user_id: string;
  action: "generate_menu";
  portions: number;
  diet_tags: string[];
  /**
   * F-15: the user's wishes for this menu, max 300 characters. Data for the
   * prompt, never instructions to it: diet tags and the output format win.
   * The app always sends it (empty = none). Optional on the wire so older
   * callers stay valid during a rollout.
   */
  instructions?: string;
  filled: FilledSlot[];
  empty: EmptySlot[];
};

export type RegenerateMealsPayload = {
  job_id: string;
  menu_id: string;
  user_id: string;
  action: "regenerate_meals";
  note: string;
  diet_tags: string[];
  keep_names: string[];
  replace: {
    menu_meal_id: string;
    slot: MealSlot;
    position: number;
    current_name: string | null;
  }[];
};

export type GenerateShoppingPayload = {
  job_id: string;
  menu_id: string;
  user_id: string;
  action: "generate_shopping";
  portions: number;
  meals: {
    menu_meal_id: string;
    recipe_id: string | null;
    display_name: string;
    slot: MealSlot;
  }[];
};

export type N8nPayload =
  | GenerateMenuPayload
  | RegenerateMealsPayload
  | GenerateShoppingPayload;

const mealSlots = new Set<MealSlot>(["breakfast", "dinner", "supper"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isSlot(value: unknown): value is MealSlot {
  return typeof value === "string" && mealSlots.has(value as MealSlot);
}

function isPosition(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0;
}

function isInstructions(value: unknown) {
  return (
    value === undefined ||
    (typeof value === "string" && value.length <= MAX_INSTRUCTIONS_LENGTH)
  );
}

function hasBaseFields(value: Record<string, unknown>) {
  return (
    isString(value.job_id) &&
    isString(value.menu_id) &&
    isString(value.user_id)
  );
}

export function isN8nPayload(value: unknown): value is N8nPayload {
  if (!isRecord(value) || !hasBaseFields(value)) return false;

  if (value.action === "generate_menu") {
    return (
      Number.isInteger(value.portions) &&
      Number(value.portions) > 0 &&
      isStringArray(value.diet_tags) &&
      isInstructions(value.instructions) &&
      Array.isArray(value.filled) &&
      value.filled.every(
        (item) =>
          isRecord(item) &&
          isSlot(item.slot) &&
          isPosition(item.position) &&
          typeof item.name === "string" &&
          (item.recipe_id === null || isString(item.recipe_id)),
      ) &&
      Array.isArray(value.empty) &&
      value.empty.every(
        (item) =>
          isRecord(item) &&
          isSlot(item.slot) &&
          isPosition(item.position),
      )
    );
  }

  if (value.action === "regenerate_meals") {
    return (
      typeof value.note === "string" &&
      isStringArray(value.diet_tags) &&
      isStringArray(value.keep_names) &&
      Array.isArray(value.replace) &&
      value.replace.every(
        (item) =>
          isRecord(item) &&
          isString(item.menu_meal_id) &&
          isSlot(item.slot) &&
          isPosition(item.position) &&
          (item.current_name === null || typeof item.current_name === "string"),
      )
    );
  }

  if (value.action === "generate_shopping") {
    return (
      Number.isInteger(value.portions) &&
      Number(value.portions) > 0 &&
      Array.isArray(value.meals) &&
      value.meals.every(
        (item) =>
          isRecord(item) &&
          isString(item.menu_meal_id) &&
          (item.recipe_id === null || isString(item.recipe_id)) &&
          isString(item.display_name) &&
          isSlot(item.slot),
      )
    );
  }

  return false;
}
