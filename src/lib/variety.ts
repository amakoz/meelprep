// F-11: meal variety. Pure functions, shared by dal.ts (builds the payload) and
// the mock. An LLM seed would make output repeatable, the opposite of what we want,
// so variety comes from varying the prompt: the app draws one random `seed`, and
// a seeded PRNG turns it into this run's themes. The seed and the drawn themes are
// stored in generation_jobs.request, so a run can be replayed and debugged.
// n8n uses the same seed for its random pick among the model's candidates.

import {
  MAX_AVOID_NAMES,
  MAX_MEAL_NAME_LENGTH,
  VARIETY_AVOID_DAYS,
} from "@/lib/constants";
import type { MealSlot } from "@/lib/types";

/** Bump when the theme lists below change, so old job requests stay explainable. */
export const VARIETY_THEMES_VERSION = 1;

export const SEASONS = ["winter", "spring", "summer", "autumn"] as const;
export type Season = (typeof SEASONS)[number];

type Conflict = "meat" | "fish" | "dairy" | "egg" | "gluten" | "fried";

type Theme = { text: string; has?: Conflict[] };

/** Which diet tags rule out a theme that contains this kind of food. */
const CONFLICTS: Record<Conflict, string[]> = {
  meat: ["vegetarian", "vegan"],
  fish: ["vegetarian", "vegan"],
  dairy: ["vegan", "dairy_free"],
  egg: ["vegan"],
  gluten: ["gluten_free"],
  fried: ["low_fat"],
};

const CUISINES: Theme[] = [
  { text: "cuisine: Polish home cooking" },
  { text: "cuisine: Polish, regional or old-fashioned" },
  { text: "cuisine: Italian" },
  { text: "cuisine: Greek" },
  { text: "cuisine: Spanish" },
  { text: "cuisine: French bistro" },
  { text: "cuisine: Hungarian" },
  { text: "cuisine: Georgian" },
  { text: "cuisine: Ukrainian" },
  { text: "cuisine: Turkish" },
  { text: "cuisine: Middle Eastern" },
  { text: "cuisine: Indian" },
  { text: "cuisine: Thai" },
  { text: "cuisine: Vietnamese" },
  { text: "cuisine: Chinese" },
  { text: "cuisine: Japanese" },
  { text: "cuisine: Korean" },
  { text: "cuisine: Mexican" },
  { text: "cuisine: Scandinavian" },
  { text: "cuisine: North African" },
];

const BREAKFAST_BASES: Theme[] = [
  { text: "main ingredient: eggs", has: ["egg"] },
  { text: "main ingredient: oats or porridge" },
  { text: "main ingredient: millet, buckwheat or other groats" },
  { text: "main ingredient: bread (sandwiches, toast)", has: ["gluten"] },
  { text: "main ingredient: pancakes, crêpes or fritters", has: ["gluten", "egg"] },
  { text: "main ingredient: cottage cheese or twarożek", has: ["dairy"] },
  { text: "main ingredient: yoghurt or kefir", has: ["dairy"] },
  { text: "main ingredient: tofu" },
  { text: "main ingredient: beans, chickpeas or hummus" },
  { text: "main ingredient: fruit" },
  { text: "main ingredient: vegetables" },
  { text: "main ingredient: rice or semolina" },
];

const BREAKFAST_STYLES: Theme[] = [
  { text: "style: sweet" },
  { text: "style: savoury" },
  { text: "style: warm, cooked" },
  { text: "style: cold, no cooking" },
  { text: "style: baked" },
  { text: "style: quick, under 10 minutes" },
];

const DINNER_PROTEINS: Theme[] = [
  { text: "main protein: chicken", has: ["meat"] },
  { text: "main protein: turkey", has: ["meat"] },
  { text: "main protein: pork", has: ["meat"] },
  { text: "main protein: beef", has: ["meat"] },
  { text: "main protein: minced meat", has: ["meat"] },
  { text: "main protein: white fish", has: ["fish"] },
  { text: "main protein: salmon or other oily fish", has: ["fish"] },
  { text: "main protein: lentils" },
  { text: "main protein: chickpeas" },
  { text: "main protein: beans" },
  { text: "main protein: tofu or tempeh" },
  { text: "main protein: eggs", has: ["egg"] },
  { text: "main protein: cheese", has: ["dairy"] },
  { text: "main protein: mushrooms" },
];

const DINNER_METHODS: Theme[] = [
  { text: "method: baked in the oven" },
  { text: "method: stewed or braised" },
  { text: "method: stir-fried" },
  { text: "method: grilled or pan-seared" },
  { text: "method: hearty soup" },
  { text: "method: one-pot" },
  { text: "method: pasta or noodles", has: ["gluten"] },
  { text: "method: dumplings or pierogi", has: ["gluten"] },
  { text: "method: stuffed vegetables" },
  { text: "method: casserole or zapiekanka" },
  { text: "method: rice or groats bowl" },
  { text: "method: breaded and fried", has: ["fried", "gluten"] },
];

const SUPPER_FORMATS: Theme[] = [
  { text: "format: salad" },
  { text: "format: cream soup" },
  { text: "format: sandwiches or toast", has: ["gluten"] },
  { text: "format: wrap or tortilla", has: ["gluten"] },
  { text: "format: cold plate with spreads and vegetables" },
  { text: "format: baked vegetables" },
  { text: "format: egg dish", has: ["egg"] },
  { text: "format: savoury pancakes or fritters", has: ["gluten", "egg"] },
  { text: "format: bowl with groats or rice" },
  { text: "format: cottage cheese or twarożek plate", has: ["dairy"] },
  { text: "format: light pasta", has: ["gluten"] },
  { text: "format: stuffed vegetables" },
];

/**
 * Two pools per slot: each slot gets one theme from each. Dinner draws its
 * second theme from cuisines or methods (coin flip) so a cuisine doesn't pin
 * every dinner.
 */
const SLOT_POOLS: Record<MealSlot, [Theme[], Theme[][]]> = {
  breakfast: [BREAKFAST_BASES, [BREAKFAST_STYLES]],
  dinner: [DINNER_PROTEINS, [CUISINES, DINNER_METHODS]],
  supper: [SUPPER_FORMATS, [CUISINES]],
};

export type SlotInspiration = {
  slot: MealSlot;
  position: number;
  themes: string[];
};

export type VarietyHints = {
  /** Unsigned 32-bit. Drives the theme draw here and the candidate pick in n8n. */
  seed: number;
  themes_version: number;
  season: Season;
  /** Display names planned in the last VARIETY_AVOID_DAYS days, favorites excepted. */
  avoid_names: string[];
  inspiration: SlotInspiration[];
};

/** mulberry32: small, fast, good enough to shuffle theme lists. Returns [0, 1). */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * XOR-ed into the seed for the candidate pick, so the pick doesn't replay the
 * theme draw's random sequence. n8n "Pick unique names" uses the same value.
 */
export const PICK_SALT = 0x9e3779b9;

export function newVarietySeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Poland, northern hemisphere. Months are 0-based (Date#getMonth). */
export function seasonFor(date: Date): Season {
  const month = date.getMonth();
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  return "autumn";
}

function allowed(pool: Theme[], dietTags: string[]) {
  const tags = new Set(dietTags);
  const ok = pool.filter(
    (theme) => !(theme.has ?? []).some((c) => CONFLICTS[c].some((tag) => tags.has(tag))),
  );
  return ok.length > 0 ? ok : pool;
}

function shuffled<T>(items: T[], random: () => number) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Draws themes for each empty slot. Deterministic for the same seed, slots,
 * diet tags and VARIETY_THEMES_VERSION. Within one run a pool is drawn without
 * replacement, so two dinners on the same menu get different themes.
 */
export function drawInspiration(input: {
  seed: number;
  empty: { slot: MealSlot; position: number }[];
  dietTags: string[];
}): SlotInspiration[] {
  const random = mulberry32(input.seed);
  const decks = new Map<Theme[], { cards: Theme[]; next: number }>();
  const draw = (pool: Theme[]) => {
    let deck = decks.get(pool);
    if (!deck || deck.next >= deck.cards.length) {
      deck = { cards: shuffled(allowed(pool, input.dietTags), random), next: 0 };
      decks.set(pool, deck);
    }
    return deck.cards[deck.next++].text;
  };

  return input.empty.map(({ slot, position }) => {
    const [first, seconds] = SLOT_POOLS[slot];
    const second = seconds[Math.floor(random() * seconds.length)];
    return { slot, position, themes: [draw(first), draw(second)] };
  });
}

/** Trims, caps length, drops duplicates (case/space-insensitive), keeps order, caps count. */
export function normalizeAvoidNames(names: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ").slice(0, MAX_MEAL_NAME_LENGTH);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_AVOID_NAMES) break;
  }
  return out;
}

export function avoidSince(now: Date) {
  return new Date(now.getTime() - VARIETY_AVOID_DAYS * 24 * 60 * 60 * 1000);
}

export function buildVarietyHints(input: {
  seed: number;
  now: Date;
  empty: { slot: MealSlot; position: number }[];
  dietTags: string[];
  recentNames: string[];
}): VarietyHints {
  return {
    seed: input.seed >>> 0,
    themes_version: VARIETY_THEMES_VERSION,
    season: seasonFor(input.now),
    avoid_names: normalizeAvoidNames(input.recentNames),
    inspiration: drawInspiration(input),
  };
}
